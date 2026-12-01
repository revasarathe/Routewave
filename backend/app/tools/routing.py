"""Tool B — Route Intelligence (OSRM) and Geocoding (OpenStreetMap Nominatim)."""

from datetime import datetime, timezone
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

import httpx
from pydantic import ValidationError

from app.config import get_settings
from app.schemas import GeocodeMatch, GeocodeRequest, GeocodeResponse, RouteRequest, RouteResponse
from app.security import sanitize_untrusted_text


OSRM_BASE_URL = "https://router.project-osrm.org/route/v1"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"

PROFILE_MAP = {
    "driving": "driving",
    "walking": "foot",
    "cycling": "bike",
}

_CACHE_LOCK = threading.Lock()
_ROUTE_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}
_GEO_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}
_NOMINATIM_LAST_CALL = 0.0
_NOMINATIM_LOCK = threading.Lock()


def clear_routing_caches() -> None:
    with _CACHE_LOCK:
        _ROUTE_CACHE.clear()
        _GEO_CACHE.clear()


def geocode_location(
    *,
    query: str,
    limit: int = 3,
    transport: Optional[httpx.BaseTransport] = None,
) -> Tuple[Dict[str, Any], str, int, Optional[str]]:
    """
    Resolve a location or address string into coordinates using OpenStreetMap Nominatim.
    Respects Nominatim rate-limit guidance and sanitizes untrusted display names.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        req = GeocodeRequest(query=query, limit=limit)
    except ValidationError as exc:
        err = f"Invalid geocode query: {exc.errors()[0].get('msg', str(exc))}"
        resp = GeocodeResponse(status="error", retrieval_timestamp=now_iso, query=str(query), error=err)
        return resp.model_dump(), "Failed", 0, err

    settings = get_settings()
    cache_key = f"{req.query.strip().lower()}:{req.limit}"
    now_mono = time.monotonic()

    with _CACHE_LOCK:
        cached = _GEO_CACHE.get(cache_key)
        if cached:
            cached_at, cached_payload = cached
            age = int(now_mono - cached_at)
            if age <= settings.cache_ttl_seconds:
                out = dict(cached_payload)
                out["cached"] = True
                out["cache_age_seconds"] = age
                return out, "Success" if out.get("matches") else "Warning", 0, None

    retry_count = 0
    max_retries = 2
    last_error: Optional[str] = None
    items: Optional[List[Dict[str, Any]]] = None

    headers = {
        "User-Agent": "RouteWave-FieldOps/1.0 (https://routewave.local)",
        "Accept": "application/json",
    }

    for attempt in range(max_retries + 1):
        try:
            # Rate limit awareness: >= 1.0s spacing for public Nominatim
            global _NOMINATIM_LAST_CALL
            with _NOMINATIM_LOCK:
                elapsed = time.monotonic() - _NOMINATIM_LAST_CALL
                if elapsed < 1.05 and transport is None:
                    time.sleep(1.05 - elapsed)
                _NOMINATIM_LAST_CALL = time.monotonic()

            with httpx.Client(timeout=settings.http_timeout_seconds, transport=transport, headers=headers) as client:
                response = client.get(
                    NOMINATIM_URL,
                    params={"q": req.query, "format": "jsonv2", "limit": req.limit},
                )
            if response.status_code == 429:
                last_error = "Nominatim rate limit exceeded (HTTP 429)"
            elif response.status_code >= 500:
                last_error = f"Nominatim server error (HTTP {response.status_code})"
            elif response.status_code != 200:
                last_error = f"Nominatim returned HTTP {response.status_code}"
                break
            else:
                parsed = response.json()
                if isinstance(parsed, list):
                    items = parsed
                    break
                last_error = "Nominatim returned unexpected JSON format"
        except (ValueError, httpx.TimeoutException, httpx.ConnectError, httpx.HTTPError) as exc:
            last_error = f"Nominatim error: {type(exc).__name__}"

        if attempt < max_retries:
            retry_count += 1
            time.sleep(0.6 * (2 ** attempt))

    if items is None:
        resp = GeocodeResponse(
            status="error",
            retrieval_timestamp=datetime.now(timezone.utc).isoformat(),
            query=req.query,
            error=last_error or "Geocoding service failed",
        )
        return resp.model_dump(), "Failed", retry_count, resp.error

    matches: List[GeocodeMatch] = []
    for raw in items:
        try:
            matches.append(
                GeocodeMatch(
                    display_name=sanitize_untrusted_text(raw.get("display_name", req.query), max_len=240),
                    latitude=float(raw["lat"]),
                    longitude=float(raw["lon"]),
                    place_type=sanitize_untrusted_text(raw.get("type", "location"), max_len=40),
                )
            )
        except (KeyError, TypeError, ValueError):
            continue

    if not matches:
        resp = GeocodeResponse(
            status="not_found",
            retrieval_timestamp=datetime.now(timezone.utc).isoformat(),
            query=req.query,
            matches=[],
            error=f"No geocoding results found for '{req.query}'.",
        )
        return resp.model_dump(), "Warning", retry_count, resp.error

    resp = GeocodeResponse(
        status="ok",
        retrieval_timestamp=datetime.now(timezone.utc).isoformat(),
        query=req.query,
        matches=matches,
    )
    payload = resp.model_dump()
    with _CACHE_LOCK:
        _GEO_CACHE[cache_key] = (time.monotonic(), payload)
    return payload, "Success", retry_count, None


def calculate_route(
    *,
    origin_lat: float,
    origin_lon: float,
    destination_lat: float,
    destination_lon: float,
    travel_profile: str = "driving",
    transport: Optional[httpx.BaseTransport] = None,
) -> Tuple[Dict[str, Any], str, int, Optional[str]]:
    """
    Calculate real road distance, estimated duration, and GeoJSON geometry via OSRM.
    Returns `(response_dict, inspector_status, retry_count, error_details)`.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        req = RouteRequest(
            origin_lat=origin_lat,
            origin_lon=origin_lon,
            destination_lat=destination_lat,
            destination_lon=destination_lon,
            travel_profile=travel_profile,  # type: ignore[arg-type]
        )
    except ValidationError as exc:
        err = f"Invalid route coordinates or profile: {exc.errors()[0].get('msg', str(exc))}"
        resp = RouteResponse(
            status="error",
            retrieval_timestamp=now_iso,
            travel_profile=str(travel_profile),
            error=err,
        )
        return resp.model_dump(), "Failed", 0, err

    settings = get_settings()
    osrm_profile = PROFILE_MAP[req.travel_profile]
    cache_key = (
        f"{round(req.origin_lat, 5)},{round(req.origin_lon, 5)}->"
        f"{round(req.destination_lat, 5)},{round(req.destination_lon, 5)}:{osrm_profile}"
    )

    with _CACHE_LOCK:
        cached = _ROUTE_CACHE.get(cache_key)
        if cached:
            cached_at, cached_payload = cached
            age = int(time.monotonic() - cached_at)
            if age <= settings.cache_ttl_seconds:
                out = dict(cached_payload)
                out["cached"] = True
                out["cache_age_seconds"] = age
                return out, "Success" if out.get("status") == "ok" else "Warning", 0, None

    url = (
        f"{OSRM_BASE_URL}/{osrm_profile}/"
        f"{req.origin_lon},{req.origin_lat};{req.destination_lon},{req.destination_lat}"
    )
    params = {"overview": "full", "geometries": "geojson"}

    retry_count = 0
    max_retries = 2
    last_error: Optional[str] = None
    data: Optional[Dict[str, Any]] = None

    for attempt in range(max_retries + 1):
        try:
            with httpx.Client(timeout=settings.http_timeout_seconds, transport=transport) as client:
                response = client.get(url, params=params)
            if response.status_code == 429:
                last_error = "OSRM rate limit exceeded (HTTP 429)"
            elif response.status_code >= 500:
                last_error = f"OSRM server error (HTTP {response.status_code})"
            elif response.status_code == 400:
                parsed = response.json()
                code = parsed.get("code", "InvalidQuery")
                last_error = f"OSRM rejected route ({code}): {parsed.get('message', 'No route found')}"
                break
            elif response.status_code != 200:
                last_error = f"OSRM returned HTTP {response.status_code}"
                break
            else:
                parsed = response.json()
                if isinstance(parsed, dict) and parsed.get("code") == "Ok" and parsed.get("routes"):
                    data = parsed
                    break
                if isinstance(parsed, dict) and parsed.get("code") in {"NoRoute", "NoSegment"}:
                    resp = RouteResponse(
                        status="unavailable",
                        retrieval_timestamp=datetime.now(timezone.utc).isoformat(),
                        travel_profile=req.travel_profile,
                        warnings=[f"OSRM could not find a drivable path ({parsed.get('code')})."],
                        error=parsed.get("message") or "No route found between origin and destination.",
                    )
                    return resp.model_dump(), "Warning", retry_count, resp.error
                last_error = "OSRM returned an empty or malformed route response"
        except (ValueError, httpx.TimeoutException, httpx.ConnectError, httpx.HTTPError) as exc:
            last_error = f"OSRM connection error: {type(exc).__name__}"

        if attempt < max_retries:
            retry_count += 1
            time.sleep(0.4 * (2 ** attempt))

    if data is None:
        resp = RouteResponse(
            status="error",
            retrieval_timestamp=datetime.now(timezone.utc).isoformat(),
            travel_profile=req.travel_profile,
            warnings=["Route calculation failed; travel time could not be verified."],
            error=last_error or "Unknown OSRM failure",
        )
        return resp.model_dump(), "Failed", retry_count, resp.error

    route = data["routes"][0]
    distance_km = round(float(route.get("distance", 0.0)) / 1000.0, 2)
    duration_min = round(float(route.get("duration", 0.0)) / 60.0, 1)
    geometry = route.get("geometry")

    warnings: List[str] = []
    if duration_min > 60:
        warnings.append(f"Long travel duration ({duration_min:.0f} min estimated without live traffic).")

    resp = RouteResponse(
        status="ok",
        retrieval_timestamp=datetime.now(timezone.utc).isoformat(),
        travel_profile=req.travel_profile,
        distance_km=distance_km,
        estimated_duration_minutes=duration_min,
        is_live_traffic=False,
        geometry=geometry,
        warnings=warnings,
    )
    payload = resp.model_dump()
    with _CACHE_LOCK:
        _ROUTE_CACHE[cache_key] = (time.monotonic(), payload)

    return payload, ("Warning" if warnings else "Success"), retry_count, None
