"""Monitor agent for quality checks and risk detection."""

from __future__ import annotations

import json
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from agents.base_agent import BaseAgent
from config.prompts import MONITOR_SYSTEM_PROMPT


class MonitorAgent(BaseAgent):
    def __init__(self, llm: Any = None) -> None:
        super().__init__(name="monitor", role="quality and risk control", llm=llm)

    async def step(self, task: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
        self.log_thought(thought="Start quality checks on all task outputs")
        checks = []
        alerts = []

        for dep_id, dep_result in context.items():
            result = self._check_output(dep_id, dep_result)
            checks.append(result)
            if result["level"] in {"WARNING", "CRITICAL"}:
                alerts.append(result)

        if self.llm_mode != "mock":
            try:
                response = await self.llm.ainvoke(
                    [
                        SystemMessage(content=MONITOR_SYSTEM_PROMPT),
                        HumanMessage(content=json.dumps(context, ensure_ascii=False, default=str)),
                    ]
                )
                llm_note = getattr(response, "content", "")
                if llm_note:
                    checks.append({"check": "llm_review", "level": "INFO", "message": llm_note})
            except Exception:
                pass

        overall = "PASS"
        if any(item["level"] == "CRITICAL" for item in checks):
            overall = "CRITICAL"
        elif any(item["level"] == "WARNING" for item in checks):
            overall = "WARNING"

        report = {
            "timestamp": "local",
            "overall_status": overall,
            "total_checks": len(checks),
            "alerts": alerts,
            "checks": checks,
        }
        self.log_thought(thought="Monitoring completed", observation=json.dumps(report, ensure_ascii=False))
        return {"status": overall, "monitor_report": report}

    def _check_output(self, task_id: str, result: Any) -> Dict[str, Any]:
        if result is None:
            return {"check": "output_not_empty", "task_id": task_id, "level": "CRITICAL", "message": "missing output"}

        if isinstance(result, dict):
            content = result.get("content") or result.get("report") or result.get("monitor_report")
            if not content:
                return {"check": "content_presence", "task_id": task_id, "level": "WARNING", "message": "content missing or empty"}

            if result.get("status") == "error":
                return {"check": "execution_status", "task_id": task_id, "level": "CRITICAL", "message": str(result.get("error", "unknown"))}

        return {"check": "basic_quality", "task_id": task_id, "level": "INFO", "message": "ok"}
