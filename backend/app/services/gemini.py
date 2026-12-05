"""Gemini AI service for multimodal incident analysis and situation reports."""

import json
import logging
import re
from typing import Any, Dict, List, Optional, Tuple

from google import genai
from google.genai import types
from pydantic import ValidationError

from app.config import get_settings
from app.schemas import (
    DashboardStatsOut,
    GeminiIncidentAnalysisPayload,
    SituationReportAIContent,
)

logger = logging.getLogger(__name__)

INCIDENT_ANALYSIS_SYSTEM_PROMPT = """
You are Sajag AI's emergency triage assistant supporting human disaster responders in Nepal.
Your job is to analyze citizen-submitted disaster reports (in English, Nepali Devanagari, Romanized Nepali, or mixed Nepali-English) and an optional photograph.

STRICT SAFETY AND ACCURACY RULES:
1. NEVER invent casualty counts, trapped counts, or affected counts. If not explicitly reported in text, set people_affected or people_trapped to null.
2. NEVER invent geographical coordinates or locations.
3. NEVER assume a photograph proves a disaster occurred or proves people are trapped.
4. Clearly distinguish explicitly reported facts from visual observations in the image:
   - put facts explicitly stated in text in `reported_facts`.
   - put cautious observations from the image (or note "No image provided") in `visual_observations`.
5. Treat `suggested_severity` (low | medium | high | critical) as a PRELIMINARY recommendation only.
6. Always set `requires_human_review` to true.
7. Classify `incident_type` strictly as one of: "flood", "landslide", "other", "uncertain".
8. Identify concrete `missing_information` responders should verify (e.g., exact household count, road name, injuries, access route).
9. Write `summary` in clear, concise English suitable for an emergency responder dashboard, preserving all reported numbers and road/assistance details without exaggeration.
10. Return ONLY valid JSON matching the requested schema.
""".strip()

SITUATION_REPORT_SYSTEM_PROMPT = """
You are Sajag AI's Emergency Operations Center briefing assistant for Nepal flood and landslide response.
You will receive ACTUAL aggregated statistics and incident summaries directly from the PostgreSQL/SQL database.

RULES:
1. Base every claim strictly on the provided database records. NEVER invent incidents, numbers, or locations.
2. Clearly prioritize unverified or high/critical-suggested incidents that need human operator review.
3. Summarize resource shortages and assistance requests actually mentioned in the records.
4. Suggest actionable next steps for human operators without claiming automated dispatch.
5. Keep language concise, operational, and objective.
6. Return ONLY valid JSON matching the requested schema.
""".strip()


def _strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    fence_match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if fence_match:
        return fence_match.group(1).strip()
    return cleaned


def is_gemini_configured() -> bool:
    settings = get_settings()
    key = (settings.gemini_api_key or "").strip()
    return bool(key and key != "your_gemini_api_key_here")


def get_gemini_client() -> genai.Client:
    settings = get_settings()
    return genai.Client(api_key=settings.gemini_api_key.strip())


def analyze_incident_with_gemini(
    description: str,
    reported_type: str,
    address: Optional[str] = None,
    language_hint: Optional[str] = None,
    translated_description: Optional[str] = None,
    image_bytes: Optional[bytes] = None,
    image_mime_type: Optional[str] = None,
) -> Tuple[GeminiIncidentAnalysisPayload, str, Optional[str]]:
    """Analyze citizen report text and optional image using Google Gemini.

    Returns (validated_payload, model_name, error_message_if_failed).
    On failure or missing API key, returns a safe conservative fallback flagging
    requires_human_review=True and records the explicit error without faking AI intelligence.
    """
    settings = get_settings()
    model_name = settings.gemini_model

    if not is_gemini_configured():
        error_msg = (
            "GEMINI_API_KEY is not configured. AI analysis was skipped; "
            "human operator review is required."
        )
        fallback = GeminiIncidentAnalysisPayload(
            incident_type=reported_type if reported_type in {"flood", "landslide", "other"} else "uncertain",
            suggested_severity="medium",
            summary="AI analysis unavailable (Gemini API key not configured). Please review the citizen report directly.",
            people_affected=None,
            people_trapped=None,
            road_blocked=None,
            assistance_required=[],
            visual_observations=[],
            reported_facts=[],
            missing_information=["Gemini AI analysis not yet run — manual triage required"],
            confidence=0.0,
            requires_human_review=True,
        )
        return fallback, model_name, error_msg

    context_lines = [
        f"Citizen-selected incident type: {reported_type}",
        f"Reported address/location text: {address or 'Not provided'}",
        f"Language hint: {language_hint or 'auto-detect (may be English, Nepali Devanagari, Romanized Nepali, or mixed)'}",
        f"Citizen-confirmed description:\n{description}",
    ]
    if translated_description and translated_description.strip() != description.strip():
        context_lines.append(f"Citizen-reviewed English translation:\n{translated_description}")
    if image_bytes is not None:
        context_lines.append(
            "An image was attached by the citizen. Inspect it cautiously without assuming it proves a disaster or trapped people."
        )
    else:
        context_lines.append("No image was attached.")

    contents: List[Any] = ["\n\n".join(context_lines)]
    if image_bytes is not None and image_mime_type:
        contents.append(types.Part.from_bytes(data=image_bytes, mime_type=image_mime_type))

    try:
        client = get_gemini_client()
        response = client.models.generate_content(
            model=model_name,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=INCIDENT_ANALYSIS_SYSTEM_PROMPT,
                response_mime_type="application/json",
                response_schema=GeminiIncidentAnalysisPayload,
                temperature=0.1,
            ),
        )
        raw_text = response.text or ""
        parsed_dict = json.loads(_strip_json_fences(raw_text))
        payload = GeminiIncidentAnalysisPayload.model_validate(parsed_dict)
        return payload, model_name, None
    except (json.JSONDecodeError, ValidationError) as exc:
        logger.warning("Gemini returned invalid structured JSON for incident analysis: %s", exc)
        error_msg = f"Gemini returned invalid structured output: {exc}"
    except Exception as exc:  # noqa: BLE001
        logger.exception("Gemini incident analysis failed: %s", exc)
        error_msg = f"Gemini API call failed: {exc}"

    fallback = GeminiIncidentAnalysisPayload(
        incident_type="uncertain",
        suggested_severity="medium",
        summary="AI analysis could not be completed due to a service error. Human verification is required.",
        people_affected=None,
        people_trapped=None,
        road_blocked=None,
        assistance_required=[],
        visual_observations=[],
        reported_facts=[],
        missing_information=["Manual review required due to AI analysis error"],
        confidence=0.0,
        requires_human_review=True,
    )
    return fallback, model_name, error_msg


def generate_situation_report_with_gemini(
    stats: DashboardStatsOut,
    incident_records: List[Dict[str, Any]],
) -> Tuple[SituationReportAIContent, str, Optional[str]]:
    """Generate an AI-assisted situation briefing from real aggregated DB records."""
    settings = get_settings()
    model_name = settings.gemini_model

    if not is_gemini_configured():
        return (
            SituationReportAIContent(
                situation_overview=(
                    "Gemini API key is not configured. Showing database metrics only; "
                    "configure GEMINI_API_KEY on the backend to generate AI briefings."
                ),
                important_incidents_requiring_review=[
                    f"{stats.pending_verification} incident(s) currently awaiting human verification."
                ]
                if stats.pending_verification > 0
                else [],
                resource_shortages_mentioned=[],
                suggested_operator_actions=[
                    "Review pending incidents manually in the dashboard queue.",
                    "Configure GEMINI_API_KEY in backend/.env to enable AI-assisted briefings.",
                ],
            ),
            model_name,
            "GEMINI_API_KEY is not configured.",
        )

    prompt_payload = {
        "database_metrics": stats.model_dump(),
        "recent_and_active_incidents": incident_records[:30],
    }

    try:
        client = get_gemini_client()
        response = client.models.generate_content(
            model=model_name,
            contents=[
                "Generate an operational situation report from these verified database statistics and incident records:\n"
                + json.dumps(prompt_payload, ensure_ascii=False, default=str)
            ],
            config=types.GenerateContentConfig(
                system_instruction=SITUATION_REPORT_SYSTEM_PROMPT,
                response_mime_type="application/json",
                response_schema=SituationReportAIContent,
                temperature=0.2,
            ),
        )
        parsed = json.loads(_strip_json_fences(response.text or ""))
        content = SituationReportAIContent.model_validate(parsed)
        return content, model_name, None
    except Exception as exc:  # noqa: BLE001
        logger.exception("Gemini situation report generation failed: %s", exc)
        return (
            SituationReportAIContent(
                situation_overview=(
                    f"AI situation report generation encountered an error ({exc}). "
                    f"Database currently tracks {stats.total_incidents} total incidents "
                    f"({stats.pending_verification} pending verification)."
                ),
                important_incidents_requiring_review=[
                    f"Review {stats.pending_verification} pending incident(s) and {stats.critical_ai_suggested} critical-suggested incident(s)."
                ],
                resource_shortages_mentioned=[],
                suggested_operator_actions=[
                    "Inspect pending reports directly in the responder queue."
                ],
            ),
            model_name,
            str(exc),
        )
