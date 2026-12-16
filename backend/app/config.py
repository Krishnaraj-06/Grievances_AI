from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    DATABASE_URL: str = "postgresql+asyncpg://civicpulse:civicpulse123@db:5432/civicpulse"
    SYNC_DATABASE_URL: str = "postgresql://civicpulse:civicpulse123@db:5432/civicpulse"
    OPENAI_API_KEY: str = ""
    EMBEDDING_PROVIDER: str = "local"
    WEIGHT_SEMANTIC: float = 0.40
    WEIGHT_SPATIAL: float = 0.25
    WEIGHT_CATEGORY: float = 0.15
    WEIGHT_TEMPORAL: float = 0.10
    WEIGHT_ENTITY: float = 0.10
    FUSION_THRESHOLD: float = 0.55
    SPATIAL_MAX_METERS: float = 1500.0
    CORS_ORIGINS: str = "http://localhost:3001"
    APP_ENV: str = "development"


@lru_cache
def get_settings() -> Settings:
    return Settings()
