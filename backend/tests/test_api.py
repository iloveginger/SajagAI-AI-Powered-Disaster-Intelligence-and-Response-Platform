"""Comprehensive automated tests for Sajag AI Agentic Disaster Response Platform."""

import os
import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Ensure unit tests run against isolated in-memory SQLite even if host .env configures PostgreSQL
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["GEMINI_API_KEY"] = ""
os.environ["SMS_PROVIDER"] = "demo"
os.environ["DEMO_MODE"] = "true"
os.environ["ENABLE_REVERSE_GEOCODING"] = "false"

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.schemas import AudioTranscriptionResponse, GeminiIncidentAnalysisPayload  # noqa: E402
from app.seed import seed_demo_data  # noqa: E402
from app.services.sms import SMSResult  # noqa: E402


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("SMS_PROVIDER", "demo")
    monkeypatch.setenv("DEMO_MODE", "true")
    monkeypatch.setenv("ENABLE_REVERSE_GEOCODING", "false")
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
    seed_demo_data(seed_db)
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


def _login_responder(client: TestClient) -> dict:
    res = client.post(
        "/api/auth/login",
        json={"email": "responder@sajag.demo", "password": "demo-responder-123"},
    )
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_full_agentic_nepali_landslide_workflow_and_deduplication(client: TestClient):
    assert client.get("/api/incidents").status_code == 401
    headers = _login_responder(client)

    mock_ai = (
        GeminiIncidentAnalysisPayload(
            detected_language="Romanized Nepali",
            english_translation="A landslide occurred near our house. Three people are inside. The road is also blocked. We need urgent rescue.",
            incident_type="landslide",
            urgency="critical",
            confidence=0.92,
            summary="Reporter claims a landslide near their house trapped 3 people and blocked the road.",
            people_affected=None,
            people_trapped=3,
            injuries_reported=None,
            road_blocked=True,
            assistance_required=["rescue"],
        ),
        "gemini-2.5-flash",
        None,
    )

    payload = {
        "description": "Hamro ghar najik pahiro gayo. Tin jana manche bhitra chan. Bato pani banda cha. Hamilai chito uddhar chahiyo.",
        "latitude": 27.7915,
        "longitude": 85.8812,
        "location_accuracy": 25.0,
        "idempotency_key": "idem-sindhupalchok-1",
        "is_simulated": True,
    }

    with patch("app.agents.disaster_response_agent.analyze_report", return_value=mock_ai):
        res1 = client.post("/api/incidents", json=payload)
        res2 = client.post("/api/incidents", json=payload)

    assert res1.status_code == 201
    body = res1.json()
    incident_id = body["incident_id"]
    assert body["processed"] is True
    assert body["incident_type"] == "landslide"
    assert body["notified_authorities_count"] >= 2
    assert any(d["delivery_status"] == "simulated_sent" and d["is_simulated"] for d in body["delivery_states"])

    assert res2.status_code == 201
    assert res2.json()["incident_id"] == incident_id

    detail = client.get(f"/api/incidents/{incident_id}", headers=headers).json()
    assert detail["detected_language"] == "Romanized Nepali"
    assert detail["people_trapped"] == 3
    assert detail["road_blocked"] is True
    assert detail["confirmed_severity"] is None
    assert len(detail["agent_logs"]) >= 5
    sms_notifs = [n for n in detail["notifications"] if n["channel"] == "sms"]
    assert len(sms_notifs) == body["notified_authorities_count"]

    ack_res = client.post(
        f"/api/incidents/{incident_id}/acknowledge",
        json={"confirmed_severity": "critical", "notes": "Dispatching Barhabise team."},
        headers=headers,
    )
    assert ack_res.status_code == 200
    assert ack_res.json()["status"] == "acknowledged"
    assert ack_res.json()["confirmed_severity"] == "critical"

    stats = client.get("/api/dashboard/stats", headers=headers).json()
    assert stats["total_active_incidents"] == 1
    assert stats["critical_incidents"] == 1
    assert stats["simulated_notifications"] >= 2

    # Nearby authorities lookup & human corrections + situation summary
    nearby = client.get(
        "/api/authorities/nearby",
        params={"latitude": 27.7915, "longitude": 85.8812, "incident_type": "landslide"},
        headers=headers,
    )
    assert nearby.status_code == 200
    assert len(nearby.json()) >= 2

    patch_res = client.patch(
        f"/api/incidents/{incident_id}/status",
        json={
            "status": "responding",
            "people_trapped": 4,
            "response_notes": "Field team corrected trapped count to 4.",
        },
        headers=headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "responding"
    assert patch_res.json()["people_trapped"] == 4
    assert patch_res.json()["corrected_by_human"] is True

    sitrep = client.post("/api/dashboard/situation-summary", headers=headers)
    assert sitrep.status_code == 200
    assert sitrep.json()["ai_assisted"] is True


def test_location_denied_gemini_failure_and_no_matching_authority(client: TestClient):
    headers = _login_responder(client)

    res = client.post(
        "/api/incidents",
        json={
            "description": "Pani badhyo ghar bhitra",
            "manual_location": "Remote Ward 9, Dolpa",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["processed"] is True
    assert data["location_accuracy_uncertain"] is True
    assert data["notified_authorities_count"] == 0
    assert data["status"] == "pending_review"

    detail = client.get(f"/api/incidents/{data['incident_id']}", headers=headers).json()
    assert detail["latitude"] is None
    assert detail["longitude"] is None
    assert detail["resolved_address"] == "Remote Ward 9, Dolpa"
    assert detail["ai_error"] is not None

    far_res = client.post(
        "/api/incidents",
        json={
            "description": "Landslide near remote trail",
            "latitude": 29.95,
            "longitude": 81.20,
            "location_accuracy": 30.0,
        },
    )
    assert far_res.status_code == 201
    assert far_res.json()["notified_authorities_count"] == 0
    assert far_res.json()["status"] == "pending_review"


def test_sms_failure_is_recorded_honestly_without_faking_delivery(client: TestClient):
    headers = _login_responder(client)
    failed_sms = SMSResult(
        success=False,
        delivery_status="failed",
        is_simulated=False,
        error_message="Simulated gateway timeout",
    )

    with patch("app.services.notification.send_sms", return_value=failed_sms):
        res = client.post(
            "/api/incidents",
            json={
                "description": "Big fire near Barhabise market",
                "latitude": 27.7915,
                "longitude": 85.8812,
                "location_accuracy": 20.0,
            },
        )
    assert res.status_code == 201
    body = res.json()
    assert "failed" in body["notification_summary"].lower()

    notifs = client.get(f"/api/incidents/{body['incident_id']}/notifications", headers=headers).json()
    sms_rows = [n for n in notifs if n["channel"] == "sms"]
    assert len(sms_rows) >= 1
    assert all(n["delivery_status"] == "failed" for n in sms_rows)
    assert all(n["attempt_count"] == 2 for n in sms_rows)


def test_audio_failure_and_mock_transcription(client: TestClient):
    bad = client.post("/api/audio/transcribe", files={"audio": ("bad.txt", b"abc", "text/plain")})
    assert bad.status_code == 400

    unconfigured = client.post(
        "/api/audio/transcribe",
        files={"audio": ("alert.webm", b"webm-bytes", "audio/webm")},
    )
    assert unconfigured.status_code == 503

    mock_audio = AudioTranscriptionResponse(
        detected_language="Nepali",
        original_transcript="हाम्रो घर नजिक पहिरो गयो",
        english_translation="A landslide occurred near our home",
        transcription_confidence=0.9,
        requires_human_review=True,
        unclear_audio=False,
        model_used="gemini-2.5-flash",
    )
    with patch("app.modules.audio_router.transcribe_audio_with_gemini", return_value=mock_audio):
        ok = client.post(
            "/api/audio/transcribe",
            files={"audio": ("alert.webm", b"webm-bytes", "audio/webm")},
        )
    assert ok.status_code == 200
    assert ok.json()["detected_language"] == "Nepali"


def test_health_check_endpoint(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["service"] == "Sajag AI"
    assert "demo_mode" in data
    assert "gemini_configured" in data


def test_authorities_crud_and_safety_rules(client: TestClient):
    headers = _login_responder(client)

    # 1. List authorities
    list_res = client.get("/api/authorities", headers=headers)
    assert list_res.status_code == 200
    auths = list_res.json()
    assert len(auths) >= 6

    # 2. Create verified authority
    create_res = client.post(
        "/api/authorities",
        json={
            "organization_name": "[TEST] Dolakha Emergency Volunteer Group",
            "organization_type": "rescue",
            "phone_number": "+977-9800000999",
            "sms_enabled": True,
            "latitude": 27.67,
            "longitude": 86.03,
            "service_area": "Dolakha District",
            "service_radius_km": 40.0,
            "supported_incident_types": ["landslide", "earthquake"],
            "is_verified": True,
            "is_demo": True,
        },
        headers=headers,
    )
    assert create_res.status_code == 201
    created_id = create_res.json()["id"]

    # 3. Duplicate name should be rejected with 409
    dup_res = client.post(
        "/api/authorities",
        json={
            "organization_name": "[TEST] Dolakha Emergency Volunteer Group",
            "organization_type": "rescue",
            "phone_number": "+977-9800000999",
            "sms_enabled": True,
            "latitude": 27.67,
            "longitude": 86.03,
            "service_area": "Dolakha District",
            "service_radius_km": 40.0,
            "supported_incident_types": ["landslide"],
            "is_verified": True,
            "is_demo": True,
        },
        headers=headers,
    )
    assert dup_res.status_code == 409

    # 4. Nearby lookup finds the new authority
    nearby_res = client.get(
        "/api/authorities/nearby",
        params={"latitude": 27.67, "longitude": 86.03, "incident_type": "landslide"},
        headers=headers,
    )
    assert nearby_res.status_code == 200
    matched_ids = [m["authority"]["id"] for m in nearby_res.json()]
    assert created_id in matched_ids


def test_twilio_refuses_official_nepalese_emergency_shortcodes():
    from app.services.sms import TwilioSMSProvider

    provider = TwilioSMSProvider(account_sid="AC123", auth_token="tok456", sender_id="SAJAGAI")
    for blocked_num in ["100", "1114", "101", "+977100", "+9771114"]:
        res = provider.send(blocked_num, "Test message")
        assert res.success is False
        assert res.delivery_status == "failed"
        assert "protected emergency shortcode" in res.error_message

