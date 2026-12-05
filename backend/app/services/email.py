"""Optional email notification service using SMTP or Demo simulation."""

from dataclasses import dataclass
from email.message import EmailMessage
import logging
import smtplib
from typing import Optional
import uuid

from app.config import get_settings

logger = logging.getLogger(__name__)


@dataclass
class EmailResult:
    success: bool
    delivery_status: str  # simulated_sent | sent | failed
    is_simulated: bool
    provider_message_id: Optional[str] = None
    error_message: Optional[str] = None


def send_email(recipient: str, subject: str, body: str) -> EmailResult:
    settings = get_settings()

    if not settings.smtp_host:
        if settings.demo_mode:
            fake_id = f"SIM-EMAIL-{uuid.uuid4().hex[:10].upper()}"
            logger.info("[SIMULATED EMAIL] To=%s Subject=%s Id=%s", recipient, subject, fake_id)
            return EmailResult(
                success=True,
                delivery_status="simulated_sent",
                is_simulated=True,
                provider_message_id=fake_id,
            )
        return EmailResult(
            success=False,
            delivery_status="failed",
            is_simulated=False,
            error_message="SMTP_HOST is not configured for email notifications.",
        )

    msg = EmailMessage()
    msg["From"] = settings.smtp_from
    msg["To"] = recipient
    msg["Subject"] = subject
    msg.set_content(body)

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=8) as server:
            server.starttls()
            if settings.smtp_user and settings.smtp_password:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(msg)
        return EmailResult(
            success=True,
            delivery_status="sent",
            is_simulated=False,
            provider_message_id=f"SMTP-{uuid.uuid4().hex[:10].upper()}",
        )
    except Exception as exc:  # noqa: BLE001
        return EmailResult(
            success=False,
            delivery_status="failed",
            is_simulated=False,
            error_message=f"Email delivery error: {exc}",
        )
