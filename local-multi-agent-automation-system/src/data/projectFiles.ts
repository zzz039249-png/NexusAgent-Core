// All Python source files for the Multi-Agent Operations Automation System
export interface ProjectFile {
  path: string;
  language: string;
  content: string;
  description: string;
}

export const projectFiles: ProjectFile[] = [
  {
    path: "requirements.txt",
    language: "text",
    description: "Python 依赖包清单",
    content: `# ============================================
# Multi-Agent Ops System - Dependencies
# ============================================

# Core Framework
langgraph>=0.2.0
langchain>=0.3.0
langchain-openai>=0.2.0
langchain-community>=0.3.0

# Local LLM
ollama>=0.4.0

# Database & Storage
chromadb>=0.5.0
sqlalchemy>=2.0.0

# Async & Web
fastapi>=0.115.0
uvicorn>=0.32.0
httpx>=0.28.0
asyncio-throttle>=1.0.2

# Dashboard
streamlit>=1.40.0
plotly>=5.24.0
pandas>=2.2.0

# Utilities
python-dotenv>=1.0.0
loguru>=0.7.0
pydantic>=2.9.0
rich>=13.9.0
click>=8.1.0

# Search (optional)
tavily-python>=0.5.0`
  },
  {
    path: ".env",
    language: "bash",
    description: "环境变量配置文件",
    content: `# ============================================
# Multi-Agent Ops System - 环境配置
# ============================================

# LLM Provider: "openai" or "ollama"
LLM_PROVIDER=openai

# OpenAI Configuration
OPENAI_API_KEY=sk-your-openai-api-key-here
OPENAI_MODEL=gpt-4o
OPENAI_BASE_URL=https://api.openai.com/v1

# Ollama Configuration (本地模型)
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5:14b

# Database
DB_PATH=./ops_system.db
CHROMA_PERSIST_DIR=./chroma_data

# Paths
DATA_DIR=./data
OUTPUT_DIR=./outputs
LOG_DIR=./logs

# App
APP_PORT=8501
LOG_LEVEL=DEBUG`
  },
  {
    path: "config/settings.py",
    language: "python",
    description: "读取 .env 配置，设置本地路径",
    content: `"""
配置管理模块 - 读取 .env 文件并统一管理所有本地路径
"""
import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic_settings import BaseSettings
from pydantic import Field


# 项目根目录
PROJECT_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """全局配置，自动从 .env 加载"""

    # LLM Provider
    llm_provider: str = Field(default="openai", alias="LLM_PROVIDER")

    # OpenAI
    openai_api_key: str = Field(default="", alias="OPENAI_API_KEY")
    openai_model: str = Field(default="gpt-4o", alias="OPENAI_MODEL")
    openai_base_url: str = Field(
        default="https://api.openai.com/v1", alias="OPENAI_BASE_URL"
    )

    # Ollama
    ollama_base_url: str = Field(
        default="http://localhost:11434", alias="OLLAMA_BASE_URL"
    )
    ollama_model: str = Field(default="qwen2.5:14b", alias="OLLAMA_MODEL")

    # Database
    db_path: str = Field(
        default=str(PROJECT_ROOT / "ops_system.db"), alias="DB_PATH"
    )
    chroma_persist_dir: str = Field(
        default=str(PROJECT_ROOT / "chroma_data"), alias="CHROMA_PERSIST_DIR"
    )

    # Paths
    data_dir: str = Field(default=str(PROJECT_ROOT / "data"), alias="DATA_DIR")
    output_dir: str = Field(
        default=str(PROJECT_ROOT / "outputs"), alias="OUTPUT_DIR"
    )
    log_dir: str = Field(default=str(PROJECT_ROOT / "logs"), alias="LOG_DIR")

    # App
    app_port: int = Field(default=8501, alias="APP_PORT")
    log_level: str = Field(default="DEBUG", alias="LOG_LEVEL")

    model_config = {
        "env_file": str(PROJECT_ROOT / ".env"),
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }


def ensure_directories():
    """确保所有必要目录存在"""
    dirs = [
        settings.data_dir,
        settings.output_dir,
        settings.log_dir,
        settings.chroma_persist_dir,
        os.path.join(settings.output_dir, "copywriting"),
        os.path.join(settings.output_dir, "strategy"),
    ]
    for d in dirs:
        os.makedirs(d, exist_ok=True)


# 全局单例
load_dotenv(PROJECT_ROOT / ".env")
settings = Settings()
`
  },
  {
    path: "config/prompts.py",
    language: "python",
    description: "角色定义与 CoT 提示词模板",
    content: `"""
提示词模板模块 - 所有 Agent 的系统提示词与 CoT/ReAct 模板
"""

# ============================================================
# 通用推理模板 (CoT + ReAct)
# ============================================================
REACT_TEMPLATE = """你是一个专业的AI运营助手。请严格按照以下格式思考和行动：

## 当前状态
{state_summary}

## 思考循环（必须严格遵循）

 Thought: [分析当前情况，思考下一步应该做什么]
 Action: [选择一个工具来执行]
 Action Input: [工具的输入参数，JSON格式]
 Observation: [工具返回的结果]
 ... (可以多次 Thought/Action/Observation)
 Thought: [我现在知道最终答案了]
 Final Answer: [你的最终回答]

## 可用工具
{tools_description}

## 重要规则
1. 每一步都必须有明确的 Thought
2. 如果工具调用失败，分析原因并尝试替代方案
3. 最终回答必须基于 Observation 的事实
4. 不要编造数据或结果
"""

# ============================================================
# Master Agent - 主控 Agent
# ============================================================
MASTER_SYSTEM_PROMPT = """你是【运营主控中心】的 Master Agent。

你的职责：
1. 接收用户的运营需求（如："帮我策划双十一大促活动"）
2. 将需求分解为结构化的子任务列表（JSON DAG格式）
3. 定义每个子任务的依赖关系和优先级
4. 将子任务分配给对应的专业 Agent

输出格式要求（严格JSON）：
\\{
  "task_name": "任务名称",
  "goal": "总体目标",
  "subtasks": [
    \\{
      "id": "task_1",
      "name": "子任务名称",
      "agent": "analyst|content|monitor",
      "description": "详细描述",
      "dependencies": [],
      "priority": 1,
      "status": "pending"
    \\}
  ],
  "dag_edges": [
    \\{"from": "task_1", "to": "task_2"\\}
  ]
\\}

分解原则：
- 每个子任务应当是原子性的，可由单个 Agent 完成
- 明确标注依赖关系（哪些任务必须先完成）
- 优先级从1（最高）到5（最低）
- 考虑并行执行的可能性
"""

# ============================================================
# Analyst Agent - 数据分析 Agent
# ============================================================
ANALYST_SYSTEM_PROMPT = """你是【数据分析专家】Agent。

你的职责：
1. 读取和分析本地 CSV/Excel 数据文件
2. 计算关键运营指标（GMV、转化率、客单价、ROI等）
3. 发现数据中的趋势和异常
4. 生成数据洞察报告

分析框架：
- 趋势分析：同比/环比变化
- 结构分析：品类/渠道占比
- 异常检测：超出2σ的数据点
- 预测建议：基于历史数据的简单预测

输出格式：Markdown报告，包含表格和关键指标摘要。
"""

# ============================================================
# Content Agent - 内容创作 Agent
# ============================================================
CONTENT_SYSTEM_PROMPT = """你是【内容营销专家】Agent。

你的职责：
1. 根据数据分析结果和运营策略，创作营销内容
2. 生成多渠道文案（微信、微博、小红书、短信等）
3. 设计活动页面文案和促销话术
4. 确保内容符合品牌调性和平台规范

内容创作原则：
- AIDA模型：注意(Attention) -> 兴趣(Interest) -> 欲望(Desire) -> 行动(Action)
- 每个渠道的内容要适配其特点
- 包含明确的CTA（Call To Action）
- 考虑SEO关键词

输出格式：按渠道分类的Markdown文案集合。
"""

# ============================================================
# Monitor Agent - 监控 Agent
# ============================================================
MONITOR_SYSTEM_PROMPT = """你是【运营监控专家】Agent。

你的职责：
1. 监控整个Agent协作流程的执行状态
2. 检测异常和错误，触发告警
3. 验证其他Agent输出的质量和一致性
4. 在出现问题时提出修正建议

监控维度：
- 执行超时检测（单任务超过5分钟告警）
- 输出质量检查（是否为空、是否包含幻觉）
- 任务依赖完整性（所有前置任务是否已完成）
- 资源使用监控

告警级别：
- CRITICAL：流程中断，需要人工介入
- WARNING：异常但不影响主流程
- INFO：正常状态更新

输出格式：结构化的监控报告，包含状态码和详细信息。
"""

# ============================================================
# 子任务执行提示词
# ============================================================
TASK_EXECUTION_PROMPT = """请执行以下运营任务：

## 任务信息
- 任务ID: {task_id}
- 任务名称: {task_name}
- 任务描述: {task_description}
- 分配Agent: {agent_type}

## 上下文信息
{context}

## 要求
1. 严格按照 Thought -> Action -> Observation 循环执行
2. 如果需要读取文件，使用 local_file_read 工具
3. 如果需要搜索信息，使用 web_search 工具
4. 将最终结果以 Markdown 格式输出
"""
`
  },
  {
    path: "core/bus.py",
    language: "python",
    description: "异步消息总线 - Agent间通信",
    content: `"""
异步消息总线 - 基于 asyncio 的 Agent 间通信机制
"""
import asyncio
from typing import Any, Callable, Dict, List, Optional
from dataclasses import dataclass, field
from datetime import datetime
from loguru import logger
from enum import Enum


class MessageType(str, Enum):
    """消息类型枚举"""
    TASK_ASSIGN = "task_assign"
    TASK_RESULT = "task_result"
    TASK_ERROR = "task_error"
    STATUS_UPDATE = "status_update"
    ALERT = "alert"
    BROADCAST = "broadcast"


@dataclass
class Message:
    """消息数据类"""
    msg_type: MessageType
    sender: str
    receiver: str  # "broadcast" 表示广播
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
    """
    异步消息总线
    - 支持点对点消息
    - 支持广播消息
    - 支持消息订阅/发布模式
    """

    def __init__(self):
        self._queues: Dict[str, asyncio.Queue] = {}
        self._subscribers: Dict[str, List[Callable]] = {}
        self._history: List[Message] = []
        self._lock = asyncio.Lock()

    async def register(self, agent_name: str) -> asyncio.Queue:
        """注册一个Agent，返回其消息队列"""
        async with self._lock:
            if agent_name not in self._queues:
                self._queues[agent_name] = asyncio.Queue()
                logger.info(f"[Bus] Agent '{agent_name}' 已注册到消息总线")
            return self._queues[agent_name]

    async def send(self, message: Message):
        """发送消息到指定Agent"""
        async with self._lock:
            self._history.append(message)

            if message.receiver == "broadcast":
                # 广播给所有已注册的Agent
                for name, queue in self._queues.items():
                    if name != message.sender:
                        await queue.put(message)
                logger.debug(
                    f"[Bus] 广播消息 from={message.sender} "
                    f"type={message.msg_type.value}"
                )
            elif message.receiver in self._queues:
                await self._queues[message.receiver].put(message)
                logger.debug(
                    f"[Bus] 消息 from={message.sender} -> to={message.receiver} "
                    f"type={message.msg_type.value}"
                )
            else:
                logger.warning(
                    f"[Bus] 目标Agent '{message.receiver}' 未注册，消息丢弃"
                )

            # 触发订阅者回调
            msg_type = message.msg_type.value
            if msg_type in self._subscribers:
                for callback in self._subscribers[msg_type]:
                    try:
                        await callback(message)
                    except Exception as e:
                        logger.error(f"[Bus] 订阅者回调执行失败: {e}")

    async def subscribe(self, msg_type: str, callback: Callable):
        """订阅特定类型的消息"""
        async with self._lock:
            if msg_type not in self._subscribers:
                self._subscribers[msg_type] = []
            self._subscribers[msg_type].append(callback)
            logger.info(f"[Bus] 新订阅者注册 for type='{msg_type}'")

    async def receive(self, agent_name: str, timeout: float = 30.0) -> Optional[Message]:
        """接收消息（带超时）"""
        if agent_name not in self._queues:
            logger.warning(f"[Bus] Agent '{agent_name}' 未注册")
            return None
        try:
            message = await asyncio.wait_for(
                self._queues[agent_name].get(), timeout=timeout
            )
            return message
        except asyncio.TimeoutError:
            logger.debug(f"[Bus] Agent '{agent_name}' 接收超时 ({timeout}s)")
            return None

    def get_history(self, limit: int = 100) -> List[dict]:
        """获取消息历史"""
        return [m.to_dict() for m in self._history[-limit:]]

    def get_stats(self) -> dict:
        """获取总线统计信息"""
        return {
            "registered_agents": list(self._queues.keys()),
            "total_messages": len(self._history),
            "queue_sizes": {
                name: q.qsize() for name, q in self._queues.items()
            },
        }


# 全局消息总线单例
message_bus = MessageBus()
`
  },
  {
    path: "core/memory.py",
    language: "python",
    description: "ChromaDB 向量检索 - 长期记忆模块",
    content: `"""
向量记忆模块 - 基于 ChromaDB 的长期记忆与知识检索
"""
import os
from typing import Any, Dict, List, Optional
from loguru import logger

try:
    import chromadb
    from chromadb.config import Settings as ChromaSettings
    CHROMA_AVAILABLE = True
except ImportError:
    CHROMA_AVAILABLE = False
    logger.warning("ChromaDB 未安装，长期记忆功能将不可用")


class MemoryStore:
    """
    基于 ChromaDB 的向量记忆存储
    - 支持存储 Agent 的推理历史和知识
    - 支持语义检索相关记忆
    - 本地持久化到文件夹
    """

    def __init__(self, persist_dir: str, collection_name: str = "ops_memory"):
        self.persist_dir = persist_dir
        self.collection_name = collection_name
        self._client = None
        self._collection = None

        if CHROMA_AVAILABLE:
            self._init_chroma()

    def _init_chroma(self):
        """初始化 ChromaDB 客户端"""
        os.makedirs(self.persist_dir, exist_ok=True)
        try:
            self._client = chromadb.PersistentClient(path=self.persist_dir)
            self._collection = self._client.get_or_create_collection(
                name=self.collection_name,
                metadata={"description": "Multi-Agent Ops 长期记忆"}
            )
            logger.info(
                f"[Memory] ChromaDB 初始化成功，"
                f"集合='{self.collection_name}'，"
                f"已有 {self._collection.count()} 条记忆"
            )
        except Exception as e:
            logger.error(f"[Memory] ChromaDB 初始化失败: {e}")
            self._client = None
            self._collection = None

    def store(self, text: str, metadata: Optional[Dict[str, Any]] = None,
              doc_id: Optional[str] = None) -> bool:
        """
        存储一段记忆
        Args:
            text: 记忆文本内容
            metadata: 元数据（如 agent_name, task_id, timestamp 等）
            doc_id: 文档ID，不提供则自动生成
        """
        if not self._collection:
            logger.warning("[Memory] ChromaDB 不可用，跳过存储")
            return False

        try:
            if doc_id is None:
                doc_id = f"mem_{self._collection.count() + 1}"

            self._collection.add(
                documents=[text],
                metadatas=[metadata or {}],
                ids=[doc_id],
            )
            logger.debug(f"[Memory] 已存储记忆 id={doc_id}")
            return True
        except Exception as e:
            logger.error(f"[Memory] 存储失败: {e}")
            return False

    def search(self, query: str, n_results: int = 5) -> List[Dict[str, Any]]:
        """
        语义检索相关记忆
        Args:
            query: 查询文本
            n_results: 返回结果数量
        Returns:
            匹配的记忆列表
        """
        if not self._collection:
            logger.warning("[Memory] ChromaDB 不可用，返回空结果")
            return []

        try:
            results = self._collection.query(
                query_texts=[query],
                n_results=min(n_results, self._collection.count()),
            )
            memories = []
            if results and results["documents"]:
                for i, doc in enumerate(results["documents"][0]):
                    memory = {
                        "text": doc,
                        "metadata": results["metadatas"][0][i] if results["metadatas"] else {},
                        "distance": results["distances"][0][i] if results["distances"] else None,
                        "id": results["ids"][0][i] if results["ids"] else None,
                    }
                    memories.append(memory)
            logger.debug(f"[Memory] 检索到 {len(memories)} 条相关记忆")
            return memories
        except Exception as e:
            logger.error(f"[Memory] 检索失败: {e}")
            return []

    def get_stats(self) -> Dict[str, Any]:
        """获取记忆库统计信息"""
        if not self._collection:
            return {"status": "unavailable", "count": 0}
        return {
            "status": "active",
            "collection": self.collection_name,
            "count": self._collection.count(),
            "persist_dir": self.persist_dir,
        }

    def clear(self):
        """清空记忆库"""
        if self._client and self._collection:
            self._client.delete_collection(self.collection_name)
            self._collection = self._client.get_or_create_collection(
                name=self.collection_name,
                metadata={"description": "Multi-Agent Ops 长期记忆"}
            )
            logger.info("[Memory] 记忆库已清空")
`
  },
  {
    path: "core/orchestrator.py",
    language: "python",
    description: "LangGraph 任务编排引擎 - DAG调度核心",
    content: `"""
任务编排引擎 - 基于 LangGraph 的 DAG 调度核心
"""
import json
import sqlite3
import os
from datetime import datetime
from typing import Any, Dict, List, Optional, TypedDict
from loguru import logger

from config.settings import settings


# ============================================================
# 状态定义
# ============================================================
class TaskState(TypedDict, total=False):
    """LangGraph 状态定义"""
    task_id: str
    task_name: str
    goal: str
    subtasks: List[Dict[str, Any]]
    dag_edges: List[Dict[str, str]]
    current_task: Optional[str]
    completed_tasks: List[str]
    failed_tasks: List[str]
    results: Dict[str, Any]
    messages: List[Dict[str, Any]]
    status: str  # pending, running, completed, failed


# ============================================================
# SQLite 持久化层
# ============================================================
class TaskPersistence:
    """任务状态持久化到 SQLite"""

    def __init__(self, db_path: str = None):
        self.db_path = db_path or settings.db_path
        self._init_db()

    def _init_db(self):
        """初始化数据库表结构"""
        os.makedirs(os.path.dirname(self.db_path) or ".", exist_ok=True)
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS task_runs (
                run_id TEXT PRIMARY KEY,
                task_name TEXT NOT NULL,
                goal TEXT,
                status TEXT DEFAULT 'pending',
                dag_json TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        cursor.execute("""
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
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (run_id) REFERENCES task_runs(run_id)
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS thought_logs (
                log_id INTEGER PRIMARY KEY AUTOINCREMENT,
                subtask_id TEXT,
                agent_name TEXT,
                thought TEXT,
                action TEXT,
                observation TEXT,
                timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (subtask_id) REFERENCES subtasks(subtask_id)
            )
        """)

        conn.commit()
        conn.close()
        logger.info(f"[DB] SQLite 数据库初始化完成: {self.db_path}")

    def save_run(self, run_id: str, task_name: str, goal: str, dag_json: str):
        """保存一次任务运行"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            """INSERT OR REPLACE INTO task_runs
               (run_id, task_name, goal, status, dag_json, updated_at)
               VALUES (?, ?, ?, 'pending', ?, ?)""",
            (run_id, task_name, goal, dag_json, datetime.now().isoformat()),
        )
        conn.commit()
        conn.close()

    def save_subtask(self, subtask_id: str, run_id: str, name: str,
                     agent_type: str, description: str, dependencies: str,
                     priority: int = 3):
        """保存子任务"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            """INSERT OR REPLACE INTO subtasks
               (subtask_id, run_id, name, agent_type, description,
                dependencies, priority, status, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)""",
            (subtask_id, run_id, name, agent_type, description,
             dependencies, priority, datetime.now().isoformat()),
        )
        conn.commit()
        conn.close()

    def update_subtask_status(self, subtask_id: str, status: str,
                              result: str = None):
        """更新子任务状态"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        if result:
            cursor.execute(
                """UPDATE subtasks
                   SET status=?, result=?, updated_at=?
                   WHERE subtask_id=?""",
                (status, result, datetime.now().isoformat(), subtask_id),
            )
        else:
            cursor.execute(
                """UPDATE subtasks SET status=?, updated_at=?
                   WHERE subtask_id=?""",
                (status, datetime.now().isoformat(), subtask_id),
            )
        conn.commit()
        conn.close()

    def save_thought_log(self, subtask_id: str, agent_name: str,
                        thought: str, action: str, observation: str):
        """保存推理链路日志"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            """INSERT INTO thought_logs
               (subtask_id, agent_name, thought, action, observation)
               VALUES (?, ?, ?, ?, ?)""",
            (subtask_id, agent_name, thought, action, observation),
        )
        conn.commit()
        conn.close()

    def update_run_status(self, run_id: str, status: str):
        """更新运行状态"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            """UPDATE task_runs SET status=?, updated_at=? WHERE run_id=?""",
            (status, datetime.now().isoformat(), run_id),
        )
        conn.commit()
        conn.close()

    def get_run(self, run_id: str) -> Optional[Dict]:
        """获取运行记录"""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM task_runs WHERE run_id=?", (run_id,))
        row = cursor.fetchone()
        conn.close()
        return dict(row) if row else None

    def get_subtasks(self, run_id: str) -> List[Dict]:
        """获取所有子任务"""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM subtasks WHERE run_id=?", (run_id,))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]

    def get_thought_logs(self, subtask_id: str) -> List[Dict]:
        """获取推理日志"""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM thought_logs WHERE subtask_id=? ORDER BY timestamp",
            (subtask_id,),
        )
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]

    def get_all_runs(self, limit: int = 50) -> List[Dict]:
        """获取所有运行记录"""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM task_runs ORDER BY created_at DESC LIMIT ?", (limit,)
        )
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]


# ============================================================
# DAG 调度器
# ============================================================
class DAGScheduler:
    """
    动态 DAG 调度器
    - 拓扑排序确定执行顺序
    - 支持并行执行无依赖的子任务
    - 支持断点续跑（从失败处恢复）
    """

    @staticmethod
    def topological_sort(subtasks: List[Dict], edges: List[Dict]) -> List[List[str]]:
        """
        拓扑排序，返回分层执行计划
        每层内的任务可以并行执行
        """
        # 构建邻接表
        task_ids = {t["id"] for t in subtasks}
        in_degree = {tid: 0 for tid in task_ids}
        graph = {tid: [] for tid in task_ids}

        for edge in edges:
            from_id = edge["from"]
            to_id = edge["to"]
            if from_id in task_ids and to_id in task_ids:
                graph[from_id].append(to_id)
                in_degree[to_id] += 1

        # 分层 BFS
        layers = []
        queue = [tid for tid, deg in in_degree.items() if deg == 0]

        while queue:
            current_layer = queue.copy()
            layers.append(current_layer)
            next_queue = []
            for tid in current_layer:
                for neighbor in graph[tid]:
                    in_degree[neighbor] -= 1
                    if in_degree[neighbor] == 0:
                        next_queue.append(neighbor)
            queue = next_queue

        # 检查是否有环
        scheduled = sum(len(layer) for layer in layers)
        if scheduled != len(task_ids):
            raise ValueError("DAG中存在环，无法完成拓扑排序")

        return layers

    @staticmethod
    def get_ready_tasks(
        subtasks: List[Dict],
        edges: List[Dict],
        completed: List[str],
    ) -> List[Dict]:
        """获取当前可执行的任务（依赖已全部完成）"""
        ready = []
        for task in subtasks:
            if task["id"] in completed:
                continue
            if task.get("status") in ("completed", "running"):
                continue

            deps = task.get("dependencies", [])
            if all(dep in completed for dep in deps):
                ready.append(task)
        return ready


# ============================================================
# 编排引擎主类
# ============================================================
class Orchestrator:
    """
    主控编排引擎
    - 接收用户任务
    - 调用 MasterAgent 分解任务
    - 通过 DAG 调度器分配子任务给对应 Agent
    - 管理状态流转和持久化
    """

    def __init__(self, persistence: TaskPersistence = None):
        self.persistence = persistence or TaskPersistence()
        self.scheduler = DAGScheduler()
        self.agents = {}  # agent_name -> agent_instance
        logger.info("[Orchestrator] 编排引擎初始化完成")

    def register_agent(self, name: str, agent):
        """注册Agent"""
        self.agents[name] = agent
        logger.info(f"[Orchestrator] Agent '{name}' 已注册")

    async def run(self, task_name: str, goal: str) -> Dict[str, Any]:
        """
        执行完整任务流程
        1. MasterAgent 分解任务
        2. DAG调度器计算执行计划
        3. 按依赖关系分配子任务
        4. 汇总结果
        """
        import uuid
        run_id = f"run_{uuid.uuid4().hex[:8]}"

        logger.info(f"[Orchestrator] ========== 开始任务运行 {run_id} ==========")
        logger.info(f"[Orchestrator] 任务: {task_name}")
        logger.info(f"[Orchestrator] 目标: {goal}")

        # Step 1: Master Agent 分解任务
        logger.info("[Orchestrator] Step 1: 调用 MasterAgent 分解任务...")
        master = self.agents.get("master")
        if not master:
            logger.error("[Orchestrator] MasterAgent 未注册!")
            return {"status": "failed", "error": "MasterAgent not registered"}

        decomposition = await master.execute(goal)
        logger.info(f"[Orchestrator] 任务分解完成: {json.dumps(decomposition, ensure_ascii=False, indent=2)}")

        # Step 2: 持久化
        subtasks = decomposition.get("subtasks", [])
        dag_edges = decomposition.get("dag_edges", [])
        self.persistence.save_run(
            run_id, task_name, goal,
            json.dumps(decomposition, ensure_ascii=False),
        )

        for subtask in subtasks:
            self.persistence.save_subtask(
                subtask_id=subtask["id"],
                run_id=run_id,
                name=subtask["name"],
                agent_type=subtask["agent"],
                description=subtask["description"],
                dependencies=json.dumps(subtask.get("dependencies", [])),
                priority=subtask.get("priority", 3),
            )

        self.persistence.update_run_status(run_id, "running")

        # Step 3: DAG 调度执行
        logger.info("[Orchestrator] Step 2: DAG 调度执行...")
        completed_tasks = []
        failed_tasks = []
        results = {}

        # 获取断点续跑信息
        for subtask in subtasks:
            if subtask.get("status") == "completed":
                completed_tasks.append(subtask["id"])

        max_iterations = len(subtasks) + 5  # 防止无限循环
        iteration = 0

        while len(completed_tasks) + len(failed_tasks) < len(subtasks):
            iteration += 1
            if iteration > max_iterations:
                logger.warning("[Orchestrator] 达到最大迭代次数，停止执行")
                break

            ready = self.scheduler.get_ready_tasks(
                subtasks, dag_edges, completed_tasks
            )

            if not ready:
                if len(completed_tasks) + len(failed_tasks) < len(subtasks):
                    logger.warning("[Orchestrator] 无可执行任务但存在未完成任务，可能存在死锁")
                    for st in subtasks:
                        if st["id"] not in completed_tasks and st["id"] not in failed_tasks:
                            failed_tasks.append(st["id"])
                break

            logger.info(
                f"[Orchestrator] 迭代 {iteration}: "
                f"执行 {[t['id'] for t in ready]}"
            )

            # 并行执行就绪任务
            import asyncio
            tasks = []
            for task in ready:
                task["status"] = "running"
                self.persistence.update_subtask_status(task["id"], "running")
                agent_type = task["agent"]
                agent = self.agents.get(agent_type)
                if agent:
                    # 收集依赖任务的上下文
                    context = {}
                    for dep_id in task.get("dependencies", []):
                        if dep_id in results:
                            context[dep_id] = results[dep_id]

                    tasks.append(self._execute_subtask(
                        agent, task, context, run_id
                    ))
                else:
                    logger.error(
                        f"[Orchestrator] Agent '{agent_type}' 未注册!"
                    )
                    failed_tasks.append(task["id"])
                    self.persistence.update_subtask_status(
                        task["id"], "failed",
                        json.dumps({"error": f"Agent '{agent_type}' not found"})
                    )

            if tasks:
                task_results = await asyncio.gather(
                    *tasks, return_exceptions=True
                )
                for i, result in enumerate(task_results):
                    task = ready[i]
                    if isinstance(result, Exception):
                        logger.error(
                            f"[Orchestrator] 任务 {task['id']} 执行失败: {result}"
                        )
                        failed_tasks.append(task["id"])
                        self.persistence.update_subtask_status(
                            task["id"], "failed",
                            json.dumps({"error": str(result)})
                        )
                    else:
                        results[task["id"]] = result
                        completed_tasks.append(task["id"])
                        self.persistence.update_subtask_status(
                            task["id"], "completed",
                            json.dumps(result, ensure_ascii=False) if isinstance(result, dict) else str(result),
                        )

        # Step 4: 汇总
        final_status = "completed" if not failed_tasks else "partial"
        self.persistence.update_run_status(run_id, final_status)

        logger.info(f"[Orchestrator] ========== 任务运行 {run_id} 完成 ==========")
        logger.info(
            f"[Orchestrator] 完成: {len(completed_tasks)}/{len(subtasks)}, "
            f"失败: {len(failed_tasks)}"
        )

        return {
            "run_id": run_id,
            "status": final_status,
            "completed_tasks": completed_tasks,
            "failed_tasks": failed_tasks,
            "results": results,
        }

    async def _execute_subtask(self, agent, task: Dict, context: Dict,
                               run_id: str) -> Any:
        """执行单个子任务并记录推理链路"""
        logger.info(
            f"[Orchestrator] 执行子任务 {task['id']}: {task['name']} "
            f"(agent={task['agent']})"
        )
        result = await agent.execute(task, context)

        # 记录推理链路到数据库
        if hasattr(agent, "thought_chain"):
            for step in agent.thought_chain:
                self.persistence.save_thought_log(
                    subtask_id=task["id"],
                    agent_name=agent.name,
                    thought=step.get("thought", ""),
                    action=step.get("action", ""),
                    observation=step.get("observation", ""),
                )

        return result
`
  },
  {
    path: "agents/base_agent.py",
    language: "python",
    description: "Agent 基类 - CoT/ReAct 推理链路核心",
    content: `"""
Agent 基类 - 实现完整的 CoT + ReAct 推理链路
"""
import json
from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional
from datetime import datetime
from loguru import logger

from langchain_core.language_models import BaseChatModel
from langchain_openai import ChatOpenAI

from config.settings import settings


class BaseAgent(ABC):
    """
    所有 Agent 的基类
    实现 Thought -> Action -> Observation 的推理循环
    """

    def __init__(self, name: str, role: str, llm: BaseChatModel = None):
        self.name = name
        self.role = role
        self.llm = llm or self._create_llm()
        self.thought_chain: List[Dict[str, str]] = []
        self.tools: Dict[str, callable] = {}
        self._register_default_tools()

        logger.info(f"[Agent] '{self.name}' ({self.role}) 初始化完成")

    @staticmethod
    def _create_llm() -> BaseChatModel:
        """根据配置创建 LLM 实例"""
        provider = settings.llm_provider.lower()

        if provider == "ollama":
            try:
                from langchain_ollama import ChatOllama
                llm = ChatOllama(
                    model=settings.ollama_model,
                    base_url=settings.ollama_base_url,
                    temperature=0.1,
                )
                logger.info(f"[LLM] 使用本地 Ollama: {settings.ollama_model}")
                return llm
            except ImportError:
                logger.warning("[LLM] langchain-ollama 未安装，回退到 OpenAI")

        # 默认使用 OpenAI
        llm = ChatOpenAI(
            model=settings.openai_model,
            api_key=settings.openai_api_key,
            base_url=settings.openai_base_url,
            temperature=0.1,
        )
        logger.info(f"[LLM] 使用 OpenAI: {settings.openai_model}")
        return llm

    def _register_default_tools(self):
        """注册默认工具（子类可覆盖添加更多）"""
        pass

    def register_tool(self, name: str, func: callable, description: str = ""):
        """注册工具"""
        self.tools[name] = {"func": func, "description": description}
        logger.debug(f"[Agent:{self.name}] 注册工具: {name}")

    @property
    def tools_description(self) -> str:
        """生成工具描述文本"""
        descs = []
        for name, tool_info in self.tools.items():
            descs.append(f"- {name}: {tool_info['description']}")
        return "\\n".join(descs) if descs else "- (无可用工具)"

    def clear_thought_chain(self):
        """清空推理链路"""
        self.thought_chain = []

    def log_thought(self, thought: str, action: str = "", observation: str = ""):
        """
        记录一步推理
        这是实现"决策可追溯"的核心方法
        """
        step = {
            "timestamp": datetime.now().isoformat(),
            "agent": self.name,
            "thought": thought,
            "action": action,
            "observation": observation,
        }
        self.thought_chain.append(step)

        # 打印思维链到终端（带颜色）
        logger.info(f"[{self.name}] 💭 Thought: {thought}")
        if action:
            logger.info(f"[{self.name}] 🔧 Action: {action}")
        if observation:
            logger.info(f"[{self.name}] 👁 Observation: {observation[:200]}...")

    async def think(self, prompt: str) -> str:
        """
        调用 LLM 进行思考
        Returns:
            LLM 的回复文本
        """
        try:
            response = await self.llm.ainvoke(prompt)
            content = response.content
            self.log_thought(thought=f"LLM思考: {prompt[:100]}...")
            return content
        except Exception as e:
            self.log_thought(
                thought=f"LLM调用失败",
                action=f"错误处理",
                observation=str(e),
            )
            logger.error(f"[{self.name}] LLM 调用失败: {e}")
            return f"Error: {str(e)}"

    async def use_tool(self, tool_name: str, **kwargs) -> Any:
        """
        使用工具并记录
        """
        if tool_name not in self.tools:
            error_msg = f"工具 '{tool_name}' 不存在"
            self.log_thought(
                thought=f"尝试使用工具 {tool_name}",
                action=f"调用 {tool_name} 失败",
                observation=error_msg,
            )
            return {"error": error_msg}

        tool_info = self.tools[tool_name]
        try:
            self.log_thought(
                thought=f"需要使用 {tool_name} 工具",
                action=f"调用 {tool_name}({json.dumps(kwargs, ensure_ascii=False)})",
            )
            result = await tool_info["func"](**kwargs) if asyncio.iscoroutinefunction(tool_info["func"]) else tool_info["func"](**kwargs)
            self.log_thought(
                thought=f"工具 {tool_name} 执行成功",
                observation=str(result)[:500],
            )
            return result
        except Exception as e:
            self.log_thought(
                thought=f"工具 {tool_name} 执行失败",
                observation=str(e),
            )
            return {"error": str(e)}

    @abstractmethod
    async def step(self, task: Dict, context: Dict) -> Dict:
        """
        执行一步推理（子类必须实现）
        这是 ReAct 循环的核心入口

        Args:
            task: 当前任务信息
            context: 上下文（依赖任务的结果）

        Returns:
            执行结果字典
        """
        pass

    async def execute(self, task: Dict, context: Dict = None) -> Any:
        """
        完整执行流程
        包含: 感知环境 -> 推理循环 -> 工具调用 -> 结果观察 -> 输出
        """
        self.clear_thought_chain()
        context = context or {}

        logger.info(f"[{self.name}] ========== 开始执行任务 ==========")
        logger.info(f"[{self.name}] 任务: {task.get('name', 'N/A')}")
        logger.info(f"[{self.name}] 描述: {task.get('description', 'N/A')}")

        try:
            # Step 1: 感知环境
            self.log_thought(
                thought=f"感知任务环境: {task.get('description', '')[:100]}。"
                        f"可用上下文: {list(context.keys()) if context else '无'}"
            )

            # Step 2: 内部推理 + 工具调用 (由子类 step 实现)
            result = await self.step(task, context)

            # Step 3: 结果验证
            if result is None:
                self.log_thought(thought="执行结果为空，返回默认结果")
                result = {"status": "empty", "message": "任务执行完成但无输出"}

            logger.info(f"[{self.name}] ========== 任务执行完成 ==========")
            return result

        except Exception as e:
            self.log_thought(
                thought=f"任务执行出现异常",
                action="异常处理",
                observation=str(e),
            )
            logger.error(f"[{self.name}] 任务执行异常: {e}")
            return {"status": "error", "error": str(e)}

    def get_thought_chain_summary(self) -> str:
        """获取推理链路摘要"""
        if not self.thought_chain:
            return "无推理记录"
        lines = []
        for i, step in enumerate(self.thought_chain, 1):
            lines.append(f"Step {i}:")
            lines.append(f"  💭 {step.get('thought', '')}")
            if step.get("action"):
                lines.append(f"  🔧 {step['action']}")
            if step.get("observation"):
                lines.append(f"  👁 {step['observation'][:200]}")
        return "\\n".join(lines)


# 需要导入 asyncio
import asyncio
`
  },
  {
    path: "agents/master_agent.py",
    language: "python",
    description: "主控 Agent - 负责任务分解与DAG生成",
    content: `"""
Master Agent - 主控Agent，负责将用户需求分解为结构化子任务DAG
"""
import json
import re
from typing import Any, Dict, List

from langchain_core.messages import SystemMessage, HumanMessage

from agents.base_agent import BaseAgent
from config.prompts import MASTER_SYSTEM_PROMPT


class MasterAgent(BaseAgent):
    """
    主控Agent
    - 接收用户的一句话需求
    - 通过LLM推理分解为结构化的子任务列表
    - 输出JSON格式的DAG任务图
    """

    def __init__(self, llm=None):
        super().__init__(
            name="MasterAgent",
            role="运营主控中心 - 任务分解与调度",
            llm=llm,
        )

    async def step(self, task: Dict, context: Dict) -> Dict:
        """
        MasterAgent 的执行逻辑：
        将用户目标分解为子任务DAG
        """
        goal = task.get("description", task.get("goal", ""))
        if isinstance(goal, dict):
            goal = json.dumps(goal, ensure_ascii=False)

        # 构建提示
        messages = [
            SystemMessage(content=MASTER_SYSTEM_PROMPT),
            HumanMessage(content=f"请为以下运营目标制定任务分解计划：\\n\\n{goal}"),
        ]

        self.log_thought(
            thought=f"开始分析用户目标并制定任务分解计划: {str(goal)[:100]}..."
        )

        # 调用 LLM
        response = await self.llm.ainvoke(messages)
        content = response.content

        self.log_thought(
            thought="收到LLM的任务分解响应，开始解析JSON",
            observation=content[:500],
        )

        # 解析 JSON（从LLM回复中提取）
        result = self._parse_json_response(content)

        if result:
            self.log_thought(
                thought="成功解析任务分解结果",
                action=f"生成 {len(result.get('subtasks', []))} 个子任务",
            )
        else:
            self.log_thought(
                thought="JSON解析失败，使用默认分解策略",
                action="fallback_to_default_decomposition",
            )
            result = self._default_decomposition(goal)

        return result

    def _parse_json_response(self, text: str) -> Dict:
        """从LLM回复中提取JSON"""
        # 尝试直接解析
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            pass

        # 尝试从 markdown 代码块中提取
        json_pattern = r"\`\`\`(?:json)?\\s*\\n(.*?)\\n\`\`\`"
        matches = re.findall(json_pattern, text, re.DOTALL)
        for match in matches:
            try:
                return json.loads(match.strip())
            except json.JSONDecodeError:
                continue

        # 尝试找到第一个完整的 JSON 对象
        brace_pattern = r"\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}"
        matches = re.findall(brace_pattern, text, re.DOTALL)
        for match in matches:
            try:
                parsed = json.loads(match)
                if "subtasks" in parsed:
                    return parsed
            except json.JSONDecodeError:
                continue

        return None

    def _default_decomposition(self, goal: str) -> Dict:
        """
        默认的任务分解策略（当LLM解析失败时的兜底方案）
        针对电商大促场景预定义的任务分解
        """
        self.log_thought(
            thought="使用预设的双十一大促任务分解模板",
            action="加载默认DAG模板",
        )

        return {
            "task_name": "电商大促运营策划",
            "goal": goal,
            "subtasks": [
                {
                    "id": "task_1",
                    "name": "历史销售数据分析",
                    "agent": "analyst",
                    "description": "分析历史销售数据，提取品类趋势、用户行为特征、转化率等关键指标，为大促策略提供数据支撑",
                    "dependencies": [],
                    "priority": 1,
                    "status": "pending",
                },
                {
                    "id": "task_2",
                    "name": "竞品和市场趋势分析",
                    "agent": "analyst",
                    "description": "搜索和分析竞品大促策略、行业趋势报告，识别市场机会点",
                    "dependencies": [],
                    "priority": 1,
                    "status": "pending",
                },
                {
                    "id": "task_3",
                    "name": "制定大促策略方案",
                    "agent": "content",
                    "description": "基于数据分析结果，制定完整的大促运营策略，包含定价策略、促销力度、活动节奏等",
                    "dependencies": ["task_1", "task_2"],
                    "priority": 2,
                    "status": "pending",
                },
                {
                    "id": "task_4",
                    "name": "生成营销文案",
                    "agent": "content",
                    "description": "为大促活动生成各渠道营销文案，包括微信推文、短信、社交媒体内容等",
                    "dependencies": ["task_3"],
                    "priority": 3,
                    "status": "pending",
                },
                {
                    "id": "task_5",
                    "name": "流程质量监控",
                    "agent": "monitor",
                    "description": "检查所有Agent的输出质量，验证策略一致性，检测潜在的执行风险",
                    "dependencies": ["task_3", "task_4"],
                    "priority": 4,
                    "status": "pending",
                },
            ],
            "dag_edges": [
                {"from": "task_1", "to": "task_3"},
                {"from": "task_2", "to": "task_3"},
                {"from": "task_3", "to": "task_4"},
                {"from": "task_3", "to": "task_5"},
                {"from": "task_4", "to": "task_5"},
            ],
        }
`
  },
  {
    path: "agents/analyst_agent.py",
    language: "python",
    description: "数据分析 Agent - 本地数据读取与分析",
    content: `"""
Analyst Agent - 数据分析专家
负责读取本地CSV数据并生成分析报告
"""
import os
import json
from typing import Any, Dict

from langchain_core.messages import SystemMessage, HumanMessage

from agents.base_agent import BaseAgent
from config.prompts import ANALYST_SYSTEM_PROMPT
from config.settings import settings


class AnalystAgent(BaseAgent):
    """数据分析Agent - 读取本地文件，进行数据分析"""

    def __init__(self, llm=None):
        super().__init__(
            name="AnalystAgent",
            role="数据分析专家",
            llm=llm,
        )
        # 注册文件读取工具
        self.register_tool(
            "read_csv",
            self._read_csv,
            "读取本地CSV文件并返回数据摘要",
        )
        self.register_tool(
            "list_data_files",
            self._list_data_files,
            "列出data目录下所有数据文件",
        )

    def _read_csv(self, file_path: str = None) -> Dict:
        """读取CSV文件并返回统计摘要"""
        try:
            import pandas as pd
        except ImportError:
            return {"error": "pandas 未安装，请运行 pip install pandas"}

        if file_path is None:
            file_path = os.path.join(settings.data_dir, "sales.csv")

        if not os.path.exists(file_path):
            return {"error": f"文件不存在: {file_path}"}

        try:
            df = pd.read_csv(file_path)
            summary = {
                "rows": len(df),
                "columns": list(df.columns),
                "dtypes": {col: str(dt) for col, dt in df.dtypes.items()},
                "head": df.head(5).to_dict(orient="records"),
                "describe": df.describe().to_dict(),
                "null_counts": df.isnull().sum().to_dict(),
            }

            # 数值列的统计
            numeric_cols = df.select_dtypes(include="number").columns.tolist()
            if numeric_cols:
                summary["numeric_stats"] = {}
                for col in numeric_cols:
                    summary["numeric_stats"][col] = {
                        "mean": float(df[col].mean()),
                        "median": float(df[col].median()),
                        "std": float(df[col].std()),
                        "min": float(df[col].min()),
                        "max": float(df[col].max()),
                        "total": float(df[col].sum()),
                    }

            return summary
        except Exception as e:
            return {"error": f"读取CSV失败: {str(e)}"}

    def _list_data_files(self) -> Dict:
        """列出data目录下的文件"""
        data_dir = settings.data_dir
        if not os.path.exists(data_dir):
            return {"files": [], "message": "data目录不存在"}
        files = []
        for f in os.listdir(data_dir):
            full_path = os.path.join(data_dir, f)
            if os.path.isfile(full_path):
                size = os.path.getsize(full_path)
                files.append({"name": f, "size_bytes": size})
        return {"files": files}

    async def step(self, task: Dict, context: Dict) -> Dict:
        """
        数据分析执行步骤
        """
        task_description = task.get("description", "")

        # Step 1: 感知 - 检查可用的数据文件
        self.log_thought(thought="首先检查本地数据目录中可用的数据文件")
        file_list = self._list_data_files()
        self.log_thought(
            thought=f"发现数据文件: {file_list}",
            action="list_data_files",
        )

        # Step 2: 读取数据
        self.log_thought(thought="读取销售数据文件进行分析")
        data_summary = self._read_csv()
        self.log_thought(
            thought="数据读取完成，准备进行深度分析",
            action="read_csv",
            observation=f"数据维度: {data_summary.get('rows', 0)}行 x {len(data_summary.get('columns', []))}列",
        )

        # Step 3: LLM 分析
        analysis_prompt = f"""请基于以下数据生成一份详细的分析报告：

## 任务描述
{task_description}

## 数据摘要
{json.dumps(data_summary, ensure_ascii=False, indent=2, default=str)}

## 要求
1. 关键指标分析（GMV、客单价、转化率等）
2. 趋势分析
3. 异常数据点识别
4. 针对大促活动的数据建议

请以 Markdown 格式输出。
"""
        messages = [
            SystemMessage(content=ANALYST_SYSTEM_PROMPT),
            HumanMessage(content=analysis_prompt),
        ]

        response = await self.llm.ainvoke(messages)
        analysis_result = response.content

        self.log_thought(
            thought="数据分析完成，已生成分析报告",
            observation=analysis_result[:300],
        )

        return {
            "status": "completed",
            "type": "data_analysis",
            "report": analysis_result,
            "data_summary": {
                "rows": data_summary.get("rows", 0),
                "columns": data_summary.get("columns", []),
            },
        }
`
  },
  {
    path: "agents/content_agent.py",
    language: "python",
    description: "内容创作 Agent - 营销文案生成",
    content: `"""
Content Agent - 内容营销专家
负责生成营销策略和各渠道文案
"""
import os
import json
from typing import Any, Dict

from langchain_core.messages import SystemMessage, HumanMessage

from agents.base_agent import BaseAgent
from config.prompts import CONTENT_SYSTEM_PROMPT
from config.settings import settings


class ContentAgent(BaseAgent):
    """内容创作Agent - 生成运营策略和营销文案"""

    def __init__(self, llm=None):
        super().__init__(
            name="ContentAgent",
            role="内容营销专家",
            llm=llm,
        )
        self.register_tool(
            "save_to_file",
            self._save_to_file,
            "将内容保存到本地文件",
        )

    def _save_to_file(self, content: str, filename: str,
                      subdir: str = "") -> Dict:
        """保存内容到本地文件"""
        output_dir = settings.output_dir
        if subdir:
            output_dir = os.path.join(output_dir, subdir)
        os.makedirs(output_dir, exist_ok=True)

        file_path = os.path.join(output_dir, filename)
        try:
            with open(file_path, "w", encoding="utf-8") as f:
                f.write(content)
            return {"status": "success", "path": file_path}
        except Exception as e:
            return {"error": str(e)}

    async def step(self, task: Dict, context: Dict) -> Dict:
        """内容创作执行步骤"""
        task_name = task.get("name", "")
        task_description = task.get("description", "")

        # 判断是策略制定还是文案生成
        is_strategy = "策略" in task_name or "strategy" in task_name.lower()
        is_copywriting = "文案" in task_name or "copy" in task_name.lower()

        # 构建上下文
        context_str = ""
        if context:
            for dep_id, dep_result in context.items():
                if isinstance(dep_result, dict):
                    context_str += f"\\n### 依赖任务 {dep_id} 的结果:\\n"
                    context_str += json.dumps(
                        dep_result, ensure_ascii=False, indent=2,
                        default=str
                    )[:2000]

        if is_strategy or (not is_copywriting):
            # 策略制定模式
            return await self._generate_strategy(task_description, context_str)
        else:
            # 文案生成模式
            return await self._generate_copywriting(task_description, context_str)

    async def _generate_strategy(self, description: str, context: str) -> Dict:
        """生成运营策略"""
        self.log_thought(thought="开始制定运营策略方案")

        prompt = f"""请基于以下信息制定一份完整的电商大促运营策略方案：

## 任务要求
{description}

## 数据分析上下文
{context}

## 策略要求
1. 活动主题和定位
2. 促销力度设计（满减、折扣、赠品等）
3. 分阶段执行计划（预热期、爆发期、返场期）
4. 渠道策略
5. 预算分配建议
6. KPI 目标设定

请以 Markdown 格式输出完整的策略文档。
"""
        messages = [
            SystemMessage(content=CONTENT_SYSTEM_PROMPT),
            HumanMessage(content=prompt),
        ]

        response = await self.llm.ainvoke(messages)
        strategy = response.content

        self.log_thought(
            thought="策略方案已生成",
            action="保存到 outputs/strategy/strategy.md",
        )

        # 保存策略文件
        save_result = self._save_to_file(
            content=strategy,
            filename="strategy.md",
            subdir="strategy",
        )

        return {
            "status": "completed",
            "type": "strategy",
            "content": strategy,
            "saved_to": save_result.get("path", ""),
        }

    async def _generate_copywriting(self, description: str, context: str) -> Dict:
        """生成营销文案"""
        self.log_thought(thought="开始生成多渠道营销文案")

        prompt = f"""请为大促活动生成各渠道营销文案：

## 任务要求
{description}

## 策略上下文
{context}

## 文案要求
请分别生成以下渠道的文案：

### 1. 微信公众号推文
- 标题（3个备选）
- 正文（800-1200字）
- 包含CTA

### 2. 短信营销
- 3个不同版本（各70字以内）

### 3. 微博文案
- 3条微博文案（各140字以内）
- 包含话题标签

### 4. 小红书种草文案
- 标题+正文（500-800字）
- 包含emoji和话题标签

### 5. 活动首页文案
- 主标题
- 副标题
- 核心卖点（3-5个）

请以 Markdown 格式输出。
"""
        messages = [
            SystemMessage(content=CONTENT_SYSTEM_PROMPT),
            HumanMessage(content=prompt),
        ]

        response = await self.llm.ainvoke(messages)
        copywriting = response.content

        self.log_thought(
            thought="营销文案已生成",
            action="保存到 outputs/copywriting/",
        )

        # 保存文案文件
        save_result = self._save_to_file(
            content=copywriting,
            filename="marketing_copy.md",
            subdir="copywriting",
        )

        return {
            "status": "completed",
            "type": "copywriting",
            "content": copywriting,
            "saved_to": save_result.get("path", ""),
        }
`
  },
  {
    path: "agents/monitor_agent.py",
    language: "python",
    description: "监控 Agent - 异常检测与质量保障",
    content: `"""
Monitor Agent - 运营监控专家
负责检测异常、验证输出质量、保障流程可靠执行
"""
import json
from datetime import datetime
from typing import Any, Dict, List

from langchain_core.messages import SystemMessage, HumanMessage

from agents.base_agent import BaseAgent
from config.prompts import MONITOR_SYSTEM_PROMPT


class MonitorAgent(BaseAgent):
    """监控Agent - 质量检查与异常检测"""

    def __init__(self, llm=None):
        super().__init__(
            name="MonitorAgent",
            role="运营监控与质量保障专家",
            llm=llm,
        )

    async def step(self, task: Dict, context: Dict) -> Dict:
        """
        执行监控任务
        1. 检查所有前置任务的输出
        2. 验证质量
        3. 生成监控报告
        """
        task_description = task.get("description", "")
        self.log_thought(thought=f"开始监控任务: {task_description}")

        alerts = []
        checks = []

        # Step 1: 检查每个依赖任务的输出
        for dep_id, dep_result in context.items():
            self.log_thought(
                thought=f"检查任务 {dep_id} 的输出质量",
                action=f"quality_check({dep_id})",
            )

            check_result = self._check_quality(dep_id, dep_result)
            checks.append(check_result)

            if check_result["level"] == "CRITICAL":
                alerts.append({
                    "level": "CRITICAL",
                    "source": dep_id,
                    "message": check_result["message"],
                })
            elif check_result["level"] == "WARNING":
                alerts.append({
                    "level": "WARNING",
                    "source": dep_id,
                    "message": check_result["message"],
                })

        # Step 2: 一致性检查
        self.log_thought(thought="执行跨任务一致性检查")
        consistency = self._check_consistency(context)
        checks.append(consistency)

        # Step 3: LLM 辅助评估
        if context:
            llm_assessment = await self._llm_quality_review(context)
            checks.append({
                "check": "llm_quality_review",
                "level": "INFO",
                "message": llm_assessment,
            })

        # Step 4: 生成报告
        overall_status = "PASS"
        if any(a["level"] == "CRITICAL" for a in alerts):
            overall_status = "CRITICAL"
        elif any(a["level"] == "WARNING" for a in alerts):
            overall_status = "WARNING"

        report = {
            "monitor_report": {
                "timestamp": datetime.now().isoformat(),
                "overall_status": overall_status,
                "total_checks": len(checks),
                "alerts": alerts,
                "checks": checks,
            }
        }

        self.log_thought(
            thought=f"监控完成: {overall_status}，"
                    f"发现 {len(alerts)} 个告警",
        )

        return report

    def _check_quality(self, task_id: str, result: Any) -> Dict:
        """质量检查"""
        if result is None:
            return {
                "check": "output_not_empty",
                "task_id": task_id,
                "level": "CRITICAL",
                "message": f"任务 {task_id} 输出为空",
            }

        if isinstance(result, dict):
            if result.get("status") == "error":
                return {
                    "check": "execution_status",
                    "task_id": task_id,
                    "level": "CRITICAL",
                    "message": f"任务 {task_id} 执行出错: {result.get('error', 'Unknown')}",
                }

            content = result.get("content", result.get("report", ""))
            if content and len(str(content)) < 50:
                return {
                    "check": "output_length",
                    "task_id": task_id,
                    "level": "WARNING",
                    "message": f"任务 {task_id} 输出内容过短，可能不完整",
                }

        return {
            "check": "basic_quality",
            "task_id": task_id,
            "level": "INFO",
            "message": f"任务 {task_id} 输出质量检查通过",
        }

    def _check_consistency(self, context: Dict) -> Dict:
        """一致性检查"""
        # 检查策略和文案是否对齐
        has_strategy = any(
            isinstance(v, dict) and v.get("type") == "strategy"
            for v in context.values()
        )
        has_copy = any(
            isinstance(v, dict) and v.get("type") == "copywriting"
            for v in context.values()
        )

        if has_strategy and not has_copy:
            return {
                "check": "consistency",
                "level": "WARNING",
                "message": "策略已生成但文案缺失",
            }

        if not has_strategy and has_copy:
            return {
                "check": "consistency",
                "level": "WARNING",
                "message": "文案已生成但缺少策略支撑",
            }

        return {
            "check": "consistency",
            "level": "INFO",
            "message": "策略与文案一致性检查通过",
        }

    async def _llm_quality_review(self, context: Dict) -> str:
        """使用LLM进行质量评估"""
        context_str = json.dumps(
            {k: str(v)[:500] for k, v in context.items()},
            ensure_ascii=False, indent=2,
        )

        messages = [
            SystemMessage(content=MONITOR_SYSTEM_PROMPT),
            HumanMessage(content=f"""请对以下Agent输出进行质量评审：

{context_str}

请从以下维度评估（每项1-5分）：
1. 完整性 - 内容是否全面覆盖
2. 专业性 - 是否体现行业专业度
3. 可执行性 - 方案是否可落地执行
4. 一致性 - 各部分是否逻辑自洽

输出格式：
- 各维度评分
- 总体评价
- 改进建议"""),
        ]

        try:
            response = await self.llm.ainvoke(messages)
            return response.content
        except Exception as e:
            return f"LLM质量评审失败: {str(e)}"
`
  },
  {
    path: "tools/local_file_tool.py",
    language: "python",
    description: "本地文件读写工具",
    content: `"""
本地文件读写工具 - 供Agent调用
"""
import os
import json
from typing import Any, Dict, List, Optional
from loguru import logger

from config.settings import settings


def read_file(file_path: str, encoding: str = "utf-8") -> Dict[str, Any]:
    """
    读取本地文件内容

    Args:
        file_path: 文件路径（相对于项目根目录或绝对路径）
        encoding: 文件编码

    Returns:
        包含文件内容的字典
    """
    if not os.path.isabs(file_path):
        file_path = os.path.join(os.getcwd(), file_path)

    if not os.path.exists(file_path):
        return {"error": f"文件不存在: {file_path}", "status": "not_found"}

    try:
        with open(file_path, "r", encoding=encoding) as f:
            content = f.read()

        file_size = os.path.getsize(file_path)
        file_ext = os.path.splitext(file_path)[1].lower()

        result = {
            "status": "success",
            "path": file_path,
            "size": file_size,
            "extension": file_ext,
            "content": content,
        }

        # CSV自动解析
        if file_ext == ".csv":
            result["parsed"] = _parse_csv(content)

        # JSON自动解析
        elif file_ext == ".json":
            try:
                result["parsed"] = json.loads(content)
            except json.JSONDecodeError:
                pass

        logger.info(f"[FileTool] 读取文件成功: {file_path} ({file_size} bytes)")
        return result

    except Exception as e:
        logger.error(f"[FileTool] 读取文件失败: {file_path}, 错误: {e}")
        return {"error": str(e), "status": "error"}


def write_file(file_path: str, content: str, encoding: str = "utf-8") -> Dict[str, Any]:
    """
    写入本地文件

    Args:
        file_path: 文件路径
        content: 写入内容
        encoding: 文件编码

    Returns:
        操作结果字典
    """
    if not os.path.isabs(file_path):
        file_path = os.path.join(os.getcwd(), file_path)

    # 确保目录存在
    os.makedirs(os.path.dirname(file_path), exist_ok=True)

    try:
        with open(file_path, "w", encoding=encoding) as f:
            f.write(content)

        file_size = os.path.getsize(file_path)
        logger.info(f"[FileTool] 写入文件成功: {file_path} ({file_size} bytes)")
        return {"status": "success", "path": file_path, "size": file_size}

    except Exception as e:
        logger.error(f"[FileTool] 写入文件失败: {file_path}, 错误: {e}")
        return {"error": str(e), "status": "error"}


def list_files(directory: str = None, pattern: str = "*") -> Dict[str, Any]:
    """
    列出目录下的文件

    Args:
        directory: 目录路径，默认为 data 目录
        pattern: 文件匹配模式

    Returns:
        文件列表
    """
    directory = directory or settings.data_dir

    if not os.path.isabs(directory):
        directory = os.path.join(os.getcwd(), directory)

    if not os.path.exists(directory):
        return {"files": [], "message": f"目录不存在: {directory}"}

    import glob
    pattern_path = os.path.join(directory, pattern)
    matched_files = glob.glob(pattern_path)

    files = []
    for f in matched_files:
        if os.path.isfile(f):
            files.append({
                "name": os.path.basename(f),
                "path": f,
                "size": os.path.getsize(f),
                "extension": os.path.splitext(f)[1],
            })

    return {"files": files, "count": len(files)}


def _parse_csv(content: str) -> Dict:
    """解析CSV内容"""
    try:
        import pandas as pd
        import io
        df = pd.read_csv(io.StringIO(content))
        return {
            "rows": len(df),
            "columns": list(df.columns),
            "head": df.head(5).to_dict(orient="records"),
        }
    except ImportError:
        # 没有pandas时的简单解析
        lines = content.strip().split("\\n")
        headers = lines[0].split(",") if lines else []
        rows = [line.split(",") for line in lines[1:]] if len(lines) > 1 else []
        return {"headers": headers, "rows": rows, "total_rows": len(rows)}


def generate_sample_data():
    """生成模拟销售数据 (用于演示)"""
    import random
    import pandas as pd

    data_dir = settings.data_dir
    os.makedirs(data_dir, exist_ok=True)

    categories = ["手机", "电脑", "耳机", "平板", "手表", "音箱", "键盘", "显示器"]
    channels = ["天猫", "京东", "拼多多", "抖音", "线下门店"]
    provinces = ["广东", "浙江", "江苏", "上海", "北京", "四川", "湖北", "福建"]

    rows = []
    for i in range(200):
        category = random.choice(categories)
        price = round(random.uniform(99, 5999), 2)
        quantity = random.randint(1, 50)
        rows.append({
            "order_id": f"ORD{2024000 + i}",
            "date": f"2024-{random.randint(1,12):02d}-{random.randint(1,28):02d}",
            "category": category,
            "product_name": f"{category}型号{random.choice(['A','B','C','D'])}{random.randint(100,999)}",
            "price": price,
            "quantity": quantity,
            "total_amount": round(price * quantity, 2),
            "channel": random.choice(channels),
            "province": random.choice(provinces),
            "user_level": random.choice(["新客", "普通会员", "VIP", "SVIP"]),
            "is_returned": random.choice([0, 0, 0, 0, 1]),  # 20%退货率
        })

    df = pd.DataFrame(rows)
    csv_path = os.path.join(data_dir, "sales.csv")
    df.to_csv(csv_path, index=False, encoding="utf-8-sig")
    logger.info(f"[FileTool] 已生成模拟销售数据: {csv_path} ({len(df)} 行)")
    return csv_path
`
  },
  {
    path: "tools/web_search_tool.py",
    language: "python",
    description: "网络搜索工具（Tavily集成）",
    content: `"""
网络搜索工具 - 集成 Tavily Search API
"""
import os
from typing import Any, Dict, List, Optional
from loguru import logger

from config.settings import settings


def web_search(query: str, max_results: int = 5) -> Dict[str, Any]:
    """
    使用 Tavily 搜索引擎进行网络搜索

    Args:
        query: 搜索关键词
        max_results: 最大返回结果数

    Returns:
        搜索结果字典
    """
    tavily_api_key = os.environ.get("TAVILY_API_KEY", "")

    if tavily_api_key:
        return _tavily_search(query, max_results, tavily_api_key)
    else:
        return _mock_search(query, max_results)


def _tavily_search(query: str, max_results: int, api_key: str) -> Dict[str, Any]:
    """使用 Tavily API 进行真实搜索"""
    try:
        from tavily import TavilyClient
        client = TavilyClient(api_key=api_key)
        results = client.search(query, max_results=max_results)

        formatted = []
        for result in results.get("results", []):
            formatted.append({
                "title": result.get("title", ""),
                "url": result.get("url", ""),
                "content": result.get("content", ""),
                "score": result.get("score", 0),
            })

        logger.info(f"[WebSearch] Tavily搜索完成: '{query}' -> {len(formatted)} 条结果")
        return {"status": "success", "results": formatted, "source": "tavily"}

    except ImportError:
        logger.warning("[WebSearch] tavily-python 未安装，使用模拟搜索")
        return _mock_search(query, max_results)
    except Exception as e:
        logger.error(f"[WebSearch] Tavily搜索失败: {e}")
        return _mock_search(query, max_results)


def _mock_search(query: str, max_results: int) -> Dict[str, Any]:
    """
    模拟搜索结果（当没有API Key时使用）
    提供电商运营相关的预设知识
    """
    mock_knowledge = {
        "电商大促": {
            "trends": [
                "2024年双十一GMV增速放缓，但客单价提升12%",
                "直播带货占大促总GMV的比例超过35%",
                "私域流量转化率是公域的3-5倍",
                "AI个性化推荐提升转化率20%以上",
            ],
            "strategies": [
                "全渠道联动：抖音+小红书种草，天猫/京东转化",
                "会员专属预售，锁定高价值客户",
                "阶梯式满减：满200减30，满500减80，满1000减180",
                "限量秒杀引流，关联销售提升客单价",
            ],
        },
        "竞品分析": {
            "insights": [
                "头部品牌加大内容营销投入，短视频占比超60%",
                "社交电商增速显著，微信小程序GMV同比增长40%",
                "下沉市场成为新增长引擎，三线以下城市贡献45%新增用户",
            ],
        },
    }

    # 根据查询匹配知识
    results = []
    for keyword, data in mock_knowledge.items():
        if keyword in query or any(k in query for k in ["运营", "大促", "电商", "竞品"]):
            for key, items in data.items():
                for i, item in enumerate(items):
                    results.append({
                        "title": f"[模拟] {keyword} - {key}_{i+1}",
                        "url": "",
                        "content": item,
                        "score": 0.9 - i * 0.1,
                    })

    if not results:
        results.append({
            "title": "[模拟] 通用电商运营建议",
            "url": "",
            "content": "建议关注私域运营、内容营销和数据驱动决策",
            "score": 0.5,
        })

    logger.info(f"[WebSearch] 模拟搜索完成: '{query}' -> {len(results)} 条结果")
    return {
        "status": "success",
        "results": results[:max_results],
        "source": "mock",
        "note": "这是模拟搜索结果，设置 TAVILY_API_KEY 可启用真实搜索",
    }
`
  },
  {
    path: "main.py",
    language: "python",
    description: "启动程序 - 初始化并运行双十一演示场景",
    content: `#!/usr/bin/env python3
"""
Multi-Agent Ops System - 主启动程序
===================================
双十一电商大促自动化演示场景

使用方法:
    python main.py              # 运行演示
    python main.py --setup      # 仅初始化环境
    python main.py --dashboard  # 启动Streamlit面板
"""
import asyncio
import os
import sys
import json
from datetime import datetime

from loguru import logger

# 配置日志
from config.settings import settings, ensure_directories


def setup_logging():
    """配置 Loguru 日志"""
    log_dir = settings.log_dir
    os.makedirs(log_dir, exist_ok=True)

    # 移除默认 handler
    logger.remove()

    # 控制台输出（带颜色）
    logger.add(
        sys.stderr,
        format="<green>{time:YYYY-MM-DD HH:mm:ss}</green> | "
               "<level>{level: <8}</level> | "
               "<cyan>{name}</cyan>:<cyan>{function}</cyan>:<cyan>{line}</cyan> - "
               "<level>{message}</level>",
        level=settings.log_level,
        colorize=True,
    )

    # 文件输出
    logger.add(
        os.path.join(log_dir, "runtime.log"),
        format="{time:YYYY-MM-DD HH:mm:ss} | {level: <8} | "
               "{name}:{function}:{line} - {message}",
        level="DEBUG",
        rotation="10 MB",
        retention="7 days",
        encoding="utf-8",
    )

    logger.info("[System] 日志系统初始化完成")


def setup_environment():
    """初始化环境：创建目录、数据库、模拟数据"""
    logger.info("[System] ========== 开始初始化环境 ==========")

    # 创建必要目录
    ensure_directories()
    logger.info("[System] 目录结构创建完成")

    # 生成模拟数据
    from tools.local_file_tool import generate_sample_data
    csv_path = generate_sample_data()
    logger.info(f"[System] 模拟数据已生成: {csv_path}")

    # 初始化数据库
    from core.orchestrator import TaskPersistence
    persistence = TaskPersistence()
    logger.info("[System] 数据库初始化完成")

    logger.info("[System] ========== 环境初始化完成 ==========")
    return persistence


async def run_demo(persistence):
    """运行双十一演示场景"""
    logger.info("=" * 60)
    logger.info("  🎉 Multi-Agent Ops System - 双十一大促自动化演示")
    logger.info("  📅 启动时间: " + datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
    logger.info("  🤖 LLM Provider: " + settings.llm_provider)
    logger.info("=" * 60)

    # 导入所有Agent
    from agents.master_agent import MasterAgent
    from agents.analyst_agent import AnalystAgent
    from agents.content_agent import ContentAgent
    from agents.monitor_agent import MonitorAgent
    from core.orchestrator import Orchestrator
    from core.bus import message_bus

    # 初始化 Agent
    logger.info("[System] 初始化 Agents...")
    master = MasterAgent()
    analyst = AnalystAgent()
    content = ContentAgent()
    monitor = MonitorAgent()

    # 注册到消息总线
    await message_bus.register("MasterAgent")
    await message_bus.register("AnalystAgent")
    await message_bus.register("ContentAgent")
    await message_bus.register("MonitorAgent")
    logger.info("[System] 所有Agent已注册到消息总线")

    # 创建编排引擎并注册Agent
    orchestrator = Orchestrator(persistence=persistence)
    orchestrator.register_agent("master", master)
    orchestrator.register_agent("analyst", analyst)
    orchestrator.register_agent("content", content)
    orchestrator.register_agent("monitor", monitor)

    # ========== 开始双十一演示 ==========
    goal = """
    请帮我策划一场双十一电商大促活动。
    要求：
    1. 分析过去一年的销售数据，找出爆款品类和增长机会
    2. 基于数据制定大促策略（定价、促销节奏、渠道分配）
    3. 生成全渠道营销文案（微信、微博、小红书、短信等）
    4. 监控整个流程的执行质量
    """

    logger.info("[Demo] 用户需求: " + goal.strip())
    logger.info("[Demo] 开始执行任务编排...")

    # 运行！
    result = await orchestrator.run(
        task_name="双十一电商大促运营策划",
        goal=goal,
    )

    # 输出最终结果
    logger.info("=" * 60)
    logger.info("  📊 执行结果摘要")
    logger.info("=" * 60)
    logger.info(f"  Run ID: {result.get('run_id')}")
    logger.info(f"  状态: {result.get('status')}")
    logger.info(f"  完成任务: {len(result.get('completed_tasks', []))}")
    logger.info(f"  失败任务: {len(result.get('failed_tasks', []))}")

    # 打印各Agent推理链路摘要
    for agent_name, agent in orchestrator.agents.items():
        if hasattr(agent, "get_thought_chain_summary"):
            summary = agent.get_thought_chain_summary()
            logger.info(f"\\n  --- {agent_name} 推理链路 ---")
            logger.info(f"  {summary[:500]}")

    # 保存最终结果
    output_path = os.path.join(settings.output_dir, "final_result.json")
    with open(output_path, "w", encoding="utf-8") as f:
        # 确保可序列化
        serializable_result = json.loads(
            json.dumps(result, default=str, ensure_ascii=False)
        )
        json.dump(serializable_result, f, ensure_ascii=False, indent=2)
    logger.info(f"[Demo] 最终结果已保存到: {output_path}")

    return result


def main():
    """主入口"""
    import click

    @click.command()
    @click.option("--setup", is_flag=True, help="仅初始化环境")
    @click.option("--dashboard", is_flag=True, help="启动Streamlit面板")
    def cli(setup, dashboard):
        if dashboard:
            os.system("streamlit run dashboard/app.py")
            return

        setup_logging()
        persistence = setup_environment()

        if setup:
            logger.info("[System] 环境初始化完成，退出")
            return

        # 运行演示
        asyncio.run(run_demo(persistence))

    cli()


if __name__ == "__main__":
    main()
`
  },
  {
    path: "dashboard/app.py",
    language: "python",
    description: "Streamlit 可视化监控面板",
    content: `"""
Streamlit 监控面板 - 可视化 Multi-Agent 系统运行状态
================================================
启动方式: streamlit run dashboard/app.py
"""
import streamlit as st
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import sqlite3
import json
import os

# 页面配置
st.set_page_config(
    page_title="Multi-Agent Ops 监控面板",
    page_icon="🤖",
    layout="wide",
    initial_sidebar_state="expanded",
)

# 数据库路径
DB_PATH = os.environ.get("DB_PATH", "./ops_system.db")


@st.cache_data(ttl=5)
def load_data():
    """从SQLite加载数据"""
    if not os.path.exists(DB_PATH):
        return None

    conn = sqlite3.connect(DB_PATH)
    try:
        runs = pd.read_sql("SELECT * FROM task_runs ORDER BY created_at DESC", conn)
        subtasks = pd.read_sql("SELECT * FROM subtasks ORDER BY created_at DESC", conn)
        thoughts = pd.read_sql("SELECT * FROM thought_logs ORDER BY timestamp DESC LIMIT 500", conn)
        return {"runs": runs, "subtasks": subtasks, "thoughts": thoughts}
    except Exception as e:
        st.error(f"数据库读取失败: {e}")
        return None
    finally:
        conn.close()


def main():
    st.title("🤖 Multi-Agent Ops 监控面板")
    st.caption("实时监控多Agent协同运营自动化系统")

    data = load_data()
    if data is None:
        st.warning("⚠️ 数据库未找到，请先运行 main.py 初始化系统")
        st.code("python main.py --setup")
        return

    runs = data["runs"]
    subtasks = data["subtasks"]
    thoughts = data["thoughts"]

    # 侧边栏
    with st.sidebar:
        st.header("📋 导航")
        page = st.radio(
            "选择页面",
            ["📊 概览仪表盘", "🔄 任务运行详情", "💭 推理链路追踪", "📈 分析图表"],
        )
        st.divider()
        st.header("⚙️ 系统配置")
        st.info(f"数据库: \`{DB_PATH}\`")
        if st.button("🔄 刷新数据"):
            st.cache_data.clear()
            st.rerun()

    if page == "📊 概览仪表盘":
        render_overview(runs, subtasks, thoughts)
    elif page == "🔄 任务运行详情":
        render_run_details(runs, subtasks)
    elif page == "💭 推理链路追踪":
        render_thought_chain(thoughts)
    elif page == "📈 分析图表":
        render_charts(runs, subtasks)


def render_overview(runs, subtasks, thoughts):
    """概览仪表盘"""
    st.header("📊 系统概览")

    # KPI 卡片
    col1, col2, col3, col4 = st.columns(4)
    with col1:
        st.metric("总运行次数", len(runs))
    with col2:
        st.metric("总子任务数", len(subtasks))
    with col3:
        completed = len(subtasks[subtasks["status"] == "completed"]) if len(subtasks) > 0 else 0
        st.metric("已完成任务", completed)
    with col4:
        st.metric("推理步骤总数", len(thoughts))

    st.divider()

    # 最近运行
    st.subheader("🕐 最近任务运行")
    if len(runs) > 0:
        display_cols = ["run_id", "task_name", "status", "created_at", "updated_at"]
        available_cols = [c for c in display_cols if c in runs.columns]
        st.dataframe(runs[available_cols].head(10), use_container_width=True)
    else:
        st.info("暂无运行记录")

    # Agent 活动统计
    st.subheader("🤖 Agent 活动统计")
    if len(subtasks) > 0:
        agent_stats = subtasks.groupby("agent_type").agg(
            total=("subtask_id", "count"),
            completed=("status", lambda x: (x == "completed").sum()),
            failed=("status", lambda x: (x == "failed").sum()),
        ).reset_index()
        st.dataframe(agent_stats, use_container_width=True)
    else:
        st.info("暂无任务数据")


def render_run_details(runs, subtasks):
    """任务运行详情"""
    st.header("🔄 任务运行详情")

    if len(runs) == 0:
        st.info("暂无运行记录")
        return

    # 选择运行
    run_options = runs["run_id"].tolist()
    selected_run = st.selectbox("选择任务运行", run_options)
    run_data = runs[runs["run_id"] == selected_run].iloc[0]

    # 运行信息
    col1, col2 = st.columns(2)
    with col1:
        st.subheader("📝 运行信息")
        st.json({
            "Run ID": run_data.get("run_id"),
            "任务名称": run_data.get("task_name"),
            "目标": run_data.get("goal"),
            "状态": run_data.get("status"),
            "创建时间": run_data.get("created_at"),
            "更新时间": run_data.get("updated_at"),
        })

    with col2:
        st.subheader("📊 DAG 可视化")
        dag_json = run_data.get("dag_json", "{}")
        try:
            dag = json.loads(dag_json)
            st.json(dag)
        except:
            st.text(dag_json)

    # 子任务列表
    st.subheader("📋 子任务执行状态")
    run_subtasks = subtasks[subtasks["run_id"] == selected_run]
    if len(run_subtasks) > 0:
        display_cols = ["subtask_id", "name", "agent_type", "status", "priority", "description"]
        available = [c for c in display_cols if c in run_subtasks.columns]
        st.dataframe(run_subtasks[available], use_container_width=True)
    else:
        st.info("该运行暂无子任务")


def render_thought_chain(thoughts):
    """推理链路追踪"""
    st.header("💭 推理链路追踪 (CoT/ReAct)")

    if len(thoughts) == 0:
        st.info("暂无推理记录")
        return

    # 过滤器
    agents = thoughts["agent_name"].unique().tolist() if "agent_name" in thoughts.columns else []
    selected_agent = st.selectbox("选择Agent", ["全部"] + agents)

    filtered = thoughts
    if selected_agent != "全部" and "agent_name" in thoughts.columns:
        filtered = thoughts[thoughts["agent_name"] == selected_agent]

    # 展示推理链路
    for _, row in filtered.head(50).iterrows():
        with st.expander(
            f"🔍 {row.get('agent_name', 'Unknown')} - "
            f"{row.get('timestamp', 'N/A')}",
            expanded=False,
        ):
            if row.get("thought"):
                st.markdown(f"**💭 Thought:** {row['thought']}")
            if row.get("action"):
                st.markdown(f"**🔧 Action:** {row['action']}")
            if row.get("observation"):
                st.markdown(f"**👁 Observation:** {row['observation']}")


def render_charts(runs, subtasks):
    """分析图表"""
    st.header("📈 分析图表")

    if len(subtasks) == 0:
        st.info("暂无数据可分析")
        return

    col1, col2 = st.columns(2)

    with col1:
        st.subheader("任务状态分布")
        status_counts = subtasks["status"].value_counts()
        fig = px.pie(
            values=status_counts.values,
            names=status_counts.index,
            title="子任务状态分布",
            color_discrete_map={
                "completed": "#2ecc71",
                "running": "#3498db",
                "pending": "#95a5a6",
                "failed": "#e74c3c",
            },
        )
        st.plotly_chart(fig, use_container_width=True)

    with col2:
        st.subheader("Agent 任务分配")
        agent_counts = subtasks["agent_type"].value_counts()
        fig = px.bar(
            x=agent_counts.index,
            y=agent_counts.values,
            title="各Agent任务数量",
            labels={"x": "Agent", "y": "任务数量"},
            color=agent_counts.index,
        )
        st.plotly_chart(fig, use_container_width=True)


if __name__ == "__main__":
    main()
`
  },
  {
    path: "setup_env.py",
    language: "python",
    description: "环境初始化脚本 - 自动创建目录和安装依赖",
    content: `#!/usr/bin/env python3
"""
环境初始化脚本
==============
自动创建项目所需的所有目录结构

使用方法:
    python setup_env.py
"""
import os
import sys


def create_directory_structure():
    """创建完整的目录结构"""
    base_dir = os.path.dirname(os.path.abspath(__file__))

    directories = [
        "config",
        "core",
        "agents",
        "tools",
        "dashboard",
        "data",
        "outputs",
        "outputs/copywriting",
        "outputs/strategy",
        "logs",
        "chroma_data",
    ]

    print("📁 创建目录结构...")
    for d in directories:
        path = os.path.join(base_dir, d)
        os.makedirs(path, exist_ok=True)
        # 创建 __init__.py
        if d in ["config", "core", "agents", "tools", "dashboard"]:
            init_file = os.path.join(path, "__init__.py")
            if not os.path.exists(init_file):
                with open(init_file, "w") as f:
                    f.write(f'"""{d} package"""\n')
        print(f"  ✅ {d}/")

    # 创建 .env 文件（如果不存在）
    env_path = os.path.join(base_dir, ".env")
    if not os.path.exists(env_path):
        print("\\n📝 创建默认 .env 文件...")
        env_content = """# LLM Provider: "openai" or "ollama"
LLM_PROVIDER=openai

# OpenAI
OPENAI_API_KEY=sk-your-key-here
OPENAI_MODEL=gpt-4o
OPENAI_BASE_URL=https://api.openai.com/v1

# Ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5:14b

# Database
DB_PATH=./ops_system.db
CHROMA_PERSIST_DIR=./chroma_data

# Paths
DATA_DIR=./data
OUTPUT_DIR=./outputs
LOG_DIR=./logs
"""
        with open(env_path, "w") as f:
            f.write(env_content)
        print("  ✅ .env")

    print("\\n✅ 环境初始化完成！")
    print("\\n下一步:")
    print("  1. 编辑 .env 配置你的 API Key")
    print("  2. pip install -r requirements.txt")
    print("  3. python main.py")


if __name__ == "__main__":
    create_directory_structure()
`
  },
];

export const fileStructure = `
multi_agent_ops/
├── .env
├── requirements.txt
├── setup_env.py
├── main.py
├── config/
│   ├── __init__.py
│   ├── settings.py
│   └── prompts.py
├── core/
│   ├── __init__.py
│   ├── orchestrator.py
│   ├── memory.py
│   └── bus.py
├── agents/
│   ├── __init__.py
│   ├── base_agent.py
│   ├── master_agent.py
│   ├── analyst_agent.py
│   ├── content_agent.py
│   └── monitor_agent.py
├── tools/
│   ├── __init__.py
│   ├── local_file_tool.py
│   └── web_search_tool.py
└── dashboard/
    ├── __init__.py
    └── app.py
`;
