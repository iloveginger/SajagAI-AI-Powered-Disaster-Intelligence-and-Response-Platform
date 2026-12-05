"""Location validation and optional reverse geocoding service."""

import logging
from typing import Optional

import httpx

from app.config import get_settings
from app.schemas import LocationValidationResult

logger = logging.getLogger(__name__)


def reverse_geocode(latitude: float, longitude: float) -> Optional[str]:
    """Attempt reverse geocoding via OpenStreetMap Nominatim when enabled."""
    settings = get_settings()
    if not settings.enable_reverse_geocoding:
        return None
    try:
        with httpx.Client(timeout=3.5) as client:
            resp = client.get(
                "https://nominatim.openstreetmap.org/reverse",
                params={"format": "jsonv2", "lat": latitude, "lon": longitude},
                headers={"User-Agent": "SajagAI-DisasterResponse/0.2"},
            )
            if resp.status_code == 200:
                data = resp.json()
                return data.get("display_name")
    except Exception as exc:  # noqa: BLE001
        logger.debug("Reverse geocoding skipped/failed: %s", exc)
    return None


def validate_location(
    *,
    latitude: Optional[float],
    longitude: Optional[float],
    location_accuracy: Optional[float] = None,
    manual_location: Optional[str] = None,
) -> LocationValidationResult:
    """Validate browser GPS or manual location fallback without ever inventing coordinates."""
    manual_clean = (manual_location or "").strip() or None

    if latitude is None or longitude is None:
        if manual_clean:
            return LocationValidationResult(
                valid=True,
                latitude=None,
                longitude=None,
                location_accuracy=None,
                resolved_address=manual_clean,
                accuracy_uncertain=True,
                status_label="Manual location provided (GPS unavailable)",
                note="No GPS coordinates supplied; relying on reporter's written location.",
            )
        return LocationValidationResult(
            valid=False,
            latitude=None,
            longitude=None,
            location_accuracy=None,
            resolved_address=None,
            accuracy_uncertain=True,
            status_label="Location unavailable",
            note="Neither GPS coordinates nor manual location were provided.",
        )

    if not (-90.0 <= latitude <= 90.0) or not (-180.0 <= longitude <= 180.0):
        return LocationValidationResult(
            valid=False,
            latitude=None,
            longitude=None,
            location_accuracy=None,
            resolved_address=manual_clean,
            accuracy_uncertain=True,
            status_label="Invalid coordinates",
            note="Provided coordinates fell outside valid latitude/longitude bounds.",
        )

    uncertain = location_accuracy is None or location_accuracy > 500.0
    geocoded = reverse_geocode(latitude, longitude)
    resolved = geocoded or manual_clean or f"{latitude:.5f}, {longitude:.5f}"

    return LocationValidationResult(
        valid=True,
        latitude=latitude,
        longitude=longitude,
        location_accuracy=location_accuracy,
        resolved_address=resolved,
        accuracy_uncertain=uncertain,
        status_label="Location detected" if not uncertain else "Location detected (approximate)",
        note=(
            f"GPS accuracy ~{round(location_accuracy)}m."
            if location_accuracy is not None
            else "GPS accuracy unknown; verify exact spot with reporter."
        ),
    )
