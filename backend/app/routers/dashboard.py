"""Dashboard statistics and AI situation report endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import DashboardStatsOut, SituationReportOut
from app.services.incidents import build_situation_report, compute_dashboard_stats

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStatsOut)
def get_dashboard_stats(db: Session = Depends(get_db)):
    return compute_dashboard_stats(db)


@router.post("/situation-report", response_model=SituationReportOut)
def post_situation_report(db: Session = Depends(get_db)):
    return build_situation_report(db)
