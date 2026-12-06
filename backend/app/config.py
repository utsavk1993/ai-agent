"""App settings, read from environment variables (or backend/.env)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://agent:agent@localhost:5440/agent"
    # Browser origins allowed to call this API. Set as JSON in .env,
    # for example CORS_ORIGINS='["http://localhost:3100"]'.
    cors_origins: list[str] = ["http://localhost:3100"]
    # Pause between streamed words from the echo agent, so streaming is visible.
    echo_delay_seconds: float = 0.04
    max_message_chars: int = 4000


@lru_cache
def get_settings() -> Settings:
    return Settings()
