"""Asynchronous MongoDB connection and lifecycle management using PyMongo AsyncMongoClient."""

from __future__ import annotations

import logging
import time
from typing import Any, Optional

import certifi
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.core.config import Settings, get_settings

logger = logging.getLogger("avenor.database")


class DatabaseManager:
    """Manages an AsyncMongoClient lifecycle and database reference without exposing secrets."""

    def __init__(self) -> None:
        self._client: Optional[AsyncMongoClient] = None
        self._database: Optional[AsyncDatabase] = None
        self._database_name: str = "avenor_db"

    @property
    def is_initialized(self) -> bool:
        """Return True when AsyncMongoClient has been created."""
        return self._client is not None and self._database is not None

    @property
    def database_name(self) -> str:
        """Return configured MongoDB database name."""
        return self._database_name

    async def connect(self, settings: Optional[Settings] = None) -> bool:
        """Initialize AsyncMongoClient if MONGODB_URI is configured."""
        resolved_settings = settings or get_settings()
        self._database_name = resolved_settings.mongodb_db_name

        if self._client is not None:
            return True

        mongodb_uri = resolved_settings.get_mongodb_uri()
        if not mongodb_uri:
            logger.warning("MONGODB_URI is not configured; MongoDB client was not initialized.")
            return False

        client_kwargs: dict[str, Any] = {
            "connectTimeoutMS": resolved_settings.mongodb_connect_timeout_ms,
            "serverSelectionTimeoutMS": resolved_settings.mongodb_server_selection_timeout_ms,
        }
        if mongodb_uri.startswith("mongodb+srv://") or "tls=true" in mongodb_uri.lower():
            client_kwargs["tlsCAFile"] = certifi.where()

        self._client = AsyncMongoClient(mongodb_uri, **client_kwargs)
        self._database = self._client[self._database_name]
        logger.info("Initialized PyMongo AsyncMongoClient for database '%s'.", self._database_name)
        return True

    async def close(self) -> None:
        """Close the active AsyncMongoClient connection if present."""
        if self._client is not None:
            await self._client.close()
            self._client = None
            self._database = None
            logger.info("Closed PyMongo AsyncMongoClient connection.")

    def get_database(self) -> AsyncDatabase:
        """Return the active AsyncDatabase handle or raise RuntimeError if uninitialized."""
        if self._database is None:
            raise RuntimeError("MongoDB connection is not initialized.")
        return self._database

    async def ping(self) -> dict[str, Any]:
        """Verify MongoDB connectivity via the admin ping command."""
        if self._client is None:
            return {
                "connected": False,
                "database": self._database_name,
                "driver": "pymongo.AsyncMongoClient",
                "latency_ms": None,
                "error": "MongoDB client is not initialized.",
            }

        started = time.perf_counter()
        try:
            response = await self._client.admin.command("ping")
            latency_ms = round((time.perf_counter() - started) * 1000, 2)
            ok = float(response.get("ok", 0)) == 1.0
            return {
                "connected": ok,
                "database": self._database_name,
                "driver": "pymongo.AsyncMongoClient",
                "latency_ms": latency_ms,
                "error": None if ok else "Ping command did not return ok=1.",
            }
        except PyMongoError as exc:
            latency_ms = round((time.perf_counter() - started) * 1000, 2)
            logger.warning("MongoDB ping failed (%s).", type(exc).__name__)
            return {
                "connected": False,
                "database": self._database_name,
                "driver": "pymongo.AsyncMongoClient",
                "latency_ms": latency_ms,
                "error": f"Database ping failed ({type(exc).__name__}).",
            }


db_manager = DatabaseManager()


async def connect_to_mongo(settings: Optional[Settings] = None) -> bool:
    """Connect the global DatabaseManager during application startup."""
    return await db_manager.connect(settings=settings)


async def close_mongo_connection() -> None:
    """Close the global DatabaseManager during application shutdown."""
    await db_manager.close()


def get_database() -> AsyncDatabase:
    """Return the active MongoDB AsyncDatabase instance."""
    return db_manager.get_database()


async def ping_database() -> dict[str, Any]:
    """Run an asynchronous ping check against the configured MongoDB cluster."""
    return await db_manager.ping()
