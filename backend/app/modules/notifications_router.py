"""Notification history endpoint for authorized responders."""

from typing import List

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Notification, User
from app.schemas import NotificationOut
from app.services.auth import get_current_responder

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


@router.get("", response_model=List[NotificationOut])
def list_recent_notifications(
    limit: int = Query(30, ge=1, le=100),
    _responder: User = Depends(get_current_responder),
    db: Session = Depends(get_db),
):
    return (
        db.query(Notification)
        .options(joinedload(Notification.authority))
        .order_by(Notification.sent_at.desc().nullslast(), Notification.id.desc())
        .limit(limit)
        .all()
    )
