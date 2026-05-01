"""Base agent with Thought -> Action -> Observation tracing."""

from __future__ import annotations

import asyncio
import json
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Awaitable, Callable, Dict, List, Optional

from loguru import logger

from config.settings import settings


@dataclass
class MockResponse:
    content: str


class LocalMockLLM:
    """Deterministic offline fallback so the demo runs without external APIs."""

    async def ainvoke(self, messages: Any) -> MockResponse:
        prompt = self._flatten(messages)

        if "任务分解" in prompt or "DAG" in prompt or "subtasks" in prompt:
            return MockResponse(self._decomposition_json())

        if "数据摘要" in prompt or "分析报告" in prompt or "销售" in prompt:
            return MockResponse(
                "# 数据分析报告\n\n"
                "## 结论\n"
                "- 核心品类在大促前期有明显增长空间。\n"
                "- 高客单商品应搭配分层优惠和会员专享权益。\n"
                "- 渠道上建议强化内容种草与私域承接。\n\n"
                "## 建议\n"
                "1. 预热期先放大高潜品类曝光。\n"
                "2. 爆发期使用阶梯满减和限时秒杀。\n"
                "3. 返场期重点触达未支付和未转化用户。\n"
            )

        if "策略" in prompt or "strategy" in prompt.lower():
            return MockResponse(
                "# 双十一运营策略\n\n"
                "## 目标\n"
                "- 提升GMV和转化率。\n"
                "- 强化会员复购。\n\n"
                "## 方案\n"
                "- 预热期: 内容种草和预约加购。\n"
                "- 爆发期: 阶梯满减、限时秒杀、直播联动。\n"
                "- 返场期: 补货提醒和二次触达。\n"
            )

        if "文案" in prompt or "copywriting" in prompt.lower():
            return MockResponse(
                "# 营销文案\n\n"
                "## 微信公众号\n"
                "标题: 双十一提前锁定爆款\n"
                "正文: ...\n\n"
                "## 短信\n"
                "- 双十一福利已上线，立即抢购。\n"
                "- 会员专享提前购，限时加码。\n"
            )

        if "监控" in prompt or "quality" in prompt.lower():
            return MockResponse(
                "# 监控报告\n\n"
                "- 状态: PASS\n"
                "- 风险: 低\n"
                "- 建议: 保持当前执行节奏并跟踪转化表现。\n"
            )

        return MockResponse("# Mock Response\n\nThe local fallback LLM generated this response.")

    def _flatten(self, messages: Any) -> str:
        if isinstance(messages, str):
            return messages
        if isinstance(messages, list):
            parts = []
            for item in messages:
                parts.append(getattr(item, "content", str(item)))
            return "\n".join(parts)
        return str(messages)

    def _decomposition_json(self) -> str:
        payload = {
            "task_name": "双十一运营自动化",
            "goal": "本地化多Agent协同完成双十一运营策划",
            "subtasks": [
                {
                    "id": "task_1",
                    "name": "销售数据分析",
                    "agent": "analyst",
                    "description": "读取本地 sales.csv，分析历史销量、品类分布、渠道表现和大促机会点",
                    "dependencies": [],
                    "priority": 1,
                    "status": "pending",
                },
                {
                    "id": "task_2",
                    "name": "策略方案制定",
                    "agent": "content",
                    "description": "根据数据分析结果生成双十一运营策略方案并输出到 outputs/strategy.md",
                    "dependencies": ["task_1"],
                    "priority": 2,
                    "status": "pending",
                },
                {
                    "id": "task_3",
                    "name": "营销文案生成",
                    "agent": "content",
                    "description": "基于策略方案生成多渠道营销文案并输出到 outputs/copywriting/",
                    "dependencies": ["task_2"],
                    "priority": 3,
                    "status": "pending",
                },
                {
                    "id": "task_4",
                    "name": "执行质量监控",
                    "agent": "monitor",
                    "description": "检查所有任务输出的完整性、一致性和风险",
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
        return json.dumps(payload, ensure_ascii=False, indent=2)


class BaseAgent(ABC):
    def __init__(self, name: str, role: str, llm: Any = None) -> None:
        self.name = name
        self.role = role
        self.llm = llm or self._create_llm()
        self.thought_chain: List[Dict[str, str]] = []
        self.tools: Dict[str, Dict[str, Any]] = {}
        self._register_default_tools()
        self.llm_mode = getattr(self, "llm_mode", "mock")
        logger.info("[Agent] %s initialized with role=%s", self.name, self.role)

    def _register_default_tools(self) -> None:
        return None

    def _create_llm(self) -> Any:
        provider = settings.llm_provider.lower()

        if provider == "ollama":
            try:
                from langchain_ollama import ChatOllama

                self.llm_mode = "ollama"
                return ChatOllama(
                    model=settings.ollama_model,
                    base_url=settings.ollama_base_url,
                    temperature=0.1,
                )
            except Exception as exc:
                logger.warning("[LLM] Ollama unavailable, fallback to mock: %s", exc)

        if provider == "openai" and settings.openai_api_key:
            try:
                from langchain_openai import ChatOpenAI

                self.llm_mode = "openai"
                return ChatOpenAI(
                    model=settings.openai_model,
                    api_key=settings.openai_api_key,
                    base_url=settings.openai_base_url,
                    temperature=0.1,
                )
            except Exception as exc:
                logger.warning("[LLM] OpenAI unavailable, fallback to mock: %s", exc)

        self.llm_mode = "mock"
        return LocalMockLLM()

    def register_tool(self, name: str, func: Callable[..., Any], description: str = "") -> None:
        self.tools[name] = {"func": func, "description": description}

    @property
    def tools_description(self) -> str:
        if not self.tools:
            return "- none"
        return "\n".join(f"- {name}: {meta['description']}" for name, meta in self.tools.items())

    def clear_thought_chain(self) -> None:
        self.thought_chain = []

    def log_thought(self, thought: str, action: str = "", observation: str = "") -> None:
        step = {
            "timestamp": datetime.now().isoformat(),
            "agent": self.name,
            "thought": thought,
            "action": action,
            "observation": observation,
        }
        self.thought_chain.append(step)
        logger.info("[%s] Thought: %s", self.name, thought)
        if action:
            logger.info("[%s] Action: %s", self.name, action)
        if observation:
            logger.info("[%s] Observation: %s", self.name, observation[:500])

    async def use_tool(self, tool_name: str, **kwargs: Any) -> Any:
        if tool_name not in self.tools:
            error = f"tool not found: {tool_name}"
            self.log_thought(thought=f"Attempted tool call {tool_name}", action="tool_error", observation=error)
            return {"error": error}

        tool = self.tools[tool_name]["func"]
        try:
            self.log_thought(
                thought=f"Need to use tool {tool_name}",
                action=f"{tool_name}({json.dumps(kwargs, ensure_ascii=False)})",
            )
            if asyncio.iscoroutinefunction(tool):
                result = await tool(**kwargs)
            else:
                result = tool(**kwargs)
            self.log_thought(thought=f"Tool {tool_name} completed", observation=str(result))
            return result
        except Exception as exc:
            self.log_thought(thought=f"Tool {tool_name} failed", observation=str(exc))
            return {"error": str(exc)}

    async def think(self, prompt: str) -> str:
        try:
            response = await self.llm.ainvoke(prompt)
            content = getattr(response, "content", str(response))
            self.log_thought(thought=f"LLM thought for prompt: {prompt[:100]}")
            return content
        except Exception as exc:
            self.log_thought(thought="LLM call failed", observation=str(exc))
            return f"Error: {exc}"

    @abstractmethod
    async def step(self, task: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
        raise NotImplementedError

    async def execute(self, task: Dict[str, Any], context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        context = context or {}
        self.clear_thought_chain()
        self.log_thought(thought=f"Perceive task environment: {task.get('description', '')}")

        try:
            result = await self.step(task, context)
            if result is None:
                result = {"status": "empty", "message": "No output produced"}
            return result
        except Exception as exc:
            self.log_thought(thought="Execution error", observation=str(exc))
            return {"status": "error", "error": str(exc)}

    def get_thought_chain_summary(self) -> str:
        if not self.thought_chain:
            return "no thought records"
        lines: List[str] = []
        for index, step in enumerate(self.thought_chain, start=1):
            lines.append(f"Step {index}: {step['thought']}")
            if step.get("action"):
                lines.append(f"  Action: {step['action']}")
            if step.get("observation"):
                lines.append(f"  Observation: {step['observation'][:200]}")
        return "\n".join(lines)
