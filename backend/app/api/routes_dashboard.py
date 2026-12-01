"""Dashboard operational metrics endpoint."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.agent import serialize_assignment
from app.database import get_db
from app.models import Assignment, Notification, ToolExecutionLog, Worker


router = APIRouter(prefix="/api", tags=["Dashboard"])


@router.get("/dashboard/stats")
def get_dashboard_stats(db: Session = Depends(get_db)):
    assignments = (
        db.query(Assignment)
        .options(joinedload(Assignment.site), joinedload(Assignment.worker_links))
        .order_by(Assignment.created_at.desc())
        .all()
    )
    workers = db.query(Worker).all()
    unread_weather_alerts = (
        db.query(Notification)
        .filter(Notification.type == "weather_warning", Notification.is_read.is_(False))
        .count()
    )
    total_notifications_unread = db.query(Notification).filter(Notification.is_read.is_(False)).count()
    recent_logs = db.query(ToolExecutionLog).order_by(ToolExecutionLog.timestamp.desc()).limit(8).all()

    total_assignments = len(assignments)
    active_assignments = sum(1 for a in assignments if a.status in {"Confirmed", "In Progress"})
    pending_approvals = sum(1 for a in assignments if a.status == "Pending Approval")
    completed_assignments = sum(1 for a in assignments if a.status == "Completed")
    available_technicians = sum(1 for w in workers if w.availability_status == "available")

    status_counts = {}
    for a in assignments:
        status_counts[a.status] = status_counts.get(a.status, 0) + 1

    tool_status_counts = {}
    for lg in db.query(ToolExecutionLog).all():
        tool_status_counts[lg.status] = tool_status_counts.get(lg.status, 0) + 1

    return {
        "metrics": {
            "total_assignments": total_assignments,
            "active_assignments": active_assignments,
            "available_technicians": available_technicians,
            "total_technicians": len(workers),
            "pending_approvals": pending_approvals,
            "completed_assignments": completed_assignments,
            "weather_alerts": unread_weather_alerts,
            "unread_notifications": total_notifications_unread,
        },
        "assignment_status_breakdown": [
            {"status": k, "count": v} for k, v in status_counts.items()
        ],
        "tool_execution_breakdown": [
            {"status": k, "count": v} for k, v in tool_status_counts.items()
        ],
        "recent_assignments": [serialize_assignment(db, a.id) for a in assignments[:5]],
        "recent_tool_activity": [
            {
                "id": lg.id,
                "tool_name": lg.tool_name,
                "status": lg.status,
                "duration_ms": lg.duration_ms,
                "source": lg.source,
                "timestamp": lg.timestamp,
            }
            for lg in recent_logs
        ],
    }
