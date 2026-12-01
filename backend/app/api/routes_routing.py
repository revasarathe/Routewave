"""Route Intelligence & Geocoding API endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.inspector import record_tool_execution
from app.models import Notification
from app.schemas import GeocodeRequest, RouteRequest
from app.tools.routing import calculate_route, geocode_location


router = APIRouter(prefix="/api", tags=["Routing"])


@router.post("/routes/geocode")
def geocode_address(payload: GeocodeRequest, db: Session = Depends(get_db)):
    out, log = record_tool_execution(
        db,
        tool_name="geocode_location",
        input_params=payload.model_dump(),
        source="nominatim",
        fn=lambda: geocode_location(query=payload.query, limit=payload.limit),
    )
    return {**out, "execution_id": log.id}


@router.post("/routes")
def compute_route(payload: RouteRequest, db: Session = Depends(get_db)):
    out, log = record_tool_execution(
        db,
        tool_name="calculate_route",
        input_params=payload.model_dump(),
        source="osrm",
        fn=lambda: calculate_route(
            origin_lat=payload.origin_lat,
            origin_lon=payload.origin_lon,
            destination_lat=payload.destination_lat,
            destination_lon=payload.destination_lon,
            travel_profile=payload.travel_profile,
        ),
    )
    if out.get("status") in {"error", "unavailable"}:
        db.add(
            Notification(
                type="route_failure",
                severity="warning" if out.get("status") == "unavailable" else "error",
                title="Route Calculation Issue",
                message=out.get("error") or "OSRM could not calculate the requested route.",
                is_demo=False,
            )
        )
        db.commit()
    return {**out, "execution_id": log.id}
