"""Content agent for strategy and copywriting generation."""

from __future__ import annotations

import json
import os
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from agents.base_agent import BaseAgent
from config.prompts import CONTENT_SYSTEM_PROMPT
from config.settings import settings
from tools.local_file_tool import write_file


class ContentAgent(BaseAgent):
    def __init__(self, llm: Any = None) -> None:
        super().__init__(name="content", role="strategy and copywriting", llm=llm)

    async def step(self, task: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
        name = task.get("name", "")
        description = task.get("description", "")
        combined_context = json.dumps(context, ensure_ascii=False, default=str)

        if "策略" in name or "strategy" in description.lower():
            return await self._build_strategy(description, combined_context)
        return await self._build_copywriting(description, combined_context)

    async def _build_strategy(self, description: str, context: str) -> Dict[str, Any]:
        local_strategy = self._local_strategy_text(description, context)
        final_text = local_strategy

        if self.llm_mode != "mock":
            try:
                response = await self.llm.ainvoke(
                    [
                        SystemMessage(content=CONTENT_SYSTEM_PROMPT),
                        HumanMessage(content=f"请输出双十一运营策略。\n任务: {description}\n上下文: {context}"),
                    ]
                )
                content = getattr(response, "content", "")
                if content.strip():
                    final_text = content
            except Exception:
                pass

        write_result = write_file("outputs/strategy.md", final_text)
        self.log_thought(thought="Strategy generated and saved", action="write_file", observation=str(write_result))

        return {"status": "completed", "type": "strategy", "content": final_text, "saved_to": write_result["path"]}

    async def _build_copywriting(self, description: str, context: str) -> Dict[str, Any]:
        local_copy = self._local_copywriting_text(description, context)
        final_text = local_copy

        if self.llm_mode != "mock":
            try:
                response = await self.llm.ainvoke(
                    [
                        SystemMessage(content=CONTENT_SYSTEM_PROMPT),
                        HumanMessage(content=f"请输出多渠道营销文案。\n任务: {description}\n上下文: {context}"),
                    ]
                )
                content = getattr(response, "content", "")
                if content.strip():
                    final_text = content
            except Exception:
                pass

        write_result = write_file("outputs/copywriting/marketing_copy.md", final_text)
        self.log_thought(thought="Copywriting generated and saved", action="write_file", observation=str(write_result))

        return {"status": "completed", "type": "copywriting", "content": final_text, "saved_to": write_result["path"]}

    def _local_strategy_text(self, description: str, context: str) -> str:
        return (
            "# 双十一运营策略\n\n"
            f"## 任务描述\n{description}\n\n"
            "## 策略框架\n"
            "- 预热期: 重点做内容种草和会员预约。\n"
            "- 爆发期: 使用阶梯满减、限时秒杀和直播联动。\n"
            "- 返场期: 通过补货提醒和券包触达未转化用户。\n\n"
            "## 渠道策略\n"
            "- 公域: 短视频、搜索和信息流。\n"
            "- 私域: 社群、短信、会员中心。\n\n"
            "## KPI\n"
            "- GMV提升\n"
            "- 转化率提升\n"
            "- 客单价提升\n"
        )

    def _local_copywriting_text(self, description: str, context: str) -> str:
        return (
            "# 双十一营销文案\n\n"
            "## 微信公众号\n"
            "标题: 双十一提前抢，爆款现在就看\n"
            "正文: 今年双十一，我们准备了更有诚意的价格和更丰富的权益，立即锁定心仪好物。\n\n"
            "## 短信\n"
            "- 双十一福利已上线，立即领取专属优惠。\n"
            "- 会员提前购开启，爆款低价先到先得。\n\n"
            "## 微博\n"
            "- 双十一攻略已更新，关注官方活动页。\n"
            "- 限时秒杀、阶梯满减、会员专享，今晚见。\n"
        )
