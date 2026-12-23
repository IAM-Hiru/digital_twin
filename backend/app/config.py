"""Application configuration for Apex TwinBMS (Supabase + Simulation backend)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv("APP_NAME", "Apex TwinBMS")
    environment: str = os.getenv("ENVIRONMENT", "development")
    supabase_url: str = os.getenv("SUPABASE_URL", "").strip()
    supabase_key: str = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        or os.getenv("SUPABASE_KEY", "").strip()
    )
    allow_local_fallback: bool = os.getenv("ALLOW_LOCAL_DB_FALLBACK", "true").lower() == "true"
    snapshot_path: Path = BASE_DIR / os.getenv("SNAPSHOT_PATH", "data/supabase_local_snapshot.json")
    cors_origins: tuple[str, ...] = tuple(
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"
        ).split(",")
        if origin.strip()
    )
    default_sim_tick_sec: float = float(os.getenv("DEFAULT_SIM_TICK_SEC", "2.0"))


settings = Settings()
