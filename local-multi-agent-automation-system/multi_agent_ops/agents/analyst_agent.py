"""Analyst agent for local CSV reading and data analysis."""

from __future__ import annotations

import json
import os
from typing import Any, Dict

import pandas as pd
from langchain_core.messages import HumanMessage, SystemMessage

from agents.base_agent import BaseAgent
from config.prompts import ANALYST_SYSTEM_PROMPT
from config.settings import settings
from tools.local_file_tool import list_files, read_file


class AnalystAgent(BaseAgent):
    def __init__(self, llm: Any = None) -> None:
        super().__init__(name="analyst", role="data analysis", llm=llm)
        self.register_tool("read_file", read_file, "read local files")
        self.register_tool("list_files", list_files, "list files in a local directory")

    async def step(self, task: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
        self.log_thought(thought="Inspect local data directory and locate sales.csv")
        file_info = self._list_data_files()
        self.log_thought(thought="Data files discovered", action="list_files", observation=json.dumps(file_info, ensure_ascii=False))

        sales_path = os.path.join(settings.data_dir, "sales.csv")
        data = await self._load_sales_data(sales_path)
        report = self._build_local_report(data, task, context)

        if self.llm_mode != "mock":
            try:
                response = await self.llm.ainvoke(
                    [
                        SystemMessage(content=ANALYST_SYSTEM_PROMPT),
                        HumanMessage(content=json.dumps({"task": task, "summary": data["summary"]}, ensure_ascii=False)),
                    ]
                )
                content = getattr(response, "content", "")
                if content.strip():
                    report = content
            except Exception:
                pass

        self.log_thought(thought="Analysis completed", observation=report[:500])
        return {
            "status": "completed",
            "type": "analysis",
            "report": report,
            "summary": data["summary"],
            "data_path": data["path"],
        }

    def _list_data_files(self) -> Dict[str, Any]:
        return list_files(settings.data_dir)

    async def _load_sales_data(self, file_path: str) -> Dict[str, Any]:
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"sales data not found: {file_path}")

        df = pd.read_csv(file_path)
        summary = {
            "rows": int(len(df)),
            "columns": list(df.columns),
            "total_revenue": float(df["total_amount"].sum()) if "total_amount" in df else 0.0,
            "avg_order_value": float(df["total_amount"].mean()) if "total_amount" in df else 0.0,
            "top_category": str(df.groupby("category")["total_amount"].sum().sort_values(ascending=False).index[0]) if "category" in df and "total_amount" in df else "N/A",
            "top_channel": str(df.groupby("channel")["total_amount"].sum().sort_values(ascending=False).index[0]) if "channel" in df and "total_amount" in df else "N/A",
            "return_rate": float(df["is_returned"].mean()) if "is_returned" in df else 0.0,
            "phase_revenue": df.groupby("campaign_phase")["total_amount"].sum().to_dict() if "campaign_phase" in df and "total_amount" in df else {},
        }

        return {"path": file_path, "summary": summary, "head": df.head(5).to_dict(orient="records")}

    def _build_local_report(self, data: Dict[str, Any], task: Dict[str, Any], context: Dict[str, Any]) -> str:
        summary = data["summary"]
        phase_revenue = summary.get("phase_revenue", {})
        phase_lines = "\n".join(f"- {k}: {v:.2f}" for k, v in phase_revenue.items()) if phase_revenue else "- N/A"

        return (
            "# 销售数据分析报告\n\n"
            f"## 任务\n{task.get('description', '')}\n\n"
            "## 关键指标\n"
            f"- 数据行数: {summary.get('rows', 0)}\n"
            f"- 总收入: {summary.get('total_revenue', 0.0):.2f}\n"
            f"- 平均客单价: {summary.get('avg_order_value', 0.0):.2f}\n"
            f"- 最高贡献品类: {summary.get('top_category', 'N/A')}\n"
            f"- 最高贡献渠道: {summary.get('top_channel', 'N/A')}\n"
            f"- 退货率: {summary.get('return_rate', 0.0) * 100:.2f}%\n\n"
            "## 分阶段收入\n"
            f"{phase_lines}\n\n"
            "## 建议\n"
            "1. 预热期强化高潜品类曝光。\n"
            "2. 爆发期使用阶梯满减和限时秒杀。\n"
            "3. 返场期针对未转化用户进行二次触达。\n"
        )
