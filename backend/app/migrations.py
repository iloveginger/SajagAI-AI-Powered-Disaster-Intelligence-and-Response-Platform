"""Idempotent database schema initialization and lightweight column migrations."""

import logging
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

from app.database import Base

logger = logging.getLogger(__name__)


def run_migrations(engine: Engine) -> None:
    """Create missing tables and safely add new columns if upgrading an existing DB."""
    Base.metadata.create_all(bind=engine)

    inspector = inspect(engine)
    dialect = engine.dialect.name
    json_type = "JSONB" if dialect == "postgresql" else "JSON"
    ts_type = "TIMESTAMPTZ" if dialect == "postgresql" else "DATETIME"
    bool_false = "FALSE" if dialect == "postgresql" else "0"

    # Ensure columns added in agentic refactor exist on pre-existing tables
    if "users" in inspector.get_table_names():
        user_cols = {col["name"] for col in inspector.get_columns("users")}
        if "password_hash" not in user_cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE users ADD COLUMN password_hash VARCHAR(255)"))

    if "incidents" in inspector.get_table_names():
        inc_cols = {col["name"] for col in inspector.get_columns("incidents")}
        alter_statements = []
        if dialect == "postgresql":
            if "title" in inc_cols:
                alter_statements.append("ALTER TABLE incidents ALTER COLUMN title DROP NOT NULL")
            if "description" in inc_cols:
                alter_statements.append("ALTER TABLE incidents ALTER COLUMN description DROP NOT NULL")
        add_map = {
            "title": "VARCHAR(255)",
            "description": "TEXT",
            "original_description": "TEXT",
            "location_accuracy": "FLOAT",
            "resolved_address": "VARCHAR(400)",
            "injuries_reported": "INTEGER",
            "ai_summary": "TEXT",
            "ai_suggested_severity": "VARCHAR(32)",
            "ai_confidence": "FLOAT",
            "ai_error": "TEXT",
            "idempotency_key": "VARCHAR(128)",
            "response_notes": "TEXT",
            "corrected_by_human": f"BOOLEAN DEFAULT {bool_false}",
            "reported_at": ts_type,
        }
        for col_name, col_sql in add_map.items():
            if col_name not in inc_cols:
                alter_statements.append(f"ALTER TABLE incidents ADD COLUMN {col_name} {col_sql}")

        if alter_statements:
            with engine.begin() as conn:
                for stmt in alter_statements:
                    logger.info("Applying migration: %s", stmt)
                    conn.execute(text(stmt))

        # Backfill legacy columns if present
        with engine.begin() as conn:
            if "description" in inc_cols and "original_description" in {
                col["name"] for col in inspect(engine).get_columns("incidents")
            }:
                conn.execute(
                    text(
                        "UPDATE incidents SET original_description = description "
                        "WHERE original_description IS NULL AND description IS NOT NULL"
                    )
                )
            if "reported_at" in {col["name"] for col in inspect(engine).get_columns("incidents")}:
                conn.execute(
                    text(
                        "UPDATE incidents SET reported_at = created_at "
                        "WHERE reported_at IS NULL AND created_at IS NOT NULL"
                    )
                )
        # Ensure json column exists if needed
        _ = json_type
