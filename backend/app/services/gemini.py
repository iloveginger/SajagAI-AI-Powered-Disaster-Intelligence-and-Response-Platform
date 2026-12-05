"""Gemini AI service for multilingual emergency report analysis and situation summaries."""

import json
import logging
import re
from typing import Any, Dict, List, Optional, Tuple

from google import genai
from google.genai import types
from pydantic import ValidationError

from app.config import get_settings
from app.schemas import GeminiIncidentAnalysisPayload

logger = logging.getLogger(__name__)

ANALYZE_REPORT_SYSTEM_PROMPT = """
You are Sajag AI's emergency triage extraction engine for Nepal.
Analyze a citizen's disaster report (which may be in Nepali Devanagari, Romanized Nepali, English, or mixed Nepali-English).

STRICT SAFETY & ACCURACY RULES:
1. Preserve the reporter's meaning faithfully. Translate non-English text into clear, literal English in `english_translation`. If already English, copy/clean lightly without altering facts.
2. Detect the language (`detected_language`: e.g., "Nepali", "Romanized Nepali", "English", "Nepali-English").
3. Classify `incident_type` strictly as one of: "flood", "landslide", "earthquake", "fire", "other".
4. NEVER invent casualty counts, trapped counts, injury counts, or coordinates. Only extract counts explicitly reported in the text; otherwise set them to null.
5. Set `road_blocked` to true if road/highway/bridge blockage is reported, false if explicitly clear, or null if unknown.
6. Extract requested/implied `assistance_required` items (e.g., "rescue", "medical", "fire_brigade", "road_clearance", "shelter", "water", "food").
7. Estimate preliminary `urgency` ("low", "medium", "high", "critical") and `confidence` (0.0 to 1.0).
8. Write a concise 1-2 sentence operational `summary` in English clearly stating what the reporter claimed.
9. Return ONLY valid JSON matching the schema.
""".strip()

SITUATION_SUMMARY_SYSTEM_PROMPT = """
You are Sajag AI's operational briefing assistant.
Summarize the current active emergency incidents strictly from the provided database records.
Never invent casualties, locations, or response actions. Keep the summary concise (3-5 sentences) for emergency responders.
""".strip()


def _strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if match:
        return match.group(1).strip()
    return cleaned


def is_gemini_configured() -> bool:
    settings = get_settings()
    key = (settings.gemini_api_key or "").strip()
    return bool(key and key != "your_gemini_api_key_here")


def get_gemini_client() -> genai.Client:
    settings = get_settings()
    return genai.Client(api_key=settings.gemini_api_key.strip())


def analyze_report(
    *,
    description: str,
    location_hint: Optional[str] = None,
    language_hint: Optional[str] = None,
    translated_hint: Optional[str] = None,
) -> Tuple[GeminiIncidentAnalysisPayload, str, Optional[str]]:
    """Analyze citizen emergency text via Gemini and return structured JSON + model + optional error."""
    settings = get_settings()
    model_name = settings.gemini_model

    if not is_gemini_configured():
        error_msg = "GEMINI_API_KEY is not configured; preserved original report without AI extraction."
        return (
            GeminiIncidentAnalysisPayload(
                detected_language=language_hint or "unknown",
                english_translation=translated_hint or "",
                incident_type="other",
                urgency="medium",
                confidence=0.0,
                summary="AI analysis unavailable (Gemini API key not configured). Review original citizen report.",
                missing_information=["Automated AI extraction did not run — manual review required"],
            ),
            model_name,
            error_msg,
        )

    prompt_parts = [
        f"Reporter language hint: {language_hint or 'auto-detect'}",
        f"Detected/manual location context: {location_hint or 'Not yet resolved'}",
        f"Citizen report text:\n{description}",
    ]
    if translated_hint and translated_hint.strip() != description.strip():
        prompt_parts.append(f"Voice-derived English draft:\n{translated_hint}")

    try:
        client = get_gemini_client()
        response = client.models.generate_content(
            model=model_name,
            contents=["\n\n".join(prompt_parts)],
            config=types.GenerateContentConfig(
                system_instruction=ANALYZE_REPORT_SYSTEM_PROMPT,
                response_mime_type="application/json",
                response_schema=GeminiIncidentAnalysisPayload,
                temperature=0.1,
            ),
        )
        raw_text = response.text or ""
        parsed = json.loads(_strip_json_fences(raw_text))
        payload = GeminiIncidentAnalysisPayload.model_validate(parsed)
        return payload, model_name, None
    except (json.JSONDecodeError, ValidationError) as exc:
        logger.warning("Gemini returned invalid structured JSON: %s", exc)
        error_msg = f"Gemini returned invalid structured output: {exc}"
    except Exception as exc:  # noqa: BLE001
        logger.exception("Gemini analyze_report failed: %s", exc)
        error_msg = f"Gemini API error: {exc}"

    return (
        GeminiIncidentAnalysisPayload(
            detected_language=language_hint or "unknown",
            english_translation=translated_hint or "",
            incident_type="other",
            urgency="high",
            confidence=0.0,
            summary="AI analysis failed; original citizen report preserved for immediate responder review.",
            missing_information=["Automated AI extraction failed — responder review required"],
        ),
        model_name,
        error_msg,
    )


def generate_situation_summary(incident_records: List[Dict[str, Any]]) -> Tuple[str, str, Optional[str]]:
    """Generate a concise operational summary strictly from stored incidents."""
    settings = get_settings()
    model_name = settings.gemini_model

    if not incident_records:
        return "No active incidents are currently recorded in the system.", model_name, None

    if not is_gemini_configured():
        return (
            f"{len(incident_records)} incident(s) stored. Configure GEMINI_API_KEY to enable AI operational briefings.",
            model_name,
            "GEMINI_API_KEY is not configured.",
        )

    try:
        client = get_gemini_client()
        response = client.models.generate_content(
            model=model_name,
            contents=[
                "Summarize these stored incident records concisely for responders:\n"
                + json.dumps(incident_records[:25], ensure_ascii=False, default=str)
            ],
            config=types.GenerateContentConfig(
                system_instruction=SITUATION_SUMMARY_SYSTEM_PROMPT,
                temperature=0.2,
            ),
        )
        return (response.text or "").strip() or "Summary unavailable.", model_name, None
    except Exception as exc:  # noqa: BLE001
        logger.exception("Gemini situation summary failed: %s", exc)
        return (
            f"{len(incident_records)} incident(s) currently tracked. AI briefing unavailable ({exc}).",
            model_name,
            str(exc),
        )
