"""Response teams endpoints."""

from typing import List

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import TeamCreateRequest, TeamOut
from app.services.incidents import create_team, list_teams

router = APIRouter(prefix="/api/teams", tags=["Response Teams"])


@router.get("", response_model=List[TeamOut])
def get_teams(db: Session = Depends(get_db)):
    return list_teams(db)


@router.post("", response_model=TeamOut, status_code=status.HTTP_201_CREATED)
def post_team(body: TeamCreateRequest, db: Session = Depends(get_db)):
    return create_team(db, body)
