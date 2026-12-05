"""Verified emergency authorities endpoints."""

from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Authority, User
from app.schemas import AuthorityCreateRequest, AuthorityOut, NearbyAuthorityOut
from app.services.auth import get_current_responder
from app.services.authority_matching import find_nearest_authorities

router = APIRouter(prefix="/api/authorities", tags=["Authorities"])


@router.get("/nearby", response_model=List[NearbyAuthorityOut])
def get_nearby_authorities(
    latitude: float = Query(..., ge=-90.0, le=90.0),
    longitude: float = Query(..., ge=-180.0, le=180.0),
    incident_type: str = Query("other"),
    limit: int = Query(5, ge=1, le=20),
    _responder: User = Depends(get_current_responder),
    db: Session = Depends(get_db),
):
    matched, _ = find_nearest_authorities(
        db,
        incident_type=incident_type,
        latitude=latitude,
        longitude=longitude,
        limit=limit,
    )
    return [
        NearbyAuthorityOut(
            authority=AuthorityOut.model_validate(item.authority),
            distance_km=item.distance_km,
            relevance_score=item.relevance_score,
            selection_reason=item.selection_reason,
        )
        for item in matched
    ]


@router.get("", response_model=List[AuthorityOut])
def list_authorities(
    _responder: User = Depends(get_current_responder),
    db: Session = Depends(get_db),
):
    return db.query(Authority).order_by(Authority.organization_name.asc()).all()


@router.post("", response_model=AuthorityOut, status_code=status.HTTP_201_CREATED)
def create_authority(
    body: AuthorityCreateRequest,
    _responder: User = Depends(get_current_responder),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(Authority)
        .filter(Authority.organization_name == body.organization_name.strip())
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An authority with this organization name already exists.",
        )

    auth = Authority(
        organization_name=body.organization_name.strip(),
        organization_type=body.organization_type.strip(),
        phone_number=body.phone_number.strip(),
        sms_enabled=body.sms_enabled,
        email=body.email.strip() if body.email else None,
        latitude=body.latitude,
        longitude=body.longitude,
        service_area=body.service_area.strip(),
        service_radius_km=body.service_radius_km,
        supported_incident_types=[t.strip().lower() for t in body.supported_incident_types],
        availability_status=body.availability_status,
        is_verified=body.is_verified,
        is_active=True,
        last_verified_at=datetime.now(timezone.utc) if body.is_verified else None,
        is_demo=body.is_demo,
    )
    db.add(auth)
    db.commit()
    db.refresh(auth)
    return auth
