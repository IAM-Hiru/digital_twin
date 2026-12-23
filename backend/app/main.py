"""FastAPI entry point for Apex TwinBMS Smart Building Digital Twin."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.config import settings
from app.database.supabase_db import db_manager
from app.simulation.engine import sim_engine

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await db_manager.connect()
    await sim_engine.initialize()
    sim_engine.start_loop()
    try:
        yield
    finally:
        await sim_engine.stop_loop()
        await db_manager.close()


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Software-based Smart Building Digital Twin & BMS Platform (Simulated IoT Telemetry)",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins) + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)
