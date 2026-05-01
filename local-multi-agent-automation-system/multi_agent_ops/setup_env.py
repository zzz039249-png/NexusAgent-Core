#!/usr/bin/env python3
"""Create local folders and optional demo data for the ops system."""

from __future__ import annotations

import os
from pathlib import Path

from config.settings import settings, ensure_directories


def _resolve_base_dir() -> str:
    cwd = os.getcwd()
    if os.path.basename(cwd) == "multi_agent_ops":
        return cwd
    candidate = os.path.join(cwd, "multi_agent_ops")
    return candidate if os.path.isdir(candidate) else cwd


def create_structure() -> None:
    base_dir = _resolve_base_dir()
    for rel in ["config", "core", "agents", "tools", "dashboard", "data", "outputs", "outputs/copywriting", "logs", "chroma_data"]:
        os.makedirs(os.path.join(base_dir, rel), exist_ok=True)

    for rel in ["config", "core", "agents", "tools", "dashboard"]:
        init_file = os.path.join(base_dir, rel, "__init__.py")
        if not os.path.exists(init_file):
            Path(init_file).write_text('"""package"""\n', encoding="utf-8")

    ensure_directories()

    env_path = os.path.join(base_dir, ".env")
    if not os.path.exists(env_path):
        Path(env_path).write_text(
            "\n".join(
                [
                    'LLM_PROVIDER=mock',
                    'OPENAI_API_KEY=',
                    'OPENAI_MODEL=gpt-4o',
                    'OPENAI_BASE_URL=https://api.openai.com/v1',
                    'OLLAMA_BASE_URL=http://localhost:11434',
                    'OLLAMA_MODEL=qwen2.5:14b',
                    'DB_PATH=./ops_system.db',
                    'CHROMA_PERSIST_DIR=./chroma_data',
                    'DATA_DIR=./data',
                    'OUTPUT_DIR=./outputs',
                    'LOG_DIR=./logs',
                    'LOG_LEVEL=DEBUG',
                ]
            )
            + "\n",
            encoding="utf-8",
        )

    try:
        from tools.local_file_tool import generate_sample_data

        generate_sample_data()
    except Exception:
        pass


if __name__ == "__main__":
    create_structure()
