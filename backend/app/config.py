"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for Sajag AI backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Sajag AI"
    app_version: str = "0.2.0"

    # Database
    database_url: str = "sqlite:///./sajag_local.db"

    # Gemini AI
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.8-flash"

    # SMS Provider (demo | twilio | disabled)
    sms_provider: str = "demo"
    sms_api_key: str = ""
    sms_api_secret: str = ""
    sms_sender_id: str = "SAJAGAI"
    demo_test_phone: str = ""

    # Safety & Auth
    demo_mode: bool = True
    auth_secret_key: str = "dev-sajag-ai-auth-secret-change-in-production"
    enable_reverse_geocoding: bool = True
    rate_limit_window_sec: int = 60
    rate_limit_max_reports: int = 8

    # Optional Email (SMTP)
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "alerts@sajag.local"

    # Storage & CORS
    storage_backend: str = "local"
    upload_dir: str = "uploads"
    max_image_size_mb: int = 10
    max_audio_size_mb: int = 15
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def upload_path(self) -> Path:
        path = Path(self.upload_dir)
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()
