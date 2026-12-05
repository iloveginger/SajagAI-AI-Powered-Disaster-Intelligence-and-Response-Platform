"""FastAPI entry point for Sajag AI Agentic Disaster Response Platform."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import SessionLocal, engine
from app.migrations import run_migrations
from app.modules import (
    auth_router,
    authorities_router,
    audio_router,
    dashboard_router,
    incidents_router,
    notifications_router,
)
from app.seed import seed_demo_data
from app.services.gemini import is_gemini_configured

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    run_migrations(engine)
    db = SessionLocal()
    try:
        seed_demo_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Sajag AI — Agentic Disaster Response API",
    description="Automated multilingual emergency intake, location validation, authority matching, and notification coordination for Nepal.",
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

app.include_router(auth_router.router)
app.include_router(incidents_router.router)
app.include_router(authorities_router.router)
app.include_router(notifications_router.router)
app.include_router(dashboard_router.router)
app.include_router(audio_router.router)


@app.get("/api/health", tags=["Health"])
def health_check():
    db_backend = "postgresql" if "postgresql" in settings.database_url.lower() else "sqlite"
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "database_backend": db_backend,
        "gemini_configured": is_gemini_configured(),
        "gemini_model": settings.gemini_model,
        "sms_provider": settings.sms_provider,
        "demo_mode": settings.demo_mode,
    }
