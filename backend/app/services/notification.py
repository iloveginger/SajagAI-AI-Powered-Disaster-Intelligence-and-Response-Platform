"""Notification orchestration, retry-safe dispatch, and audit persistence."""

from datetime import datetime, timezone
from typing import List, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models import Authority, Incident, IncidentAssignment, Notification
from app.services.authority_matching import MatchedAuthority
from app.services.email import send_email
from app.services.sms import send_sms


def build_alert_message(incident: Incident, dashboard_base_url: str = "http://localhost:3000") -> str:
    urgency = (incident.confirmed_severity or incident.ai_suggested_severity or "medium").upper()
    loc_text = incident.resolved_address or (
        f"{incident.latitude:.5f}, {incident.longitude:.5f}"
        if incident.latitude is not None and incident.longitude is not None
        else "Location unconfirmed"
    )
    coords = (
        f"{incident.latitude:.5f},{incident.longitude:.5f}"
        if incident.latitude is not None and incident.longitude is not None
        else "N/A"
    )
    summary_text = incident.ai_summary or incident.translated_description or incident.original_description
    link = f"{dashboard_base_url.rstrip('/')}/incidents/{incident.id}"

    prefix = "[DEMO ALERT] " if incident.is_simulated else ""
    return (
        f"{prefix}SAJAG AI {urgency} {incident.incident_type.upper()} ALERT\n"
        f"ID: {incident.id}\n"
        f"Location: {loc_text} ({coords})\n"
        f"Summary: {summary_text[:180]}\n"
        f"Original: {incident.original_description[:140]}\n"
        f"Reported: {incident.reported_at.strftime('%Y-%m-%d %H:%M UTC')}\n"
        f"Dashboard: {link}"
    )


def record_notification(
    db: Session,
    *,
    incident_id: UUID,
    authority_id: Optional[UUID],
    channel: str,
    recipient: str,
    message: str,
    delivery_status: str,
    is_simulated: bool,
    attempt_count: int = 1,
    provider_message_id: Optional[str] = None,
    error_message: Optional[str] = None,
) -> Notification:
    now = datetime.now(timezone.utc)
    record = Notification(
        incident_id=incident_id,
        authority_id=authority_id,
        channel=channel,
        recipient=recipient,
        message=message,
        provider_message_id=provider_message_id,
        delivery_status=delivery_status,
        is_simulated=is_simulated,
        attempt_count=attempt_count,
        sent_at=now if delivery_status in {"sent", "delivered", "simulated_sent"} else None,
        delivered_at=now if delivery_status in {"delivered", "simulated_sent"} else None,
        error_message=error_message,
    )
    db.add(record)
    return record


def _already_notified(db: Session, incident_id: UUID, authority_id: UUID, channel: str) -> bool:
    existing = (
        db.query(Notification)
        .filter(
            Notification.incident_id == incident_id,
            Notification.authority_id == authority_id,
            Notification.channel == channel,
            Notification.delivery_status.in_(["sent", "delivered", "simulated_sent", "acknowledged"]),
        )
        .first()
    )
    return existing is not None


def notify_authorities(
    db: Session,
    incident: Incident,
    matched: List[MatchedAuthority],
    *,
    max_attempts: int = 2,
) -> List[Notification]:
    """Notify matched verified authorities with retry-safe deduplication."""
    message = build_alert_message(incident)
    created: List[Notification] = []

    for item in matched:
        auth: Authority = item.authority

        # Ensure IncidentAssignment exists once per (incident, authority)
        existing_assign = (
            db.query(IncidentAssignment)
            .filter(
                IncidentAssignment.incident_id == incident.id,
                IncidentAssignment.authority_id == auth.id,
            )
            .first()
        )
        if not existing_assign:
            db.add(
                IncidentAssignment(
                    incident_id=incident.id,
                    authority_id=auth.id,
                    assignment_status="notified",
                )
            )

        # Primary channel: SMS if enabled
        sms_delivered = False
        if auth.sms_enabled and auth.phone_number and not _already_notified(db, incident.id, auth.id, "sms"):
            attempts = 0
            last_res = None
            while attempts < max_attempts:
                attempts += 1
                last_res = send_sms(auth.phone_number, message)
                if last_res.success:
                    break
            assert last_res is not None
            notif = record_notification(
                db,
                incident_id=incident.id,
                authority_id=auth.id,
                channel="sms",
                recipient=auth.phone_number,
                message=message,
                delivery_status=last_res.delivery_status,
                is_simulated=last_res.is_simulated,
                attempt_count=attempts,
                provider_message_id=last_res.provider_message_id,
                error_message=last_res.error_message,
            )
            created.append(notif)
            sms_delivered = last_res.success

        # Fallback channel: email (if SMS disabled/failed and email exists) or dashboard alert
        if not sms_delivered and auth.email and not _already_notified(db, incident.id, auth.id, "email"):
            email_res = send_email(
                auth.email,
                f"[Sajag AI] {incident.incident_type.upper()} Emergency Alert ({incident.id})",
                message,
            )
            notif_email = record_notification(
                db,
                incident_id=incident.id,
                authority_id=auth.id,
                channel="email",
                recipient=auth.email,
                message=message,
                delivery_status=email_res.delivery_status,
                is_simulated=email_res.is_simulated,
                attempt_count=1,
                provider_message_id=email_res.provider_message_id,
                error_message=email_res.error_message,
            )
            created.append(notif_email)

        # Always log internal responder dashboard notification if not yet recorded
        if not _already_notified(db, incident.id, auth.id, "dashboard"):
            notif_dash = record_notification(
                db,
                incident_id=incident.id,
                authority_id=auth.id,
                channel="dashboard",
                recipient=auth.organization_name,
                message=message,
                delivery_status="delivered",
                is_simulated=False,
                attempt_count=1,
                provider_message_id=f"DASH-{str(incident.id)[:8]}",
            )
            created.append(notif_dash)

    db.flush()
    return created
