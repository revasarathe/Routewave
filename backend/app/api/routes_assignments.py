"""Assignment lifecycle, validation, approval, and history endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.agent import serialize_assignment
from app.database import get_db
from app.inspector import record_tool_execution
from app.models import Assignment, AssignmentHistory, AssignmentWorker
from app.schemas import (
    AssignmentApproveRequest,
    AssignmentCreate,
    AssignmentOut,
    AssignmentUpdate,
)
from app.security import OperatorContext, get_current_operator
from app.tools.scheduling import (
    approve_assignment_record,
    check_availability,
    create_assignment_record,
    update_assignment_status_record,
)


router = APIRouter(prefix="/api", tags=["Assignments"])


@router.get("/assignments", response_model=List[AssignmentOut])
def list_assignments(
    status: Optional[str] = Query(default=None),
    date: Optional[str] = Query(default=None),
    location: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Assignment)
        .options(
            joinedload(Assignment.site),
            joinedload(Assignment.worker_links).joinedload(AssignmentWorker.worker),
            joinedload(Assignment.history),
        )
        .order_by(Assignment.date.asc(), Assignment.start_time.asc(), Assignment.id.desc())
        .all()
    )
    if status:
        rows = [a for a in rows if a.status == status]
    if date:
        rows = [a for a in rows if a.date == date]
    if location:
        loc = location.strip().lower()
        rows = [
            a
            for a in rows
            if a.site and (loc in a.site.name.lower() or loc in a.site.address.lower() or loc in a.site.city.lower())
        ]
    return [serialize_assignment(db, a.id) for a in rows]


@router.get("/assignments/{assignment_id}", response_model=AssignmentOut)
def get_assignment(assignment_id: int, db: Session = Depends(get_db)):
    out = serialize_assignment(db, assignment_id)
    if not out:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return out


@router.post("/assignments", response_model=AssignmentOut, status_code=201)
def create_assignment(
    payload: AssignmentCreate,
    db: Session = Depends(get_db),
    operator: OperatorContext = Depends(get_current_operator),
):
    out, _ = record_tool_execution(
        db,
        tool_name="create_assignment",
        input_params=payload.model_dump(exclude={"weather_info", "route_info"}),
        source="sqlite",
        fn=lambda: create_assignment_record(
            db,
            title=payload.title,
            description=payload.description,
            site_id=payload.site_id,
            site_name=payload.site_name,
            site_address=payload.site_address,
            site_lat=payload.site_lat,
            site_lon=payload.site_lon,
            target_date=payload.date,
            start_time=payload.start_time,
            end_time=payload.end_time,
            required_workers=payload.required_workers,
            required_skills=payload.required_skills,
            worker_ids=payload.worker_ids,
            status=payload.status,
            weather_info=payload.weather_info,
            route_info=payload.route_info,
            decision_status=payload.decision_status,
            decision_summary=payload.decision_summary,
            confidence=payload.confidence,
            idempotency_key=payload.idempotency_key,
            is_demo=payload.is_demo,
            changed_by=operator.name,
        ),
    )
    if out.get("status") != "ok":
        raise HTTPException(status_code=400, detail=out.get("error", "Failed to create assignment"))
    result = serialize_assignment(db, out["assignment_id"])
    assert result is not None
    return result


@router.patch("/assignments/{assignment_id}", response_model=AssignmentOut)
def update_assignment(
    assignment_id: int,
    payload: AssignmentUpdate,
    db: Session = Depends(get_db),
    operator: OperatorContext = Depends(get_current_operator),
):
    assignment = (
        db.query(Assignment)
        .options(joinedload(Assignment.worker_links))
        .filter(Assignment.id == assignment_id)
        .first()
    )
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    new_date = payload.date or assignment.date
    new_start = payload.start_time or assignment.start_time
    new_end = payload.end_time or assignment.end_time
    if new_end <= new_start:
        raise HTTPException(status_code=400, detail="end_time must be after start_time")

    target_workers = (
        list(dict.fromkeys(payload.worker_ids))
        if payload.worker_ids is not None
        else [link.worker_id for link in assignment.worker_links]
    )
    target_skills = payload.required_skills if payload.required_skills is not None else (assignment.required_skills or [])

    # Check scheduling conflicts if schedule or workers changed
    if any(v is not None for v in [payload.date, payload.start_time, payload.end_time, payload.worker_ids]):
        if target_workers:
            avail_res, _, _, _ = check_availability(
                db,
                target_date=new_date,
                start_time=new_start,
                end_time=new_end,
                required_count=1,
                required_skills=target_skills,
                exclude_assignment_id=assignment.id,
            )
            avail_ids = {w["id"] for w in avail_res.get("available_workers", [])}
            conflicts = [wid for wid in target_workers if wid not in avail_ids]
            if conflicts:
                raise HTTPException(
                    status_code=409,
                    detail=f"Schedule conflict or missing skill for worker IDs: {conflicts}",
                )

    if payload.status is not None and payload.status != assignment.status:
        if payload.status == "Confirmed":
            raise HTTPException(
                status_code=400,
                detail="Use POST /api/assignments/{id}/approve to confirm an assignment.",
            )
        res, _ = record_tool_execution(
            db,
            tool_name="update_assignment_status",
            input_params={"assignment_id": assignment_id, "new_status": payload.status},
            source="sqlite",
            fn=lambda: update_assignment_status_record(
                db,
                assignment_id=assignment_id,
                new_status=payload.status,  # type: ignore[arg-type]
                reason=payload.reason or "",
                changed_by=operator.name,
            ),
        )
        if res.get("status") != "ok":
            raise HTTPException(status_code=400, detail=res.get("error", "Invalid status transition"))

    if payload.title is not None:
        assignment.title = payload.title
    if payload.description is not None:
        assignment.description = payload.description
    if payload.required_workers is not None:
        assignment.required_workers = payload.required_workers
    if payload.required_skills is not None:
        assignment.required_skills = payload.required_skills

    schedule_changed = (
        new_date != assignment.date or new_start != assignment.start_time or new_end != assignment.end_time
    )
    assignment.date = new_date
    assignment.start_time = new_start
    assignment.end_time = new_end

    if payload.worker_ids is not None:
        db.query(AssignmentWorker).filter(AssignmentWorker.assignment_id == assignment.id).delete()
        for wid in target_workers:
            db.add(AssignmentWorker(assignment_id=assignment.id, worker_id=wid))

    if schedule_changed and payload.status is None:
        db.add(
            AssignmentHistory(
                assignment_id=assignment.id,
                from_status=assignment.status,
                to_status=assignment.status,
                reason=payload.reason or f"Rescheduled window to {new_date} {new_start}-{new_end}",
                changed_by=operator.name,
            )
        )

    db.commit()
    result = serialize_assignment(db, assignment.id)
    assert result is not None
    return result


@router.post("/assignments/{assignment_id}/approve", response_model=AssignmentOut)
def approve_assignment(
    assignment_id: int,
    payload: AssignmentApproveRequest,
    db: Session = Depends(get_db),
    operator: OperatorContext = Depends(get_current_operator),
):
    out, _ = record_tool_execution(
        db,
        tool_name="approve_assignment",
        input_params={"assignment_id": assignment_id, "worker_ids": payload.worker_ids},
        source="sqlite",
        fn=lambda: approve_assignment_record(
            db,
            assignment_id=assignment_id,
            approved_by=operator.name,
            approval_notes=payload.approval_notes,
            worker_ids=payload.worker_ids,
        ),
    )
    if out.get("status") != "ok":
        raise HTTPException(status_code=400, detail=out.get("error", "Unable to approve assignment"))
    result = serialize_assignment(db, assignment_id)
    assert result is not None
    return result
