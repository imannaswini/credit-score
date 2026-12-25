"""Security utilities: Argon2 hashing, JWT tokens, OTP hashing, and hardened bank isolation."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import re
import secrets
from typing import Any, Optional
import uuid

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
import jwt
from jwt import ExpiredSignatureError, InvalidTokenError

from app.core.config import Settings, get_settings

_password_hasher = PasswordHasher()

_BANK_ID_PATTERN = re.compile(r"^[a-z0-9][a-z0-9_-]{1,63}$")
_RESERVED_BANK_IDS = {"none", "null", "undefined", "nan", "all"}


class SecurityConfigurationError(RuntimeError):
    """Raised when required cryptographic settings (such as JWT_SECRET_KEY) are missing."""


class TokenError(Exception):
    """Base error for JWT creation or verification failures."""


class TokenExpiredError(TokenError):
    """Raised when a JWT has expired."""


class TokenInvalidError(TokenError):
    """Raised when a JWT signature, format, or claim check fails."""


class BankIsolationError(PermissionError):
    """Raised when an operation violates institutional bank-level tenant isolation."""


def normalize_bank_id(bank_id: Any) -> str:
    """Normalize and strictly validate a bank institution identifier."""
    if not isinstance(bank_id, str):
        raise ValueError("bank_id must be a non-empty string.")
    cleaned = bank_id.strip().lower()
    if not cleaned or cleaned in _RESERVED_BANK_IDS or not _BANK_ID_PATTERN.match(cleaned):
        raise ValueError(
            "bank_id must be a valid 2-64 character lowercase institutional identifier."
        )
    return cleaned


def _inspect_filter_for_bank_conflicts(node: Any, expected_bank_id: str) -> None:
    """Reject unsafe operators or nested conflicting bank_id filters."""
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "$where":
                raise BankIsolationError("Unsafe '$where' operator is forbidden in bank-scoped queries.")
            if key == "bank_id":
                if not isinstance(value, str):
                    raise BankIsolationError("Conflicting or non-string bank_id in scoped database query.")
                try:
                    normalized_value = normalize_bank_id(value)
                except ValueError as exc:
                    raise BankIsolationError("Malformed bank_id in scoped database query.") from exc
                if normalized_value != expected_bank_id:
                    raise BankIsolationError("Conflicting bank_id in scoped database query.")
            else:
                _inspect_filter_for_bank_conflicts(value, expected_bank_id)
    elif isinstance(node, (list, tuple)):
        for item in node:
            _inspect_filter_for_bank_conflicts(item, expected_bank_id)


def build_bank_scoped_query(
    bank_id: Any,
    extra_filter: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    """Build a MongoDB filter strictly scoped to a single validated bank_id."""
    normalized = normalize_bank_id(bank_id)
    if extra_filter is not None and not isinstance(extra_filter, dict):
        raise ValueError("extra_filter must be a dictionary when provided.")
    query: dict[str, Any] = dict(extra_filter or {})
    _inspect_filter_for_bank_conflicts(query, normalized)
    query["bank_id"] = normalized
    return query


def assert_bank_isolation(actor_bank_id: Any, target_bank_id: Any) -> None:
    """Ensure cross-bank data access is blocked and reject invalid bank IDs."""
    if normalize_bank_id(actor_bank_id) != normalize_bank_id(target_bank_id):
        raise BankIsolationError("Cross-bank resource access is forbidden.")


def hash_password(plain_password: str) -> str:
    """Hash a plain-text password using Argon2id."""
    if not isinstance(plain_password, str) or not plain_password:
        raise ValueError("Password must be a non-empty string.")
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plain-text password against a stored Argon2 hash."""
    if not plain_password or not password_hash:
        return False
    try:
        return _password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def needs_password_rehash(password_hash: str) -> bool:
    """Return True if a stored Argon2 hash uses outdated cost parameters."""
    if not password_hash:
        return True
    try:
        return _password_hasher.check_needs_rehash(password_hash)
    except InvalidHashError:
        return True


def generate_secure_otp(length: int = 6) -> str:
    """Generate a cryptographically secure numeric OTP string."""
    if length < 6 or length > 8:
        raise ValueError("OTP length must be between 6 and 8 digits.")
    upper_bound = 10**length
    return f"{secrets.randbelow(upper_bound):0{length}d}"


def hash_otp(otp_code: str) -> str:
    """Hash a one-time verification code with Argon2 so plain-text OTPs are never stored."""
    cleaned = otp_code.strip()
    if not cleaned:
        raise ValueError("OTP code must be a non-empty string.")
    return _password_hasher.hash(cleaned)


def verify_otp(otp_code: str, otp_hash: str) -> bool:
    """Verify a submitted OTP against its stored Argon2 hash."""
    if not otp_code or not otp_hash:
        return False
    return verify_password(otp_code.strip(), otp_hash)


def _resolve_jwt_key_and_settings(
    secret_key: Optional[str] = None,
    algorithm: Optional[str] = None,
    settings: Optional[Settings] = None,
) -> tuple[str, str, Settings]:
    resolved_settings = settings or get_settings()
    resolved_key = secret_key if secret_key is not None else resolved_settings.get_jwt_secret_key()
    if not resolved_key or not resolved_key.strip():
        raise SecurityConfigurationError(
            "JWT_SECRET_KEY is not configured. Provide JWT_SECRET_KEY in environment settings."
        )
    resolved_algorithm = (algorithm or resolved_settings.jwt_algorithm).strip().upper()
    return resolved_key, resolved_algorithm, resolved_settings


def create_access_token(
    subject: str,
    bank_id: str,
    extra_claims: Optional[dict[str, Any]] = None,
    expires_delta: Optional[timedelta] = None,
    secret_key: Optional[str] = None,
    algorithm: Optional[str] = None,
    settings: Optional[Settings] = None,
) -> str:
    """Create a signed JWT access token scoped to an employee subject and bank_id."""
    return _create_token(
        token_type="access",
        subject=subject,
        bank_id=bank_id,
        extra_claims=extra_claims,
        expires_delta=expires_delta,
        secret_key=secret_key,
        algorithm=algorithm,
        settings=settings,
    )


def create_refresh_token(
    subject: str,
    bank_id: str,
    extra_claims: Optional[dict[str, Any]] = None,
    expires_delta: Optional[timedelta] = None,
    jti: Optional[str] = None,
    secret_key: Optional[str] = None,
    algorithm: Optional[str] = None,
    settings: Optional[Settings] = None,
) -> str:
    """Create a signed JWT refresh token scoped to an employee subject and bank_id."""
    return _create_token(
        token_type="refresh",
        subject=subject,
        bank_id=bank_id,
        extra_claims=extra_claims,
        expires_delta=expires_delta,
        jti=jti,
        secret_key=secret_key,
        algorithm=algorithm,
        settings=settings,
    )


def create_password_reset_token(
    subject: str,
    bank_id: str,
    challenge_id: str,
    expires_delta: Optional[timedelta] = None,
    secret_key: Optional[str] = None,
    algorithm: Optional[str] = None,
    settings: Optional[Settings] = None,
) -> str:
    """Create a short-lived signed JWT token authorising password reset after OTP verification."""
    resolved_settings = settings or get_settings()
    ttl = (
        expires_delta
        if expires_delta is not None
        else timedelta(minutes=resolved_settings.password_reset_token_expire_minutes)
    )
    return _create_token(
        token_type="password_reset",
        subject=subject,
        bank_id=bank_id,
        extra_claims={"cid": challenge_id},
        expires_delta=ttl,
        secret_key=secret_key,
        algorithm=algorithm,
        settings=resolved_settings,
    )


def _create_token(
    token_type: str,
    subject: str,
    bank_id: str,
    extra_claims: Optional[dict[str, Any]] = None,
    expires_delta: Optional[timedelta] = None,
    jti: Optional[str] = None,
    secret_key: Optional[str] = None,
    algorithm: Optional[str] = None,
    settings: Optional[Settings] = None,
) -> str:
    if not isinstance(subject, str) or not subject.strip():
        raise ValueError("JWT subject must be a non-empty string.")
    normalized_bank = normalize_bank_id(bank_id)
    key, alg, resolved_settings = _resolve_jwt_key_and_settings(
        secret_key=secret_key,
        algorithm=algorithm,
        settings=settings,
    )

    now = datetime.now(timezone.utc)
    default_minutes = (
        resolved_settings.jwt_access_token_expire_minutes
        if token_type == "access"
        else resolved_settings.jwt_refresh_token_expire_minutes
    )
    ttl = expires_delta if expires_delta is not None else timedelta(minutes=default_minutes)
    exp = now + ttl

    resolved_jti = jti.strip() if isinstance(jti, str) and jti.strip() else uuid.uuid4().hex
    payload: dict[str, Any] = {
        "sub": subject.strip(),
        "bank_id": normalized_bank,
        "type": token_type,
        "iss": resolved_settings.jwt_issuer,
        "aud": resolved_settings.jwt_audience,
        "iat": int(now.timestamp()),
        "nbf": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "jti": resolved_jti,
    }
    if extra_claims:
        for claim_key, claim_value in extra_claims.items():
            if claim_key not in {"sub", "bank_id", "type", "iss", "aud", "iat", "nbf", "exp", "jti"}:
                payload[claim_key] = claim_value

    return jwt.encode(payload, key, algorithm=alg)


def verify_token(
    token: str,
    expected_type: str = "access",
    secret_key: Optional[str] = None,
    algorithm: Optional[str] = None,
    settings: Optional[Settings] = None,
) -> dict[str, Any]:
    """Decode and validate a JWT access or refresh token."""
    if not isinstance(token, str) or not token.strip():
        raise TokenInvalidError("Token must be a non-empty string.")

    key, alg, resolved_settings = _resolve_jwt_key_and_settings(
        secret_key=secret_key,
        algorithm=algorithm,
        settings=settings,
    )

    try:
        payload = jwt.decode(
            token,
            key,
            algorithms=[alg],
            issuer=resolved_settings.jwt_issuer,
            audience=resolved_settings.jwt_audience,
            options={"require": ["sub", "bank_id", "type", "iss", "aud", "exp", "iat", "jti"]},
        )
    except ExpiredSignatureError as exc:
        raise TokenExpiredError("Token has expired.") from exc
    except InvalidTokenError as exc:
        raise TokenInvalidError("Invalid authentication token.") from exc

    if payload.get("type") != expected_type:
        raise TokenInvalidError(f"Expected '{expected_type}' token type.")

    raw_sub = payload.get("sub")
    if not isinstance(raw_sub, str) or not raw_sub.strip():
        raise TokenInvalidError("Token is missing a valid subject claim.")

    raw_bank_id = payload.get("bank_id")
    if not isinstance(raw_bank_id, str):
        raise TokenInvalidError("Token bank_id isolation claim must be a string.")
    try:
        payload["bank_id"] = normalize_bank_id(raw_bank_id)
    except ValueError as exc:
        raise TokenInvalidError("Token contains an invalid bank_id isolation claim.") from exc

    return payload
