"""Modular transactional email service with Brevo v3 REST API integration."""

from __future__ import annotations

from html import escape
import logging
import secrets
from typing import Optional, Protocol

import httpx
from pydantic import BaseModel

from app.core.config import Settings, get_settings

logger = logging.getLogger("avenor.services.email")


class EmailConfigurationError(RuntimeError):
    """Raised when required email provider credentials or sender settings are missing."""


class EmailDeliveryError(RuntimeError):
    """Raised when the email provider fails or rejects message delivery."""


class EmailDeliveryResult(BaseModel):
    """Structured outcome returned by a transactional email provider."""

    provider: str
    message_id: str
    accepted: bool = True


class TransactionalEmailProvider(Protocol):
    """Protocol enabling modular replacement or mocking of transactional email providers."""

    provider_name: str

    def ensure_configured(self) -> None:
        """Raise EmailConfigurationError if required provider credentials are missing."""

    async def send_otp_email(
        self,
        *,
        recipient_email: str,
        recipient_name: str,
        otp_code: str,
        expires_minutes: int,
    ) -> EmailDeliveryResult:
        """Send an email verification OTP and return provider delivery confirmation."""


class BrevoEmailService:
    """Sends transactional verification emails through Brevo's /v3/smtp/email REST API."""

    provider_name = "brevo"

    def __init__(
        self,
        settings: Optional[Settings] = None,
        http_client: Optional[httpx.AsyncClient] = None,
    ) -> None:
        self._settings = settings or get_settings()
        self._http_client = http_client

    def ensure_configured(self) -> None:
        """Verify required Brevo credentials and sender details are configured."""
        api_key = self._settings.get_brevo_api_key()
        sender_email = (self._settings.brevo_sender_email or "").strip()
        if not api_key or not sender_email:
            raise EmailConfigurationError(
                "Brevo email delivery is not configured. Provide BREVO_API_KEY and BREVO_SENDER_EMAIL."
            )

    async def send_otp_email(
        self,
        *,
        recipient_email: str,
        recipient_name: str,
        otp_code: str,
        expires_minutes: int,
    ) -> EmailDeliveryResult:
        """Deliver a corporate email verification OTP via Brevo without logging secrets."""
        return await self._deliver_otp_email(
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            otp_code=otp_code,
            expires_minutes=expires_minutes,
            subject="AVENOR Corporate Email Verification Code",
            intro_line="Your AVENOR corporate email verification code is:",
            footer_line="If you did not initiate employee onboarding, contact your institution's security team.",
        )

    async def send_password_reset_otp_email(
        self,
        *,
        recipient_email: str,
        recipient_name: str,
        otp_code: str,
        expires_minutes: int,
    ) -> EmailDeliveryResult:
        """Deliver a corporate password recovery OTP with a unique non-secret Ref ID."""
        reference_code = secrets.token_hex(3).upper()
        return await self._deliver_otp_email(
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            otp_code=otp_code,
            expires_minutes=expires_minutes,
            subject=f"AVENOR Password Recovery — Ref {reference_code}",
            intro_line="Your AVENOR employee password recovery code is:",
            footer_line=(
                "If you did not request a password reset, secure your account and alert your bank security team."
            ),
            reference_code=reference_code,
        )

    async def _deliver_otp_email(
        self,
        *,
        recipient_email: str,
        recipient_name: str,
        otp_code: str,
        expires_minutes: int,
        subject: str,
        intro_line: str,
        footer_line: str,
        reference_code: Optional[str] = None,
    ) -> EmailDeliveryResult:
        """Send an OTP email via Brevo v3 REST API without logging the OTP or API key."""
        self.ensure_configured()
        api_key = self._settings.get_brevo_api_key() or ""
        sender_email = (self._settings.brevo_sender_email or "").strip()
        sender_name = (self._settings.brevo_sender_name or "AVENOR Security").strip()

        safe_name = escape(recipient_name.strip() or "Bank Officer")
        safe_otp = escape(otp_code)
        safe_intro = escape(intro_line)
        safe_footer = escape(footer_line)
        safe_ref = escape(reference_code) if reference_code else None
        html_ref_block = (
            f"<p>Reference ID: <strong>{safe_ref}</strong> "
            "(if multiple recovery emails arrive, only the latest code is valid).</p>"
            if safe_ref
            else ""
        )
        text_ref_line = (
            f"Reference ID: {reference_code} (always use the latest email; previous codes are invalidated)\n"
            if reference_code
            else ""
        )

        payload = {
            "sender": {
                "name": sender_name,
                "email": sender_email,
            },
            "to": [
                {
                    "email": recipient_email,
                    "name": recipient_name.strip() or recipient_email,
                }
            ],
            "subject": subject,
            "htmlContent": (
                "<html><body>"
                "<p>Hello " + safe_name + ",</p>"
                f"<p>{safe_intro}</p>"
                f"<p style=\"font-size:22px;font-weight:700;letter-spacing:3px;\">{safe_otp}</p>"
                f"{html_ref_block}"
                f"<p>This single-use code expires in {expires_minutes} minutes.</p>"
                f"<p>{safe_footer}</p>"
                "</body></html>"
            ),
            "textContent": (
                f"Hello {recipient_name.strip() or 'Bank Officer'},\n\n"
                f"{intro_line} {otp_code}\n"
                f"{text_ref_line}"
                f"This single-use code expires in {expires_minutes} minutes.\n"
                f"{footer_line}\n"
            ),
        }

        headers = {
            "accept": "application/json",
            "content-type": "application/json",
            "api-key": api_key,
        }

        try:
            if self._http_client is not None:
                response = await self._http_client.post(
                    self._settings.brevo_api_url,
                    json=payload,
                    headers=headers,
                )
            else:
                async with httpx.AsyncClient(timeout=self._settings.brevo_timeout_seconds) as client:
                    response = await client.post(
                        self._settings.brevo_api_url,
                        json=payload,
                        headers=headers,
                    )
        except httpx.HTTPError as exc:
            logger.warning("Brevo API transport failure (%s).", type(exc).__name__)
            raise EmailDeliveryError(
                f"Email delivery request failed ({type(exc).__name__})."
            ) from exc

        if response.status_code not in {200, 201, 202}:
            logger.warning("Brevo API rejected email request with HTTP %s.", response.status_code)
            raise EmailDeliveryError(
                f"Brevo email delivery failed with status {response.status_code}."
            )

        try:
            body = response.json()
        except ValueError as exc:
            logger.warning("Brevo API returned non-JSON success payload.")
            raise EmailDeliveryError("Brevo API returned an invalid response payload.") from exc

        message_id = str(body.get("messageId") or "").strip()
        if not message_id:
            logger.warning("Brevo API response omitted messageId.")
            raise EmailDeliveryError("Brevo email delivery did not confirm a messageId.")

        logger.info("Brevo accepted OTP email delivery (message_id=%s).", message_id)
        return EmailDeliveryResult(
            provider=self.provider_name,
            message_id=message_id,
            accepted=True,
        )
