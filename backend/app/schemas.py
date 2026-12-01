"""Pydantic v2 schemas for API requests, responses, tool IO, and decision engine."""

from datetime import date as date_type, datetime
import re
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


ASSIGNMENT_STATUSES = (
    "Draft",
    "Pending Approval",
    "Confirmed",
    "In Progress",
    "Completed",
    "Rescheduled",
    "Cancelled",
)

AssignmentStatus = Literal[
    "Draft",
    "Pending Approval",
    "Confirmed",
    "In Progress",
    "Completed",
    "Rescheduled",
    "Cancelled",
]

DecisionStatus = Literal[
    "FEASIBLE",
    "FEASIBLE_WITH_WARNING",
    "NEEDS_REVIEW",
    "RESCHEDULE_RECOMMENDED",
    "NOT_FEASIBLE",
    "INSUFFICIENT_DATA",
]

ConfidenceLevel = Literal["HIGH", "MEDIUM", "LOW"]
ToolStatus = Literal["Running", "Success", "Warning", "Failed"]


TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def validate_date_str(v: str) -> str:
    if not DATE_RE.match(v):
        raise ValueError("Date must be in YYYY-MM-DD format")
    date_type.fromisoformat(v)
    return v


def validate_time_str(v: str) -> str:
    if not TIME_RE.match(v):
        raise ValueError("Time must be in HH:MM 24-hour format")
    return v


# ---------------------------------------------------------------------------
# Tool A — Weather Intelligence
# ---------------------------------------------------------------------------


class WeatherRequest(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    target_date: str = Field(..., description="YYYY-MM-DD")
    time: Optional[str] = Field(default=None, description="Optional HH:MM")

    @field_validator("target_date")
    @classmethod
    def _check_date(cls, v: str) -> str:
        return validate_date_str(v)

    @field_validator("time")
    @classmethod
    def _check_time(cls, v: Optional[str]) -> Optional[str]:
        if v is None or v == "":
            return None
        return validate_time_str(v)


class WeatherMetrics(BaseModel):
    temperature_c: Optional[float] = None
    temperature_min_c: Optional[float] = None
    temperature_max_c: Optional[float] = None
    precipitation_probability_pct: Optional[float] = None
    rainfall_mm: Optional[float] = None
    wind_speed_kmh: Optional[float] = None
    weather_code: Optional[int] = None
    condition_summary: str = "Unknown"


class WeatherResponse(BaseModel):
    status: Literal["ok", "warning", "unavailable", "error"]
    source: str = "open-meteo.com"
    retrieval_timestamp: str
    cached: bool = False
    cache_age_seconds: int = 0
    latitude: float
    longitude: float
    target_date: str
    target_time: Optional[str] = None
    weather: Optional[WeatherMetrics] = None
    warnings: List[str] = Field(default_factory=list)
    error: Optional[str] = None


# ---------------------------------------------------------------------------
# Tool B — Route Intelligence & Geocoding
# ---------------------------------------------------------------------------


class GeocodeRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=200)
    limit: int = Field(default=3, ge=1, le=5)


class GeocodeMatch(BaseModel):
    display_name: str
    latitude: float
    longitude: float
    place_type: str = "location"


class GeocodeResponse(BaseModel):
    status: Literal["ok", "not_found", "error"]
    source: str = "nominatim.openstreetmap.org"
    retrieval_timestamp: str
    cached: bool = False
    cache_age_seconds: int = 0
    query: str
    matches: List[GeocodeMatch] = Field(default_factory=list)
    error: Optional[str] = None


class RouteRequest(BaseModel):
    origin_lat: float = Field(..., ge=-90.0, le=90.0)
    origin_lon: float = Field(..., ge=-180.0, le=180.0)
    destination_lat: float = Field(..., ge=-90.0, le=90.0)
    destination_lon: float = Field(..., ge=-180.0, le=180.0)
    travel_profile: Literal["driving", "walking", "cycling"] = "driving"


class RouteResponse(BaseModel):
    status: Literal["ok", "unavailable", "error"]
    source: str = "router.project-osrm.org"
    retrieval_timestamp: str
    cached: bool = False
    cache_age_seconds: int = 0
    travel_profile: str
    distance_km: Optional[float] = None
    estimated_duration_minutes: Optional[float] = None
    is_live_traffic: bool = False
    traffic_note: str = "Estimated routing duration from road geometry; does not reflect live traffic conditions."
    geometry: Optional[Dict[str, Any]] = None
    warnings: List[str] = Field(default_factory=list)
    error: Optional[str] = None


# ---------------------------------------------------------------------------
# Workers & Availability
# ---------------------------------------------------------------------------


class WorkerBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    phone: str = Field(default="", max_length=40)
    role: str = Field(default="Field Technician", max_length=80)
    skills: List[str] = Field(default_factory=list)
    availability_status: Literal["available", "busy", "off_duty"] = "available"
    base_location: str = Field(default="Indore Central Depot", max_length=160)
    base_lat: float = Field(default=22.7196, ge=-90.0, le=90.0)
    base_lon: float = Field(default=75.8577, ge=-180.0, le=180.0)


class WorkerCreate(WorkerBase):
    is_demo: bool = False


class WorkerUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=40)
    role: Optional[str] = Field(default=None, max_length=80)
    skills: Optional[List[str]] = None
    availability_status: Optional[Literal["available", "busy", "off_duty"]] = None
    base_location: Optional[str] = Field(default=None, max_length=160)
    base_lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    base_lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)


class WorkerOut(WorkerBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    assignment_status: str
    is_demo: bool
    created_at: datetime


class AvailabilityCheckRequest(BaseModel):
    date: str
    start_time: str
    end_time: str
    required_count: int = Field(default=1, ge=1, le=50)
    required_skills: List[str] = Field(default_factory=list)

    @field_validator("date")
    @classmethod
    def _v_date(cls, v: str) -> str:
        return validate_date_str(v)

    @field_validator("start_time", "end_time")
    @classmethod
    def _v_time(cls, v: str) -> str:
        return validate_time_str(v)

    @model_validator(mode="after")
    def _check_range(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


class SiteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    address: str
    city: str
    latitude: float
    longitude: float
    is_demo: bool


class SiteCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    address: str = Field(..., min_length=3, max_length=300)
    city: str = Field(default="Indore", max_length=100)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


# ---------------------------------------------------------------------------
# Assignments
# ---------------------------------------------------------------------------


class AssignmentCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=180)
    description: str = Field(default="", max_length=2000)
    site_id: Optional[int] = None
    site_name: Optional[str] = Field(default=None, max_length=160)
    site_address: Optional[str] = Field(default=None, max_length=300)
    site_lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    site_lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    date: str
    start_time: str
    end_time: str
    required_workers: int = Field(default=1, ge=1, le=50)
    required_skills: List[str] = Field(default_factory=list)
    worker_ids: List[int] = Field(default_factory=list)
    status: Literal["Draft", "Pending Approval"] = "Pending Approval"
    weather_info: Optional[Dict[str, Any]] = None
    route_info: Optional[Dict[str, Any]] = None
    decision_status: Optional[str] = None
    decision_summary: Optional[str] = None
    confidence: Optional[ConfidenceLevel] = None
    idempotency_key: Optional[str] = Field(default=None, max_length=128)
    is_demo: bool = False

    @field_validator("date")
    @classmethod
    def _v_date(cls, v: str) -> str:
        return validate_date_str(v)

    @field_validator("start_time", "end_time")
    @classmethod
    def _v_time(cls, v: str) -> str:
        return validate_time_str(v)

    @model_validator(mode="after")
    def _v_site_and_time(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        if self.site_id is None and not (self.site_name and self.site_lat is not None and self.site_lon is not None):
            raise ValueError("Provide either site_id or site_name with site_lat and site_lon")
        return self


class AssignmentUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=180)
    description: Optional[str] = Field(default=None, max_length=2000)
    date: Optional[str] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    required_workers: Optional[int] = Field(default=None, ge=1, le=50)
    required_skills: Optional[List[str]] = None
    worker_ids: Optional[List[int]] = None
    status: Optional[AssignmentStatus] = None
    reason: Optional[str] = Field(default="", max_length=400)

    @field_validator("date")
    @classmethod
    def _v_date(cls, v: Optional[str]) -> Optional[str]:
        return validate_date_str(v) if v is not None else None

    @field_validator("start_time", "end_time")
    @classmethod
    def _v_time(cls, v: Optional[str]) -> Optional[str]:
        return validate_time_str(v) if v is not None else None


class AssignmentApproveRequest(BaseModel):
    approval_notes: str = Field(default="", max_length=500)
    worker_ids: Optional[List[int]] = None


class AssignmentHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    from_status: Optional[str]
    to_status: str
    reason: str
    changed_by: str
    created_at: datetime


class AssignmentOut(BaseModel):
    id: int
    title: str
    description: str
    site: SiteOut
    date: str
    start_time: str
    end_time: str
    required_workers: int
    required_skills: List[str]
    workers: List[WorkerOut]
    status: str
    weather_info: Optional[Dict[str, Any]] = None
    route_info: Optional[Dict[str, Any]] = None
    decision_status: Optional[str] = None
    decision_summary: Optional[str] = None
    confidence: Optional[str] = None
    approval_notes: Optional[str] = None
    approved_by: Optional[str] = None
    approved_at: Optional[datetime] = None
    is_demo: bool
    created_at: datetime
    updated_at: datetime
    history: List[AssignmentHistoryOut] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Decision Engine
# ---------------------------------------------------------------------------


class DecisionEvaluationRequest(BaseModel):
    target_date: str
    start_time: str
    end_time: str
    required_workers: int = Field(default=1, ge=1, le=50)
    weather: Optional[Dict[str, Any]] = None
    route: Optional[Dict[str, Any]] = None
    availability: Optional[Dict[str, Any]] = None
    is_outdoor: bool = True


class DecisionResult(BaseModel):
    status: DecisionStatus
    confidence: ConfidenceLevel
    summary: str
    reasons: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    travel_buffer_minutes: int = 20
    recommended_departure_time: Optional[str] = None
    requires_manager_approval: bool = True
    suggested_actions: List[str] = Field(default_factory=list)
    policy_checks: Dict[str, str] = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# Tool Call Inspector
# ---------------------------------------------------------------------------


class ToolExecutionLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: Optional[str] = None
    tool_name: str
    input_params: Dict[str, Any]
    output_data: Optional[Dict[str, Any]] = None
    duration_ms: float
    timestamp: datetime
    status: str
    retry_count: int
    error_details: Optional[str] = None
    source: str


# ---------------------------------------------------------------------------
# Notifications & Settings & Dashboard & Agent
# ---------------------------------------------------------------------------


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    severity: str
    title: str
    message: str
    is_read: bool
    related_assignment_id: Optional[int] = None
    is_demo: bool
    created_at: datetime


class AppSettingsPayload(BaseModel):
    openrouter_model: str = "openai/gpt-4o-mini"
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    agent_max_iterations: int = Field(default=8, ge=1, le=15)
    depot_name: str = "Indore Central Depot"
    depot_lat: float = Field(default=22.7196, ge=-90.0, le=90.0)
    depot_lon: float = Field(default=75.8577, ge=-180.0, le=180.0)
    travel_buffer_minutes: int = Field(default=20, ge=0, le=180)
    max_wind_kmh: float = Field(default=35.0, ge=5.0, le=150.0)
    max_precip_prob_pct: float = Field(default=60.0, ge=0.0, le=100.0)
    max_rainfall_mm: float = Field(default=5.0, ge=0.0, le=100.0)
    min_temp_c: float = Field(default=5.0, ge=-40.0, le=40.0)
    max_temp_c: float = Field(default=42.0, ge=10.0, le=60.0)
    preferred_shift_start: str = "08:00"
    preferred_shift_end: str = "19:00"
    theme: Literal["dark", "light"] = "dark"


class AppSettingsOut(AppSettingsPayload):
    openrouter_configured: bool
    openrouter_key_preview: str
    weather_provider: str = "Open-Meteo (api.open-meteo.com)"
    routing_provider: str = "OSRM (router.project-osrm.org) + OpenStreetMap Nominatim"


class AgentChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2500)
    conversation_id: Optional[str] = Field(default=None, max_length=64)


class AgentChatResponse(BaseModel):
    conversation_id: str
    configured: bool
    agent_mode: Literal["openrouter_live", "unconfigured", "provider_error"]
    reply: str
    confidence: ConfidenceLevel
    decision: Optional[DecisionResult] = None
    pending_assignment: Optional[AssignmentOut] = None
    tool_traces: List[ToolExecutionLogOut] = Field(default_factory=list)
    iterations_used: int = 0
    requires_clarification: bool = False
    error: Optional[str] = None
