"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    """Typed runtime configuration for RouteWave."""

    app_name: str = "RouteWave"
    app_tagline: str = "Your Operations. Intelligently Connected."
    app_version: str = "1.0.0"

    # OpenRouter (Backend-only)
    openrouter_api_key: str = Field(default="", repr=False)
    openrouter_model: str = "openai/gpt-4o-mini"
    openrouter_base_url: str = "https://openrouter.ai/api/v1"

    # Server
    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Database
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'routewave.db').as_posix()}"

    # Agent & HTTP Resilience
    agent_max_iterations: int = 8
    http_timeout_seconds: float = 12.0
    cache_ttl_seconds: int = 600

    # Default Operations Policy
    default_depot_name: str = "Indore Central Depot"
    default_depot_lat: float = 22.7196
    default_depot_lon: float = 75.8577
    default_travel_buffer_minutes: int = 20

    model_config = SettingsConfigDict(
        env_file=[str(ROOT_DIR / ".env"), str(BACKEND_DIR / ".env")],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_openrouter_configured(self) -> bool:
        key = (self.openrouter_api_key or "").strip()
        return bool(key and not key.startswith("your_") and len(key) > 10)

    def masked_openrouter_key(self) -> str:
        key = (self.openrouter_api_key or "").strip()
        if not key:
            return "Not configured"
        if len(key) <= 10:
            return "***"
        return f"{key[:6]}...{key[-4:]}"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
