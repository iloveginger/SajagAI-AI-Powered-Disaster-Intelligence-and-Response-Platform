"""Individual, single-responsibility tools invoked by the DisasterResponseAgent."""

from app.services.audio import transcribe_audio_with_gemini as transcribe_audio
from app.services.authority_matching import find_nearest_authorities
from app.services.email import send_email
from app.services.gemini import analyze_report, generate_situation_summary
from app.services.geolocation import validate_location
from app.services.notification import notify_authorities, record_notification
from app.services.sms import send_sms

__all__ = [
    "analyze_report",
    "transcribe_audio",
    "validate_location",
    "find_nearest_authorities",
    "send_sms",
    "send_email",
    "record_notification",
    "notify_authorities",
    "generate_situation_summary",
]
