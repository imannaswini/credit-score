"""
AVENOR Backend Foundation (FastAPI)

Application entry point providing centralized settings, MongoDB lifecycle
management, root status, health check, and CORS configuration.
"""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.assessments import router as assessments_router
from app.api.auth import router as auth_router
from app.api.customers import router as customers_router
from app.api.documents import router as documents_router
from app.api.dashboard import router as dashboard_router
from app.api.ml_health import router as ml_health_router
from app.api.ml_predictions import router as ml_predictions_router
from app.core.config import get_settings
from app.core.database import close_mongo_connection, connect_to_mongo
from app.core.logging import configure_avenor_logging
from app.services.ml_loader import ml_loader


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Manage MongoDB client and ML artifact startup and graceful shutdown."""
    configure_avenor_logging()
    settings = get_settings()
    await connect_to_mongo(settings=settings)
    ml_loader.load_all(settings=settings)
    try:
        yield
    finally:
        ml_loader.reset()
        await close_mongo_connection()


configure_avenor_logging()
settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    description="Backend foundation for AVENOR – Explainable AI for Credit Scoring.",
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_cors_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(customers_router)
app.include_router(documents_router)
app.include_router(assessments_router)
app.include_router(dashboard_router)
app.include_router(ml_health_router)
app.include_router(ml_predictions_router)


@app.get("/", tags=["General"])
async def root():
    """Returns basic backend status metadata."""
    return {
        "service": settings.app_name,
        "status": "online",
        "version": settings.app_version,
    }


@app.get("/api/health", tags=["Health"])
async def health_check():
    """Returns application health status."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
    }
