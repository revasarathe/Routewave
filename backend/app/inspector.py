"""Tool Call Inspector: persists genuine backend tool execution traces to SQLite."""

from datetime import datetime, timezone
import time
from typing import Any, Callable, Dict, Optional, Tuple
import uuid

from sqlalchemy.orm import Session

from app.models import ToolExecutionLog
from app.security import redact_sensitive


def record_tool_execution(
    db: Session,
    *,
    tool_name: str,
    input_params: Dict[str, Any],
    source: str,
    fn: Callable[[], Tuple[Dict[str, Any], str, int, Optional[str]]],
    conversation_id: Optional[str] = None,
) -> Tuple[Dict[str, Any], ToolExecutionLog]:
    """
    Execute a tool callable and record its genuine execution lifecycle in SQLite.

    `fn` must return `(output_dict, status, retry_count, error_details)` where
    `status` is one of `Success`, `Warning`, `Failed`.
    """
    exec_id = f"exec_{uuid.uuid4().hex[:12]}"
    started_at = datetime.now(timezone.utc)
    t0 = time.perf_counter()

    log = ToolExecutionLog(
        id=exec_id,
        conversation_id=conversation_id,
        tool_name=tool_name,
        input_params=redact_sensitive(input_params),
        output_data=None,
        duration_ms=0.0,
        timestamp=started_at,
        status="Running",
        retry_count=0,
        error_details=None,
        source=source,
    )
    db.add(log)
    db.commit()

    try:
        output_data, status, retry_count, error_details = fn()
    except Exception as exc:
        duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        err_msg = str(redact_sensitive(str(exc)))[:1000]
        output_data = {"status": "error", "error": err_msg}
        log.output_data = output_data
        log.duration_ms = duration_ms
        log.status = "Failed"
        log.error_details = err_msg
        db.commit()
        db.refresh(log)
        return output_data, log

    duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    if status not in {"Success", "Warning", "Failed"}:
        status = "Warning"

    log.output_data = redact_sensitive(output_data)
    log.duration_ms = duration_ms
    log.status = status
    log.retry_count = retry_count
    log.error_details = str(redact_sensitive(error_details))[:1000] if error_details else None
    db.commit()
    db.refresh(log)
    return output_data, log
