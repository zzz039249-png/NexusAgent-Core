"""Optional web search tool with Tavily integration and local mock fallback."""

from __future__ import annotations

import os
from typing import Any, Dict, List

from loguru import logger


def web_search(query: str, max_results: int = 5) -> Dict[str, Any]:
    api_key = os.getenv("TAVILY_API_KEY", "").strip()
    if api_key:
        return _tavily_search(query, max_results, api_key)
    return _mock_search(query, max_results)


def _tavily_search(query: str, max_results: int, api_key: str) -> Dict[str, Any]:
    try:
        from tavily import TavilyClient

        client = TavilyClient(api_key=api_key)
        payload = client.search(query, max_results=max_results)
        results: List[Dict[str, Any]] = []
        for item in payload.get("results", []):
            results.append(
                {
                    "title": item.get("title", ""),
                    "url": item.get("url", ""),
                    "content": item.get("content", ""),
                    "score": item.get("score", 0),
                }
            )
        return {"status": "success", "source": "tavily", "results": results}
    except Exception as exc:
        logger.warning("[WebSearch] Tavily unavailable, using mock search: %s", exc)
        return _mock_search(query, max_results)


def _mock_search(query: str, max_results: int) -> Dict[str, Any]:
    results = [
        {
            "title": "双十一大促通用策略",
            "url": "",
            "content": "建议围绕预热、爆发、返场三阶段设计优惠节奏，并强化会员分层运营。",
            "score": 0.95,
        },
        {
            "title": "电商内容营销建议",
            "url": "",
            "content": "内容种草和直播联动通常能够提升站外引流与转化效率。",
            "score": 0.88,
        },
    ]
    logger.info("[WebSearch] mock search for query=%s", query)
    return {"status": "success", "source": "mock", "query": query, "results": results[:max_results]}
