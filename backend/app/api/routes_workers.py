"""Workforce, Availability, and Site management endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.inspector import record_tool_execution
from app.models import Assignment, AssignmentWorker, Site, Worker
from app.schemas import (
    AvailabilityCheckRequest,
    SiteCreate,
    SiteOut,
    WorkerCreate,
    WorkerOut,
    WorkerUpdate,
)
from app.tools.scheduling import check_availability, find_alternative_slots


router = APIRouter(prefix="/api", tags=["Workforce & Sites"])


@router.get("/workers", response_model=List[WorkerOut])
def list_workers(
    search: Optional[str] = Query(default=None),
    availability_status: Optional[str] = Query(default=None),
    skill: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    workers = db.query(Worker).order_by(Worker.id.asc()).all()
    if search:
        s = search.strip().lower()
        workers = [
            w
            for w in workers
            if s in w.name.lower() or s in w.role.lower() or s in w.base_location.lower()
        ]
    if availability_status:
        workers = [w for w in workers if w.availability_status == availability_status]
    if skill:
        sk = skill.strip().lower()
        workers = [w for w in workers if any(sk in item.lower() for item in (w.skills or []))]
    return workers


@router.post("/workers", response_model=WorkerOut, status_code=201)
def create_worker(payload: WorkerCreate, db: Session = Depends(get_db)):
    existing = db.query(Worker).filter(Worker.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=409, detail="A worker with this email already exists.")
    worker = Worker(**payload.model_dump())
    db.add(worker)
    db.commit()
    db.refresh(worker)
    return worker


@router.patch("/workers/{worker_id}", response_model=WorkerOut)
def update_worker(worker_id: int, payload: WorkerUpdate, db: Session = Depends(get_db)):
    worker = db.query(Worker).filter(Worker.id == worker_id).first()
    if not worker:
        raise HTTPException(status_code=404, detail="Worker not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(worker, field, value)
    db.commit()
    db.refresh(worker)
    return worker


@router.get("/workers/{worker_id}/assignments")
def get_worker_assignments(worker_id: int, db: Session = Depends(get_db)):
    worker = db.query(Worker).filter(Worker.id == worker_id).first()
    if not worker:
        raise HTTPException(status_code=404, detail="Worker not found")
    links = (
        db.query(AssignmentWorker)
        .options(joinedload(AssignmentWorker.assignment).joinedload(Assignment.site))
        .filter(AssignmentWorker.worker_id == worker_id)
        .all()
    )
    return [
        {
            "id": link.assignment.id,
            "title": link.assignment.title,
            "site_name": link.assignment.site.name if link.assignment.site else "",
            "date": link.assignment.date,
            "start_time": link.assignment.start_time,
            "end_time": link.assignment.end_time,
            "status": link.assignment.status,
            "is_demo": link.assignment.is_demo,
        }
        for link in links
        if link.assignment
    ]


@router.post("/workers/check-availability")
def api_check_availability(payload: AvailabilityCheckRequest, db: Session = Depends(get_db)):
    out, log = record_tool_execution(
        db,
        tool_name="check_availability",
        input_params=payload.model_dump(),
        source="sqlite",
        fn=lambda: check_availability(
            db,
            target_date=payload.date,
            start_time=payload.start_time,
            end_time=payload.end_time,
            required_count=payload.required_count,
            required_skills=payload.required_skills,
        ),
    )
    return {**out, "execution_id": log.id}


@router.post("/workers/alternative-slots")
def api_find_alternative_slots(payload: AvailabilityCheckRequest, db: Session = Depends(get_db)):
    sh = int(payload.start_time.split(":")[0])
    eh = int(payload.end_time.split(":")[0])
    dur = max(1, eh - sh)
    out, log = record_tool_execution(
        db,
        tool_name="find_alternative_slots",
        input_params=payload.model_dump(),
        source="sqlite",
        fn=lambda: find_alternative_slots(
            db,
            target_date=payload.date,
            duration_hours=dur,
            required_count=payload.required_count,
            required_skills=payload.required_skills,
        ),
    )
    return {**out, "execution_id": log.id}


@router.get("/sites", response_model=List[SiteOut])
def list_sites(db: Session = Depends(get_db)):
    return db.query(Site).order_by(Site.id.asc()).all()


@router.post("/sites", response_model=SiteOut, status_code=201)
def create_site(payload: SiteCreate, db: Session = Depends(get_db)):
    site = Site(**payload.model_dump(), is_demo=False)
    db.add(site)
    db.commit()
    db.refresh(site)
    return site
