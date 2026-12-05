"""Emergency incident reporting and responder workflow endpoints."""

from collections import defaultdict, deque
from datetime import datetime, timezone
import time
from typing import Deque, Dict, List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.agents.disaster_response_agent import DisasterResponseAgent
from app.config import get_settings
from app.database import get_db
from app.models import (
    AgentActionLog,
    Incident,
    IncidentAssignment,
    Notification,
    User,
)
from app.schemas import (
    AcknowledgeRequest,
    IncidentCreateRequest,
    IncidentOut,
    NotificationOut,
    ReporterSubmissionResponse,
    UpdateIncidentRequest,
)
from app.services.auth import get_current_responder

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])

# Simple sliding-window rate limiter by client IP
_rate_buckets: Dict[str, Deque[float]] = defaultdict(deque)
_agent = DisasterResponseAgent()


def _enforce_rate_limit(request: Request) -> None:
    settings = get_settings()
    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    bucket = _rate_buckets[client_ip]
    while bucket and now - bucket[0] > settings.rate_limit_window_sec:
        bucket.popleft()
    if len(bucket) >= settings.rate_limit_max_reports:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many emergency reports submitted from this connection. Please wait briefly.",
        )
    bucket.append(now)


def _get_incident_full(db: Session, incident_id: UUID) -> Incident:
    inc = (
        db.query(Incident)
        .options(
            joinedload(Incident.notifications).joinedload(Notification.authority),
            joinedload(Incident.assignments).joinedload(IncidentAssignment.authority),
            joinedload(Incident.agent_logs),
        )
        .filter(Incident.id == incident_id)
        .first()
    )
    if not inc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident '{incident_id}' not found.",
        )
    if inc.reported_at is None:
        inc.reported_at = inc.created_at
    return inc


@router.post("", response_model=ReporterSubmissionResponse, status_code=status.HTTP_201_CREATED)
def submit_emergency_alert(
    payload: IncidentCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    _enforce_rate_limit(request)
    return _agent.process_emergency_report(db, payload)


@router.get("", response_model=List[IncidentOut])
def list_incidents(
    status_filter: Optional[str] = Query(None, alias="status"),
    incident_type: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    _responder: User = Depends(get_current_responder),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Incident)
        .options(
            joinedload(Incident.notifications).joinedload(Notification.authority),
            joinedload(Incident.assignments).joinedload(IncidentAssignment.authority),
            joinedload(Incident.agent_logs),
        )
        .order_by(Incident.reported_at.desc())
    )
    if status_filter and status_filter != "all":
        query = query.filter(Incident.status == status_filter.lower())
    if incident_type and incident_type != "all":
        query = query.filter(Incident.incident_type == incident_type.lower())
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Incident.original_description.ilike(term),
                Incident.translated_description.ilike(term),
                Incident.resolved_address.ilike(term),
                Incident.ai_summary.ilike(term),
            )
        )

    items = query.all()
    for inc in items:
        if inc.reported_at is None:
            inc.reported_at = inc.created_at
    if severity and severity != "all":
        sev = severity.lower()
        items = [
            inc
            for inc in items
            if (inc.confirmed_severity or inc.ai_suggested_severity) == sev
        ]
    return items


@router.get("/{incident_id}", response_model=IncidentOut)
def get_incident_detail(
    incident_id: UUID,
    _responder: User = Depends(get_current_responder),
    db: Session = Depends(get_db),
):
    return _get_incident_full(db, incident_id)


@router.get("/{incident_id}/notifications", response_model=List[NotificationOut])
def get_incident_notifications(
    incident_id: UUID,
    _responder: User = Depends(get_current_responder),
    db: Session = Depends(get_db),
):
    inc = _get_incident_full(db, incident_id)
    return inc.notifications


@router.post("/{incident_id}/acknowledge", response_model=IncidentOut)
def acknowledge_incident(
    incident_id: UUID,
    body: AcknowledgeRequest,
    responder: User = Depends(get_current_responder),
    db: Session = Depends(get_db),
):
    inc = _get_incident_full(db, incident_id)
    now = datetime.now(timezone.utc)

    for assign in inc.assignments:
        if body.authority_id is None or assign.authority_id == body.authority_id:
            assign.acknowledged_at = now
            assign.assignment_status = "acknowledged"

    for notif in inc.notifications:
        if body.authority_id is None or notif.authority_id == body.authority_id:
            if notif.delivery_status in {"sent", "delivered", "simulated_sent"}:
                notif.delivery_status = "acknowledged"

    if inc.status in {"new", "pending_review"}:
        inc.status = "acknowledged"
    if body.confirmed_severity is not None:
        inc.confirmed_severity = body.confirmed_severity
    if body.notes:
        inc.response_notes = body.notes.strip()

    db.add(
        AgentActionLog(
            incident_id=inc.id,
            action_name="responder_acknowledge",
            input_summary=f"responder={responder.email}",
            output_summary=f"Acknowledged incident; status={inc.status}, confirmed_severity={inc.confirmed_severity}",
            status="success",
        )
    )
    db.commit()
    return _get_incident_full(db, incident_id)


@router.patch("/{incident_id}/status", response_model=IncidentOut)
def update_incident_status(
    incident_id: UUID,
    body: UpdateIncidentRequest,
    responder: User = Depends(get_current_responder),
    db: Session = Depends(get_db),
):
    inc = _get_incident_full(db, incident_id)
    corrected = False

    if body.status is not None:
        inc.status = body.status
        if body.status == "resolved":
            for assign in inc.assignments:
                assign.assignment_status = "resolved"
    if body.confirmed_severity is not None:
        inc.confirmed_severity = body.confirmed_severity
    if body.incident_type is not None and body.incident_type != inc.incident_type:
        inc.incident_type = body.incident_type
        corrected = True
    if body.people_affected is not None:
        inc.people_affected = body.people_affected
        corrected = True
    if body.people_trapped is not None:
        inc.people_trapped = body.people_trapped
        corrected = True
    if body.injuries_reported is not None:
        inc.injuries_reported = body.injuries_reported
        corrected = True
    if body.road_blocked is not None:
        inc.road_blocked = body.road_blocked
        corrected = True
    if body.response_notes is not None:
        inc.response_notes = body.response_notes.strip()

    if corrected:
        inc.corrected_by_human = True

    db.add(
        AgentActionLog(
            incident_id=inc.id,
            action_name="responder_update",
            input_summary=f"responder={responder.email}",
            output_summary=f"status={inc.status}, confirmed_severity={inc.confirmed_severity}, human_corrected={inc.corrected_by_human}",
            status="success",
        )
    )
    db.commit()
    return _get_incident_full(db, incident_id)
