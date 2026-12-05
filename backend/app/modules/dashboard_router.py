"""Responder dashboard statistics and situation summary endpoints."""

from datetime import datetime, timezone
from typing import Any, Dict, List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.agents.tools import generate_situation_summary
from app.database import get_db
from app.models import Incident, Notification, User
from app.schemas import DashboardStatsOut, SituationSummaryOut
from app.services.auth import get_current_responder

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStatsOut)
def get_dashboard_stats(
    _responder: User = Depends(get_current_responder),
    db: Session = Depends(get_db),
):
    incidents = db.query(Incident).all()
    notifications = db.query(Notification).all()

    active = [i for i in incidents if i.status != "resolved"]
    new_count = sum(1 for i in incidents if i.status in {"new", "pending_review"})
    critical_count = sum(
        1
        for i in active
        if (i.confirmed_severity or i.ai_suggested_severity) == "critical"
    )
    awaiting_ack = sum(1 for i in incidents if i.status in {"new", "pending_review"})
    resolved_count = sum(1 for i in incidents if i.status == "resolved")

    return DashboardStatsOut(
        total_active_incidents=len(active),
        new_incidents=new_count,
        critical_incidents=critical_count,
        awaiting_acknowledgement=awaiting_ack,
        resolved_incidents=resolved_count,
        total_notifications_sent=sum(
            1 for n in notifications if n.delivery_status in {"sent", "delivered", "simulated_sent", "acknowledged"}
        ),
        simulated_notifications=sum(1 for n in notifications if n.is_simulated),
        failed_notifications=sum(1 for n in notifications if n.delivery_status == "failed"),
    )


@router.post("/situation-summary", response_model=SituationSummaryOut)
def post_situation_summary(
    _responder: User = Depends(get_current_responder),
    db: Session = Depends(get_db),
):
    incidents = (
        db.query(Incident)
        .filter(Incident.status != "resolved")
        .order_by(Incident.reported_at.desc())
        .limit(25)
        .all()
    )
    records: List[Dict[str, Any]] = [
        {
            "id": str(inc.id),
            "type": inc.incident_type,
            "status": inc.status,
            "ai_suggested_severity": inc.ai_suggested_severity,
            "confirmed_severity": inc.confirmed_severity,
            "location": inc.resolved_address,
            "people_trapped": inc.people_trapped,
            "injuries_reported": inc.injuries_reported,
            "road_blocked": inc.road_blocked,
            "summary": inc.ai_summary or inc.original_description[:200],
            "reported_at": (inc.reported_at or inc.created_at).isoformat() if (inc.reported_at or inc.created_at) else "unknown",
        }
        for inc in incidents
    ]
    summary_text, model_used, err = generate_situation_summary(records)
    return SituationSummaryOut(
        generated_at=datetime.now(timezone.utc),
        summary=summary_text,
        ai_assisted=True,
        model_used=model_used,
        error=err,
    )
