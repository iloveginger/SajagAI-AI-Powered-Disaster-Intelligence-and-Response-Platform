"""Business logic for incidents, assignments, teams, and dashboard aggregations."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.models import AIAnalysis, Assignment, Incident, ResponseTeam
from app.schemas import (
    AssignTeamRequest,
    DashboardStatsOut,
    SituationReportOut,
    TeamCreateRequest,
    TeamIncidentBrief,
    TeamOut,
    UpdateStatusRequest,
    VerifyIncidentRequest,
)
from app.services.gemini import (
    analyze_incident_with_gemini,
    generate_situation_report_with_gemini,
)


def derive_title(incident_type: str, address: Optional[str], description: str) -> str:
    label = incident_type.capitalize() if incident_type in {"flood", "landslide"} else "Emergency"
    if address and address.strip():
        return f"{label} Report — {address.strip()[:120]}"
    snippet = " ".join(description.strip().split())[:80]
    return f"{label}: {snippet}" if snippet else f"{label} Incident"


def create_incident_record(
    db: Session,
    *,
    description: str,
    incident_type: str = "other",
    title: Optional[str] = None,
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    address: Optional[str] = None,
    people_affected: Optional[int] = None,
    people_trapped: Optional[int] = None,
    road_blocked: bool = False,
    assistance_required: Optional[List[str]] = None,
    original_transcript: Optional[str] = None,
    translated_description: Optional[str] = None,
    detected_language: Optional[str] = None,
    audio_url: Optional[str] = None,
    image_url: Optional[str] = None,
    image_bytes: Optional[bytes] = None,
    image_mime_type: Optional[str] = None,
    is_simulated: bool = False,
) -> Incident:
    """Persist citizen report, call Gemini multimodal analysis, and store AIAnalysis separately."""
    clean_desc = description.strip()
    if not clean_desc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incident description is required.",
        )

    normalized_type = incident_type.strip().lower()
    if normalized_type not in {"flood", "landslide", "other"}:
        normalized_type = "other"

    clean_title = (title or "").strip() or derive_title(normalized_type, address, clean_desc)

    incident = Incident(
        title=clean_title[:200],
        description=clean_desc,
        original_transcript=original_transcript.strip() if original_transcript else None,
        translated_description=translated_description.strip() if translated_description else None,
        detected_language=detected_language.strip() if detected_language else None,
        audio_url=audio_url,
        incident_type=normalized_type,
        latitude=latitude,
        longitude=longitude,
        address=address.strip() if address else None,
        people_affected=people_affected,
        people_trapped=people_trapped,
        road_blocked=road_blocked,
        assistance_required=assistance_required or [],
        image_url=image_url,
        status="pending",
        confirmed_severity=None,
        is_simulated=is_simulated,
    )
    db.add(incident)
    db.flush()

    ai_payload, model_name, ai_error = analyze_incident_with_gemini(
        description=clean_desc,
        reported_type=normalized_type,
        address=address,
        language_hint=detected_language,
        translated_description=translated_description,
        image_bytes=image_bytes,
        image_mime_type=image_mime_type,
    )

    extracted_info: Dict[str, Any] = {
        "people_affected": ai_payload.people_affected,
        "people_trapped": ai_payload.people_trapped,
        "road_blocked": ai_payload.road_blocked,
        "assistance_required": ai_payload.assistance_required,
        "visual_observations": ai_payload.visual_observations,
        "reported_facts": ai_payload.reported_facts,
    }

    ai_record = AIAnalysis(
        incident_id=incident.id,
        predicted_type=ai_payload.incident_type,
        suggested_severity=ai_payload.suggested_severity,
        summary=ai_payload.summary,
        confidence=ai_payload.confidence,
        extracted_information=extracted_info,
        missing_information=ai_payload.missing_information,
        requires_human_review=True,
        model_name=model_name,
        analysis_error=ai_error,
    )
    db.add(ai_record)
    db.commit()

    return get_incident_or_404(db, incident.id)


def list_incidents(
    db: Session,
    *,
    incident_type: Optional[str] = None,
    severity: Optional[str] = None,
    verification_status: Optional[str] = None,
    search: Optional[str] = None,
) -> List[Incident]:
    query = (
        db.query(Incident)
        .options(
            joinedload(Incident.ai_analysis),
            joinedload(Incident.assignments).joinedload(Assignment.team),
        )
        .order_by(Incident.created_at.desc())
    )

    if incident_type and incident_type != "all":
        query = query.filter(Incident.incident_type == incident_type.lower())

    if verification_status and verification_status != "all":
        query = query.filter(Incident.status == verification_status.lower())

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Incident.title.ilike(term),
                Incident.description.ilike(term),
                Incident.address.ilike(term),
                Incident.translated_description.ilike(term),
            )
        )

    incidents = query.all()

    if severity and severity != "all":
        sev = severity.lower()
        incidents = [
            inc
            for inc in incidents
            if (inc.confirmed_severity or (inc.ai_analysis.suggested_severity if inc.ai_analysis else None))
            == sev
        ]

    return incidents


def get_incident_or_404(db: Session, incident_id: UUID) -> Incident:
    incident = (
        db.query(Incident)
        .options(
            joinedload(Incident.ai_analysis),
            joinedload(Incident.assignments).joinedload(Assignment.team),
        )
        .filter(Incident.id == incident_id)
        .first()
    )
    if not incident:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident '{incident_id}' not found.",
        )
    return incident


def verify_incident(db: Session, incident_id: UUID, body: VerifyIncidentRequest) -> Incident:
    incident = get_incident_or_404(db, incident_id)
    if body.action == "verify":
        # Preserve 'assigned' or 'resolved' if already further in workflow, else mark 'verified'
        if incident.status in {"pending", "rejected"}:
            incident.status = "verified"
        if body.confirmed_severity is not None:
            incident.confirmed_severity = body.confirmed_severity
    elif body.action == "reject":
        incident.status = "rejected"
        if body.confirmed_severity is not None:
            incident.confirmed_severity = body.confirmed_severity
        # Cancel any active assignments on rejected incident and free teams
        for assignment in incident.assignments:
            if assignment.assignment_status == "active":
                assignment.assignment_status = "cancelled"
                _refresh_team_availability(db, assignment.team_id)

    db.commit()
    return get_incident_or_404(db, incident_id)


def update_incident_status(db: Session, incident_id: UUID, body: UpdateStatusRequest) -> Incident:
    incident = get_incident_or_404(db, incident_id)
    incident.status = body.status
    if body.confirmed_severity is not None:
        incident.confirmed_severity = body.confirmed_severity

    if body.status in {"resolved", "rejected"}:
        target_assignment_status = "completed" if body.status == "resolved" else "cancelled"
        for assignment in incident.assignments:
            if assignment.assignment_status == "active":
                assignment.assignment_status = target_assignment_status
                db.flush()
                _refresh_team_availability(db, assignment.team_id)

    db.commit()
    return get_incident_or_404(db, incident_id)


def assign_team_to_incident(db: Session, incident_id: UUID, body: AssignTeamRequest) -> Incident:
    incident = get_incident_or_404(db, incident_id)
    if incident.status == "rejected":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot assign a response team to a rejected incident.",
        )

    team = db.query(ResponseTeam).filter(ResponseTeam.id == body.team_id).first()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Response team '{body.team_id}' not found.",
        )

    existing = (
        db.query(Assignment)
        .filter(
            Assignment.incident_id == incident.id,
            Assignment.team_id == team.id,
            Assignment.assignment_status == "active",
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Team '{team.team_name}' is already actively assigned to this incident.",
        )

    assignment = Assignment(
        incident_id=incident.id,
        team_id=team.id,
        assignment_status="active",
    )
    db.add(assignment)
    team.availability_status = "deployed"
    if incident.status in {"pending", "verified"}:
        incident.status = "assigned"

    db.commit()
    return get_incident_or_404(db, incident_id)


def _refresh_team_availability(db: Session, team_id: UUID) -> None:
    team = db.query(ResponseTeam).filter(ResponseTeam.id == team_id).first()
    if not team:
        return
    active_count = (
        db.query(func.count(Assignment.id))
        .filter(Assignment.team_id == team_id, Assignment.assignment_status == "active")
        .scalar()
        or 0
    )
    if active_count == 0 and team.availability_status == "deployed":
        team.availability_status = "available"


def list_teams(db: Session) -> List[TeamOut]:
    teams = (
        db.query(ResponseTeam)
        .options(joinedload(ResponseTeam.assignments).joinedload(Assignment.incident))
        .order_by(ResponseTeam.created_at.asc())
        .all()
    )
    results: List[TeamOut] = []
    for team in teams:
        active_incidents = [
            TeamIncidentBrief(
                id=a.incident.id,
                title=a.incident.title,
                status=a.incident.status,
                confirmed_severity=a.incident.confirmed_severity,
                address=a.incident.address,
                incident_type=a.incident.incident_type,
            )
            for a in team.assignments
            if a.assignment_status == "active" and a.incident is not None
        ]
        results.append(
            TeamOut(
                id=team.id,
                team_name=team.team_name,
                team_type=team.team_type,
                availability_status=team.availability_status,
                created_at=team.created_at,
                assigned_incidents=active_incidents,
            )
        )
    return results


def create_team(db: Session, body: TeamCreateRequest) -> TeamOut:
    existing = (
        db.query(ResponseTeam)
        .filter(func.lower(ResponseTeam.team_name) == body.team_name.strip().lower())
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Response team '{body.team_name}' already exists.",
        )

    team = ResponseTeam(
        team_name=body.team_name.strip(),
        team_type=body.team_type.strip(),
        availability_status=body.availability_status,
    )
    db.add(team)
    db.commit()
    db.refresh(team)
    return TeamOut(
        id=team.id,
        team_name=team.team_name,
        team_type=team.team_type,
        availability_status=team.availability_status,
        created_at=team.created_at,
        assigned_incidents=[],
    )


def compute_dashboard_stats(db: Session) -> DashboardStatsOut:
    incidents = (
        db.query(Incident)
        .options(joinedload(Incident.ai_analysis))
        .all()
    )

    total = len(incidents)
    pending = sum(1 for i in incidents if i.status == "pending")
    verified = sum(1 for i in incidents if i.status == "verified")
    assigned = sum(1 for i in incidents if i.status == "assigned")
    resolved = sum(1 for i in incidents if i.status == "resolved")
    rejected = sum(1 for i in incidents if i.status == "rejected")
    critical_ai = sum(
        1
        for i in incidents
        if i.ai_analysis is not None
        and i.ai_analysis.suggested_severity == "critical"
        and i.status != "rejected"
    )

    flood_count = sum(1 for i in incidents if i.incident_type == "flood")
    landslide_count = sum(1 for i in incidents if i.incident_type == "landslide")
    other_count = sum(1 for i in incidents if i.incident_type not in {"flood", "landslide"})

    road_blockages = 0
    trapped_total = 0
    affected_total = 0
    assistance_counts: Dict[str, int] = {}

    for inc in incidents:
        if inc.status == "rejected":
            continue

        extracted = inc.ai_analysis.extracted_information if inc.ai_analysis else {}
        is_road_blocked = bool(inc.road_blocked) or bool(extracted.get("road_blocked"))
        if is_road_blocked:
            road_blockages += 1

        trapped = inc.people_trapped if inc.people_trapped is not None else extracted.get("people_trapped")
        if isinstance(trapped, int) and trapped > 0:
            trapped_total += trapped

        affected = inc.people_affected if inc.people_affected is not None else extracted.get("people_affected")
        if isinstance(affected, int) and affected > 0:
            affected_total += affected

        combined_assistance = set(inc.assistance_required or [])
        for item in extracted.get("assistance_required") or []:
            if isinstance(item, str) and item.strip():
                combined_assistance.add(item.strip())
        for need in combined_assistance:
            assistance_counts[need] = assistance_counts.get(need, 0) + 1

    return DashboardStatsOut(
        total_incidents=total,
        pending_verification=pending,
        verified_incidents=verified,
        critical_ai_suggested=critical_ai,
        assigned_incidents=assigned,
        resolved_incidents=resolved,
        rejected_incidents=rejected,
        flood_incidents=flood_count,
        landslide_incidents=landslide_count,
        other_incidents=other_count,
        reported_road_blockages=road_blockages,
        reported_trapped_people=trapped_total,
        reported_affected_people=affected_total,
        requested_assistance_counts=assistance_counts,
    )


def build_situation_report(db: Session) -> SituationReportOut:
    stats = compute_dashboard_stats(db)
    incidents = (
        db.query(Incident)
        .options(joinedload(Incident.ai_analysis))
        .order_by(Incident.created_at.desc())
        .limit(30)
        .all()
    )

    records_for_ai: List[Dict[str, Any]] = []
    for inc in incidents:
        records_for_ai.append(
            {
                "id": str(inc.id),
                "title": inc.title,
                "incident_type": inc.incident_type,
                "status": inc.status,
                "confirmed_severity": inc.confirmed_severity,
                "address": inc.address,
                "people_affected": inc.people_affected,
                "people_trapped": inc.people_trapped,
                "road_blocked": inc.road_blocked,
                "assistance_required": inc.assistance_required,
                "description": inc.description[:400],
                "ai_suggested_severity": inc.ai_analysis.suggested_severity if inc.ai_analysis else None,
                "ai_summary": inc.ai_analysis.summary if inc.ai_analysis else None,
                "ai_extracted": inc.ai_analysis.extracted_information if inc.ai_analysis else {},
                "is_simulated": inc.is_simulated,
                "created_at": inc.created_at.isoformat(),
            }
        )

    ai_content, model_used, ai_error = generate_situation_report_with_gemini(stats, records_for_ai)

    return SituationReportOut(
        generated_at=datetime.now(timezone.utc),
        ai_assisted=True,
        model_used=model_used,
        ai_error=ai_error,
        stats=stats,
        report=ai_content,
    )
