"""Incident reporting, triage, verification, status, and team assignment endpoints."""

import json
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    AssignTeamRequest,
    IncidentOut,
    UpdateStatusRequest,
    VerifyIncidentRequest,
)
from app.services.incidents import (
    assign_team_to_incident,
    create_incident_record,
    get_incident_or_404,
    list_incidents,
    update_incident_status,
    verify_incident,
)
from app.services.storage import save_local_file, validate_and_read_image

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])


def _parse_assistance_field(raw: Optional[str]) -> List[str]:
    if not raw or not raw.strip():
        return []
    stripped = raw.strip()
    if stripped.startswith("["):
        try:
            parsed = json.loads(stripped)
            if isinstance(parsed, list):
                return [str(x).strip() for x in parsed if str(x).strip()]
        except json.JSONDecodeError:
            pass
    return [item.strip() for item in stripped.split(",") if item.strip()]


@router.post("", response_model=IncidentOut, status_code=status.HTTP_201_CREATED)
async def submit_incident(
    description: str = Form(...),
    incident_type: str = Form("other"),
    title: Optional[str] = Form(None),
    latitude: Optional[float] = Form(None),
    longitude: Optional[float] = Form(None),
    address: Optional[str] = Form(None),
    people_affected: Optional[int] = Form(None),
    people_trapped: Optional[int] = Form(None),
    road_blocked: bool = Form(False),
    assistance_required: Optional[str] = Form(None),
    original_transcript: Optional[str] = Form(None),
    translated_description: Optional[str] = Form(None),
    detected_language: Optional[str] = Form(None),
    audio_url: Optional[str] = Form(None),
    is_simulated: bool = Form(False),
    image: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
):
    if latitude is not None and not (-90.0 <= latitude <= 90.0):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Latitude must be between -90 and 90.",
        )
    if longitude is not None and not (-180.0 <= longitude <= 180.0):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Longitude must be between -180 and 180.",
        )
    if people_affected is not None and people_affected < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="people_affected cannot be negative.",
        )
    if people_trapped is not None and people_trapped < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="people_trapped cannot be negative.",
        )

    image_bytes: Optional[bytes] = None
    image_mime: Optional[str] = None
    image_url: Optional[str] = None
    if image is not None and image.filename:
        image_bytes, image_mime, ext = await validate_and_read_image(image)
        image_url = save_local_file(image_bytes, "images", ext)

    return create_incident_record(
        db,
        description=description,
        incident_type=incident_type,
        title=title,
        latitude=latitude,
        longitude=longitude,
        address=address,
        people_affected=people_affected,
        people_trapped=people_trapped,
        road_blocked=road_blocked,
        assistance_required=_parse_assistance_field(assistance_required),
        original_transcript=original_transcript,
        translated_description=translated_description,
        detected_language=detected_language,
        audio_url=audio_url,
        image_url=image_url,
        image_bytes=image_bytes,
        image_mime_type=image_mime,
        is_simulated=is_simulated,
    )


@router.get("", response_model=List[IncidentOut])
def get_incidents(
    incident_type: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return list_incidents(
        db,
        incident_type=incident_type,
        severity=severity,
        verification_status=status_filter,
        search=search,
    )


@router.get("/{incident_id}", response_model=IncidentOut)
def get_incident(incident_id: UUID, db: Session = Depends(get_db)):
    return get_incident_or_404(db, incident_id)


@router.patch("/{incident_id}/verify", response_model=IncidentOut)
def patch_verify_incident(
    incident_id: UUID,
    body: VerifyIncidentRequest,
    db: Session = Depends(get_db),
):
    return verify_incident(db, incident_id, body)


@router.patch("/{incident_id}/status", response_model=IncidentOut)
def patch_incident_status(
    incident_id: UUID,
    body: UpdateStatusRequest,
    db: Session = Depends(get_db),
):
    return update_incident_status(db, incident_id, body)


@router.post("/{incident_id}/assign", response_model=IncidentOut)
def post_assign_team(
    incident_id: UUID,
    body: AssignTeamRequest,
    db: Session = Depends(get_db),
):
    return assign_team_to_incident(db, incident_id, body)
