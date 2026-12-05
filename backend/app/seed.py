"""Seed DEMO DATA emergency authorities and demo responder user (never real emergency numbers)."""

from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Authority, User
from app.services.auth import hash_password

DEMO_AUTHORITIES = [
    {
        "organization_name": "[DEMO DATA] Sindhupalchok District Disaster Management Unit",
        "organization_type": "disaster_management",
        "phone_number": "+977-9800000101",
        "sms_enabled": True,
        "email": "sindhupalchok-ddmc@demo.sajag.local",
        "latitude": 27.7850,
        "longitude": 85.8900,
        "service_area": "Sindhupalchok & Barhabise Corridor",
        "service_radius_km": 60.0,
        "supported_incident_types": ["landslide", "flood", "earthquake", "other"],
        "availability_status": "available",
        "is_verified": True,
        "is_active": True,
        "is_demo": True,
    },
    {
        "organization_name": "[DEMO DATA] Barhabise Area Police & Rescue Post",
        "organization_type": "police",
        "phone_number": "+977-9800000102",
        "sms_enabled": True,
        "email": "barhabise-police@demo.sajag.local",
        "latitude": 27.7920,
        "longitude": 85.8825,
        "service_area": "Barhabise & Araniko Highway",
        "service_radius_km": 45.0,
        "supported_incident_types": ["landslide", "flood", "fire", "earthquake", "other"],
        "availability_status": "available",
        "is_verified": True,
        "is_active": True,
        "is_demo": True,
    },
    {
        "organization_name": "[DEMO DATA] Chautara Emergency Medical Response Team",
        "organization_type": "medical",
        "phone_number": "+977-9800000103",
        "sms_enabled": True,
        "email": "chautara-medical@demo.sajag.local",
        "latitude": 27.7715,
        "longitude": 85.7145,
        "service_area": "Sindhupalchok Medical Zone",
        "service_radius_km": 55.0,
        "supported_incident_types": ["landslide", "flood", "earthquake", "fire", "other"],
        "availability_status": "available",
        "is_verified": True,
        "is_active": True,
        "is_demo": True,
    },
    {
        "organization_name": "[DEMO DATA] Kathmandu Valley Fire & Rescue Station",
        "organization_type": "fire_rescue",
        "phone_number": "+977-9800000201",
        "sms_enabled": True,
        "email": "ktm-fire@demo.sajag.local",
        "latitude": 27.7050,
        "longitude": 85.3120,
        "service_area": "Kathmandu Valley",
        "service_radius_km": 40.0,
        "supported_incident_types": ["fire", "earthquake", "landslide", "other"],
        "availability_status": "available",
        "is_verified": True,
        "is_active": True,
        "is_demo": True,
    },
    {
        "organization_name": "[DEMO DATA] Kathmandu Valley Police Emergency Desk",
        "organization_type": "police",
        "phone_number": "+977-9800000202",
        "sms_enabled": True,
        "email": "ktm-police@demo.sajag.local",
        "latitude": 27.7172,
        "longitude": 85.3240,
        "service_area": "Kathmandu, Lalitpur, Bhaktapur",
        "service_radius_km": 45.0,
        "supported_incident_types": ["flood", "landslide", "earthquake", "fire", "other"],
        "availability_status": "available",
        "is_verified": True,
        "is_active": True,
        "is_demo": True,
    },
    {
        "organization_name": "[DEMO DATA] Narayangadh Highway & Flood Rescue Unit",
        "organization_type": "disaster_management",
        "phone_number": "+977-9800000301",
        "sms_enabled": True,
        "email": "chitwan-rescue@demo.sajag.local",
        "latitude": 27.7000,
        "longitude": 84.4333,
        "service_area": "Chitwan & Mugling Corridor",
        "service_radius_km": 65.0,
        "supported_incident_types": ["landslide", "flood", "earthquake", "other"],
        "availability_status": "available",
        "is_verified": True,
        "is_active": True,
        "is_demo": True,
    },
    {
        "organization_name": "[DEMO DATA] Saptari Koshi Flood Response Unit",
        "organization_type": "disaster_management",
        "phone_number": "+977-9800000401",
        "sms_enabled": True,
        "email": "saptari-flood@demo.sajag.local",
        "latitude": 26.5400,
        "longitude": 86.7500,
        "service_area": "Saptari & Eastern Terai",
        "service_radius_km": 75.0,
        "supported_incident_types": ["flood", "other"],
        "availability_status": "available",
        "is_verified": True,
        "is_active": True,
        "is_demo": True,
    },
]


def seed_demo_data(db: Session) -> None:
    """Seed demo authorities and demo responder login idempotently."""
    settings = get_settings()
    now = datetime.now(timezone.utc)

    existing_names = {row[0] for row in db.query(Authority.organization_name).all()}
    for item in DEMO_AUTHORITIES:
        if item["organization_name"] not in existing_names:
            db.add(Authority(**item, last_verified_at=now))

    if settings.demo_mode:
        demo_email = "responder@sajag.demo"
        existing_user = db.query(User).filter(User.email == demo_email).first()
        if not existing_user:
            db.add(
                User(
                    name="Demo Duty Responder",
                    email=demo_email,
                    password_hash=hash_password("demo-responder-123"),
                    role="responder",
                )
            )

    db.commit()
