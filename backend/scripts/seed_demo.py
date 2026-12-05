"""Seed clearly labeled simulated Nepal flood/landslide demo incidents."""

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.models import Incident  # noqa: E402
from app.seed import ensure_default_teams  # noqa: E402
from app.services.incidents import create_incident_record  # noqa: E402

SIMULATED_INCIDENTS = [
    {
        "title": "[SIMULATED DEMO] Landslide near Barhabise trapping 3 people",
        "description": (
            "Hamro ghar najik pahiro gayo. Tin jana manche bhitra chan. "
            "Bato pani banda cha. Hamilai chito uddhar chahiyo."
        ),
        "incident_type": "landslide",
        "latitude": 27.7915,
        "longitude": 85.8812,
        "address": "Barhabise, Sindhupalchok (Simulated Demo)",
        "people_affected": 8,
        "people_trapped": 3,
        "road_blocked": True,
        "assistance_required": ["rescue", "medical_assistance"],
        "detected_language": "Romanized Nepali",
        "is_simulated": True,
    },
    {
        "title": "[SIMULATED DEMO] Koshi tributary flash flood in Saptari",
        "description": (
            "Severe monsoon flooding has entered 18 houses in Tilathi Koiladi. "
            "Families are stranded on rooftops and need clean drinking water, food packets, and rescue boats."
        ),
        "incident_type": "flood",
        "latitude": 26.5284,
        "longitude": 86.7845,
        "address": "Tilathi Koiladi, Saptari (Simulated Demo)",
        "people_affected": 65,
        "people_trapped": 0,
        "road_blocked": True,
        "assistance_required": ["rescue", "drinking_water", "food", "temporary_shelter"],
        "detected_language": "English",
        "is_simulated": True,
    },
    {
        "title": "[SIMULATED DEMO] Mugling-Narayangadh Highway Slope Failure",
        "description": (
            "मुग्लिन नजिकै पहिरो खसेर राजमार्ग दुईतर्फी अवरुद्ध भएको छ। यात्रुहरू अलपत्र छन्।"
        ),
        "incident_type": "landslide",
        "latitude": 27.8548,
        "longitude": 84.5597,
        "address": "Mugling Highway Corridor, Chitwan (Simulated Demo)",
        "people_affected": 40,
        "people_trapped": 0,
        "road_blocked": True,
        "assistance_required": ["rescue", "drinking_water"],
        "detected_language": "Nepali (Devanagari)",
        "is_simulated": True,
    },
]


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        ensure_default_teams(db)
        existing_titles = {row[0] for row in db.query(Incident.title).all()}
        created_count = 0
        for item in SIMULATED_INCIDENTS:
            if item["title"] in existing_titles:
                continue
            create_incident_record(db, **item)
            created_count += 1
        print(f"Demo seed complete: {created_count} simulated incident(s) added.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
