"""Automated tests for Sajag AI FastAPI backend."""

import io
import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.schemas import (  # noqa: E402
    AudioTranscriptionResponse,
    GeminiIncidentAnalysisPayload,
    SituationReportAIContent,
)
from app.seed import ensure_default_teams  # noqa: E402


def _make_test_png_bytes() -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (64, 64), color=(140, 90, 60))
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("UPLOAD_DIR", str(tmp_path / "uploads"))
    monkeypatch.setenv("GEMINI_API_KEY", "")
    from app.config import get_settings

    get_settings.cache_clear()

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    seed_db = TestingSessionLocal()
    ensure_default_teams(seed_db)
    seed_db.close()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_health_and_default_teams(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    teams_res = client.get("/api/teams")
    assert teams_res.status_code == 200
    teams = teams_res.json()
    assert len(teams) >= 5
    assert all(t["availability_status"] == "available" for t in teams)


def test_create_nepali_incident_and_responder_workflow(client: TestClient):
    mock_ai = (
        GeminiIncidentAnalysisPayload(
            incident_type="landslide",
            suggested_severity="critical",
            summary="Citizen reports a landslide near their home with 3 people trapped and road access blocked.",
            people_affected=None,
            people_trapped=3,
            road_blocked=True,
            assistance_required=["rescue_team"],
            visual_observations=["Mud and debris visible on slope (does not independently confirm trapped individuals)"],
            reported_facts=["Landslide near home", "3 people reported trapped", "Road blocked", "Urgent rescue requested"],
            missing_information=["Exact ward/tole name"],
            confidence=0.89,
            requires_human_review=True,
        ),
        "gemini-2.5-flash",
        None,
    )

    with patch("app.services.incidents.analyze_incident_with_gemini", return_value=mock_ai):
        res = client.post(
            "/api/incidents",
            data={
                "description": "Hamro ghar najik pahiro gayo. Tin jana manche bhitra chan. Bato pani banda cha. Hamilai chito uddhar chahiyo.",
                "incident_type": "landslide",
                "latitude": "27.7915",
                "longitude": "85.8812",
                "address": "Barhabise, Sindhupalchok",
                "assistance_required": '["rescue"]',
                "is_simulated": "true",
            },
            files={"image": ("landslide.png", _make_test_png_bytes(), "image/png")},
        )

    assert res.status_code == 201
    created = res.json()
    incident_id = created["id"]
    assert created["status"] == "pending"
    assert created["confirmed_severity"] is None
    assert created["image_url"].startswith("/uploads/images/")
    assert created["ai_analysis"]["predicted_type"] == "landslide"
    assert created["ai_analysis"]["suggested_severity"] == "critical"
    assert created["ai_analysis"]["requires_human_review"] is True
    assert created["ai_analysis"]["extracted_information"]["people_trapped"] == 3
    assert created["ai_analysis"]["extracted_information"]["road_blocked"] is True

    # Filter checks
    filtered = client.get("/api/incidents", params={"incident_type": "landslide", "severity": "critical"})
    assert filtered.status_code == 200
    assert len(filtered.json()) == 1

    # Verify incident (human sets confirmed severity)
    verify_res = client.patch(
        f"/api/incidents/{incident_id}/verify",
        json={"action": "verify", "confirmed_severity": "critical"},
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["status"] == "verified"
    assert verify_res.json()["confirmed_severity"] == "critical"

    # Assign a rescue team
    teams = client.get("/api/teams").json()
    team_id = teams[0]["id"]
    assign_res = client.post(f"/api/incidents/{incident_id}/assign", json={"team_id": team_id})
    assert assign_res.status_code == 200
    assert assign_res.json()["status"] == "assigned"
    assert len(assign_res.json()["assignments"]) == 1

    teams_after_assign = client.get("/api/teams").json()
    deployed_team = next(t for t in teams_after_assign if t["id"] == team_id)
    assert deployed_team["availability_status"] == "deployed"
    assert len(deployed_team["assigned_incidents"]) == 1

    # Stats check uses real DB values
    stats = client.get("/api/dashboard/stats").json()
    assert stats["total_incidents"] == 1
    assert stats["assigned_incidents"] == 1
    assert stats["landslide_incidents"] == 1
    assert stats["reported_trapped_people"] == 3
    assert stats["reported_road_blockages"] == 1

    # Situation report check
    mock_sitrep = (
        SituationReportAIContent(
            situation_overview="1 active landslide incident in Sindhupalchok with 3 trapped individuals.",
            important_incidents_requiring_review=[],
            resource_shortages_mentioned=["Rescue team needed"],
            suggested_operator_actions=["Coordinate Sindhupalchok road clearance."],
        ),
        "gemini-2.5-flash",
        None,
    )
    with patch("app.services.incidents.generate_situation_report_with_gemini", return_value=mock_sitrep):
        sitrep_res = client.post("/api/dashboard/situation-report")
    assert sitrep_res.status_code == 200
    assert sitrep_res.json()["ai_assisted"] is True
    assert sitrep_res.json()["stats"]["reported_trapped_people"] == 3

    # Mark incident resolved -> frees assigned team
    resolve_res = client.patch(
        f"/api/incidents/{incident_id}/status",
        json={"status": "resolved"},
    )
    assert resolve_res.status_code == 200
    assert resolve_res.json()["status"] == "resolved"

    teams_after_resolve = client.get("/api/teams").json()
    freed_team = next(t for t in teams_after_resolve if t["id"] == team_id)
    assert freed_team["availability_status"] == "available"
    assert freed_team["assigned_incidents"] == []


def test_gemini_failure_fallback_and_bad_image_rejected(client: TestClient):
    # Bad image MIME
    bad_res = client.post(
        "/api/incidents",
        data={"description": "Flooding near Koshi river", "incident_type": "flood"},
        files={"image": ("notes.txt", b"not an image", "text/plain")},
    )
    assert bad_res.status_code == 400

    # Gemini API failure fallback (no API key configured)
    res = client.post(
        "/api/incidents",
        data={"description": "River water entering homes in Saptari", "incident_type": "flood"},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["ai_analysis"]["requires_human_review"] is True
    assert data["ai_analysis"]["analysis_error"] is not None


def test_audio_transcription_validation_and_mock(client: TestClient):
    # Unsupported MIME
    bad_audio = client.post(
        "/api/audio/transcribe",
        files={"audio": ("bad.txt", b"hello", "text/plain")},
    )
    assert bad_audio.status_code == 400

    # Missing API key -> 503 (never fakes transcription)
    unconfigured = client.post(
        "/api/audio/transcribe",
        files={"audio": ("voice.webm", b"fake-webm-bytes", "audio/webm")},
    )
    assert unconfigured.status_code == 503

    # Mocked successful Gemini audio response
    mock_audio_resp = AudioTranscriptionResponse(
        detected_language="Nepali",
        original_transcript="हाम्रो घर नजिक पहिरो गयो। तीन जना मान्छे भित्र छन्।",
        english_translation="A landslide occurred near our house. Three people are inside.",
        transcription_confidence=0.91,
        requires_human_review=True,
        model_used="gemini-2.5-flash",
        unclear_audio=False,
    )
    with patch("app.routers.audio.transcribe_audio_with_gemini", return_value=mock_audio_resp):
        ok_res = client.post(
            "/api/audio/transcribe",
            files={"audio": ("voice.webm", b"fake-webm-bytes", "audio/webm")},
            data={"consent_to_store": "false"},
        )
    assert ok_res.status_code == 200
    body = ok_res.json()
    assert body["detected_language"] == "Nepali"
    assert body["requires_human_review"] is True
    assert body["audio_url"] is None
