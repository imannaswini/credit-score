"""Offline tests for mocked AsyncMongoClient lifecycle and FastAPI startup/endpoints."""

from __future__ import annotations

import asyncio
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi.testclient import TestClient
from pymongo.errors import PyMongoError

from app.core.config import Settings
from app.core.database import DatabaseManager
import app.main as main_module


def _run_coro(coro):
    """Run an async coroutine cleanly without requiring external network access."""
    return asyncio.run(coro)


def test_uninitialized_database_ping_returns_clean_status() -> None:
    """Uninitialized DatabaseManager must report connected=False without raising."""
    manager = DatabaseManager()
    result = _run_coro(manager.ping())
    assert result["connected"] is False
    assert result["driver"] == "pymongo.AsyncMongoClient"
    assert result["latency_ms"] is None


def test_mocked_async_mongodb_lifecycle_and_ping(monkeypatch: pytest.MonkeyPatch) -> None:
    """DatabaseManager connect/ping/close must work with mocked AsyncMongoClient and no collection creation."""
    fake_db = MagicMock(name="mock_avenor_db")
    fake_admin = MagicMock()
    fake_admin.command = AsyncMock(return_value={"ok": 1.0})

    fake_client = MagicMock()
    fake_client.admin = fake_admin
    fake_client.close = AsyncMock(return_value=None)
    fake_client.__getitem__.return_value = fake_db

    mock_client_ctor = MagicMock(return_value=fake_client)
    monkeypatch.setattr("app.core.database.AsyncMongoClient", mock_client_ctor)

    settings = Settings(
        _env_file=None,
        MONGODB_URI="mongodb+srv://mock-user:mock-pass@cluster0.example.mongodb.net/?retryWrites=true",
        MONGODB_DB_NAME="avenor_db",
    )

    async def _exercise() -> tuple[bool, dict]:
        manager = DatabaseManager()
        connected = await manager.connect(settings=settings)
        ping_result = await manager.ping()
        await manager.close()
        return connected, ping_result

    connected, ping_result = _run_coro(_exercise())

    assert connected is True
    mock_client_ctor.assert_called_once()
    fake_client.__getitem__.assert_called_once_with("avenor_db")
    fake_admin.command.assert_awaited_once_with("ping")
    fake_client.close.assert_awaited_once()

    assert ping_result["connected"] is True
    assert ping_result["database"] == "avenor_db"
    assert ping_result["driver"] == "pymongo.AsyncMongoClient"
    assert isinstance(ping_result["latency_ms"], float)
    assert ping_result["error"] is None

    # Confirm no collections or indexes are created automatically
    fake_db.create_collection.assert_not_called()


def test_mocked_ping_failure_sanitizes_error_without_secret_leak(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """PyMongoError during ping must return sanitized error type and never expose URI credentials."""
    fake_admin = MagicMock()
    fake_admin.command = AsyncMock(side_effect=PyMongoError("mock-secret-uri-leak-guard"))

    fake_client = MagicMock()
    fake_client.admin = fake_admin
    fake_client.close = AsyncMock(return_value=None)
    fake_client.__getitem__.return_value = MagicMock()

    monkeypatch.setattr("app.core.database.AsyncMongoClient", MagicMock(return_value=fake_client))
    settings = Settings(
        _env_file=None,
        MONGODB_URI="mongodb+srv://mock-user:secret-password@cluster0.example.mongodb.net/",
        MONGODB_DB_NAME="avenor_db",
    )

    async def _exercise_failure() -> dict:
        manager = DatabaseManager()
        await manager.connect(settings=settings)
        try:
            return await manager.ping()
        finally:
            await manager.close()

    ping_result = _run_coro(_exercise_failure())

    assert ping_result["connected"] is False
    assert ping_result["error"] == "Database ping failed (PyMongoError)."
    assert "secret-password" not in str(ping_result)
    assert "mock-secret-uri-leak-guard" not in str(ping_result)


def test_fastapi_lifespan_and_health_endpoints_offline_mocked(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """FastAPI startup, / and /api/health must succeed offline using mocked DB lifecycle hooks."""
    connect_mock = AsyncMock(return_value=True)
    close_mock = AsyncMock(return_value=None)
    monkeypatch.setattr(main_module, "connect_to_mongo", connect_mock)
    monkeypatch.setattr(main_module, "close_mongo_connection", close_mock)

    with TestClient(main_module.app) as client:
        root_resp = client.get("/")
        assert root_resp.status_code == 200
        root_data = root_resp.json()
        assert root_data["status"] == "online"
        assert root_data["service"] == "AVENOR Backend API"

        health_resp = client.get("/api/health")
        assert health_resp.status_code == 200
        health_data = health_resp.json()
        assert health_data["status"] == "ok"
        assert health_data["service"] == "AVENOR Backend API"

    connect_mock.assert_awaited_once()
    close_mock.assert_awaited_once()
