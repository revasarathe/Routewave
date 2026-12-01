"""Tool C — Workforce & Scheduling Intelligence (SQLite + SQLAlchemy transactions)."""

from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from pydantic import ValidationError
from sqlalchemy import and_
from sqlalchemy.orm import Session, joinedload

from app.models import (
    Assignment,
    AssignmentHistory,
    AssignmentWorker,
    Notification,
    Site,
    Worker,
    WorkerAvailability,
)
from app.schemas import ASSIGNMENT_STATUSES, AvailabilityCheckRequest


ACTIVE_CONFLICT_STATUSES = {"Pending Approval", "Confirmed", "In Progress"}

VALID_STATUS_TRANSITIONS: Dict[str, set] = {
    "Draft": {"Pending Approval", "Cancelled"},
    "Pending Approval": {"Confirmed", "Rescheduled", "Cancelled"},
    "Confirmed": {"In Progress", "Rescheduled", "Cancelled"},
    "In Progress": {"Completed", "Rescheduled", "Cancelled"},
    "Rescheduled": {"Pending Approval", "Confirmed", "Cancelled"},
    "Completed": set(),
    "Cancelled": set(),
}


def _times_overlap(start_a: str, end_a: str, start_b: str, end_b: str) -> bool:
    return start_a < end_b and start_b < end_a


def _worker_has_skill_match(worker_skills: List[str], required_skills: List[str]) -> bool:
    if not required_skills:
        return True
    normalized = {s.strip().lower() for s in (worker_skills or [])}
    return all(req.strip().lower() in normalized for req in required_skills)


def check_availability(
    db: Session,
    *,
    target_date: str,
    start_time: str,
    end_time: str,
    required_count: int = 1,
    required_skills: Optional[List[str]] = None,
    exclude_assignment_id: Optional[int] = None,
) -> Tuple[Dict[str, Any], str, int, Optional[str]]:
    """
    Check worker availability for a specific date and time window,
    preventing overlapping assignments and verifying skills & capacity.
    """
    req_skills = required_skills or []
    try:
        req = AvailabilityCheckRequest(
            date=target_date,
            start_time=start_time,
            end_time=end_time,
            required_count=required_count,
            required_skills=req_skills,
        )
    except ValidationError as exc:
        err = f"Invalid availability query: {exc.errors()[0].get('msg', str(exc))}"
        return {"status": "error", "error": err}, "Failed", 0, err

    workers = db.query(Worker).order_by(Worker.id.asc()).all()
    overlapping_assignments = (
        db.query(Assignment)
        .options(joinedload(Assignment.worker_links))
        .filter(
            and_(
                Assignment.date == req.date,
                Assignment.status.in_(ACTIVE_CONFLICT_STATUSES),
            )
        )
        .all()
    )

    busy_worker_reasons: Dict[int, List[str]] = {}
    for asgn in overlapping_assignments:
        if exclude_assignment_id and asgn.id == exclude_assignment_id:
            continue
        if _times_overlap(req.start_time, req.end_time, asgn.start_time, asgn.end_time):
            for link in asgn.worker_links:
                busy_worker_reasons.setdefault(link.worker_id, []).append(
                    f"Assigned to '{asgn.title}' ({asgn.start_time}-{asgn.end_time}, {asgn.status})"
                )

    unavail_blocks = (
        db.query(WorkerAvailability)
        .filter(
            and_(
                WorkerAvailability.date == req.date,
                WorkerAvailability.is_available.is_(False),
            )
        )
        .all()
    )
    for blk in unavail_blocks:
        if _times_overlap(req.start_time, req.end_time, blk.start_time, blk.end_time):
            reason = blk.note or f"Unavailable block ({blk.start_time}-{blk.end_time})"
            busy_worker_reasons.setdefault(blk.worker_id, []).append(reason)

    available_workers: List[Dict[str, Any]] = []
    unavailable_workers: List[Dict[str, Any]] = []

    for w in workers:
        reasons = list(busy_worker_reasons.get(w.id, []))
        if w.availability_status == "off_duty":
            reasons.append("Worker status is off_duty")
        if not _worker_has_skill_match(w.skills, req.required_skills):
            reasons.append(f"Missing required skills: {', '.join(req.required_skills)}")

        entry = {
            "id": w.id,
            "name": w.name,
            "role": w.role,
            "skills": w.skills,
            "base_location": w.base_location,
            "availability_status": w.availability_status,
            "is_demo": w.is_demo,
        }
        if reasons:
            entry["reasons"] = reasons
            unavailable_workers.append(entry)
        else:
            available_workers.append(entry)

    sufficient = len(available_workers) >= req.required_count
    payload = {
        "status": "ok" if sufficient else "insufficient",
        "source": "sqlite",
        "retrieval_timestamp": datetime.now(timezone.utc).isoformat(),
        "date": req.date,
        "start_time": req.start_time,
        "end_time": req.end_time,
        "required_count": req.required_count,
        "required_skills": req.required_skills,
        "available_count": len(available_workers),
        "sufficient_capacity": sufficient,
        "available_workers": available_workers,
        "unavailable_workers": unavailable_workers,
    }
    insp_status = "Success" if sufficient else "Warning"
    return payload, insp_status, 0, (None if sufficient else f"Only {len(available_workers)} of {req.required_count} required workers available.")


def find_alternative_slots(
    db: Session,
    *,
    target_date: str,
    duration_hours: int = 3,
    required_count: int = 1,
    required_skills: Optional[List[str]] = None,
    days_ahead: int = 3,
) -> Tuple[Dict[str, Any], str, int, Optional[str]]:
    """Search upcoming time windows across target_date..+days_ahead for sufficient worker capacity."""
    try:
        base_d = date.fromisoformat(target_date)
    except ValueError:
        err = "target_date must be YYYY-MM-DD"
        return {"status": "error", "error": err}, "Failed", 0, err

    duration_hours = max(1, min(int(duration_hours), 10))
    candidate_starts = ["08:00", "09:00", "10:00", "12:00", "14:00", "16:00"]
    suggestions: List[Dict[str, Any]] = []

    for offset in range(0, max(1, min(days_ahead, 7)) + 1):
        check_date = (base_d + timedelta(days=offset)).isoformat()
        for start_str in candidate_starts:
            sh = int(start_str.split(":")[0])
            eh = sh + duration_hours
            if eh > 21:
                continue
            end_str = f"{eh:02d}:00"
            res, _, _, _ = check_availability(
                db,
                target_date=check_date,
                start_time=start_str,
                end_time=end_str,
                required_count=required_count,
                required_skills=required_skills,
            )
            if res.get("sufficient_capacity"):
                suggestions.append(
                    {
                        "date": check_date,
                        "start_time": start_str,
                        "end_time": end_str,
                        "available_count": res["available_count"],
                        "suggested_worker_ids": [w["id"] for w in res["available_workers"][:required_count]],
                        "suggested_worker_names": [w["name"] for w in res["available_workers"][:required_count]],
                    }
                )
            if len(suggestions) >= 6:
                break
        if len(suggestions) >= 6:
            break

    payload = {
        "status": "ok" if suggestions else "none_found",
        "source": "sqlite",
        "retrieval_timestamp": datetime.now(timezone.utc).isoformat(),
        "searched_from": target_date,
        "required_count": required_count,
        "required_skills": required_skills or [],
        "alternatives": suggestions,
    }
    return payload, ("Success" if suggestions else "Warning"), 0, None


def create_assignment_record(
    db: Session,
    *,
    title: str,
    description: str = "",
    site_id: Optional[int] = None,
    site_name: Optional[str] = None,
    site_address: Optional[str] = None,
    site_lat: Optional[float] = None,
    site_lon: Optional[float] = None,
    target_date: str,
    start_time: str,
    end_time: str,
    required_workers: int = 1,
    required_skills: Optional[List[str]] = None,
    worker_ids: Optional[List[int]] = None,
    status: str = "Pending Approval",
    weather_info: Optional[Dict[str, Any]] = None,
    route_info: Optional[Dict[str, Any]] = None,
    decision_status: Optional[str] = None,
    decision_summary: Optional[str] = None,
    confidence: Optional[str] = None,
    idempotency_key: Optional[str] = None,
    is_demo: bool = False,
    changed_by: str = "AI Agent",
) -> Tuple[Dict[str, Any], str, int, Optional[str]]:
    """
    Create an assignment inside a database transaction.
    Enforces that agent-created assignments start as Draft or Pending Approval
    (never Confirmed without explicit manager approval) and validates worker double-booking.
    """
    if status not in {"Draft", "Pending Approval"}:
        status = "Pending Approval"

    if idempotency_key:
        existing = db.query(Assignment).filter(Assignment.idempotency_key == idempotency_key).first()
        if existing:
            return (
                {
                    "status": "ok",
                    "duplicate_prevented": True,
                    "assignment_id": existing.id,
                    "assignment_status": existing.status,
                },
                "Success",
                0,
                None,
            )

    req_skills = required_skills or []
    w_ids = list(dict.fromkeys(worker_ids or []))

    try:
        # Resolve or create site
        if site_id is not None:
            site = db.query(Site).filter(Site.id == site_id).first()
            if not site:
                err = f"Site with id={site_id} not found"
                return {"status": "error", "error": err}, "Failed", 0, err
        else:
            if not site_name or site_lat is None or site_lon is None:
                err = "Site details (site_name, site_lat, site_lon) are required when site_id is omitted"
                return {"status": "error", "error": err}, "Failed", 0, err
            site = db.query(Site).filter(Site.name == site_name).first()
            if not site:
                site = Site(
                    name=site_name,
                    address=site_address or site_name,
                    city="Indore",
                    latitude=site_lat,
                    longitude=site_lon,
                    is_demo=is_demo,
                )
                db.add(site)
                db.flush()

        # Validate selected workers against overlapping conflicts
        if w_ids:
            avail_res, _, _, _ = check_availability(
                db,
                target_date=target_date,
                start_time=start_time,
                end_time=end_time,
                required_count=1,
                required_skills=req_skills,
            )
            avail_ids = {w["id"] for w in avail_res.get("available_workers", [])}
            conflicts = [wid for wid in w_ids if wid not in avail_ids]
            if conflicts:
                err = f"Worker conflict or missing skill for worker IDs: {conflicts}"
                db.rollback()
                return {"status": "error", "error": err}, "Failed", 0, err

        assignment = Assignment(
            title=title,
            description=description,
            site_id=site.id,
            date=target_date,
            start_time=start_time,
            end_time=end_time,
            required_workers=required_workers,
            required_skills=req_skills,
            status=status,
            weather_info=weather_info,
            route_info=route_info,
            decision_status=decision_status,
            decision_summary=decision_summary,
            confidence=confidence,
            idempotency_key=idempotency_key,
            is_demo=is_demo,
        )
        db.add(assignment)
        db.flush()

        for wid in w_ids:
            db.add(AssignmentWorker(assignment_id=assignment.id, worker_id=wid))

        db.add(
            AssignmentHistory(
                assignment_id=assignment.id,
                from_status=None,
                to_status=status,
                reason="Assignment created awaiting manager review" if status == "Pending Approval" else "Draft created",
                changed_by=changed_by,
            )
        )

        if status == "Pending Approval":
            db.add(
                Notification(
                    type="approval_request",
                    severity="info",
                    title=f"Approval Required: {title}",
                    message=f"Assignment for {site.name} on {target_date} ({start_time}-{end_time}) is awaiting manager approval.",
                    related_assignment_id=assignment.id,
                    is_demo=is_demo,
                )
            )

        db.commit()
        db.refresh(assignment)
        return (
            {
                "status": "ok",
                "assignment_id": assignment.id,
                "assignment_status": assignment.status,
                "site_id": site.id,
                "site_name": site.name,
                "worker_ids": w_ids,
                "date": assignment.date,
                "start_time": assignment.start_time,
                "end_time": assignment.end_time,
            },
            "Success",
            0,
            None,
        )
    except Exception as exc:
        db.rollback()
        err = f"Database transaction failed: {str(exc)}"
        return {"status": "error", "error": err}, "Failed", 0, err


def update_assignment_status_record(
    db: Session,
    *,
    assignment_id: int,
    new_status: str,
    reason: str = "",
    changed_by: str = "Operations Manager",
) -> Tuple[Dict[str, Any], str, int, Optional[str]]:
    """Transition an assignment status following valid state transitions."""
    if new_status not in ASSIGNMENT_STATUSES:
        err = f"Invalid status '{new_status}'"
        return {"status": "error", "error": err}, "Failed", 0, err

    assignment = db.query(Assignment).filter(Assignment.id == assignment_id).first()
    if not assignment:
        err = f"Assignment {assignment_id} not found"
        return {"status": "error", "error": err}, "Failed", 0, err

    old_status = assignment.status
    if old_status == new_status:
        return {"status": "ok", "assignment_id": assignment.id, "assignment_status": new_status}, "Success", 0, None

    if new_status not in VALID_STATUS_TRANSITIONS.get(old_status, set()):
        err = f"Invalid status transition from '{old_status}' to '{new_status}'"
        return {"status": "error", "error": err}, "Failed", 0, err

    try:
        assignment.status = new_status
        db.add(
            AssignmentHistory(
                assignment_id=assignment.id,
                from_status=old_status,
                to_status=new_status,
                reason=reason or f"Status updated to {new_status}",
                changed_by=changed_by,
            )
        )
        db.commit()
        return (
            {
                "status": "ok",
                "assignment_id": assignment.id,
                "from_status": old_status,
                "assignment_status": new_status,
            },
            "Success",
            0,
            None,
        )
    except Exception as exc:
        db.rollback()
        err = f"Failed to update assignment status: {str(exc)}"
        return {"status": "error", "error": err}, "Failed", 0, err


def approve_assignment_record(
    db: Session,
    *,
    assignment_id: int,
    approved_by: str = "Operations Manager",
    approval_notes: str = "",
    worker_ids: Optional[List[int]] = None,
) -> Tuple[Dict[str, Any], str, int, Optional[str]]:
    """
    Explicitly approve an assignment and confirm it in a database transaction,
    re-checking worker conflicts and capacity before confirming.
    """
    assignment = (
        db.query(Assignment)
        .options(joinedload(Assignment.worker_links), joinedload(Assignment.site))
        .filter(Assignment.id == assignment_id)
        .first()
    )
    if not assignment:
        err = f"Assignment {assignment_id} not found"
        return {"status": "error", "error": err}, "Failed", 0, err

    if assignment.status not in {"Draft", "Pending Approval", "Rescheduled"}:
        err = f"Assignment in status '{assignment.status}' cannot be approved"
        return {"status": "error", "error": err}, "Failed", 0, err

    target_worker_ids = (
        list(dict.fromkeys(worker_ids))
        if worker_ids is not None
        else [link.worker_id for link in assignment.worker_links]
    )

    if len(target_worker_ids) < assignment.required_workers:
        err = (
            f"Cannot confirm assignment: requires {assignment.required_workers} worker(s), "
            f"only {len(target_worker_ids)} assigned."
        )
        return {"status": "error", "error": err}, "Failed", 0, err

    avail_res, _, _, _ = check_availability(
        db,
        target_date=assignment.date,
        start_time=assignment.start_time,
        end_time=assignment.end_time,
        required_count=1,
        required_skills=assignment.required_skills or [],
        exclude_assignment_id=assignment.id,
    )
    avail_ids = {w["id"] for w in avail_res.get("available_workers", [])}
    conflicts = [wid for wid in target_worker_ids if wid not in avail_ids]
    if conflicts:
        err = f"Cannot confirm assignment due to worker conflict/unavailability for IDs: {conflicts}"
        return {"status": "error", "error": err}, "Failed", 0, err

    try:
        old_status = assignment.status
        if worker_ids is not None:
            db.query(AssignmentWorker).filter(AssignmentWorker.assignment_id == assignment.id).delete()
            for wid in target_worker_ids:
                db.add(AssignmentWorker(assignment_id=assignment.id, worker_id=wid))

        assignment.status = "Confirmed"
        assignment.approved_by = approved_by
        assignment.approved_at = datetime.now(timezone.utc)
        assignment.approval_notes = approval_notes

        # Update assigned workers' status indicator
        db.query(Worker).filter(Worker.id.in_(target_worker_ids)).update(
            {Worker.assignment_status: "assigned"}, synchronize_session=False
        )

        db.add(
            AssignmentHistory(
                assignment_id=assignment.id,
                from_status=old_status,
                to_status="Confirmed",
                reason=approval_notes or "Approved by operations manager",
                changed_by=approved_by,
            )
        )
        db.add(
            Notification(
                type="assignment_confirmed",
                severity="success",
                title=f"Assignment Confirmed: {assignment.title}",
                message=f"Confirmed for {assignment.site.name} on {assignment.date} ({assignment.start_time}-{assignment.end_time}) with {len(target_worker_ids)} technician(s).",
                related_assignment_id=assignment.id,
                is_demo=assignment.is_demo,
            )
        )
        db.commit()
        return (
            {
                "status": "ok",
                "assignment_id": assignment.id,
                "assignment_status": "Confirmed",
                "approved_by": approved_by,
                "worker_ids": target_worker_ids,
            },
            "Success",
            0,
            None,
        )
    except Exception as exc:
        db.rollback()
        err = f"Approval transaction failed: {str(exc)}"
        return {"status": "error", "error": err}, "Failed", 0, err
