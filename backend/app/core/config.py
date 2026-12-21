from functools import lru_cache
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="before")
    @classmethod
    def _empty_strings_to_default(cls, values: object) -> object:
        if isinstance(values, dict):
            return {k: v for k, v in values.items() if v != ""}
        return values

    APP_ENV: str = "development"
    APP_NAME: str = "AI Job Automation Platform"
    APP_VERSION: str = "0.1.0"
    DEBUG: bool = False

    SECRET_KEY: str = "dev-only-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    PASSWORD_RESET_TOKEN_EXPIRE_MINUTES: int = 30

    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/jobfinder"
    DATABASE_SYNC_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/jobfinder"

    REDIS_URL: str = "redis://localhost:6379/0"

    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "qwen2.5"
    OLLAMA_EMBED_MODEL: str = "nomic-embed-text"
    OLLAMA_TIMEOUT_SECONDS: int = 120

    FRONTEND_URL: str = "http://localhost:3000"
    BACKEND_URL: str = "http://localhost:8000"
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    STORAGE_PATH: str = "./storage"
    MAX_UPLOAD_SIZE_MB: int = 10
    LOG_LEVEL: str = "INFO"

    # Configurable Hybrid Matching Weights (must sum to 1.0)
    MATCH_WEIGHT_SKILLS: float = 0.35
    MATCH_WEIGHT_EXPERIENCE: float = 0.20
    MATCH_WEIGHT_ROLE: float = 0.15
    MATCH_WEIGHT_EDUCATION: float = 0.05
    MATCH_WEIGHT_LOCATION: float = 0.10
    MATCH_WEIGHT_OTHER: float = 0.15

    # Optional Job Aggregator APIs (Adzuna India & Global)
    ADZUNA_APP_ID: str = ""
    ADZUNA_APP_KEY: str = ""

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
