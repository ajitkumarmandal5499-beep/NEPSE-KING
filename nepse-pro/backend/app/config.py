import os
import secrets
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"
    app_name: str = "NEPSE PRO"
    jwt_secret_key: str = os.getenv("JWT_SECRET_KEY") or secrets.token_urlsafe(48)
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    database_url: str = "sqlite:///./nepse_pro_dev.db"
    redis_url: str = "redis://localhost:6379/0"
    nepse_data_provider_url: str = ""
    nepse_data_provider_api_key: str = ""
    cors_origins: str = "http://localhost:3000,http://localhost:3001"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def licensed_feed_configured(self) -> bool:
        return bool(self.nepse_data_provider_url and self.nepse_data_provider_api_key)


settings = Settings()
