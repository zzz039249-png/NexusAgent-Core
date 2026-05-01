"""Orchestration engine for dynamic DAG execution and local persistence."""

from __future__ import annotations

import asyncio
import json
import os
import sqlite3
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional, TypedDict

from loguru import logger

from config.settings import settings

try:
    from langgraph.graph import StateGraph
except Exception:
    StateGraph = None


class TaskState(TypedDict, total=False):
    task_id: str
    task_name: str
    goal: str
    subtasks: List[Dict[str, Any]]
    dag_edges: List[Dict[str, str]]
    completed_tasks: List[str]
    failed_tasks: List[str]
    results: Dict[str, Any]
    status: str


class TaskPersistence:
    def __init__(self, db_path: Optional[str] = None) -> None:
        self.db_path = db_path or settings.db_path
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        os.makedirs(os.path.dirname(self.db_path) or ".", exist_ok=True)
        conn = self._connect()
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS task_runs (
                run_id TEXT PRIMARY KEY,
                task_name TEXT NOT NULL,
                goal TEXT,
                status TEXT DEFAULT 'pending',
                dag_json TEXT,
                created_at TEXT,
                updated_at TEXT
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS subtasks (
                subtask_id TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                name TEXT NOT NULL,
                agent_type TEXT NOT NULL,
                description TEXT,
                dependencies TEXT,
                priority INTEGER DEFAULT 3,
                status TEXT DEFAULT 'pending',
                result TEXT,
                thought_chain TEXT,
                created_at TEXT,
                updated_at TEXT,
                FOREIGN KEY (run_id) REFERENCES task_runs(run_id)
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS thought_logs (
                log_id INTEGER PRIMARY KEY AUTOINCREMENT,
                subtask_id TEXT,
                agent_name TEXT,
                thought TEXT,
                action TEXT,
                observation TEXT,
                timestamp TEXT
            )
            """
        )
        conn.commit()
        conn.close()
        logger.info("[DB] initialized at %s", self.db_path)

    def save_run(self, run_id: str, task_name: str, goal: str, dag_json: str) -> None:
        now = datetime.now().isoformat()
        conn = self._connect()
        conn.execute(
            "INSERT OR REPLACE INTO task_runs (run_id, task_name, goal, status, dag_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (run_id, task_name, goal, "pending", dag_json, now, now),
        )
        conn.commit()
        conn.close()

    def save_subtask(
        self,
        subtask_id: str,
        run_id: str,
        name: str,
        agent_type: str,
        description: str,
        dependencies: str,
        priority: int = 3,
    ) -> None:
        now = datetime.now().isoformat()
        conn = self._connect()
        conn.execute(
            "INSERT OR REPLACE INTO subtasks (subtask_id, run_id, name, agent_type, description, dependencies, priority, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', COALESCE((SELECT created_at FROM subtasks WHERE subtask_id = ?), ?), ?)",
            (subtask_id, run_id, name, agent_type, description, dependencies, priority, subtask_id, now, now),
        )
        conn.commit()
        conn.close()

    def update_subtask_status(self, subtask_id: str, status: str, result: str | None = None, thought_chain: str | None = None) -> None:
        now = datetime.now().isoformat()
        conn = self._connect()
        if result is None and thought_chain is None:
            conn.execute(
                "UPDATE subtasks SET status = ?, updated_at = ? WHERE subtask_id = ?",
                (status, now, subtask_id),
            )
        else:
            conn.execute(
                "UPDATE subtasks SET status = ?, result = COALESCE(?, result), thought_chain = COALESCE(?, thought_chain), updated_at = ? WHERE subtask_id = ?",
                (status, result, thought_chain, now, subtask_id),
            )
        conn.commit()
        conn.close()

    def save_thought_log(self, subtask_id: str, agent_name: str, thought: str, action: str, observation: str) -> None:
        conn = self._connect()
        conn.execute(
            "INSERT INTO thought_logs (subtask_id, agent_name, thought, action, observation, timestamp) VALUES (?, ?, ?, ?, ?, ?)",
            (subtask_id, agent_name, thought, action, observation, datetime.now().isoformat()),
        )
        conn.commit()
        conn.close()

    def update_run_status(self, run_id: str, status: str) -> None:
        conn = self._connect()
        conn.execute(
            "UPDATE task_runs SET status = ?, updated_at = ? WHERE run_id = ?",
            (status, datetime.now().isoformat(), run_id),
        )
        conn.commit()
        conn.close()

    def get_all_runs(self, limit: int = 50) -> List[Dict[str, Any]]:
        conn = self._connect()
        rows = conn.execute("SELECT * FROM task_runs ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
        conn.close()
        return [dict(row) for row in rows]

    def get_subtasks(self, run_id: str) -> List[Dict[str, Any]]:
        conn = self._connect()
        rows = conn.execute("SELECT * FROM subtasks WHERE run_id = ? ORDER BY priority ASC, created_at ASC", (run_id,)).fetchall()
        conn.close()
        return [dict(row) for row in rows]

    def get_thought_logs(self, subtask_id: str) -> List[Dict[str, Any]]:
        conn = self._connect()
        rows = conn.execute("SELECT * FROM thought_logs WHERE subtask_id = ? ORDER BY timestamp ASC", (subtask_id,)).fetchall()
        conn.close()
        return [dict(row) for row in rows]


class DAGScheduler:
    @staticmethod
    def get_ready_tasks(subtasks: List[Dict[str, Any]], completed: List[str]) -> List[Dict[str, Any]]:
        ready: List[Dict[str, Any]] = []
        for task in subtasks:
            if task["id"] in completed:
                continue
            dependencies = task.get("dependencies", []) or []
            if all(dep in completed for dep in dependencies):
                ready.append(task)
        return ready


class Orchestrator:
    def __init__(self, persistence: Optional[TaskPersistence] = None) -> None:
        self.persistence = persistence or TaskPersistence()
        self.agents: Dict[str, Any] = {}

    def register_agent(self, name: str, agent: Any) -> None:
        self.agents[name] = agent

    async def run(self, task_name: str, goal: str) -> Dict[str, Any]:
        run_id = f"run_{uuid.uuid4().hex[:8]}"
        logger.info("[Orchestrator] starting run %s", run_id)

        master = self.agents.get("master")
        if master is None:
            raise RuntimeError("Master agent is not registered")

        decomposition = await master.execute({"id": "master_task", "name": task_name, "description": goal}, {})
        subtasks = decomposition.get("subtasks", [])
        dag_edges = decomposition.get("dag_edges", [])

        self.persistence.save_run(run_id, task_name, goal, json.dumps(decomposition, ensure_ascii=False, indent=2))
        for task in subtasks:
            self.persistence.save_subtask(
                subtask_id=task["id"],
                run_id=run_id,
                name=task["name"],
                agent_type=task["agent"],
                description=task["description"],
                dependencies=json.dumps(task.get("dependencies", []), ensure_ascii=False),
                priority=int(task.get("priority", 3)),
            )

        self.persistence.update_run_status(run_id, "running")

        completed: List[str] = []
        failed: List[str] = []
        results: Dict[str, Any] = {}

        max_iterations = len(subtasks) + 5
        iteration = 0

        while len(completed) + len(failed) < len(subtasks):
            iteration += 1
            if iteration > max_iterations:
                logger.warning("[Orchestrator] max iterations reached")
                break

            ready = DAGScheduler.get_ready_tasks(subtasks, completed)
            if not ready:
                remaining = [task["id"] for task in subtasks if task["id"] not in completed and task["id"] not in failed]
                failed.extend(remaining)
                break

            tasks = [self._execute_subtask(run_id, task, results) for task in ready]
            task_results = await asyncio.gather(*tasks, return_exceptions=True)

            for task, result in zip(ready, task_results):
                if isinstance(result, Exception):
                    failed.append(task["id"])
                    self.persistence.update_subtask_status(task["id"], "failed", result=str(result))
                    continue

                results[task["id"]] = result
                completed.append(task["id"])
                self.persistence.update_subtask_status(
                    task["id"],
                    "completed",
                    result=json.dumps(result, ensure_ascii=False, default=str),
                    thought_chain=json.dumps(self.agents[task["agent"]].thought_chain, ensure_ascii=False, default=str),
                )

        status = "completed" if not failed else "partial"
        self.persistence.update_run_status(run_id, status)

        return {
            "run_id": run_id,
            "status": status,
            "completed_tasks": completed,
            "failed_tasks": failed,
            "results": results,
            "dag_edges": dag_edges,
        }

    async def _execute_subtask(self, run_id: str, task: Dict[str, Any], results: Dict[str, Any]) -> Any:
        agent_type = task["agent"]
        agent = self.agents.get(agent_type)
        if agent is None:
            raise RuntimeError(f"agent not found: {agent_type}")

        context = {dep: results.get(dep) for dep in task.get("dependencies", [])}
        self.persistence.update_subtask_status(task["id"], "running")

        result = await agent.execute(task, context)

        for step in getattr(agent, "thought_chain", []):
            self.persistence.save_thought_log(
                subtask_id=task["id"],
                agent_name=agent.name,
                thought=step.get("thought", ""),
                action=step.get("action", ""),
                observation=step.get("observation", ""),
            )

        return result
