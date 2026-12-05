"""Pydantic schemas for API requests, responses, and Gemini structured outputs."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

IncidentType = Literal["flood", "landslide", "other"]
AIPredictedType = Literal["flood", "landslide", "other", "uncertain"]
SeverityLevel = Literal["low", "medium", "high", "critical"]
IncidentStatus = Literal["pending", "verified", "assigned", "resolved", "rejected"]
TeamAvailability = Literal["available", "deployed", "unavailable"]
AssignmentStatus = Literal["active", "completed", "cancelled"]


class GeminiIncidentAnalysisPayload(BaseModel):
    """Structured JSON schema expected from Gemini multimodal analysis."""

    incident_type: AIPredictedType = "uncertain"
    suggested_severity: SeverityLevel = "medium"
    summary: str = Field(..., min_length=1)
    people_affected: Optional[int] = Field(default=None, ge=0)
    people_trapped: Optional[int] = Field(default=None, ge=0)
    road_blocked: Optional[bool] = None
    assistance_required: List[str] = Field(default_factory=list)
    visual_observations: List[str] = Field(default_factory=list)
    reported_facts: List[str] = Field(default_factory=list)
    missing_information: List[str] = Field(default_factory=list)
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    requires_human_review: bool = True

    @field_validator("requires_human_review", mode="before")
    @classmethod
    def enforce_human_review(cls, _value: Any) -> bool:
        # AI safety rule: all AI-generated assessments must require human review.
        return True


class AudioTranscriptionResponse(BaseModel):
    """Structured response for voice transcription & translation."""

    detected_language: str
    original_transcript: str
    english_translation: str
    transcription_confidence: float = Field(ge=0.0, le=1.0)
    requires_human_review: bool = True
    audio_url: Optional[str] = None
    model_used: Optional[str] = None
    unclear_audio: bool = False
    warning: Optional[str] = None


class AIAnalysisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    incident_id: UUID
    predicted_type: str
    suggested_severity: str
    summary: str
    confidence: float
    extracted_information: Dict[str, Any]
    missing_information: List[str]
    requires_human_review: bool
    model_name: Optional[str] = None
    analysis_error: Optional[str] = None
    created_at: datetime


class TeamSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    team_name: str
    team_type: str
    availability_status: str
    created_at: datetime


class AssignmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    incident_id: UUID
    team_id: UUID
    assigned_at: datetime
    assignment_status: str
    team: Optional[TeamSummaryOut] = None


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    description: str
    original_transcript: Optional[str] = None
    translated_description: Optional[str] = None
    detected_language: Optional[str] = None
    audio_url: Optional[str] = None
    incident_type: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    address: Optional[str] = None
    people_affected: Optional[int] = None
    people_trapped: Optional[int] = None
    road_blocked: bool
    assistance_required: List[str]
    image_url: Optional[str] = None
    status: str
    confirmed_severity: Optional[str] = None
    is_simulated: bool = False
    reported_by: Optional[UUID] = None
    created_at: datetime
    updated_at: datetime
    ai_analysis: Optional[AIAnalysisOut] = None
    assignments: List[AssignmentOut] = Field(default_factory=list)


class VerifyIncidentRequest(BaseModel):
    action: Literal["verify", "reject"]
    confirmed_severity: Optional[SeverityLevel] = None
    notes: Optional[str] = None


class UpdateStatusRequest(BaseModel):
    status: IncidentStatus
    confirmed_severity: Optional[SeverityLevel] = None


class AssignTeamRequest(BaseModel):
    team_id: UUID


class TeamCreateRequest(BaseModel):
    team_name: str = Field(..., min_length=2, max_length=120)
    team_type: str = Field(..., min_length=2, max_length=64)
    availability_status: TeamAvailability = "available"


class TeamIncidentBrief(BaseModel):
    id: UUID
    title: str
    status: str
    confirmed_severity: Optional[str] = None
    address: Optional[str] = None
    incident_type: str


class TeamOut(BaseModel):
    id: UUID
    team_name: str
    team_type: str
    availability_status: str
    created_at: datetime
    assigned_incidents: List[TeamIncidentBrief] = Field(default_factory=list)


class DashboardStatsOut(BaseModel):
    total_incidents: int
    pending_verification: int
    verified_incidents: int
    critical_ai_suggested: int
    assigned_incidents: int
    resolved_incidents: int
    rejected_incidents: int
    flood_incidents: int
    landslide_incidents: int
    other_incidents: int
    reported_road_blockages: int
    reported_trapped_people: int
    reported_affected_people: int
    requested_assistance_counts: Dict[str, int]


class SituationReportAIContent(BaseModel):
    """Structured AI narrative generated from real database aggregates."""

    situation_overview: str
    important_incidents_requiring_review: List[str] = Field(default_factory=list)
    resource_shortages_mentioned: List[str] = Field(default_factory=list)
    suggested_operator_actions: List[str] = Field(default_factory=list)


class SituationReportOut(BaseModel):
    generated_at: datetime
    ai_assisted: bool = True
    unverified_notice: str = (
        "AI-assisted and unverified operational summary. "
        "Numerical metrics come from the database; all recommendations require human operator review."
    )
    model_used: Optional[str] = None
    ai_error: Optional[str] = None
    stats: DashboardStatsOut
    report: SituationReportAIContent
