"""Geographic and capability-based matching against verified emergency authorities."""

import math
from dataclasses import dataclass
from typing import List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models import Authority


@dataclass
class MatchedAuthority:
    authority: Authority
    distance_km: float
    relevance_score: float
    selection_reason: str


DISASTER_PREFERRED_ORG_TYPES = {
    "landslide": {"disaster_management", "police", "rescue", "medical"},
    "flood": {"disaster_management", "police", "rescue", "medical"},
    "earthquake": {"disaster_management", "police", "rescue", "medical", "fire_rescue"},
    "fire": {"fire_rescue", "police", "medical", "disaster_management"},
    "other": {"police", "disaster_management", "medical"},
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def find_nearest_authorities(
    db: Session,
    *,
    incident_type: str,
    latitude: Optional[float],
    longitude: Optional[float],
    injuries_reported: Optional[int] = None,
    people_trapped: Optional[int] = None,
    assistance_required: Optional[List[str]] = None,
    limit: int = 3,
) -> Tuple[List[MatchedAuthority], str]:
    """Find verified, active, relevant authorities without inventing any records."""
    candidates = (
        db.query(Authority)
        .filter(Authority.is_verified.is_(True), Authority.is_active.is_(True))
        .all()
    )

    if not candidates:
        return [], "No verified active emergency organizations exist in the database."

    if latitude is None or longitude is None:
        return (
            [],
            "Incident has no GPS coordinates; cannot perform distance-based authority matching. Flagged for human triage.",
        )

    preferred_types = set(
        DISASTER_PREFERRED_ORG_TYPES.get(incident_type, DISASTER_PREFERRED_ORG_TYPES["other"])
    )
    needs_medical = bool(injuries_reported and injuries_reported > 0) or any(
        "med" in item.lower() for item in (assistance_required or [])
    )
    needs_rescue = bool(people_trapped and people_trapped > 0) or any(
        "rescue" in item.lower() for item in (assistance_required or [])
    )

    scored: List[MatchedAuthority] = []
    for auth in candidates:
        if auth.availability_status == "unavailable":
            continue

        dist = haversine_km(latitude, longitude, auth.latitude, auth.longitude)
        if dist > auth.service_radius_km:
            continue

        supported = {t.lower() for t in (auth.supported_incident_types or [])}
        org_type = auth.organization_type.lower()

        supports_incident = incident_type.lower() in supported or "all" in supported
        matches_org_role = org_type in preferred_types

        if not supports_incident and not matches_org_role:
            continue

        reasons: List[str] = [f"{dist:.1f} km away within {auth.service_area} ({auth.service_radius_km:.0f} km radius)"]
        score = max(0.0, 100.0 - dist)

        if supports_incident:
            score += 40.0
            reasons.append(f"supports '{incident_type}' incidents")
        if matches_org_role:
            score += 20.0
            reasons.append(f"role '{auth.organization_type}' matches response profile")
        if needs_medical and org_type == "medical":
            score += 35.0
            reasons.append("prioritized for reported injuries/medical need")
        if needs_rescue and org_type in {"rescue", "disaster_management", "fire_rescue"}:
            score += 25.0
            reasons.append("prioritized for trapped/rescue need")
        if auth.availability_status == "available":
            score += 15.0
        elif auth.availability_status == "busy":
            score -= 15.0
            reasons.append("currently marked busy")

        scored.append(
            MatchedAuthority(
                authority=auth,
                distance_km=round(dist, 2),
                relevance_score=round(score, 2),
                selection_reason="; ".join(reasons),
            )
        )

    scored.sort(key=lambda item: (-item.relevance_score, item.distance_km))

    if not scored:
        return (
            [],
            "No verified active authority covers this coordinate radius and incident profile. Flagged for responder review.",
        )

    selected: List[MatchedAuthority] = []
    seen_types: set[str] = set()
    # Prefer diversity across organization types first (e.g., disaster_management + police + medical)
    for item in scored:
        if len(selected) >= limit:
            break
        if item.authority.organization_type not in seen_types:
            selected.append(item)
            seen_types.add(item.authority.organization_type)
    for item in scored:
        if len(selected) >= limit:
            break
        if item not in selected:
            selected.append(item)

    summary = f"Matched {len(selected)} verified authority unit(s) by coverage, role fit, and proximity."
    return selected, summary
