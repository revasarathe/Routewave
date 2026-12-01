"""Tool Call Inspector endpoint."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ToolExecutionLog
from app.schemas import ToolExecutionLogOut


router = APIRouter(prefix="/api", tags=["Tool Call Inspector"])


@router.get("/tool-logs", response_model=List[ToolExecutionLogOut])
def list_tool_logs(
    limit: int = Query(default=100, ge=1, le=500),
    tool_name: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    conversation_id: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    q = db.query(ToolExecutionLog)
    if tool_name:
        q = q.filter(ToolExecutionLog.tool_name == tool_name)
    if status:
        q = q.filter(ToolExecutionLog.status == status)
    if conversation_id:
        q = q.filter(ToolExecutionLog.conversation_id == conversation_id)
    return q.order_by(ToolExecutionLog.timestamp.desc()).limit(limit).all()
