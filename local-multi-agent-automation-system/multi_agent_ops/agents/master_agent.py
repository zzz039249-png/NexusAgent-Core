"""Master agent that decomposes a goal into a JSON DAG of subtasks."""

from __future__ import annotations

import json
import re
from typing import Any, Dict, Optional

from langchain_core.messages import HumanMessage, SystemMessage

from agents.base_agent import BaseAgent
from config.prompts import MASTER_SYSTEM_PROMPT


class MasterAgent(BaseAgent):
    def __init__(self, llm: Any = None) -> None:
        super().__init__(name="master", role="task decomposition and scheduling", llm=llm)

    async def step(self, task: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
        goal = task.get("description", task.get("goal", ""))
        self.log_thought(thought=f"Analyze goal and decompose it: {goal[:120]}")

        prompt = [
            SystemMessage(content=MASTER_SYSTEM_PROMPT),
            HumanMessage(content=f"Please decompose this goal into a JSON DAG:\n{goal}"),
        ]

        content: Optional[str] = None
        try:
            response = await self.llm.ainvoke(prompt)
            content = getattr(response, "content", str(response))
        except Exception:
            content = None

        parsed = self._parse_json(content) if content else None
        if parsed is None:
            parsed = self._default_decomposition(goal)

        self.log_thought(
            thought="Task decomposition completed",
            action=f"generated {len(parsed.get('subtasks', []))} subtasks",
            observation=json.dumps(parsed, ensure_ascii=False)[:600],
        )
        return parsed

    def _parse_json(self, content: str | None) -> Optional[Dict[str, Any]]:
        if not content:
            return None

        try:
            return json.loads(content)
        except Exception:
            pass

        fenced = re.findall(r"```(?:json)?\s*([\s\S]*?)```", content, flags=re.IGNORECASE)
        for chunk in fenced:
            try:
                return json.loads(chunk.strip())
            except Exception:
                continue

        start = content.find("{")
        end = content.rfind("}")
        if start != -1 and end != -1 and end > start:
            try:
                return json.loads(content[start : end + 1])
            except Exception:
                return None
        return None

    def _default_decomposition(self, goal: str) -> Dict[str, Any]:
        return {
            "task_name": "双十一运营自动化",
            "goal": goal,
            "subtasks": [
                {
                    "id": "task_1",
                    "name": "销售数据分析",
                    "agent": "analyst",
                    "description": "读取本地 sales.csv，分析销售趋势、品类结构、渠道表现和大促机会点",
                    "dependencies": [],
                    "priority": 1,
                    "status": "pending",
                },
                {
                    "id": "task_2",
                    "name": "策略方案制定",
                    "agent": "content",
                    "description": "根据数据分析结果制定双十一运营策略，并输出到 outputs/strategy.md",
                    "dependencies": ["task_1"],
                    "priority": 2,
                    "status": "pending",
                },
                {
                    "id": "task_3",
                    "name": "营销文案生成",
                    "agent": "content",
                    "description": "基于策略输出多渠道营销文案，并写入 outputs/copywriting/",
                    "dependencies": ["task_2"],
                    "priority": 3,
                    "status": "pending",
                },
                {
                    "id": "task_4",
                    "name": "执行质量监控",
                    "agent": "monitor",
                    "description": "检查所有输出的完整性、一致性和风险",
                    "dependencies": ["task_1", "task_2", "task_3"],
                    "priority": 4,
                    "status": "pending",
                },
            ],
            "dag_edges": [
                {"from": "task_1", "to": "task_2"},
                {"from": "task_2", "to": "task_3"},
                {"from": "task_1", "to": "task_4"},
                {"from": "task_2", "to": "task_4"},
                {"from": "task_3", "to": "task_4"},
            ],
        }
