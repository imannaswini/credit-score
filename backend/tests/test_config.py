"""Tests for centralized Pydantic Settings configuration and secret safety."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.core.config import Settings, get_settings


def test_settings_defaults_and_secret_masking(monkeypatch: pytest.MonkeyPatch) -> None:
    """Settings should use avenor_db defaults and mask sensitive fields."""
    monkeypatch.setenv("JWT_SECRET_KEY", "test-ephemeral-signing-secret-do-not-reuse")
    settings = Settings(_env_file=None)

    assert settings.mongodb_db_name == "avenor_db"
    assert settings.jwt_algorithm == "HS256"
    assert settings.jwt_access_token_expire_minutes == 30
    assert settings.smtp_port == 587
    assert settings.is_smtp_configured() is False

    rendered = repr(settings)
    summary = settings.safe_summary()
    assert "test-ephemeral-signing-secret-do-not-reuse" not in rendered
    assert "test-ephemeral-signing-secret-do-not-reuse" not in str(summary)
    assert summary["jwt_secret_configured"] is True
    assert summary["mongodb_db_name"] == "avenor_db"


def test_settings_rejects_empty_db_name_and_unsafe_jwt_alg() -> None:
    """Settings must reject empty DB names and unsupported JWT algorithms."""
    with pytest.raises(ValidationError):
        Settings(_env_file=None, MONGODB_DB_NAME="   ")

    with pytest.raises(ValidationError):
        Settings(_env_file=None, JWT_ALGORITHM="none")

    with pytest.raises(ValidationError):
        Settings(_env_file=None, JWT_ALGORITHM="RS256")


def test_cached_settings_loads_project_env() -> None:
    """Cached settings should load without failing and expose non-empty db name."""
    get_settings.cache_clear()
    settings = get_settings()
    assert settings.mongodb_db_name == "avenor_db"
    assert "http://localhost:3000" in settings.get_cors_origins()
