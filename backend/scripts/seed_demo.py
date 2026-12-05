"""Optional demo script to seed a simulated Sindhupalchok landslide incident via the agent workflow."""

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.agents.disaster_response_agent import DisasterResponseAgent  # noqa: E402
from app.database import SessionLocal, engine  # noqa: E402
from app.migrations import run_migrations  # noqa: E402
from app.schemas import IncidentCreateRequest  # noqa: E402
from app.seed import seed_demo_data  # noqa: E402


def main() -> None:
    run_migrations(engine)
    db = SessionLocal()
    try:
        seed_demo_data(db)
        agent = DisasterResponseAgent()
        result = agent.process_emergency_report(
            db,
            IncidentCreateRequest(
                description=(
                    "Hamro ghar najik pahiro gayo. Tin jana manche bhitra chan. "
                    "Bato pani banda cha. Hamilai chito uddhar chahiyo."
                ),
                latitude=27.7915,
                longitude=85.8812,
                location_accuracy=25.0,
                manual_location="Barhabise, Sindhupalchok",
                idempotency_key="demo-sindhupalchok-landslide-001",
                is_simulated=True,
            ),
        )
        print(
            f"Demo incident processed: id={result.incident_id} type={result.incident_type} "
            f"notified={result.notified_authorities_count} summary='{result.notification_summary}'"
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()
