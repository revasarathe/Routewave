"""AI Dispatch Agent endpoints."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.agent import run_agent_chat
from app.database import get_db
from app.models import AgentSession
from app.schemas import AgentChatRequest, AgentChatResponse


router = APIRouter(prefix="/api/agent", tags=["AI Agent"])


@router.post("/chat", response_model=AgentChatResponse)
def chat_with_agent(payload: AgentChatRequest, db: Session = Depends(get_db)):
    return run_agent_chat(
        db,
        user_message=payload.message,
        conversation_id=payload.conversation_id,
    )


@router.get("/sessions")
def list_agent_sessions(db: Session = Depends(get_db)):
    sessions = db.query(AgentSession).order_by(AgentSession.updated_at.desc()).limit(20).all()
    return [
        {
            "id": s.id,
            "title": s.title,
            "message_count": len(s.messages_json or []),
            "last_decision": s.last_decision,
            "updated_at": s.updated_at,
        }
        for s in sessions
    ]


@router.get("/sessions/{session_id}")
def get_agent_session(session_id: str, db: Session = Depends(get_db)):
    s = db.query(AgentSession).filter(AgentSession.id == session_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Agent session not found")
    return {
        "id": s.id,
        "title": s.title,
        "messages": s.messages_json or [],
        "last_decision": s.last_decision,
        "updated_at": s.updated_at,
    }
