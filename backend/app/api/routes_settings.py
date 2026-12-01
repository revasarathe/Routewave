"""Application settings endpoints (strictly excludes secret credentials)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.decision_engine import load_policy_settings
from app.models import AppSetting
from app.schemas import AppSettingsOut, AppSettingsPayload


router = APIRouter(prefix="/api", tags=["Settings"])


@router.get("/settings", response_model=AppSettingsOut)
def get_app_settings(db: Session = Depends(get_db)):
    env_cfg = get_settings()
    policy = load_policy_settings(db)
    return AppSettingsOut(
        **policy.model_dump(),
        openrouter_configured=env_cfg.is_openrouter_configured,
        openrouter_key_preview=env_cfg.masked_openrouter_key(),
    )


@router.put("/settings", response_model=AppSettingsOut)
def update_app_settings(payload: AppSettingsPayload, db: Session = Depends(get_db)):
    row = db.query(AppSetting).filter(AppSetting.key == "app_settings").first()
    if not row:
        row = AppSetting(key="app_settings", value=payload.model_dump())
        db.add(row)
    else:
        row.value = payload.model_dump()
    db.commit()
    env_cfg = get_settings()
    return AppSettingsOut(
        **payload.model_dump(),
        openrouter_configured=env_cfg.is_openrouter_configured,
        openrouter_key_preview=env_cfg.masked_openrouter_key(),
    )
