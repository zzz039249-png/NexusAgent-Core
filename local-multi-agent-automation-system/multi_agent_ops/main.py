#!/usr/bin/env python3
"""Main entrypoint for the local multi-agent operations system."""

from __future__ import annotations

import argparse
import asyncio
import os
import sys
from datetime import datetime

from loguru import logger

from agents.analyst_agent import AnalystAgent
from agents.content_agent import ContentAgent
from agents.master_agent import MasterAgent
from agents.monitor_agent import MonitorAgent
from config.settings import ensure_directories, settings
from core.bus import message_bus
from core.orchestrator import Orchestrator, TaskPersistence
from tools.local_file_tool import generate_sample_data


def setup_logging() -> None:
    ensure_directories()
    logger.remove()
    logger.add(
        sys.stderr,
        level=settings.log_level,
        format="{time:YYYY-MM-DD HH:mm:ss} | {level:<8} | {message}",
    )
    logger.add(
        os.path.join(settings.log_dir, "runtime.log"),
        level="DEBUG",
        format="{time:YYYY-MM-DD HH:mm:ss} | {level:<8} | {name}:{function}:{line} - {message}",
        rotation="10 MB",
        retention="7 days",
        encoding="utf-8",
    )


def prepare_runtime() -> TaskPersistence:
    ensure_directories()
    generate_sample_data()
    return TaskPersistence(settings.db_path)


async def run_demo(persistence: TaskPersistence) -> dict:
    logger.info("Starting demo at %s", datetime.now().isoformat())

    master = MasterAgent()
    analyst = AnalystAgent()
    content = ContentAgent()
    monitor = MonitorAgent()

    await message_bus.register("master")
    await message_bus.register("analyst")
    await message_bus.register("content")
    await message_bus.register("monitor")

    orchestrator = Orchestrator(persistence=persistence)
    orchestrator.register_agent("master", master)
    orchestrator.register_agent("analyst", analyst)
    orchestrator.register_agent("content", content)
    orchestrator.register_agent("monitor", monitor)

    goal = "双十一电商大促策划：分析销售数据，制定策略，并生成营销文案"
    result = await orchestrator.run(task_name="双十一大促自动化", goal=goal)

    logger.info("Run result: %s", result)
    for agent_name, agent in orchestrator.agents.items():
        if hasattr(agent, "get_thought_chain_summary"):
            logger.info("%s thought chain:\n%s", agent_name, agent.get_thought_chain_summary())

    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Local multi-agent ops system")
    parser.add_argument("--setup", action="store_true", help="only prepare folders and sample data")
    parser.add_argument("--dashboard", action="store_true", help="launch Streamlit dashboard")
    args = parser.parse_args()

    setup_logging()
    persistence = prepare_runtime()

    if args.setup:
        logger.info("Environment prepared.")
        return

    if args.dashboard:
        dashboard_path = os.path.join(os.path.dirname(__file__), "dashboard", "app.py")
        os.system(f'streamlit run "{dashboard_path}"')
        return

    asyncio.run(run_demo(persistence))


if __name__ == "__main__":
    main()
