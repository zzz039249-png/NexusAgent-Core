"""Async internal message bus for agent coordination."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Awaitable, Callable, Dict, List, Optional

from loguru import logger


class MessageType(str, Enum):
    TASK_ASSIGN = "task_assign"
    TASK_RESULT = "task_result"
    TASK_ERROR = "task_error"
    STATUS_UPDATE = "status_update"
    ALERT = "alert"
    BROADCAST = "broadcast"


@dataclass
class Message:
    msg_type: MessageType
    sender: str
    receiver: str
    payload: Any
    timestamp: datetime = field(default_factory=datetime.now)
    correlation_id: Optional[str] = None

    def to_dict(self) -> dict:
        return {
            "msg_type": self.msg_type.value,
            "sender": self.sender,
            "receiver": self.receiver,
            "payload": self.payload,
            "timestamp": self.timestamp.isoformat(),
            "correlation_id": self.correlation_id,
        }


class MessageBus:
    def __init__(self) -> None:
        self._queues: Dict[str, asyncio.Queue] = {}
        self._subscribers: Dict[str, List[Callable[[Message], Awaitable[None]]]] = {}
        self._history: List[Message] = []
        self._lock = asyncio.Lock()

    async def register(self, agent_name: str) -> asyncio.Queue:
        async with self._lock:
            if agent_name not in self._queues:
                self._queues[agent_name] = asyncio.Queue()
                logger.info("[Bus] registered agent %s", agent_name)
            return self._queues[agent_name]

    async def send(self, message: Message) -> None:
        async with self._lock:
            self._history.append(message)

            if message.receiver == "broadcast":
                for name, queue in self._queues.items():
                    if name != message.sender:
                        await queue.put(message)
            elif message.receiver in self._queues:
                await self._queues[message.receiver].put(message)
            else:
                logger.warning("[Bus] dropped message for unregistered agent %s", message.receiver)

            for callback in self._subscribers.get(message.msg_type.value, []):
                try:
                    await callback(message)
                except Exception as exc:
                    logger.error("[Bus] subscriber callback failed: %s", exc)

    async def subscribe(self, msg_type: str, callback: Callable[[Message], Awaitable[None]]) -> None:
        async with self._lock:
            self._subscribers.setdefault(msg_type, []).append(callback)

    async def receive(self, agent_name: str, timeout: float = 30.0) -> Optional[Message]:
        if agent_name not in self._queues:
            return None
        try:
            return await asyncio.wait_for(self._queues[agent_name].get(), timeout=timeout)
        except asyncio.TimeoutError:
            return None

    def get_history(self, limit: int = 100) -> List[dict]:
        return [msg.to_dict() for msg in self._history[-limit:]]

    def get_stats(self) -> dict:
        return {
            "registered_agents": list(self._queues.keys()),
            "total_messages": len(self._history),
            "queue_sizes": {name: queue.qsize() for name, queue in self._queues.items()},
        }


message_bus = MessageBus()
