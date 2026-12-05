"""Controlled DisasterResponseAgent orchestrating report intake, AI analysis, matching, and notifications."""

from datetime import datetime, timedelta, timezone
import logging
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session, joinedload

from app.agents.tools import (
    analyze_report,
    find_nearest_authorities,
    notify_authorities,
    validate_location,
)
from app.models import AgentActionLog, Incident, IncidentAssignment, Notification
from app.schemas import IncidentCreateRequest, ReporterSubmissionResponse

logger = logging.getLogger(__name__)


def _log_step(
    db: Session,
    *,
    incident_id,
    action_name: str,
    input_summary: str,
    output_summary: str,
    status: str = "success",
    error_message: Optional[str] = None,
) -> None:
    db.add(
        AgentActionLog(
            incident_id=incident_id,
            action_name=action_name,
            input_summary=input_summary[:500],
            output_summary=output_summary[:500],
            status=status,
            error_message=error_message[:500] if error_message else None,
        )
    )


def _find_recent_duplicate(db: Session, payload: IncidentCreateRequest) -> Optional[Incident]:
    if payload.idempotency_key:
        by_key = (
            db.query(Incident)
            .options(joinedload(Incident.notifications).joinedload(Notification.authority))
            .filter(Incident.idempotency_key == payload.idempotency_key)
            .first()
        )
        if by_key:
            return by_key

    cutoff = datetime.now(timezone.utc) - timedelta(minutes=2)
    normalized_text = " ".join(payload.description.strip().lower().split())
    recent = (
        db.query(Incident)
        .options(joinedload(Incident.notifications).joinedload(Notification.authority))
        .filter(Incident.created_at >= cutoff)
        .order_by(Incident.created_at.desc())
        .limit(15)
        .all()
    )
    for inc in recent:
        inc_text = " ".join(inc.original_description.strip().lower().split())
        if inc_text != normalized_text:
            continue
        if (
            payload.latitude is not None
            and payload.longitude is not None
            and inc.latitude is not None
            and inc.longitude is not None
        ):
            if abs(inc.latitude - payload.latitude) < 0.001 and abs(inc.longitude - payload.longitude) < 0.001:
                return inc
        elif payload.latitude is None and inc.latitude is None:
            return inc
    return None


class DisasterResponseAgent:
    """Deterministic workflow orchestrator with full audit logging and safe fallbacks."""

    def process_emergency_report(
        self,
        db: Session,
        payload: IncidentCreateRequest,
    ) -> ReporterSubmissionResponse:
        # 1. Idempotency / duplicate protection (prevents repeated notifications)
        existing = _find_recent_duplicate(db, payload)
        if existing:
            return self._build_reporter_response(existing, duplicate_reused=True)

        # 2. Validate location (never invent coordinates)
        loc = validate_location(
            latitude=payload.latitude,
            longitude=payload.longitude,
            location_accuracy=payload.location_accuracy,
            manual_location=payload.manual_location,
        )

        # 3. Understand report via Gemini (preserves original report on failure)
        ai_payload, model_used, ai_error = analyze_report(
            description=payload.description,
            location_hint=loc.resolved_address,
            language_hint=payload.detected_language,
            translated_hint=payload.translated_description,
        )

        translated = (
            payload.translated_description.strip()
            if payload.translated_description and payload.translated_description.strip()
            else ai_payload.english_translation.strip() or None
        )
        detected_lang = (
            payload.detected_language.strip()
            if payload.detected_language and payload.detected_language.strip()
            else ai_payload.detected_language
        )

        # 4. Persist incident record first so all subsequent steps are auditable
        title_text = (ai_payload.summary[:200] if ai_payload.summary else f"{ai_payload.incident_type.capitalize()} Emergency").strip()
        incident = Incident(
            title=title_text,
            description=payload.description.strip(),
            incident_type=ai_payload.incident_type,
            original_description=payload.description.strip(),
            translated_description=translated,
            original_transcript=payload.original_transcript.strip() if payload.original_transcript else None,
            detected_language=detected_lang,
            latitude=loc.latitude,
            longitude=loc.longitude,
            location_accuracy=loc.location_accuracy,
            resolved_address=loc.resolved_address,
            people_affected=ai_payload.people_affected,
            people_trapped=ai_payload.people_trapped,
            injuries_reported=ai_payload.injuries_reported,
            road_blocked=bool(ai_payload.road_blocked) if ai_payload.road_blocked is not None else False,
            assistance_required=ai_payload.assistance_required,
            ai_summary=ai_payload.summary,
            ai_suggested_severity=ai_payload.urgency,
            confirmed_severity=None,
            ai_confidence=ai_payload.confidence,
            ai_error=ai_error,
            status="new",
            idempotency_key=payload.idempotency_key,
            is_simulated=payload.is_simulated,
            reported_at=datetime.now(timezone.utc),
        )
        db.add(incident)
        db.flush()

        _log_step(
            db,
            incident_id=incident.id,
            action_name="validate_location",
            input_summary=f"lat={payload.latitude}, lng={payload.longitude}, acc={payload.location_accuracy}, manual={payload.manual_location}",
            output_summary=f"{loc.status_label}: {loc.resolved_address or 'none'} ({loc.note or ''})",
            status="success" if loc.valid else "warning",
        )

        _log_step(
            db,
            incident_id=incident.id,
            action_name="analyze_report",
            input_summary=f"model={model_used}, chars={len(payload.description)}",
            output_summary=(
                f"type={ai_payload.incident_type}, urgency={ai_payload.urgency}, "
                f"lang={detected_lang}, conf={ai_payload.confidence:.2f}"
            ),
            status="fallback" if ai_error else "success",
            error_message=ai_error,
        )

        _log_step(
            db,
            incident_id=incident.id,
            action_name="create_incident",
            input_summary=f"idempotency={payload.idempotency_key or 'none'}",
            output_summary=f"Persisted incident {incident.id}",
            status="success",
        )

        # 5. Identify nearest relevant verified authorities
        matched, match_summary = find_nearest_authorities(
            db,
            incident_type=incident.incident_type,
            latitude=incident.latitude,
            longitude=incident.longitude,
            injuries_reported=incident.injuries_reported,
            people_trapped=incident.people_trapped,
            assistance_required=incident.assistance_required,
            limit=3,
        )

        if not matched:
            incident.status = "pending_review"
            _log_step(
                db,
                incident_id=incident.id,
                action_name="find_nearest_authorities",
                input_summary=f"type={incident.incident_type}, coords=({incident.latitude}, {incident.longitude})",
                output_summary=match_summary,
                status="warning",
            )
            _log_step(
                db,
                incident_id=incident.id,
                action_name="notify_authorities",
                input_summary="0 matched authorities",
                output_summary="No external notification sent; incident queued for human responder review.",
                status="skipped",
            )
        else:
            reasons_text = " | ".join(
                f"{m.authority.organization_name} ({m.distance_km}km: {m.selection_reason})"
                for m in matched
            )
            _log_step(
                db,
                incident_id=incident.id,
                action_name="find_nearest_authorities",
                input_summary=f"type={incident.incident_type}, coords=({incident.latitude}, {incident.longitude})",
                output_summary=f"{match_summary} Selected: {reasons_text}",
                status="success",
            )

            # 6. Notify matched authorities via SMS / fallback
            notifications = notify_authorities(db, incident, matched)
            delivered_count = sum(
                1 for n in notifications if n.delivery_status in {"sent", "delivered", "simulated_sent"}
            )
            failed_count = sum(1 for n in notifications if n.delivery_status == "failed")
            _log_step(
                db,
                incident_id=incident.id,
                action_name="notify_authorities",
                input_summary=f"targets={len(matched)}",
                output_summary=f"Recorded {len(notifications)} notification(s): {delivered_count} sent/simulated/delivered, {failed_count} failed.",
                status="warning" if failed_count > 0 and delivered_count == 0 else "success",
            )

        db.commit()

        loaded = (
            db.query(Incident)
            .options(
                joinedload(Incident.notifications).joinedload(Notification.authority),
                joinedload(Incident.assignments).joinedload(IncidentAssignment.authority),
                joinedload(Incident.agent_logs),
            )
            .filter(Incident.id == incident.id)
            .first()
        )
        assert loaded is not None
        return self._build_reporter_response(loaded, duplicate_reused=False)

    def _build_reporter_response(
        self, incident: Incident, *, duplicate_reused: bool
    ) -> ReporterSubmissionResponse:
        notifs = incident.notifications or []
        ext_notifs = [n for n in notifs if n.channel in {"sms", "email"}]
        authority_ids = {n.authority_id for n in notifs if n.authority_id is not None}

        delivery_states: List[Dict[str, Any]] = [
            {
                "organization_name": n.authority.organization_name if n.authority else n.recipient,
                "channel": n.channel,
                "delivery_status": n.delivery_status,
                "is_simulated": n.is_simulated,
                "error_message": n.error_message,
            }
            for n in notifs
        ]

        any_real_sent = any(
            n.delivery_status in {"sent", "delivered"} and not n.is_simulated for n in ext_notifs
        )
        any_sim_sent = any(n.delivery_status == "simulated_sent" and n.is_simulated for n in ext_notifs)
        any_failed = any(n.delivery_status == "failed" for n in ext_notifs)

        if not authority_ids:
            notif_summary = (
                "Your report is saved and queued for responder review (no nearby verified authority matched automatically)."
            )
        elif any_real_sent:
            notif_summary = f"Alert sent to {len(authority_ids)} response unit(s); awaiting acknowledgement."
        elif any_failed and any_sim_sent:
            notif_summary = (
                "Primary SMS delivery failed; simulated fallback alert recorded and posted to the responder dashboard."
            )
        elif any_failed:
            notif_summary = (
                "External SMS/email delivery failed; your report is posted on the responder dashboard for review."
            )
        elif any_sim_sent:
            notif_summary = (
                f"Demo Mode: Simulated alert recorded for {len(authority_ids)} demo response unit(s) "
                "and posted to the responder dashboard."
            )
        else:
            notif_summary = (
                f"Alert posted to the responder dashboard for {len(authority_ids)} response unit(s); notification pending."
            )

        if duplicate_reused:
            notif_summary = f"(Existing report reused to avoid duplicate alerts) {notif_summary}"

        detected_loc = incident.resolved_address or (
            f"{incident.latitude:.5f}, {incident.longitude:.5f}"
            if incident.latitude is not None and incident.longitude is not None
            else "Location unavailable"
        )
        uncertain = (
            incident.latitude is None
            or incident.longitude is None
            or incident.location_accuracy is None
            or incident.location_accuracy > 500.0
        )

        return ReporterSubmissionResponse(
            incident_id=incident.id,
            message="Your emergency alert has been received.",
            processed=True,
            incident_type=incident.incident_type,
            detected_location=detected_loc,
            location_accuracy_uncertain=uncertain,
            notification_summary=notif_summary,
            notified_authorities_count=len(authority_ids),
            delivery_states=delivery_states,
            status=incident.status,
            reported_at=incident.reported_at,
        )
