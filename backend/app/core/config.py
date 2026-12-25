"""Centralized environment settings for the AVENOR backend."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent
ROOT_ENV_PATH = PROJECT_ROOT / ".env"
BACKEND_ENV_PATH = BACKEND_DIR / ".env"

DEFAULT_CORS_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
ALLOWED_JWT_ALGORITHMS = {"HS256", "HS384", "HS512"}


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env files."""

    model_config = SettingsConfigDict(
        env_file=(str(ROOT_ENV_PATH), str(BACKEND_ENV_PATH)),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application settings
    avenor_env: str = Field(default="development", alias="AVENOR_ENV")
    app_name: str = Field(default="AVENOR Backend API", alias="APP_NAME")
    app_version: str = Field(default="1.0.0", alias="APP_VERSION")
    host: str = Field(default="127.0.0.1", alias="HOST")
    port: int = Field(default=8000, alias="PORT")
    cors_origins: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000",
        alias="CORS_ORIGINS",
    )

    # MongoDB Atlas settings
    mongodb_uri: Optional[SecretStr] = Field(default=None, alias="MONGODB_URI")
    mongodb_db_name: str = Field(default="avenor_db", alias="MONGODB_DB_NAME")
    mongodb_connect_timeout_ms: int = Field(
        default=10000,
        ge=1000,
        le=60000,
        alias="MONGODB_CONNECT_TIMEOUT_MS",
    )
    mongodb_server_selection_timeout_ms: int = Field(
        default=10000,
        ge=1000,
        le=60000,
        alias="MONGODB_SERVER_SELECTION_TIMEOUT_MS",
    )

    # JWT settings (secret must be provided via environment, never hardcoded)
    jwt_secret_key: Optional[SecretStr] = Field(default=None, alias="JWT_SECRET_KEY")
    jwt_algorithm: str = Field(default="HS256", alias="JWT_ALGORITHM")
    jwt_access_token_expire_minutes: int = Field(
        default=30,
        gt=0,
        le=1440,
        alias="JWT_ACCESS_TOKEN_EXPIRE_MINUTES",
    )
    jwt_refresh_token_expire_minutes: int = Field(
        default=10080,
        gt=0,
        le=43200,
        alias="JWT_REFRESH_TOKEN_EXPIRE_MINUTES",
    )
    jwt_issuer: str = Field(default="avenor-auth", alias="JWT_ISSUER")
    jwt_audience: str = Field(default="avenor-employees", alias="JWT_AUDIENCE")

    # SMTP placeholders for corporate email OTP dispatch
    smtp_host: Optional[str] = Field(default=None, alias="SMTP_HOST")
    smtp_port: int = Field(default=587, ge=1, le=65535, alias="SMTP_PORT")
    smtp_username: Optional[str] = Field(default=None, alias="SMTP_USERNAME")
    smtp_password: Optional[SecretStr] = Field(default=None, alias="SMTP_PASSWORD")
    smtp_from_email: Optional[str] = Field(default=None, alias="SMTP_FROM_EMAIL")
    smtp_from_name: str = Field(default="AVENOR Security", alias="SMTP_FROM_NAME")
    smtp_use_tls: bool = Field(default=True, alias="SMTP_USE_TLS")

    # Email OTP policy settings
    otp_length: int = Field(default=6, ge=6, le=8, alias="OTP_LENGTH")
    otp_expire_minutes: int = Field(default=10, gt=0, le=60, alias="OTP_EXPIRE_MINUTES")
    otp_max_attempts: int = Field(default=5, ge=1, le=20, alias="OTP_MAX_ATTEMPTS")
    otp_max_failed_dispatches: int = Field(
        default=3,
        ge=1,
        le=20,
        alias="OTP_MAX_FAILED_DISPATCHES",
    )
    otp_failed_dispatch_cooldown_seconds: int = Field(
        default=60,
        ge=5,
        le=3600,
        alias="OTP_FAILED_DISPATCH_COOLDOWN_SECONDS",
    )
    otp_dispatch_lease_seconds: int = Field(
        default=30,
        ge=10,
        le=300,
        alias="OTP_DISPATCH_LEASE_SECONDS",
    )
    otp_resend_cooldown_seconds: int = Field(
        default=30,
        ge=10,
        le=300,
        alias="OTP_RESEND_COOLDOWN_SECONDS",
    )

    # Employee login brute-force & refresh session policy
    login_max_failed_attempts: int = Field(
        default=5,
        ge=1,
        le=20,
        alias="LOGIN_MAX_FAILED_ATTEMPTS",
    )
    login_lockout_seconds: int = Field(
        default=300,
        ge=30,
        le=3600,
        alias="LOGIN_LOCKOUT_SECONDS",
    )
    max_active_refresh_sessions: int = Field(
        default=10,
        ge=1,
        le=50,
        alias="MAX_ACTIVE_REFRESH_SESSIONS",
    )
    password_reset_token_expire_minutes: int = Field(
        default=10,
        gt=1,
        le=30,
        alias="PASSWORD_RESET_TOKEN_EXPIRE_MINUTES",
    )

    # Brevo transactional email API configuration (never hardcode credentials)
    brevo_api_key: Optional[SecretStr] = Field(default=None, alias="BREVO_API_KEY")
    brevo_sender_email: Optional[str] = Field(default=None, alias="BREVO_SENDER_EMAIL")
    brevo_sender_name: str = Field(default="AVENOR Security", alias="BREVO_SENDER_NAME")
    brevo_api_url: str = Field(
        default="https://api.brevo.com/v3/smtp/email",
        alias="BREVO_API_URL",
    )
    brevo_timeout_seconds: float = Field(
        default=10.0,
        gt=0.0,
        le=60.0,
        alias="BREVO_TIMEOUT_SECONDS",
    )

    # ML model artifact directories (relative to repository root; never exposed in API responses)
    ml_models_dir: Path = Field(
        default=PROJECT_ROOT / "ml" / "models",
        alias="ML_MODELS_DIR",
    )
    ml_loan_approval_models_dir: Path = Field(
        default=PROJECT_ROOT / "ml" / "models" / "loan_approval",
        alias="ML_LOAN_APPROVAL_MODELS_DIR",
    )
    ml_loan_approval_dataset_path: Path = Field(
        default=PROJECT_ROOT / "ml" / "datasets" / "raw" / "archit_loan.csv",
        alias="ML_LOAN_APPROVAL_DATASET_PATH",
    )

    # Document management & GridFS storage policy settings
    document_max_file_size_bytes: int = Field(
        default=10 * 1024 * 1024,
        ge=1024,
        le=10 * 1024 * 1024,
        alias="DOCUMENT_MAX_FILE_SIZE_BYTES",
    )
    document_allowed_extensions: tuple[str, ...] = (
        ".pdf",
        ".png",
        ".jpg",
        ".jpeg",
        ".webp",
    )
    document_allowed_mime_types: tuple[str, ...] = (
        "application/pdf",
        "image/png",
        "image/jpeg",
        "image/webp",
    )
    document_gridfs_bucket_name: str = Field(
        default="customer_documents",
        min_length=2,
        max_length=64,
        alias="DOCUMENT_GRIDFS_BUCKET_NAME",
    )
    ocr_enabled: bool = Field(default=True, alias="OCR_ENABLED")
    ocr_max_pdf_pages: int = Field(default=10, ge=1, le=50, alias="OCR_MAX_PDF_PAGES")
    ocr_pdf_render_dpi: int = Field(default=200, ge=100, le=300, alias="OCR_PDF_RENDER_DPI")

    @field_validator("mongodb_db_name")
    @classmethod
    def validate_db_name(cls, value: str) -> str:
        """Ensure MongoDB database name is non-empty."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("MONGODB_DB_NAME cannot be empty.")
        return cleaned

    @field_validator("jwt_algorithm")
    @classmethod
    def validate_jwt_algorithm(cls, value: str) -> str:
        """Restrict JWT algorithm to approved HMAC SHA-256/384/512 algorithms."""
        cleaned = value.strip().upper()
        if cleaned not in ALLOWED_JWT_ALGORITHMS:
            raise ValueError(
                f"Unsupported JWT algorithm '{value}'. Allowed: {sorted(ALLOWED_JWT_ALGORITHMS)}"
            )
        return cleaned

    @field_validator("mongodb_uri", "jwt_secret_key", "smtp_password", "brevo_api_key", mode="before")
    @classmethod
    def blank_secret_to_none(cls, value: Any) -> Any:
        """Treat empty string secrets as unset."""
        if isinstance(value, str) and not value.strip():
            return None
        return value

    def get_cors_origins(self) -> list[str]:
        """Return deduplicated CORS allowed origins preserving localhost:3000 defaults."""
        origins = list(DEFAULT_CORS_ORIGINS)
        for origin in self.cors_origins.split(","):
            cleaned = origin.strip()
            if cleaned and cleaned not in origins:
                origins.append(cleaned)
        return origins

    def get_mongodb_uri(self) -> Optional[str]:
        """Return the MongoDB URI secret value if configured."""
        return self.mongodb_uri.get_secret_value() if self.mongodb_uri else None

    def get_jwt_secret_key(self) -> Optional[str]:
        """Return the JWT signing secret if configured."""
        return self.jwt_secret_key.get_secret_value() if self.jwt_secret_key else None

    def get_brevo_api_key(self) -> Optional[str]:
        """Return the Brevo API key secret value if configured."""
        return self.brevo_api_key.get_secret_value() if self.brevo_api_key else None

    def is_brevo_configured(self) -> bool:
        """Return True when Brevo API key and verified sender email are configured."""
        return bool(self.get_brevo_api_key() and self.brevo_sender_email and self.brevo_sender_email.strip())

    def is_smtp_configured(self) -> bool:
        """Return True when minimum SMTP placeholder settings are populated."""
        return bool(self.smtp_host and self.smtp_from_email)

    def safe_summary(self) -> dict[str, Any]:
        """Return non-sensitive configuration metadata safe for logs or diagnostics."""
        return {
            "avenor_env": self.avenor_env,
            "app_name": self.app_name,
            "app_version": self.app_version,
            "mongodb_db_name": self.mongodb_db_name,
            "mongodb_configured": self.mongodb_uri is not None,
            "jwt_algorithm": self.jwt_algorithm,
            "jwt_access_token_expire_minutes": self.jwt_access_token_expire_minutes,
            "jwt_secret_configured": self.jwt_secret_key is not None,
            "smtp_host_configured": bool(self.smtp_host),
            "smtp_configured": self.is_smtp_configured(),
            "brevo_configured": self.is_brevo_configured(),
            "brevo_sender_configured": bool(self.brevo_sender_email and self.brevo_sender_email.strip()),
            "otp_expire_minutes": self.otp_expire_minutes,
            "otp_max_attempts": self.otp_max_attempts,
            "otp_max_failed_dispatches": self.otp_max_failed_dispatches,
        }


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
