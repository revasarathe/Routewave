"""Tests for OpenRouter multi-step tool calling loop and REST API endpoints."""

from datetime import datetime, timedelta, timezone
import json

import httpx

from app.agent import run_agent_chat
from app.config import get_settings
from app.models import ToolExecutionLog


def test_agent_unconfigured_graceful_fallback(db_session, monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "")
    get_settings.cache_clear()
    try:
        res = run_agent_chat(db_session, user_message="Schedule 2 techs tomorrow at 10 AM")
        assert res.configured is False
        assert res.agent_mode == "unconfigured"
        assert "OPENROUTER_API_KEY" in res.reply
    finally:
        get_settings.cache_clear()


def test_agent_real_multistep_tool_calling_loop(db_session, monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-v1-testkey-1234567890abcdef")
    get_settings.cache_clear()

    tomorrow = (datetime.now(timezone.utc).date() + timedelta(days=2)).isoformat()
    step = 0

    def _mock_openrouter(request: httpx.Request):
        nonlocal step
        step += 1
        if step == 1:
            # Model decides dynamically to check availability first
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "role": "assistant",
                                "content": "",
                                "tool_calls": [
                                    {
                                        "id": "call_1",
                                        "type": "function",
                                        "function": {
                                            "name": "check_availability",
                                            "arguments": json.dumps(
                                                {
                                                    "target_date": tomorrow,
                                                    "start_time": "10:00",
                                                    "end_time": "13:00",
                                                    "required_count": 2,
                                                    "required_skills": ["AV Setup"],
                                                }
                                            ),
                                        },
                                    }
                                ],
                            }
                        }
                    ]
                },
            )
        if step == 2:
            # Model runs deterministic decision engine
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "role": "assistant",
                                "content": "",
                                "tool_calls": [
                                    {
                                        "id": "call_2",
                                        "type": "function",
                                        "function": {
                                            "name": "evaluate_dispatch_feasibility",
                                            "arguments": json.dumps(
                                                {
                                                    "target_date": tomorrow,
                                                    "start_time": "10:00",
                                                    "end_time": "13:00",
                                                    "required_workers": 2,
                                                }
                                            ),
                                        },
                                    }
                                ],
                            }
                        }
                    ]
                },
            )
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "role": "assistant",
                            "content": "Checked workforce availability and feasibility. Ready for approval.",
                        }
                    }
                ]
            },
        )

    try:
        res = run_agent_chat(
            db_session,
            user_message=f"Check 2 AV Setup technicians on {tomorrow} from 10:00 to 13:00",
            transport=httpx.MockTransport(_mock_openrouter),
        )
        assert res.configured is True
        assert res.agent_mode == "openrouter_live"
        assert res.iterations_used == 3
        assert len(res.tool_traces) == 2
        assert res.tool_traces[0].tool_name == "check_availability"
        assert res.tool_traces[1].tool_name == "evaluate_dispatch_feasibility"
        assert res.decision is not None
        # Verify traces were genuinely persisted in SQLite
        db_logs = db_session.query(ToolExecutionLog).filter(ToolExecutionLog.conversation_id == res.conversation_id).all()
        assert len(db_logs) == 2
    finally:
        get_settings.cache_clear()


def test_rest_api_endpoints_and_persistence(client):
    # Health
    r_health = client.get("/api/health")
    assert r_health.status_code == 200
    assert r_health.json()["status"] == "ok"

    # Dashboard stats
    r_stats = client.get("/api/dashboard/stats")
    assert r_stats.status_code == 200
    assert r_stats.json()["metrics"]["total_assignments"] >= 3

    # Create worker
    r_w = client.post(
        "/api/workers",
        json={
            "name": "Meera Kapoor",
            "email": "meera.kapoor@routewave.local",
            "phone": "+91-98260-99999",
            "role": "Solar Technician",
            "skills": ["Solar", "Electrical"],
            "availability_status": "available",
            "base_location": "Indore Central Depot",
            "base_lat": 22.7196,
            "base_lon": 75.8577,
        },
    )
    assert r_w.status_code == 201
    new_worker_id = r_w.json()["id"]

    # Create Pending Approval assignment
    target_date = (datetime.now(timezone.utc).date() + timedelta(days=5)).isoformat()
    r_asgn = client.post(
        "/api/assignments",
        json={
            "title": "API Integration Solar Check",
            "description": "Created via REST test",
            "site_id": 1,
            "date": target_date,
            "start_time": "10:00",
            "end_time": "12:00",
            "required_workers": 1,
            "required_skills": ["Solar"],
            "worker_ids": [new_worker_id],
            "status": "Pending Approval",
            "idempotency_key": "test-idem-key-001",
        },
    )
    assert r_asgn.status_code == 201
    asgn_id = r_asgn.json()["id"]
    assert r_asgn.json()["status"] == "Pending Approval"

    # Approve assignment
    r_app = client.post(
        f"/api/assignments/{asgn_id}/approve",
        json={"approval_notes": "Approved in API test"},
    )
    assert r_app.status_code == 200
    assert r_app.json()["status"] == "Confirmed"

    # Notifications & Settings & Tool Logs
    assert client.get("/api/notifications").status_code == 200
    r_set = client.get("/api/settings")
    assert r_set.status_code == 200
    assert "openrouter_api_key" not in r_set.json()

    r_logs = client.get("/api/tool-logs")
    assert r_logs.status_code == 200
    assert len(r_logs.json()) >= 2
