"""Configurable SMS provider interface with safe Demo and Twilio adapters."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
import logging
from typing import Optional
import uuid

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)

# Real Nepalese emergency shortcodes that must NEVER receive automated test/demo SMS
BLOCKED_EMERGENCY_NUMBERS = {"100", "101", "102", "103", "1114", "1149", "+977100", "+9771114"}


@dataclass
class SMSResult:
    success: bool
    delivery_status: str  # simulated_sent | sent | failed
    is_simulated: bool
    provider_message_id: Optional[str] = None
    error_message: Optional[str] = None


class SMSProvider(ABC):
    @abstractmethod
    def send(self, recipient: str, message: str) -> SMSResult:
        """Send an SMS message and return explicit delivery status."""


class SimulatedDemoSMSProvider(SMSProvider):
    """Demo adapter that simulates SMS dispatch without claiming real carrier delivery."""

    def send(self, recipient: str, message: str) -> SMSResult:
        fake_id = f"SIM-SMS-{uuid.uuid4().hex[:10].upper()}"
        logger.info("[SIMULATED SMS] To=%s MsgLen=%d Id=%s", recipient, len(message), fake_id)
        return SMSResult(
            success=True,
            delivery_status="simulated_sent",
            is_simulated=True,
            provider_message_id=fake_id,
        )


class DisabledSMSProvider(SMSProvider):
    """Safe default when real SMS is requested without valid credentials."""

    def __init__(self, reason: str):
        self.reason = reason

    def send(self, recipient: str, message: str) -> SMSResult:
        return SMSResult(
            success=False,
            delivery_status="failed",
            is_simulated=False,
            error_message=self.reason,
        )


class TwilioSMSProvider(SMSProvider):
    """Twilio REST API adapter using HTTP Basic auth."""

    def __init__(self, account_sid: str, auth_token: str, sender_id: str):
        self.account_sid = account_sid
        self.auth_token = auth_token
        self.sender_id = sender_id

    def send(self, recipient: str, message: str) -> SMSResult:
        normalized = recipient.strip().replace(" ", "")
        if normalized in BLOCKED_EMERGENCY_NUMBERS:
            return SMSResult(
                success=False,
                delivery_status="failed",
                is_simulated=False,
                error_message="Refused to send automated SMS to protected emergency shortcode.",
            )
        url = f"https://api.twilio.com/2010-04-01/Accounts/{self.account_sid}/Messages.json"
        try:
            with httpx.Client(timeout=8.0) as client:
                resp = client.post(
                    url,
                    data={"To": normalized, "From": self.sender_id, "Body": message},
                    auth=(self.account_sid, self.auth_token),
                )
            if 200 <= resp.status_code < 300:
                sid = resp.json().get("sid")
                return SMSResult(
                    success=True,
                    delivery_status="sent",
                    is_simulated=False,
                    provider_message_id=sid,
                )
            return SMSResult(
                success=False,
                delivery_status="failed",
                is_simulated=False,
                error_message=f"Twilio API error ({resp.status_code}): {resp.text[:200]}",
            )
        except Exception as exc:  # noqa: BLE001
            return SMSResult(
                success=False,
                delivery_status="failed",
                is_simulated=False,
                error_message=f"Twilio transport failure: {exc}",
            )


def get_sms_provider() -> SMSProvider:
    settings = get_settings()
    provider = (settings.sms_provider or "demo").strip().lower()

    if provider == "demo":
        return SimulatedDemoSMSProvider()

    if provider == "twilio":
        if not settings.sms_api_key or not settings.sms_api_secret or not settings.sms_sender_id:
            return DisabledSMSProvider(
                "Twilio SMS provider selected, but SMS_API_KEY / SMS_API_SECRET / SMS_SENDER_ID are missing."
            )
        if settings.demo_mode and not settings.demo_test_phone:
            return DisabledSMSProvider(
                "DEMO_MODE=true requires DEMO_TEST_PHONE when SMS_PROVIDER=twilio so demo alerts never reach live numbers."
            )
        return TwilioSMSProvider(
            account_sid=settings.sms_api_key.strip(),
            auth_token=settings.sms_api_secret.strip(),
            sender_id=settings.sms_sender_id.strip(),
        )

    return DisabledSMSProvider(f"SMS provider '{provider}' is disabled or not configured.")


def send_sms(recipient: str, message: str) -> SMSResult:
    settings = get_settings()
    target = recipient
    # In DEMO_MODE with a real SMS provider, redirect only to explicit DEMO_TEST_PHONE
    if settings.demo_mode and settings.sms_provider.lower() == "twilio" and settings.demo_test_phone:
        target = settings.demo_test_phone.strip()
    provider = get_sms_provider()
    return provider.send(target, message)
