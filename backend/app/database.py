"""SQLAlchemy database engine and session management with resilient fallback."""

import logging
from typing import Generator

from sqlalchemy import create_engine, event, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


def _init_engine():
    configured_url = settings.database_url
    connect_args = {}

    if configured_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
        eng = create_engine(configured_url, connect_args=connect_args, pool_pre_ping=True)
    elif configured_url.startswith("postgresql"):
        connect_args["connect_timeout"] = 2
        try:
            eng = create_engine(configured_url, connect_args=connect_args, pool_pre_ping=True)
            with eng.connect() as test_conn:
                test_conn.execute(text("SELECT 1"))
            logger.info("Successfully connected to PostgreSQL database.")
            return eng
        except OperationalError as exc:
            fallback_url = "sqlite:///./sajag_local.db"
            logger.warning(
                "PostgreSQL connection to '%s' failed (%s). Falling back to local SQLite database (%s) for offline/local development.",
                configured_url.split("@")[-1] if "@" in configured_url else configured_url,
                exc,
                fallback_url,
            )
            eng = create_engine(fallback_url, connect_args={"check_same_thread": False}, pool_pre_ping=True)
    else:
        eng = create_engine(configured_url, pool_pre_ping=True)

    return eng


engine = _init_engine()

if engine.dialect.name == "sqlite":
    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Base declarative class for ORM models."""


def get_db() -> Generator[Session, None, None]:
    """Yield a scoped database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

