"""Tool A — Weather Intelligence via Open-Meteo API."""

from datetime import date, datetime, timezone
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

import httpx
from pydantic import ValidationError

from app.config import get_settings
from app.schemas import WeatherMetrics, WeatherRequest, WeatherResponse


OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
MAX_FORECAST_DAYS = 16

WMO_CODE_SUMMARY: Dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Slight snow",
    73: "Moderate snow",
    75: "Heavy snow",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}

_CACHE_LOCK = threading.Lock()
_WEATHER_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}


def clear_weather_cache() -> None:
    with _CACHE_LOCK:
        _WEATHER_CACHE.clear()


def _parse_hour_index(hourly_times: List[str], target_date: str, target_time: Optional[str]) -> Optional[int]:
    if not hourly_times:
        return None
    desired_hour = "10"
    if target_time:
        desired_hour = target_time.split(":")[0].zfill(2)
    target_prefix = f"{target_date}T{desired_hour}:"
    for idx, ts in enumerate(hourly_times):
        if ts.startswith(target_prefix):
            return idx
    for idx, ts in enumerate(hourly_times):
        if ts.startswith(target_date):
            return idx
    return None


def get_weather(
    *,
    latitude: float,
    longitude: float,
    target_date: str,
    time_str: Optional[str] = None,
    transport: Optional[httpx.BaseTransport] = None,
) -> Tuple[Dict[str, Any], str, int, Optional[str]]:
    """
    Fetch real weather forecast data from Open-Meteo with strict input/output validation,
    horizon check, TTL caching, and exponential backoff retries.

    Returns `(response_dict, inspector_status, retry_count, error_details)`.
    """
    now_iso = datetime.now(timezone.utc).isoformat()

    try:
        req = WeatherRequest(
            latitude=latitude,
            longitude=longitude,
            target_date=target_date,
            time=time_str,
        )
    except ValidationError as exc:
        err = f"Invalid weather parameters: {exc.errors()[0].get('msg', str(exc))}"
        resp = WeatherResponse(
            status="error",
            retrieval_timestamp=now_iso,
            latitude=latitude if -90 <= latitude <= 90 else 0.0,
            longitude=longitude if -180 <= longitude <= 180 else 0.0,
            target_date=str(target_date),
            target_time=time_str,
            error=err,
        )
        return resp.model_dump(), "Failed", 0, err

    today = datetime.now(timezone.utc).date()
    parsed_date = date.fromisoformat(req.target_date)
    delta_days = (parsed_date - today).days

    if delta_days < -1 or delta_days > MAX_FORECAST_DAYS:
        msg = (
            f"Target date {req.target_date} is outside Open-Meteo's supported forecast horizon "
            f"(today through +{MAX_FORECAST_DAYS} days). Cannot invent forecast values."
        )
        resp = WeatherResponse(
            status="unavailable",
            retrieval_timestamp=now_iso,
            latitude=req.latitude,
            longitude=req.longitude,
            target_date=req.target_date,
            target_time=req.time,
            warnings=[msg],
            error=msg,
        )
        return resp.model_dump(), "Warning", 0, msg

    settings = get_settings()
    cache_key = f"{round(req.latitude, 4)}:{round(req.longitude, 4)}:{req.target_date}:{req.time or ''}"
    now_mono = time.monotonic()

    with _CACHE_LOCK:
        cached_entry = _WEATHER_CACHE.get(cache_key)
        if cached_entry:
            cached_at, cached_payload = cached_entry
            age = int(now_mono - cached_at)
            if age <= settings.cache_ttl_seconds:
                out = dict(cached_payload)
                out["cached"] = True
                out["cache_age_seconds"] = age
                insp_status = "Warning" if out.get("warnings") else "Success"
                return out, insp_status, 0, None

    params = {
        "latitude": req.latitude,
        "longitude": req.longitude,
        "hourly": "temperature_2m,precipitation_probability,precipitation,rain,wind_speed_10m,weather_code",
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,weather_code",
        "timezone": "auto",
        "start_date": req.target_date,
        "end_date": req.target_date,
    }

    retry_count = 0
    max_retries = 2
    last_error: Optional[str] = None
    data: Optional[Dict[str, Any]] = None

    for attempt in range(max_retries + 1):
        try:
            with httpx.Client(timeout=settings.http_timeout_seconds, transport=transport) as client:
                response = client.get(OPEN_METEO_URL, params=params)
            if response.status_code == 429:
                last_error = "Open-Meteo rate limit exceeded (HTTP 429)"
            elif response.status_code >= 500:
                last_error = f"Open-Meteo server error (HTTP {response.status_code})"
            elif response.status_code != 200:
                last_error = f"Open-Meteo returned HTTP {response.status_code}"
                break
            else:
                try:
                    parsed = response.json()
                except ValueError:
                    last_error = "Open-Meteo returned invalid JSON"
                    parsed = None
                else:
                    if isinstance(parsed, dict) and (parsed.get("hourly") or parsed.get("daily")):
                        data = parsed
                        break
                    if isinstance(parsed, dict) and "reason" in parsed:
                        last_error = f"Open-Meteo error: {parsed.get('reason')}"
                        break
                    last_error = "Open-Meteo returned an empty or malformed payload"
        except (httpx.TimeoutException, httpx.ConnectError, httpx.HTTPError) as exc:
            last_error = f"Open-Meteo connection error: {type(exc).__name__}"

        if attempt < max_retries:
            retry_count += 1
            time.sleep(0.4 * (2 ** attempt))

    if data is None:
        resp = WeatherResponse(
            status="error",
            retrieval_timestamp=datetime.now(timezone.utc).isoformat(),
            latitude=req.latitude,
            longitude=req.longitude,
            target_date=req.target_date,
            target_time=req.time,
            warnings=["Live weather data could not be retrieved."],
            error=last_error or "Unknown Open-Meteo failure",
        )
        return resp.model_dump(), "Failed", retry_count, resp.error

    hourly = data.get("hourly", {}) or {}
    daily = data.get("daily", {}) or {}

    hourly_times = hourly.get("time") or []
    idx = _parse_hour_index(hourly_times, req.target_date, req.time)

    def _pick(series_name: str) -> Optional[float]:
        arr = hourly.get(series_name) or []
        if idx is not None and idx < len(arr) and arr[idx] is not None:
            return float(arr[idx])
        return None

    def _pick_daily(series_name: str) -> Optional[float]:
        arr = daily.get(series_name) or []
        if arr and arr[0] is not None:
            return float(arr[0])
        return None

    wcode_val = _pick("weather_code")
    if wcode_val is None:
        wcode_val = _pick_daily("weather_code")
    wcode = int(wcode_val) if wcode_val is not None else None

    temp = _pick("temperature_2m")
    temp_min = _pick_daily("temperature_2m_min")
    temp_max = _pick_daily("temperature_2m_max")
    precip_prob = _pick("precipitation_probability")
    if precip_prob is None:
        precip_prob = _pick_daily("precipitation_probability_max")
    rainfall = _pick("rain")
    if rainfall is None:
        rainfall = _pick("precipitation")
    wind_speed = _pick("wind_speed_10m")
    if wind_speed is None:
        wind_speed = _pick_daily("wind_speed_10m_max")

    summary = WMO_CODE_SUMMARY.get(wcode, "Forecast available") if wcode is not None else "Partial forecast"
    warnings: List[str] = []

    if temp is None and precip_prob is None and wind_speed is None:
        warnings.append("Open-Meteo returned no hourly/daily metrics for the requested slot.")
    if precip_prob is not None and precip_prob >= 50:
        warnings.append(f"Elevated precipitation probability ({precip_prob:.0f}%).")
    if rainfall is not None and rainfall >= 2.5:
        warnings.append(f"Significant rainfall expected ({rainfall:.1f} mm).")
    if wind_speed is not None and wind_speed >= 30:
        warnings.append(f"High wind speed expected ({wind_speed:.1f} km/h).")
    if wcode is not None and wcode >= 95:
        warnings.append(f"Severe weather indicator: {summary}.")

    metrics = WeatherMetrics(
        temperature_c=temp,
        temperature_min_c=temp_min,
        temperature_max_c=temp_max,
        precipitation_probability_pct=precip_prob,
        rainfall_mm=rainfall,
        wind_speed_kmh=wind_speed,
        weather_code=wcode,
        condition_summary=summary,
    )

    out_status: str = "warning" if warnings else "ok"
    resp = WeatherResponse(
        status=out_status,  # type: ignore[arg-type]
        retrieval_timestamp=datetime.now(timezone.utc).isoformat(),
        cached=False,
        cache_age_seconds=0,
        latitude=req.latitude,
        longitude=req.longitude,
        target_date=req.target_date,
        target_time=req.time,
        weather=metrics,
        warnings=warnings,
    )
    payload = resp.model_dump()

    with _CACHE_LOCK:
        _WEATHER_CACHE[cache_key] = (time.monotonic(), payload)

    insp_status = "Warning" if warnings else "Success"
    return payload, insp_status, retry_count, None
