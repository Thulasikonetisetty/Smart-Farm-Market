from functools import lru_cache
import os
from pathlib import Path
import secrets
from typing import List

from pydantic import BaseModel, Field, model_validator

try:
    from dotenv import load_dotenv
    _env_path = Path(__file__).resolve().parents[2] / ".env"
    if _env_path.exists():
        load_dotenv(_env_path)
except ImportError:
    pass


class Settings(BaseModel):
    app_env: str = Field(default_factory=lambda: os.getenv("APP_ENV", "development"))
    app_name: str = Field(default_factory=lambda: os.getenv("APP_NAME", "Smart Farm Market Link API"))
    api_prefix: str = Field(default_factory=lambda: os.getenv("API_PREFIX", "/api/v1"))
    cors_origins_raw: str = Field(
        default_factory=lambda: os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        )
    )

    data_backend_mode: str = Field(
        default_factory=lambda: os.getenv("DATA_BACKEND_MODE", "local").lower()
    )
    local_sqlite_path: str = Field(
        default_factory=lambda: os.getenv(
            "LOCAL_SQLITE_PATH",
            str(Path(__file__).resolve().parents[2] / "smart_farm_local.db"),
        )
    )
    local_upload_dir: str = Field(
        default_factory=lambda: os.getenv(
            "LOCAL_UPLOAD_DIR",
            str(Path(__file__).resolve().parents[2] / "uploads"),
        )
    )

    jwt_secret_key: str = Field(
        default_factory=lambda: os.getenv(
            "JWT_SECRET_KEY"
        ) or secrets.token_urlsafe(48)
    )
    jwt_algorithm: str = Field(default_factory=lambda: os.getenv("JWT_ALGORITHM", "HS256"))
    jwt_expire_minutes: int = Field(
        default_factory=lambda: int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))
    )

    supabase_url: str = Field(
        default_factory=lambda: os.getenv("SUPABASE_URL", "").rstrip("/")
    )
    supabase_anon_key: str = Field(default_factory=lambda: os.getenv("SUPABASE_ANON_KEY", ""))
    supabase_service_role_key: str = Field(
        default_factory=lambda: os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    )
    supabase_jwt_secret: str = Field(
        default_factory=lambda: os.getenv("SUPABASE_JWT_SECRET", "")
    )
    supabase_storage_bucket: str = Field(
        default_factory=lambda: os.getenv("SUPABASE_STORAGE_BUCKET", "crop-images")
    )

    data_gov_in_api_key: str = Field(
        default_factory=lambda: os.getenv("DATA_GOV_IN_API_KEY", "")
    )
    data_gov_in_resource_id: str = Field(
        default_factory=lambda: os.getenv(
            "DATA_GOV_IN_RESOURCE_ID", "9ef84268-d588-465a-a308-a864a43d0070"
        )
    )
    data_gov_in_base_url: str = Field(
        default_factory=lambda: os.getenv(
            "DATA_GOV_IN_BASE_URL", "https://api.data.gov.in/resource"
        ).rstrip("/")
    )

    price_freshness_max_days: int = Field(
        default_factory=lambda: int(os.getenv("PRICE_FRESHNESS_MAX_DAYS", "7"))
    )

    @model_validator(mode="after")
    def validate_production_jwt_secret(self):
        if self.app_env.lower() in {"production", "prod"}:
            configured_secret = os.getenv("JWT_SECRET_KEY", "")
            if len(configured_secret) < 32:
                raise ValueError(
                    "JWT_SECRET_KEY must be configured with at least 32 characters in production."
                )
        return self

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip() for o in self.cors_origins_raw.split(",") if o.strip()]

    @property
    def supabase_configured(self) -> bool:
        return bool(
            self.supabase_url and self.supabase_anon_key and self.supabase_service_role_key
        )

    @property
    def agmarknet_configured(self) -> bool:
        return bool(self.data_gov_in_api_key and self.data_gov_in_resource_id)


@lru_cache
def get_settings() -> Settings:
    return Settings()
