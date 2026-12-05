"""Seed default response teams and clearly labeled simulated demo incidents."""

from sqlalchemy.orm import Session

from app.models import ResponseTeam

DEFAULT_TEAMS = [
    ("Nepal Rapid Rescue Alpha", "Search & Rescue", "available"),
    ("Kathmandu Medical Response Unit", "Medical Emergency", "available"),
    ("Sindhupalchok Mountain SAR", "Landslide & High-Altitude Rescue", "available"),
    ("Terai Flood Boat Team", "Swift Water & Flood Rescue", "available"),
    ("Highway Clearance Engineering Unit", "Road Clearance & Infrastructure", "available"),
]


def ensure_default_teams(db: Session) -> None:
    """Idempotently seed baseline Nepal emergency response teams."""
    existing_names = {row[0] for row in db.query(ResponseTeam.team_name).all()}
    added = False
    for name, team_type, status in DEFAULT_TEAMS:
        if name not in existing_names:
            db.add(
                ResponseTeam(
                    team_name=name,
                    team_type=team_type,
                    availability_status=status,
                )
            )
            added = True
    if added:
        db.commit()
