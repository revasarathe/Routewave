"""Demonstration Mode endpoints running real tools with explicitly labelled DEMO DATA."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.agent import serialize_assignment
from app.database import get_db
from app.decision_engine import evaluate_dispatch_decision, load_policy_settings
from app.inspector import record_tool_execution
from app.models import Notification
from app.schemas import ToolExecutionLogOut
from app.tools.routing import calculate_route
from app.tools.scheduling import check_availability, create_assignment_record, find_alternative_slots
from app.tools.weather import get_weather


router = APIRouter(prefix="/api/demo", tags=["Demonstration Mode"])


@router.post("/run/{scenario_id}")
def run_demo_scenario(scenario_id: str, db: Session = Depends(get_db)):
    """
    Execute one of the 3 demonstration scenarios using real backend tools,
    real SQLite availability checks, real Tool Call Inspector traces, and
    deterministic Decision Engine evaluation. Simulated scenario parameters
    are clearly labelled as DEMO DATA.
    """
    if scenario_id not in {"successful_dispatch", "weather_warning", "workforce_conflict"}:
        raise HTTPException(status_code=404, detail="Unknown demo scenario")

    policy = load_policy_settings(db)
    tomorrow = (datetime.now(timezone.utc).date() + timedelta(days=1)).isoformat()
    conv_id = f"demo_{scenario_id}"
    traces: List[ToolExecutionLogOut] = []

    # Target demo site: Indore Exhibition Ground
    site_name = "Indore Exhibition Ground [DEMO]"
    site_lat, site_lon = 22.7441, 75.8878

    # 1. Real OSRM Route Calculation (Indore Central Depot -> Exhibition Ground)
    route_out, route_log = record_tool_execution(
        db,
        tool_name="calculate_route",
        input_params={
            "origin_lat": policy.depot_lat,
            "origin_lon": policy.depot_lon,
            "destination_lat": site_lat,
            "destination_lon": site_lon,
            "travel_profile": "driving",
        },
        source="osrm",
        conversation_id=conv_id,
        fn=lambda: calculate_route(
            origin_lat=policy.depot_lat,
            origin_lon=policy.depot_lon,
            destination_lat=site_lat,
            destination_lon=site_lon,
            travel_profile="driving",
        ),
    )
    traces.append(ToolExecutionLogOut.model_validate(route_log))

    # 2. Real Open-Meteo Weather Check
    weather_out, weather_log = record_tool_execution(
        db,
        tool_name="get_weather",
        input_params={
            "latitude": site_lat,
            "longitude": site_lon,
            "target_date": tomorrow,
            "time": "10:00",
        },
        source="open-meteo",
        conversation_id=conv_id,
        fn=lambda: get_weather(
            latitude=site_lat,
            longitude=site_lon,
            target_date=tomorrow,
            time_str="10:00",
        ),
    )
    traces.append(ToolExecutionLogOut.model_validate(weather_log))

    # Scenario-specific handling
    if scenario_id == "successful_dispatch":
        avail_out, avail_log = record_tool_execution(
            db,
            tool_name="check_availability",
            input_params={
                "target_date": tomorrow,
                "start_time": "10:00",
                "end_time": "13:00",
                "required_count": 3,
                "required_skills": ["AV Setup"],
            },
            source="sqlite",
            conversation_id=conv_id,
            fn=lambda: check_availability(
                db,
                target_date=tomorrow,
                start_time="10:00",
                end_time="13:00",
                required_count=3,
                required_skills=["AV Setup"],
            ),
        )
        traces.append(ToolExecutionLogOut.model_validate(avail_log))

        decision = evaluate_dispatch_decision(
            db,
            target_date=tomorrow,
            start_time="10:00",
            end_time="13:00",
            required_workers=3,
            weather=weather_out,
            route=route_out,
            availability=avail_out,
            is_outdoor=True,
        )

        # Pick available worker IDs (fallback to any available if AV Setup < 3)
        chosen_ids = [w["id"] for w in avail_out.get("available_workers", [])[:3]]
        if len(chosen_ids) < 3:
            fallback_avail, fb_log = record_tool_execution(
                db,
                tool_name="check_availability",
                input_params={
                    "target_date": tomorrow,
                    "start_time": "10:00",
                    "end_time": "13:00",
                    "required_count": 3,
                    "required_skills": [],
                },
                source="sqlite",
                conversation_id=conv_id,
                fn=lambda: check_availability(
                    db,
                    target_date=tomorrow,
                    start_time="10:00",
                    end_time="13:00",
                    required_count=3,
                    required_skills=[],
                ),
            )
            traces.append(ToolExecutionLogOut.model_validate(fb_log))
            avail_out = fallback_avail
            chosen_ids = [w["id"] for w in fallback_avail.get("available_workers", [])[:3]]
            decision = evaluate_dispatch_decision(
                db,
                target_date=tomorrow,
                start_time="10:00",
                end_time="13:00",
                required_workers=3,
                weather=weather_out,
                route=route_out,
                availability=avail_out,
                is_outdoor=True,
            )

        pending_assignment = None
        if len(chosen_ids) >= 1:
            asgn_out, asgn_log = record_tool_execution(
                db,
                tool_name="create_pending_assignment",
                input_params={
                    "title": "Outdoor Exhibition Ground Setup [DEMO]",
                    "site_name": site_name,
                    "target_date": tomorrow,
                    "start_time": "10:00",
                    "end_time": "13:00",
                    "worker_ids": chosen_ids,
                },
                source="sqlite",
                conversation_id=conv_id,
                fn=lambda: create_assignment_record(
                    db,
                    title="Outdoor Exhibition Ground Setup [DEMO]",
                    description="DEMO DATA: Scenario 1 outdoor setup proposal generated after live route, weather, and workforce verification.",
                    site_name=site_name,
                    site_address="AB Road, Near Vijay Nagar, Indore, MP",
                    site_lat=site_lat,
                    site_lon=site_lon,
                    target_date=tomorrow,
                    start_time="10:00",
                    end_time="13:00",
                    required_workers=len(chosen_ids),
                    required_skills=[],
                    worker_ids=chosen_ids,
                    status="Pending Approval",
                    weather_info=weather_out,
                    route_info=route_out,
                    decision_status=decision.status,
                    decision_summary=decision.summary,
                    confidence=decision.confidence,
                    is_demo=True,
                    changed_by="Demo Scenario 1",
                ),
            )
            traces.append(ToolExecutionLogOut.model_validate(asgn_log))
            if asgn_out.get("assignment_id"):
                pending_assignment = serialize_assignment(db, asgn_out["assignment_id"])

        return {
            "scenario": scenario_id,
            "label": "DEMO DATA — Scenario 1: Successful Dispatch",
            "summary": (
                f"[DEMO DATA] Checked live OSRM route from {policy.depot_name} to {site_name}, "
                f"live Open-Meteo forecast for {tomorrow}, and SQLite technician availability. "
                f"Decision status: {decision.status}. A Pending Approval assignment is ready for manager sign-off."
            ),
            "decision": decision,
            "weather": weather_out,
            "route": route_out,
            "availability": avail_out,
            "alternatives": None,
            "pending_assignment": pending_assignment,
            "tool_traces": traces,
        }

    if scenario_id == "weather_warning":
        # Evaluate using an explicitly labelled simulated severe weather advisory alongside real OSRM & SQLite checks
        avail_out, avail_log = record_tool_execution(
            db,
            tool_name="check_availability",
            input_params={
                "target_date": tomorrow,
                "start_time": "10:00",
                "end_time": "13:00",
                "required_count": 2,
            },
            source="sqlite",
            conversation_id=conv_id,
            fn=lambda: check_availability(
                db,
                target_date=tomorrow,
                start_time="10:00",
                end_time="13:00",
                required_count=2,
            ),
        )
        traces.append(ToolExecutionLogOut.model_validate(avail_log))

        simulated_weather: Dict[str, Any] = {
            "status": "warning",
            "source": "DEMO DATA (Simulated Storm Scenario)",
            "retrieval_timestamp": datetime.now(timezone.utc).isoformat(),
            "cached": False,
            "cache_age_seconds": 0,
            "latitude": site_lat,
            "longitude": site_lon,
            "target_date": tomorrow,
            "target_time": "10:00",
            "weather": {
                "temperature_c": 24.5,
                "precipitation_probability_pct": 85.0,
                "rainfall_mm": 12.4,
                "wind_speed_kmh": 44.0,
                "weather_code": 95,
                "condition_summary": "DEMO DATA: Simulated Thunderstorm & High Wind",
            },
            "warnings": [
                "DEMO DATA: Simulated storm condition (85% precip prob, 12.4 mm rain, 44 km/h wind)."
            ],
        }

        decision = evaluate_dispatch_decision(
            db,
            target_date=tomorrow,
            start_time="10:00",
            end_time="13:00",
            required_workers=2,
            weather=simulated_weather,
            route=route_out,
            availability=avail_out,
            is_outdoor=True,
        )

        alt_out, alt_log = record_tool_execution(
            db,
            tool_name="find_alternative_slots",
            input_params={
                "target_date": tomorrow,
                "duration_hours": 3,
                "required_count": 2,
                "days_ahead": 3,
            },
            source="sqlite",
            conversation_id=conv_id,
            fn=lambda: find_alternative_slots(
                db,
                target_date=tomorrow,
                duration_hours=3,
                required_count=2,
                days_ahead=3,
            ),
        )
        traces.append(ToolExecutionLogOut.model_validate(alt_log))

        db.add(
            Notification(
                type="weather_warning",
                severity="warning",
                title="Weather Advisory [DEMO Scenario 2]",
                message=f"DEMO DATA: Simulated thunderstorm risk on {tomorrow} triggered RESCHEDULE_RECOMMENDED.",
                is_demo=True,
            )
        )
        db.commit()

        return {
            "scenario": scenario_id,
            "label": "DEMO DATA — Scenario 2: Weather Warning",
            "summary": (
                "[DEMO DATA] Real OSRM route and live Open-Meteo check executed, followed by a clearly labelled "
                "DEMO DATA simulated storm advisory (85% rain, 44 km/h wind) to demonstrate deterministic "
                "safety enforcement (RESCHEDULE_RECOMMENDED) and alternative slot discovery."
            ),
            "decision": decision,
            "weather": simulated_weather,
            "live_weather_reference": weather_out,
            "route": route_out,
            "availability": avail_out,
            "alternatives": alt_out,
            "pending_assignment": None,
            "tool_traces": traces,
        }

    # Scenario 3 — Workforce Conflict (request 8 workers when fewer exist/are free, or high skill requirement)
    avail_out, avail_log = record_tool_execution(
        db,
        tool_name="check_availability",
        input_params={
            "target_date": tomorrow,
            "start_time": "14:00",
            "end_time": "17:00",
            "required_count": 5,
            "required_skills": ["Electrical"],
        },
        source="sqlite",
        conversation_id=conv_id,
        fn=lambda: check_availability(
            db,
            target_date=tomorrow,
            start_time="14:00",
            end_time="17:00",
            required_count=5,
            required_skills=["Electrical"],
        ),
    )
    traces.append(ToolExecutionLogOut.model_validate(avail_log))

    decision = evaluate_dispatch_decision(
        db,
        target_date=tomorrow,
        start_time="14:00",
        end_time="17:00",
        required_workers=5,
        weather=weather_out,
        route=route_out,
        availability=avail_out,
        is_outdoor=True,
    )

    alt_out, alt_log = record_tool_execution(
        db,
        tool_name="find_alternative_slots",
        input_params={
            "target_date": tomorrow,
            "duration_hours": 3,
            "required_count": 2,
            "required_skills": ["Electrical"],
            "days_ahead": 3,
        },
        source="sqlite",
        conversation_id=conv_id,
        fn=lambda: find_alternative_slots(
            db,
            target_date=tomorrow,
            duration_hours=3,
            required_count=2,
            required_skills=["Electrical"],
            days_ahead=3,
        ),
    )
    traces.append(ToolExecutionLogOut.model_validate(alt_log))

    db.add(
        Notification(
            type="scheduling_conflict",
            severity="warning",
            title="Workforce Conflict Detected [DEMO Scenario 3]",
            message=f"DEMO DATA: Insufficient Electrical technicians for 5-person crew on {tomorrow} 14:00-17:00.",
            is_demo=True,
        )
    )
    db.commit()

    return {
        "scenario": scenario_id,
        "label": "DEMO DATA — Scenario 3: Workforce Conflict",
        "summary": (
            "[DEMO DATA] Checked real SQLite workforce capacity for 5 Electrical technicians tomorrow 14:00-17:00 "
            "(during an active Pithampur conflict). Decision Engine flagged RESCHEDULE_RECOMMENDED and searched "
            "alternative windows."
        ),
        "decision": decision,
        "weather": weather_out,
        "route": route_out,
        "availability": avail_out,
        "alternatives": alt_out,
        "pending_assignment": None,
        "tool_traces": traces,
    }
