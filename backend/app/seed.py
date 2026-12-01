"""Database seed data for RouteWave (explicitly labelled DEMO DATA)."""

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import (
    AppSetting,
    Assignment,
    AssignmentHistory,
    AssignmentWorker,
    Notification,
    Site,
    Worker,
    WorkerAvailability,
)


def seed_initial_data(db: Session) -> None:
    """Seed realistic demo records idempotently when the database is empty."""
    settings = get_settings()

    # Ensure default app_settings record exists
    if not db.query(AppSetting).filter(AppSetting.key == "app_settings").first():
        db.add(
            AppSetting(
                key="app_settings",
                value={
                    "openrouter_model": settings.openrouter_model,
                    "openrouter_base_url": settings.openrouter_base_url,
                    "agent_max_iterations": settings.agent_max_iterations,
                    "depot_name": settings.default_depot_name,
                    "depot_lat": settings.default_depot_lat,
                    "depot_lon": settings.default_depot_lon,
                    "travel_buffer_minutes": settings.default_travel_buffer_minutes,
                    "max_wind_kmh": 35.0,
                    "max_precip_prob_pct": 60.0,
                    "max_rainfall_mm": 5.0,
                    "min_temp_c": 5.0,
                    "max_temp_c": 42.0,
                    "preferred_shift_start": "08:00",
                    "preferred_shift_end": "19:00",
                    "theme": "dark",
                },
            )
        )
        db.commit()

    if db.query(Worker).count() > 0:
        return

    today = datetime.now(timezone.utc).date()
    tomorrow = (today + timedelta(days=1)).isoformat()
    day_after = (today + timedelta(days=2)).isoformat()
    today_str = today.isoformat()

    workers = [
        Worker(
            name="Aarav Sharma [DEMO]",
            email="aarav.sharma@routewave.demo",
            phone="+91-98260-11001",
            role="Lead Field Technician",
            skills=["Electrical", "AV Setup", "Rigging", "Site Safety"],
            availability_status="available",
            base_location="Indore Central Depot",
            base_lat=22.7196,
            base_lon=75.8577,
            assignment_status="idle",
            is_demo=True,
        ),
        Worker(
            name="Priya Verma [DEMO]",
            email="priya.verma@routewave.demo",
            phone="+91-98260-11002",
            role="Senior Systems Engineer",
            skills=["Networking", "AV Setup", "Solar", "Site Safety"],
            availability_status="available",
            base_location="Indore Central Depot",
            base_lat=22.7196,
            base_lon=75.8577,
            assignment_status="idle",
            is_demo=True,
        ),
        Worker(
            name="Rohan Patel [DEMO]",
            email="rohan.patel@routewave.demo",
            phone="+91-98260-11003",
            role="Field Electrical Specialist",
            skills=["Electrical", "Generator", "Site Safety"],
            availability_status="available",
            base_location="Indore Central Depot",
            base_lat=22.7196,
            base_lon=75.8577,
            assignment_status="idle",
            is_demo=True,
        ),
        Worker(
            name="Neha Joshi [DEMO]",
            email="neha.joshi@routewave.demo",
            phone="+91-98260-11004",
            role="Outdoor Event Technician",
            skills=["AV Setup", "Rigging", "Lighting", "Site Safety"],
            availability_status="available",
            base_location="Vijay Nagar Hub, Indore",
            base_lat=22.7533,
            base_lon=75.8937,
            assignment_status="idle",
            is_demo=True,
        ),
        Worker(
            name="Vikram Singh [DEMO]",
            email="vikram.singh@routewave.demo",
            phone="+91-98260-11005",
            role="HVAC & Power Technician",
            skills=["HVAC", "Electrical", "Generator"],
            availability_status="available",
            base_location="Pithampur Depot",
            base_lat=22.6013,
            base_lon=75.6961,
            assignment_status="assigned",
            is_demo=True,
        ),
        Worker(
            name="Ananya Nair [DEMO]",
            email="ananya.nair@routewave.demo",
            phone="+91-98260-11006",
            role="RF & Networking Specialist",
            skills=["Networking", "Telemetry", "Solar"],
            availability_status="available",
            base_location="Super Corridor, Indore",
            base_lat=22.7858,
            base_lon=75.8124,
            assignment_status="idle",
            is_demo=True,
        ),
        Worker(
            name="Kabir Deshmukh [DEMO]",
            email="kabir.deshmukh@routewave.demo",
            phone="+91-98260-11007",
            role="Mechanical & Rigging Tech",
            skills=["Rigging", "Lighting", "Site Safety"],
            availability_status="off_duty",
            base_location="Indore Central Depot",
            base_lat=22.7196,
            base_lon=75.8577,
            assignment_status="idle",
            is_demo=True,
        ),
    ]
    db.add_all(workers)
    db.flush()

    sites = [
        Site(
            name="Indore Exhibition Ground [DEMO]",
            address="AB Road, Near Vijay Nagar, Indore, MP",
            city="Indore",
            latitude=22.7441,
            longitude=75.8878,
            is_demo=True,
        ),
        Site(
            name="Brilliant Convention Centre [DEMO]",
            address="Plot 5, Scheme 78 Part II, Vijay Nagar, Indore, MP",
            city="Indore",
            latitude=22.7568,
            longitude=75.8939,
            is_demo=True,
        ),
        Site(
            name="Super Corridor Tech Park [DEMO]",
            address="Super Corridor Road, Indore, MP",
            city="Indore",
            latitude=22.7852,
            longitude=75.8091,
            is_demo=True,
        ),
        Site(
            name="Pithampur Industrial Sector III [DEMO]",
            address="Sector III, Pithampur, Dhar, MP",
            city="Pithampur",
            latitude=22.6054,
            longitude=75.6897,
            is_demo=True,
        ),
    ]
    db.add_all(sites)
    db.flush()

    # Seed realistic demo assignments
    a1 = Assignment(
        title="Solar Telemetry Inspection [DEMO]",
        description="Routine preventive maintenance on rooftop solar telemetry nodes.",
        site_id=sites[2].id,
        date=today_str,
        start_time="09:00",
        end_time="12:30",
        required_workers=2,
        required_skills=["Solar", "Networking"],
        status="In Progress",
        decision_status="FEASIBLE",
        decision_summary="DEMO DATA: Clear weather and 2 technicians dispatched from Indore Central Depot.",
        confidence="HIGH",
        approved_by="Operations Manager",
        approved_at=datetime.now(timezone.utc),
        is_demo=True,
    )
    a2 = Assignment(
        title="Pithampur Generator Load Test [DEMO]",
        description="Scheduled backup power commissioning for Sector III facility.",
        site_id=sites[3].id,
        date=tomorrow,
        start_time="14:00",
        end_time="17:00",
        required_workers=1,
        required_skills=["Generator", "Electrical"],
        status="Confirmed",
        decision_status="FEASIBLE",
        decision_summary="DEMO DATA: Confirmed field visit; 28 km route with 20 min buffer.",
        confidence="HIGH",
        approved_by="Operations Manager",
        approved_at=datetime.now(timezone.utc),
        is_demo=True,
    )
    a3 = Assignment(
        title="Convention Hall AV Calibration [DEMO]",
        description="Stage sound and networking array pre-check awaiting manager sign-off.",
        site_id=sites[1].id,
        date=day_after,
        start_time="10:00",
        end_time="13:00",
        required_workers=2,
        required_skills=["AV Setup"],
        status="Pending Approval",
        decision_status="FEASIBLE",
        decision_summary="DEMO DATA: Ready for manager approval.",
        confidence="HIGH",
        is_demo=True,
    )
    db.add_all([a1, a2, a3])
    db.flush()

    db.add_all(
        [
            AssignmentWorker(assignment_id=a1.id, worker_id=workers[1].id),
            AssignmentWorker(assignment_id=a1.id, worker_id=workers[5].id),
            AssignmentWorker(assignment_id=a2.id, worker_id=workers[4].id),
            AssignmentWorker(assignment_id=a3.id, worker_id=workers[0].id),
            AssignmentWorker(assignment_id=a3.id, worker_id=workers[3].id),
        ]
    )

    db.add_all(
        [
            AssignmentHistory(
                assignment_id=a1.id,
                from_status="Confirmed",
                to_status="In Progress",
                reason="Crew arrived on site [DEMO DATA]",
                changed_by="System Seed",
            ),
            AssignmentHistory(
                assignment_id=a2.id,
                from_status="Pending Approval",
                to_status="Confirmed",
                reason="Approved for tomorrow afternoon [DEMO DATA]",
                changed_by="Operations Manager",
            ),
            AssignmentHistory(
                assignment_id=a3.id,
                from_status=None,
                to_status="Pending Approval",
                reason="Awaiting manager confirmation [DEMO DATA]",
                changed_by="System Seed",
            ),
        ]
    )

    # Seed an availability block (e.g. Kabir on leave tomorrow)
    db.add(
        WorkerAvailability(
            worker_id=workers[6].id,
            date=tomorrow,
            start_time="08:00",
            end_time="18:00",
            is_available=False,
            note="Scheduled equipment certification training [DEMO DATA]",
        )
    )

    db.add_all(
        [
            Notification(
                type="approval_request",
                severity="info",
                title="Pending Approval: Convention Hall AV Calibration [DEMO]",
                message=f"2 technicians proposed for {day_after} 10:00-13:00 at Brilliant Convention Centre.",
                is_read=False,
                related_assignment_id=a3.id,
                is_demo=True,
            ),
            Notification(
                type="recommendation",
                severity="info",
                title="RouteWave Dispatch Ready [DEMO]",
                message="Try AI Dispatch or Demonstration Mode scenarios to observe live tool calls in the Tool Call Inspector.",
                is_read=False,
                is_demo=True,
            ),
        ]
    )

    db.commit()
