"""FastAPI entry point for Sajag AI backend."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.routers import audio, dashboard, incidents, teams
from app.seed import ensure_default_teams
from app.services.gemini import is_gemini_configured

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    db = SessionLocal()
    try:
        ensure_default_teams(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Sajag AI API",
    description="AI-Powered Flood and Landslide Disaster Intelligence & Response Platform for Nepal",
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

app.mount("/uploads", StaticFiles(directory=str(settings.upload_path)), name="uploads")

app.include_router(incidents.router)
app.include_router(teams.router)
app.include_router(dashboard.router)
app.include_router(audio.router)


@app.get("/api/health", tags=["Health"])
def health_check():
    db_backend = "postgresql" if "postgresql" in settings.database_url.lower() else "sqlite"
    return {
        "status": "ok",
        "service": settings.app_name,
        "database_backend": db_backend,
        "gemini_configured": is_gemini_configured(),
        "gemini_model": settings.gemini_model,
    }
