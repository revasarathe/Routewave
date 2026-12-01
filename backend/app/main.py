"""RouteWave FastAPI Application Entrypoint."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import (
    routes_agent,
    routes_assignments,
    routes_dashboard,
    routes_demo,
    routes_health,
    routes_inspector,
    routes_notifications,
    routes_routing,
    routes_settings,
    routes_weather,
    routes_workers,
)
from app.config import get_settings
from app.database import SessionLocal, init_db
from app.seed import seed_initial_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield


settings = get_settings()

app = FastAPI(
    title="RouteWave Operations Intelligence API",
    description=(
        "Autonomous AI-powered field operations, weather intelligence, OSRM routing, "
        "and workforce dispatch API with genuine tool execution tracing."
    ),
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def safe_global_exception_handler(_request: Request, exc: Exception):
    # Never leak stack traces or environment secrets to clients
    return JSONResponse(
        status_code=500,
        content={
            "status": "error",
            "detail": "An internal server error occurred while processing the request.",
            "error_type": type(exc).__name__,
        },
    )


app.include_router(routes_health.router)
app.include_router(routes_agent.router)
app.include_router(routes_weather.router)
app.include_router(routes_routing.router)
app.include_router(routes_workers.router)
app.include_router(routes_assignments.router)
app.include_router(routes_inspector.router)
app.include_router(routes_dashboard.router)
app.include_router(routes_notifications.router)
app.include_router(routes_settings.router)
app.include_router(routes_demo.router)
