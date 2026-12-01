"""Weather Intelligence API endpoint."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.inspector import record_tool_execution
from app.models import Notification
from app.schemas import WeatherRequest
from app.tools.weather import get_weather


router = APIRouter(prefix="/api", tags=["Weather"])


@router.post("/weather")
def fetch_weather(payload: WeatherRequest, db: Session = Depends(get_db)):
    out, log = record_tool_execution(
        db,
        tool_name="get_weather",
        input_params=payload.model_dump(),
        source="open-meteo",
        fn=lambda: get_weather(
            latitude=payload.latitude,
            longitude=payload.longitude,
            target_date=payload.target_date,
            time_str=payload.time,
        ),
    )

    if out.get("status") == "warning" and out.get("warnings"):
        db.add(
            Notification(
                type="weather_warning",
                severity="warning",
                title=f"Weather Advisory for {payload.target_date}",
                message="; ".join(out["warnings"][:2]),
                is_demo=False,
            )
        )
        db.commit()
    elif out.get("status") == "error":
        db.add(
            Notification(
                type="api_failure",
                severity="error",
                title="Weather API Failure",
                message=out.get("error") or "Unable to fetch Open-Meteo forecast.",
                is_demo=False,
            )
        )
        db.commit()

    return {**out, "execution_id": log.id}
