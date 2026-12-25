"""Tests for Argon2 hashing, JWT tokens, expiry handling, and hardened bank isolation."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import secrets

import jwt
import pytest

from app.core.config import Settings
from app.core.security import (
    BankIsolationError,
    SecurityConfigurationError,
    TokenExpiredError,
    TokenInvalidError,
    assert_bank_isolation,
    build_bank_scoped_query,
    create_access_token,
    create_refresh_token,
    hash_otp,
    hash_password,
    needs_password_rehash,
    normalize_bank_id,
    verify_otp,
    verify_password,
    verify_token,
)


def _make_jwt_settings(secret: str) -> Settings:
    return Settings(_env_file=None, JWT_SECRET_KEY=secret, JWT_ACCESS_TOKEN_EXPIRE_MINUTES=15)


def test_argon2_password_hashing_and_verification() -> None:
    """Passwords should hash with Argon2id and verify cleanly without false positives."""
    plain = "AvenorBank@2026"
    hashed = hash_password(plain)

    assert hashed.startswith("$argon2")
    assert hashed != plain
    assert verify_password(plain, hashed) is True
    assert verify_password("WrongPassword@2026", hashed) is False
    assert verify_password(plain, "not-a-valid-hash") is False
    assert verify_password("", hashed) is False
    assert needs_password_rehash(hashed) is False

    with pytest.raises(ValueError):
        hash_password("")


def test_otp_hashing_never_stores_plain_otp() -> None:
    """OTPs should be Argon2-hashed and verified without keeping plain text."""
    otp = "482913"
    otp_hash = hash_otp(otp)

    assert otp_hash != otp
    assert otp not in otp_hash
    assert verify_otp("482913", otp_hash) is True
    assert verify_otp(" 482913 ", otp_hash) is True
    assert verify_otp("123456", otp_hash) is False


def test_jwt_creation_verification_and_type_separation() -> None:
    """Access tokens cannot validate as refresh tokens and vice versa."""
    test_secret = secrets.token_urlsafe(32)
    settings = _make_jwt_settings(test_secret)

    access = create_access_token(
        subject="MCB-4821",
        bank_id="Meridian",
        extra_claims={"designation": "Senior Underwriter"},
        settings=settings,
    )
    payload = verify_token(access, expected_type="access", settings=settings)

    assert payload["sub"] == "MCB-4821"
    assert payload["bank_id"] == "meridian"
    assert payload["type"] == "access"
    assert payload["designation"] == "Senior Underwriter"
    assert payload["iss"] == settings.jwt_issuer
    assert payload["aud"] == settings.jwt_audience

    # Access token must not validate as a refresh token
    with pytest.raises(TokenInvalidError):
        verify_token(access, expected_type="refresh", settings=settings)

    # Refresh token must not validate as an access token
    refresh = create_refresh_token(subject="MCB-4821", bank_id="meridian", settings=settings)
    with pytest.raises(TokenInvalidError):
        verify_token(refresh, expected_type="access", settings=settings)

    refresh_payload = verify_token(refresh, expected_type="refresh", settings=settings)
    assert refresh_payload["type"] == "refresh"
    assert refresh_payload["bank_id"] == "meridian"


def test_jwt_expiry_and_tampering_handling() -> None:
    """Expired, tampered, or wrongly signed tokens must raise typed TokenError subclasses."""
    secret_a = secrets.token_urlsafe(32)
    secret_b = secrets.token_urlsafe(32)
    settings_a = _make_jwt_settings(secret_a)
    settings_b = _make_jwt_settings(secret_b)

    expired_token = create_access_token(
        subject="MCB-4821",
        bank_id="meridian",
        expires_delta=timedelta(seconds=-5),
        settings=settings_a,
    )
    with pytest.raises(TokenExpiredError):
        verify_token(expired_token, expected_type="access", settings=settings_a)

    valid_token = create_access_token(subject="MCB-4821", bank_id="meridian", settings=settings_a)
    with pytest.raises(TokenInvalidError):
        verify_token(valid_token, expected_type="access", settings=settings_b)

    with pytest.raises(TokenInvalidError):
        verify_token(valid_token + "tamper", expected_type="access", settings=settings_a)


def test_jwt_rejects_invalid_or_non_string_bank_claims() -> None:
    """JWT verification must reject tokens with null, non-string, or malformed bank_id."""
    secret = secrets.token_urlsafe(32)
    settings = _make_jwt_settings(secret)
    now = datetime.now(timezone.utc)

    for bad_bank_id in [None, 12345, "", "null", "bank$invalid", {"nested": "meridian"}]:
        crafted = jwt.encode(
            {
                "sub": "MCB-4821",
                "bank_id": bad_bank_id,
                "type": "access",
                "iss": settings.jwt_issuer,
                "aud": settings.jwt_audience,
                "iat": int(now.timestamp()),
                "exp": int((now + timedelta(minutes=10)).timestamp()),
                "jti": "jti-123",
            },
            secret,
            algorithm="HS256",
        )
        with pytest.raises(TokenInvalidError):
            verify_token(crafted, expected_type="access", settings=settings)


def test_jwt_requires_configured_secret() -> None:
    """Missing JWT_SECRET_KEY must fail closed without falling back to hardcoded keys."""
    unconfigured_settings = Settings(_env_file=None, JWT_SECRET_KEY=None)
    with pytest.raises(SecurityConfigurationError):
        create_access_token(subject="MCB-4821", bank_id="meridian", settings=unconfigured_settings)


def test_bank_isolation_rejects_malformed_null_and_conflicting_inputs() -> None:
    """Bank ID validation and scoped queries must block missing, malformed, and cross-bank inputs."""
    assert normalize_bank_id(" Meridian ") == "meridian"
    assert build_bank_scoped_query("Meridian", {"employee_id": "MCB-4821"}) == {
        "employee_id": "MCB-4821",
        "bank_id": "meridian",
    }
    assert build_bank_scoped_query("meridian", {"bank_id": "MERIDIAN", "employee_id": "MCB-4821"}) == {
        "bank_id": "meridian",
        "employee_id": "MCB-4821",
    }

    for bad_bank in [None, 123, ["meridian"], {}, "", "   ", "a", "none", "null", "undefined", "bank$1", "bank id"]:
        with pytest.raises(ValueError):
            normalize_bank_id(bad_bank)
        with pytest.raises(ValueError):
            build_bank_scoped_query(bad_bank, {"employee_id": "MCB-4821"})
        with pytest.raises(ValueError):
            assert_bank_isolation(bad_bank, "meridian")

    # Conflicting or operator-injected bank filters
    for bad_filter in [
        {"bank_id": "pinnacle"},
        {"bank_id": {"$ne": "meridian"}},
        {"bank_id": None},
        {"bank_id": "null"},
        {"$or": [{"bank_id": "pinnacle"}, {"employee_id": "MCB-4821"}]},
        {"$where": "this.bank_id != 'meridian'"},
    ]:
        with pytest.raises(BankIsolationError):
            build_bank_scoped_query("meridian", bad_filter)

    assert_bank_isolation("meridian", "MERIDIAN")
    with pytest.raises(BankIsolationError):
        assert_bank_isolation("meridian", "pinnacle")
