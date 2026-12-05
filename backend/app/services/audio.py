"""Speech-to-text and translation service using Gemini audio input."""

import json
import logging
import re
from typing import Optional

from fastapi import HTTPException, status
from google.genai import types
from pydantic import BaseModel, Field

from app.config import get_settings
from app.schemas import AudioTranscriptionResponse
from app.services.gemini import get_gemini_client, is_gemini_configured

logger = logging.getLogger(__name__)

# Gemini models known NOT to support audio input (e.g., text-only / embedding / legacy vision models)
NON_AUDIO_MODEL_KEYWORDS = (
    "embedding",
    "imagen",
    "veo",
    "aqa",
    "bison",
    "gecko",
    "gemini-1.0",
    "gemini-pro-vision",
)

AUDIO_TRANSCRIPTION_PROMPT = """
You are a faithful multilingual emergency speech transcriber and translator for Nepal (Nepali, English, or mixed Nepali-English).

INSTRUCTIONS:
1. Transcribe the spoken audio FAITHFULLY in the original language (`original_transcript`).
   - If spoken in Nepali, transcribe in clear Nepali (Devanagari script or the exact spoken Nepali words).
   - If spoken in English, transcribe in English.
   - If mixed Nepali-English, preserve both accurately.
2. Provide an accurate `english_translation` for emergency responders. If the original speech is already English, repeat it faithfully.
3. Identify `detected_language` (e.g., "Nepali", "English", "Nepali-English", or "Unclear").
4. NEVER guess, invent, or silently alter names, locations, village/tole names, casualty numbers, or trapped person counts.
5. If the audio is noisy, cut off, silent, or hard to understand, set `unclear_audio` to true, keep `transcription_confidence` below 0.6, and note what is unclear rather than fabricating words.
6. Always set `requires_human_review` to true.
7. Return ONLY valid JSON matching the schema.
""".strip()


class _GeminiAudioPayload(BaseModel):
    detected_language: str = "unknown"
    original_transcript: str = ""
    english_translation: str = ""
    transcription_confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    unclear_audio: bool = False
    requires_human_review: bool = True
    warning: Optional[str] = None


def check_model_audio_support(model_name: str) -> tuple[bool, Optional[str]]:
    """Verify whether the configured Gemini model supports audio input."""
    lower = (model_name or "").strip().lower()
    if not lower:
        return False, "No Gemini model name configured."

    if any(kw in lower for kw in NON_AUDIO_MODEL_KEYWORDS):
        return (
            False,
            f"Configured model '{model_name}' does not support audio input. "
            "Use a multimodal Gemini Flash model such as gemini-2.5-flash, or submit a typed report.",
        )

    # Check live model metadata if available; do not fail if metadata omits capabilities.
    try:
        client = get_gemini_client()
        model_info = client.models.get(model=model_name)
        supported_actions = getattr(model_info, "supported_actions", None) or []
        if supported_actions and "generateContent" not in supported_actions:
            return (
                False,
                f"Configured model '{model_name}' does not support generateContent for audio input.",
            )
    except Exception as exc:  # noqa: BLE001
        logger.debug("Model metadata check skipped for %s: %s", model_name, exc)

    return True, None


def _strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if match:
        return match.group(1).strip()
    return cleaned


def transcribe_audio_with_gemini(
    audio_bytes: bytes,
    mime_type: str,
    audio_url: Optional[str] = None,
) -> AudioTranscriptionResponse:
    """Transcribe and translate emergency audio using Gemini multimodal audio input."""
    settings = get_settings()
    model_name = settings.gemini_model

    if not is_gemini_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Voice transcription requires GEMINI_API_KEY on the backend, which is not configured. "
                "Please type your emergency description instead."
            ),
        )

    supported, reason = check_model_audio_support(model_name)
    if not supported:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=reason or "Configured Gemini model does not support audio input. Please type your report.",
        )

    try:
        client = get_gemini_client()
        response = client.models.generate_content(
            model=model_name,
            contents=[
                "Transcribe this emergency voice message faithfully in its original language and translate it into English.",
                types.Part.from_bytes(data=audio_bytes, mime_type=mime_type),
            ],
            config=types.GenerateContentConfig(
                system_instruction=AUDIO_TRANSCRIPTION_PROMPT,
                response_mime_type="application/json",
                response_schema=_GeminiAudioPayload,
                temperature=0.0,
            ),
        )
        raw_text = response.text or ""
        parsed = json.loads(_strip_json_fences(raw_text))
        payload = _GeminiAudioPayload.model_validate(parsed)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        error_str = str(exc)
        logger.exception("Gemini audio transcription failed: %s", exc)
        if "audio" in error_str.lower() or "mime" in error_str.lower() or "unsupported" in error_str.lower():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"The configured Gemini model ({model_name}) rejected the audio input: {error_str}. "
                    "Please type your emergency report instead."
                ),
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=(
                f"Voice transcription failed ({error_str}). "
                "Please re-record clearly or type your emergency description."
            ),
        ) from exc

    unclear = payload.unclear_audio or payload.transcription_confidence < 0.65 or not payload.original_transcript.strip()
    warning = payload.warning
    if unclear and not warning:
        warning = (
            "Audio may be unclear or low confidence. Please carefully review and edit the transcript, "
            "or type your report directly before submitting."
        )

    return AudioTranscriptionResponse(
        detected_language=payload.detected_language or "unknown",
        original_transcript=payload.original_transcript.strip(),
        english_translation=payload.english_translation.strip(),
        transcription_confidence=payload.transcription_confidence,
        requires_human_review=True,
        audio_url=audio_url,
        model_used=model_name,
        unclear_audio=unclear,
        warning=warning,
    )
