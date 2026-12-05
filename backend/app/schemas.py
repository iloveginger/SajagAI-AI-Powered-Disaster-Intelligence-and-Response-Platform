"""Pydantic schemas for Sajag AI Agentic Disaster Response Platform."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

DisasterType = Literal["flood", "landslide", "earthquake", "fire", "other"]
SeverityLevel = Literal["low", "medium", "high", "critical"]
IncidentStatus = Literal[
    "new",
    "pending_review",
    "acknowledged",
    "investigating",
    "responding",
    "resolved",
]
DeliveryStatus = Literal[
    "pending",
    "sent",
    "delivered",
    "failed",
    "simulated_sent",
    "acknowledged",
]


class GeminiIncidentAnalysisPayload(BaseModel):
    """Structured JSON returned by Gemini report analysis."""

    detected_language: str = "unknown"
    english_translation: str = ""
    incident_type: DisasterType = "other"
    urgency: SeverityLevel = "medium"
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    summary: str = Field(..., min_length=1)
    people_affected: Optional[int] = Field(default=None, ge=0)
    people_trapped: Optional[int] = Field(default=None, ge=0)
    injuries_reported: Optional[int] = Field(default=None, ge=0)
    road_blocked: Optional[bool] = None
    assistance_required: List[str] = Field(default_factory=list)
    reported_claims: List[str] = Field(default_factory=list)
    missing_information: List[str] = Field(default_factory=list)

    @field_validator("incident_type", mode="before")
    @classmethod
    def normalize_incident_type(cls, value: Any) -> str:
        val = str(value or "other").strip().lower()
        return val if val in {"flood", "landslide", "earthquake", "fire", "other"} else "other"

    @field_validator("urgency", mode="before")
    @classmethod
    def normalize_urgency(cls, value: Any) -> str:
        val = str(value or "medium").strip().lower()
        return val if val in {"low", "medium", "high", "critical"} else "medium"


class AudioTranscriptionResponse(BaseModel):
    detected_language: str
    original_transcript: str
    english_translation: str
    transcription_confidence: float = Field(ge=0.0, le=1.0)
    requires_human_review: bool = True
    unclear_audio: bool = False
    model_used: Optional[str] = None
    warning: Optional[str] = None


class LocationValidationResult(BaseModel):
    valid: bool
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_accuracy: Optional[float] = None
    resolved_address: Optional[str] = None
    accuracy_uncertain: bool = True
    status_label: str = "Location unavailable"
    note: Optional[str] = None


class AuthorityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    organization_name: str
    organization_type: str
    phone_number: str
    sms_enabled: bool
    email: Optional[str] = None
    latitude: float
    longitude: float
    service_area: str
    service_radius_km: float
    supported_incident_types: List[str]
    availability_status: str
    is_verified: bool
    is_active: bool
    last_verified_at: Optional[datetime] = None
    is_demo: bool
    created_at: datetime


class NearbyAuthorityOut(BaseModel):
    authority: AuthorityOut
    distance_km: float
    relevance_score: float
    selection_reason: str


class AuthorityCreateRequest(BaseModel):
    organization_name: str = Field(..., min_length=2, max_length=180)
    organization_type: str = Field(..., min_length=2, max_length=64)
    phone_number: str = Field(..., min_length=5, max_length=40)
    sms_enabled: bool = True
    email: Optional[str] = None
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    service_area: str = Field(..., min_length=2, max_length=200)
    service_radius_km: float = Field(default=50.0, gt=0, le=500)
    supported_incident_types: List[str] = Field(default_factory=list)
    availability_status: Literal["available", "busy", "unavailable"] = "available"
    is_verified: bool = True
    is_demo: bool = False


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    incident_id: UUID
    authority_id: Optional[UUID] = None
    channel: str
    recipient: str
    message: str
    provider_message_id: Optional[str] = None
    delivery_status: str
    is_simulated: bool
    attempt_count: int
    sent_at: Optional[datetime] = None
    delivered_at: Optional[datetime] = None
    error_message: Optional[str] = None
    authority: Optional[AuthorityOut] = None


class IncidentAssignmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    incident_id: UUID
    authority_id: UUID
    assigned_at: datetime
    acknowledged_at: Optional[datetime] = None
    assignment_status: str
    authority: Optional[AuthorityOut] = None


class AgentActionLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    incident_id: UUID
    action_name: str
    input_summary: Optional[str] = None
    output_summary: Optional[str] = None
    status: str
    error_message: Optional[str] = None
    created_at: datetime


class IncidentCreateRequest(BaseModel):
    description: str = Field(..., min_length=3, max_length=4000)
    original_transcript: Optional[str] = None
    translated_description: Optional[str] = None
    detected_language: Optional[str] = None
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    location_accuracy: Optional[float] = Field(default=None, ge=0.0)
    manual_location: Optional[str] = Field(default=None, max_length=400)
    idempotency_key: Optional[str] = Field(default=None, max_length=128)
    is_simulated: bool = False


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    incident_type: str = "other"
    original_description: str = ""
    translated_description: Optional[str] = None
    original_transcript: Optional[str] = None
    detected_language: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_accuracy: Optional[float] = None
    resolved_address: Optional[str] = None
    people_affected: Optional[int] = None
    people_trapped: Optional[int] = None
    injuries_reported: Optional[int] = None
    road_blocked: bool = False
    assistance_required: List[str] = Field(default_factory=list)
    ai_summary: Optional[str] = None
    ai_suggested_severity: Optional[str] = None
    confirmed_severity: Optional[str] = None
    ai_confidence: Optional[float] = None
    ai_error: Optional[str] = None
    status: str = "new"
    is_simulated: bool = False
    response_notes: Optional[str] = None
    corrected_by_human: bool = False
    reported_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    notifications: List[NotificationOut] = Field(default_factory=list)
    assignments: List[IncidentAssignmentOut] = Field(default_factory=list)
    agent_logs: List[AgentActionLogOut] = Field(default_factory=list)


class ReporterSubmissionResponse(BaseModel):
    """Minimal, clear confirmation returned to the citizen reporter."""

    incident_id: UUID
    message: str
    processed: bool
    incident_type: str
    detected_location: str
    location_accuracy_uncertain: bool
    notification_summary: str
    notified_authorities_count: int
    delivery_states: List[Dict[str, Any]]
    status: str
    reported_at: datetime


class AcknowledgeRequest(BaseModel):
    authority_id: Optional[UUID] = None
    confirmed_severity: Optional[SeverityLevel] = None
    notes: Optional[str] = None


class UpdateIncidentRequest(BaseModel):
    status: Optional[IncidentStatus] = None
    confirmed_severity: Optional[SeverityLevel] = None
    incident_type: Optional[DisasterType] = None
    people_affected: Optional[int] = Field(default=None, ge=0)
    people_trapped: Optional[int] = Field(default=None, ge=0)
    injuries_reported: Optional[int] = Field(default=None, ge=0)
    road_blocked: Optional[bool] = None
    response_notes: Optional[str] = None


class DashboardStatsOut(BaseModel):
    total_active_incidents: int
    new_incidents: int
    critical_incidents: int
    awaiting_acknowledgement: int
    resolved_incidents: int
    total_notifications_sent: int
    simulated_notifications: int
    failed_notifications: int


class SituationSummaryOut(BaseModel):
    generated_at: datetime
    summary: str
    ai_assisted: bool = True
    model_used: Optional[str] = None
    error: Optional[str] = None


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_name: str
    user_email: str
    role: str
