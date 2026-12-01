"""Tests for Scheduling Conflicts, Transactions, State Transitions, and Decision Engine."""

from datetime import datetime, timedelta, timezone

from app.decision_engine import evaluate_dispatch_decision
from app.models import Assignment, Worker
from app.tools.scheduling import (
    approve_assignment_record,
    check_availability,
    create_assignment_record,
    find_alternative_slots,
    update_assignment_status_record,
)


def test_scheduling_prevents_double_booking_and_enforces_approval(db_session):
    target_date = (datetime.now(timezone.utc).date() + timedelta(days=3)).isoformat()
    worker = db_session.query(Worker).filter(Worker.availability_status == "available").first()
    assert worker is not None

    # Create first Pending Approval assignment
    out1, status1, _, err1 = create_assignment_record(
        db_session,
        title="Morning Site Setup",
        site_id=1,
        target_date=target_date,
        start_time="10:00",
        end_time="13:00",
        required_workers=1,
        worker_ids=[worker.id],
        status="Pending Approval",
    )
    assert status1 == "Success", err1
    assert out1["assignment_status"] == "Pending Approval"

    # Attempt overlapping assignment for the same worker -> must fail!
    out2, status2, _, err2 = create_assignment_record(
        db_session,
        title="Overlapping Setup",
        site_id=1,
        target_date=target_date,
        start_time="11:00",
        end_time="14:00",
        required_workers=1,
        worker_ids=[worker.id],
        status="Pending Approval",
    )
    assert status2 == "Failed"
    assert "conflict" in (err2 or "").lower()

    # Approve first assignment -> becomes Confirmed
    app_out, app_status, _, app_err = approve_assignment_record(
        db_session,
        assignment_id=out1["assignment_id"],
        approved_by="Manager",
        approval_notes="Looks good",
    )
    assert app_status == "Success", app_err
    assert app_out["assignment_status"] == "Confirmed"

    # Valid transition Confirmed -> In Progress -> Completed
    st1, _, _, _ = update_assignment_status_record(db_session, assignment_id=out1["assignment_id"], new_status="In Progress")
    assert st1["assignment_status"] == "In Progress"
    st2, _, _, _ = update_assignment_status_record(db_session, assignment_id=out1["assignment_id"], new_status="Completed")
    assert st2["assignment_status"] == "Completed"

    # Invalid transition Completed -> Confirmed
    st_bad, bad_status, _, _ = update_assignment_status_record(db_session, assignment_id=out1["assignment_id"], new_status="Confirmed")
    assert bad_status == "Failed"
    assert st_bad["status"] == "error"


def test_find_alternative_slots_and_availability(db_session):
    target_date = (datetime.now(timezone.utc).date() + timedelta(days=4)).isoformat()
    avail, status, _, _ = check_availability(
        db_session,
        target_date=target_date,
        start_time="10:00",
        end_time="13:00",
        required_count=2,
        required_skills=["AV Setup"],
    )
    assert status == "Success"
    assert avail["sufficient_capacity"] is True

    alts, alt_status, _, _ = find_alternative_slots(
        db_session,
        target_date=target_date,
        duration_hours=3,
        required_count=2,
        required_skills=["AV Setup"],
    )
    assert alt_status == "Success"
    assert len(alts["alternatives"]) >= 1


def test_decision_engine_rules_and_confidence(db_session):
    target_date = (datetime.now(timezone.utc).date() + timedelta(days=2)).isoformat()

    # 1. Missing schedule inputs -> INSUFFICIENT_DATA, LOW
    d_missing = evaluate_dispatch_decision(
        db_session, target_date=None, start_time=None, end_time=None, required_workers=2
    )
    assert d_missing.status == "INSUFFICIENT_DATA"
    assert d_missing.confidence == "LOW"

    # 2. All good -> FEASIBLE, HIGH
    ok_weather = {
        "status": "ok",
        "cached": False,
        "weather": {"temperature_c": 26.0, "precipitation_probability_pct": 10.0, "rainfall_mm": 0.0, "wind_speed_kmh": 12.0, "weather_code": 1, "condition_summary": "Mainly clear"},
    }
    ok_route = {"status": "ok", "cached": False, "distance_km": 8.5, "estimated_duration_minutes": 20.0}
    ok_avail = {"status": "ok", "available_count": 3, "sufficient_capacity": True}
    d_ok = evaluate_dispatch_decision(
        db_session,
        target_date=target_date,
        start_time="10:00",
        end_time="13:00",
        required_workers=2,
        weather=ok_weather,
        route=ok_route,
        availability=ok_avail,
    )
    assert d_ok.status == "FEASIBLE"
    assert d_ok.confidence == "HIGH"
    assert d_ok.recommended_departure_time == "09:20"  # 10:00 - (20 min route + 20 min buffer)

    # 3. Severe storm -> RESCHEDULE_RECOMMENDED
    bad_weather = {
        "status": "warning",
        "cached": False,
        "weather": {"temperature_c": 22.0, "precipitation_probability_pct": 90.0, "rainfall_mm": 14.0, "wind_speed_kmh": 45.0, "weather_code": 95, "condition_summary": "Thunderstorm"},
    }
    d_storm = evaluate_dispatch_decision(
        db_session,
        target_date=target_date,
        start_time="10:00",
        end_time="13:00",
        required_workers=2,
        weather=bad_weather,
        route=ok_route,
        availability=ok_avail,
    )
    assert d_storm.status == "RESCHEDULE_RECOMMENDED"

    # 4. Missing weather -> NEEDS_REVIEW, LOW
    d_no_wx = evaluate_dispatch_decision(
        db_session,
        target_date=target_date,
        start_time="10:00",
        end_time="13:00",
        required_workers=2,
        weather={"status": "error", "error": "Timeout"},
        route=ok_route,
        availability=ok_avail,
    )
    assert d_no_wx.status == "NEEDS_REVIEW"
    assert d_no_wx.confidence == "LOW"
