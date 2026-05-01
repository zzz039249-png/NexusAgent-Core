"""Configuration and local path management for the ops system."""

from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv


def _resolve_base_dir() -> str:
    cwd = os.getcwd()
    if os.path.basename(cwd) == "multi_agent_ops":
        return cwd

    candidate = os.path.join(cwd, "multi_agent_ops")
    if os.path.isdir(candidate):
        return candidate

    return cwd


BASE_DIR = _resolve_base_dir()
load_dotenv(os.path.join(BASE_DIR, ".env"))


def _local_path(value: str | None, default: str) -> str:
    raw = value or default
    if os.path.isabs(raw):
        return raw
    return os.path.join(BASE_DIR, raw)


@dataclass(frozen=True)
class Settings:
    llm_provider: str = os.getenv("LLM_PROVIDER", "mock").lower()

    openai_api_key: str = os.getenv("OPENAI_API_KEY", "")
    openai_model: str = os.getenv("OPENAI_MODEL", "gpt-4o")
    openai_base_url: str = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")

    ollama_base_url: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    ollama_model: str = os.getenv("OLLAMA_MODEL", "qwen2.5:14b")

    db_path: str = _local_path(os.getenv("DB_PATH"), "ops_system.db")
    chroma_persist_dir: str = _local_path(os.getenv("CHROMA_PERSIST_DIR"), "chroma_data")
    data_dir: str = _local_path(os.getenv("DATA_DIR"), "data")
    output_dir: str = _local_path(os.getenv("OUTPUT_DIR"), "outputs")
    log_dir: str = _local_path(os.getenv("LOG_DIR"), "logs")

    log_level: str = os.getenv("LOG_LEVEL", "DEBUG")
    app_port: int = int(os.getenv("APP_PORT", "8501"))


settings = Settings()


def ensure_directories() -> None:
    """Create all local directories required by the system."""

    directories = [
        settings.data_dir,
        settings.output_dir,
        settings.log_dir,
        settings.chroma_persist_dir,
        os.path.join(settings.output_dir, "copywriting"),
    ]

    for directory in directories:
        os.makedirs(directory, exist_ok=True)

