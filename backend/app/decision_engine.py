"""Deterministic backend decision engine for field dispatch feasibility."""

from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AppSetting
from app.schemas import AppSettingsPayload, ConfidenceLevel, DecisionResult, DecisionStatus


def load_policy_settings(db: Session) -> AppSettingsPayload:
    """Load configurable operational policy from SQLite, falling back to env defaults."""
    env_cfg = get_settings()
    defaults = AppSettingsPayload(
        openrouter_model=env_cfg.openrouter_model,
        openrouter_base_url=env_cfg.openrouter_base_url,
        agent_max_iterations=env_cfg.agent_max_iterations,
        depot_name=env_cfg.default_depot_name,
        depot_lat=env_cfg.default_depot_lat,
        depot_lon=env_cfg.default_depot_lon,
        travel_buffer_minutes=env_cfg.default_travel_buffer_minutes,
    )
    row = db.query(AppSetting).filter(AppSetting.key == "app_settings").first()
    if row and isinstance(row.value, dict):
        merged = {**defaults.model_dump(), **row.value}
        return AppSettingsPayload(**merged)
    return defaults


def _subtract_minutes(time_hhmm: str, minutes: int) -> Optional[str]:
    try:
        dt = datetime.strptime(time_hhmm, "%H:%M") - timedelta(minutes=minutes)
        return dt.strftime("%H:%M")
    except ValueError:
        return None


def evaluate_dispatch_decision(
    db: Session,
    *,
    target_date: Optional[str],
    start_time: Optional[str],
    end_time: Optional[str],
    required_workers: int,
    weather: Optional[Dict[str, Any]] = None,
    route: Optional[Dict[str, Any]] = None,
    availability: Optional[Dict[str, Any]] = None,
    is_outdoor: bool = True,
) -> DecisionResult:
    """
    Evaluate dispatch feasibility strictly from deterministic operational policies
    and verified tool outputs. Never fabricates missing data.
    """
    policy = load_policy_settings(db)
    reasons: List[str] = []
    warnings: List[str] = []
    suggested_actions: List[str] = []
    checks: Dict[str, str] = {}

    if not target_date or not start_time or not end_time:
        return DecisionResult(
            status="INSUFFICIENT_DATA",
            confidence="LOW",
            summary="Required schedule details (date, start time, or end time) are missing.",
            reasons=["Missing date or time window for dispatch evaluation."],
            travel_buffer_minutes=policy.travel_buffer_minutes,
            requires_manager_approval=True,
            suggested_actions=["Provide target date, start time, and end time."],
            policy_checks={"schedule_inputs": "missing"},
        )

    # Track data completeness for genuine Confidence calculation
    missing_critical = 0
    degraded_checks = 0

    # 1. Weather suitability
    weather_unsuitable = False
    weather_warning = False

    if not weather or weather.get("status") in {"error", "unavailable", None}:
        missing_critical += 1
        checks["weather"] = "unavailable"
        warnings.append(
            (weather or {}).get("error")
            or "Weather forecast unavailable; outdoor safety cannot be fully verified."
        )
        suggested_actions.append("Verify local weather conditions manually before dispatch.")
    else:
        checks["weather"] = "ok"
        if weather.get("cached"):
            degraded_checks += 1
        metrics = weather.get("weather") or {}
        temp = metrics.get("temperature_c")
        precip_prob = metrics.get("precipitation_probability_pct")
        rainfall = metrics.get("rainfall_mm")
        wind = metrics.get("wind_speed_kmh")
        wcode = metrics.get("weather_code")

        if is_outdoor:
            if wcode is not None and wcode >= 95:
                weather_unsuitable = True
                reasons.append(f"Severe weather forecast ({metrics.get('condition_summary', 'Thunderstorm')}).")
            if rainfall is not None and rainfall >= policy.max_rainfall_mm:
                weather_unsuitable = True
                reasons.append(
                    f"Forecast rainfall ({rainfall:.1f} mm) exceeds outdoor threshold ({policy.max_rainfall_mm:.1f} mm)."
                )
            elif rainfall is not None and rainfall >= policy.max_rainfall_mm * 0.5:
                weather_warning = True
                warnings.append(f"Light to moderate rainfall forecast ({rainfall:.1f} mm).")

            if precip_prob is not None and precip_prob >= policy.max_precip_prob_pct:
                weather_unsuitable = True
                reasons.append(
                    f"Precipitation probability ({precip_prob:.0f}%) exceeds threshold ({policy.max_precip_prob_pct:.0f}%)."
                )
            elif precip_prob is not None and precip_prob >= policy.max_precip_prob_pct * 0.7:
                weather_warning = True
                warnings.append(f"Moderate precipitation risk ({precip_prob:.0f}%).")

            if wind is not None and wind >= policy.max_wind_kmh:
                weather_unsuitable = True
                reasons.append(
                    f"Wind speed ({wind:.1f} km/h) exceeds safe outdoor limit ({policy.max_wind_kmh:.1f} km/h)."
                )
            elif wind is not None and wind >= policy.max_wind_kmh * 0.8:
                weather_warning = True
                warnings.append(f"Elevated wind speed forecast ({wind:.1f} km/h).")

            if temp is not None and (temp < policy.min_temp_c or temp > policy.max_temp_c):
                weather_warning = True
                warnings.append(
                    f"Temperature ({temp:.1f}°C) is outside comfortable range ({policy.min_temp_c:.0f}–{policy.max_temp_c:.0f}°C)."
                )

            if not weather_unsuitable and not weather_warning:
                reasons.append(
                    f"Weather suitable for outdoor operations ({metrics.get('condition_summary', 'Clear')}, {temp}°C)."
                )
        else:
            reasons.append("Indoor assignment; outdoor weather restrictions relaxed.")

    # 2. Route & Travel Buffer
    recommended_departure: Optional[str] = None
    route_failed = False

    if not route or route.get("status") in {"error", "unavailable", None}:
        degraded_checks += 1
        route_failed = True
        checks["routing"] = "unavailable"
        warnings.append(
            (route or {}).get("error")
            or "Route duration could not be verified via OSRM; travel buffer cannot be calculated accurately."
        )
        suggested_actions.append("Confirm route and transit time in Route Planner.")
    else:
        checks["routing"] = "ok"
        if route.get("cached"):
            degraded_checks += 1
        dist_km = route.get("distance_km")
        dur_min = route.get("estimated_duration_minutes")
        if dur_min is not None:
            total_lead = int(round(dur_min)) + policy.travel_buffer_minutes
            recommended_departure = _subtract_minutes(start_time, total_lead)
            reasons.append(
                f"Estimated route: {dist_km} km, ~{dur_min:.0f} min driving (+{policy.travel_buffer_minutes} min buffer"
                + (f", depart by {recommended_departure}" if recommended_departure else "")
                + ")."
            )
            if dur_min > 90:
                warnings.append(f"Extended travel time ({dur_min:.0f} min each way without live traffic).")
        else:
            degraded_checks += 1
            warnings.append("Route returned without estimated duration.")

    # 3. Workforce Availability & Conflicts
    workforce_insufficient = False
    if not availability or availability.get("status") == "error":
        missing_critical += 1
        checks["workforce"] = "unavailable"
        reasons.append("Workforce availability check did not complete.")
    else:
        avail_count = int(availability.get("available_count", 0))
        if availability.get("sufficient_capacity"):
            checks["workforce"] = "ok"
            reasons.append(f"{avail_count} qualified technician(s) available (required: {required_workers}).")
        else:
            workforce_insufficient = True
            checks["workforce"] = "insufficient"
            reasons.append(
                f"Workforce shortfall: only {avail_count} of {required_workers} required technician(s) available."
            )
            suggested_actions.append("Review alternative time slots or adjust required crew size.")

    # 4. Compute Confidence strictly from completeness
    if missing_critical > 0:
        confidence: ConfidenceLevel = "LOW"
    elif degraded_checks > 0 or route_failed:
        confidence = "MEDIUM"
    else:
        confidence = "HIGH"

    # 5. Determine deterministic status
    status: DecisionStatus
    if missing_critical >= 2 or checks.get("workforce") == "unavailable":
        status = "INSUFFICIENT_DATA"
        summary = "Insufficient operational data to verify dispatch feasibility; manual review required."
    elif workforce_insufficient:
        status = "RESCHEDULE_RECOMMENDED"
        summary = "Insufficient qualified workers for the requested window; alternative slot recommended."
        if "Search alternative slots" not in suggested_actions:
            suggested_actions.append("Select an alternative time slot with sufficient technician availability.")
    elif weather_unsuitable:
        status = "RESCHEDULE_RECOMMENDED"
        summary = "Weather conditions exceed outdoor safety thresholds; rescheduling recommended."
        suggested_actions.append("Reschedule to a safer weather window or prepare weather contingencies.")
    elif missing_critical == 1:
        status = "NEEDS_REVIEW"
        summary = "Workforce is available, but weather verification is unavailable; manager review required."
    elif weather_warning or warnings:
        status = "FEASIBLE_WITH_WARNING"
        summary = "Dispatch is feasible with operational advisories; review warnings before confirming."
        suggested_actions.append("Proceed with manager approval while noting weather/travel advisories.")
    else:
        status = "FEASIBLE"
        summary = "All weather, routing, and workforce checks passed. Ready for manager approval."
        suggested_actions.append("Submit assignment for manager approval.")

    return DecisionResult(
        status=status,
        confidence=confidence,
        summary=summary,
        reasons=reasons,
        warnings=warnings,
        travel_buffer_minutes=policy.travel_buffer_minutes,
        recommended_departure_time=recommended_departure,
        requires_manager_approval=True,
        suggested_actions=suggested_actions,
        policy_checks=checks,
    )
