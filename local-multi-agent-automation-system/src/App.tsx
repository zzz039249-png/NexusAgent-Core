import { useState, useMemo, useCallback } from "react";
import JSZip from "jszip";
import { projectFiles, fileStructure, type ProjectFile } from "./data/projectFiles";

/* ─── Syntax Highlighting ─── */
function highlightCode(code: string, language: string): string {
  let html = code
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // Python keywords
  const pyKeywords = [
    "import","from","class","def","async","await","return","if","elif","else",
    "for","while","try","except","finally","with","as","in","not","and","or",
    "is","None","True","False","self","yield","raise","pass","break","continue",
    "lambda","global","nonlocal","assert","del",
  ];
  const jsKeywords = [
    "import","export","from","const","let","var","function","return","if","else",
    "for","while","try","catch","finally","async","await","class","new","this",
    "typeof","instanceof","true","false","null","undefined","switch","case",
    "default","break","continue","throw","yield","of","in",
  ];
  const keywords = language === "python" || language === "bash" ? pyKeywords : jsKeywords;

  if (language === "python" || language === "bash" || language === "text") {
    // Comments
    html = html.replace(/(#[^\n]*)/g, '<span class="tok-comment">$1</span>');
    // Triple-quoted strings
    html = html.replace(/("""[\s\S]*?"""|'''[\s\S]*?''')/g, '<span class="tok-string">$1</span>');
    // f-strings and regular strings
    html = html.replace(/(f?"[^"\\]*(?:\\.[^"\\]*)*"|f?'[^'\\]*(?:\\.[^'\\]*)*')/g, '<span class="tok-string">$1</span>');
    // Decorators
    html = html.replace(/^(\s*@\w+)/gm, '<span class="tok-decorator">$1</span>');
  } else {
    // JS comments
    html = html.replace(/(\/\/[^\n]*)/g, '<span class="tok-comment">$1</span>');
    html = html.replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="tok-comment">$1</span>');
    // Template literals
    html = html.replace(/(`[^`]*`)/g, '<span class="tok-string">$1</span>');
    // Strings
    html = html.replace(/("[^"\\]*(?:\\.[^"\\]*)*"|'[^'\\]*(?:\\.[^'\\]*)*')/g, '<span class="tok-string">$1</span>');
  }

  // Keywords
  keywords.forEach((kw) => {
    const re = new RegExp(`\\b(${kw})\\b`, "g");
    html = html.replace(re, '<span class="tok-keyword">$1</span>');
  });

  // Numbers
  html = html.replace(/\b(\d+\.?\d*)\b/g, '<span class="tok-number">$1</span>');

  return html;
}

async function createAndDownloadZip(files: ProjectFile[]) {
  const zip = new JSZip();
  const root = zip.folder("multi_agent_ops");

  if (!root) {
    throw new Error("无法创建 ZIP 根目录");
  }

  files.forEach((file) => {
    root.file(file.path, file.content);
  });

  root.file(
    "README.md",
    `# Multi-Agent Ops System\n\nThis ZIP contains the local multi-agent operations automation project.\n\n## Included\n- Python source files\n- Local config and prompts\n- Demo dashboard source\n- Sample project structure\n\n## Run\n1. Install Python dependencies\n2. Configure .env\n3. Run \`python main.py\`\n`
  );

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "multi_agent_ops.zip";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ─── Icons ─── */
function FileIcon({ name }: { name: string }) {
  const ext = name.split(".").pop() || "";
  const colors: Record<string, string> = {
    py: "text-yellow-400",
    txt: "text-gray-400",
    env: "text-green-400",
    sh: "text-emerald-400",
    toml: "text-blue-400",
    md: "text-sky-400",
  };
  const color = colors[ext] || "text-gray-400";
  return <span className={`${color} mr-2 text-sm`}>◆</span>;
}

function FolderIcon({ open }: { open: boolean }) {
  return <span className="text-amber-400 mr-1.5">{open ? "📂" : "📁"}</span>;
}

/* ─── Copy Button ─── */
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [text]);
  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all
        bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white border border-white/10"
    >
      {copied ? (
        <>
          <svg className="w-3.5 h-3.5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <span className="text-green-400">已复制</span>
        </>
      ) : (
        <>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          复制代码
        </>
      )}
    </button>
  );
}

/* ─── File Tree ─── */
interface TreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children: TreeNode[];
}

function buildFileTree(files: ProjectFile[]): TreeNode {
  const root: TreeNode = { name: "multi_agent_ops", path: "", isDir: true, children: [] };

  files.forEach((file) => {
    const parts = file.path.split("/");
    let current = root;
    parts.forEach((part, i) => {
      if (i === parts.length - 1) {
        current.children.push({
          name: part,
          path: file.path,
          isDir: false,
          children: [],
        });
      } else {
        let existing = current.children.find((c) => c.name === part && c.isDir);
        if (!existing) {
          existing = { name: part, path: parts.slice(0, i + 1).join("/"), isDir: true, children: [] };
          current.children.push(existing);
        }
        current = existing;
      }
    });
  });

  // Sort: directories first, then files
  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.isDir && !b.isDir) return -1;
      if (!a.isDir && b.isDir) return 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach((n) => sortNodes(n.children));
  };
  sortNodes(root.children);

  return root;
}

function FileTree({
  node,
  selectedPath,
  onSelect,
  depth = 0,
}: {
  node: TreeNode;
  selectedPath: string;
  onSelect: (path: string) => void;
  depth?: number;
}) {
  const [open, setOpen] = useState(true);

  if (node.isDir) {
    return (
      <div>
        <button
          onClick={() => setOpen(!open)}
          className="w-full flex items-center gap-1 py-1 px-2 text-sm text-gray-300 hover:text-white hover:bg-white/5 rounded transition-colors"
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
        >
          <span className="text-[10px] text-gray-500 w-3">{open ? "▼" : "▶"}</span>
          <FolderIcon open={open} />
          <span className="font-medium">{node.name}/</span>
        </button>
        {open && (
          <div>
            {node.children.map((child) => (
              <FileTree
                key={child.path}
                node={child}
                selectedPath={selectedPath}
                onSelect={onSelect}
                depth={depth + 1}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isSelected = node.path === selectedPath;
  return (
    <button
      onClick={() => onSelect(node.path)}
      className={`w-full flex items-center py-1 px-2 text-sm rounded transition-colors ${
        isSelected
          ? "bg-blue-500/20 text-blue-300 border-l-2 border-blue-400"
          : "text-gray-400 hover:text-white hover:bg-white/5"
      }`}
      style={{ paddingLeft: `${depth * 16 + 8}px` }}
    >
      <FileIcon name={node.name} />
      <span className="truncate">{node.name}</span>
    </button>
  );
}

/* ─── Architecture Tab ─── */
function ArchitectureView() {
  const agents = [
    {
      name: "MasterAgent",
      icon: "🎯",
      color: "from-purple-500 to-indigo-600",
      desc: "主控中心",
      detail: "接收用户需求 → 分解为子任务DAG → 分配给专业Agent",
    },
    {
      name: "AnalystAgent",
      icon: "📊",
      color: "from-blue-500 to-cyan-600",
      desc: "数据分析",
      detail: "读取CSV → 统计分析 → 趋势识别 → 生成数据洞察报告",
    },
    {
      name: "ContentAgent",
      icon: "✍️",
      color: "from-green-500 to-emerald-600",
      desc: "内容创作",
      detail: "策略制定 → 多渠道文案 → 微信/微博/小红书/短信",
    },
    {
      name: "MonitorAgent",
      icon: "🔍",
      color: "from-orange-500 to-red-600",
      desc: "质量监控",
      detail: "异常检测 → 质量校验 → 一致性验证 → 告警生成",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Title */}
      <div className="text-center space-y-3">
        <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
          🏗️ 系统架构概览
        </h2>
        <p className="text-gray-400 max-w-2xl mx-auto">
          基于 LangGraph 的多Agent协同运营自动化系统 —
          支持本地部署、CoT/ReAct推理链路、DAG动态调度、SQLite持久化
        </p>
      </div>

      {/* Core Flow */}
      <div className="bg-gray-800/50 rounded-xl border border-gray-700/50 p-6">
        <h3 className="text-lg font-semibold text-white mb-4">🔄 核心逻辑流：长链接推理 (CoT + ReAct)</h3>
        <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
          {["感知环境", "内部推理", "工具调用", "结果观察", "修正决策"].map((step, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="px-4 py-2 bg-gradient-to-r from-blue-600/30 to-purple-600/30 border border-blue-500/30 rounded-lg text-blue-300 font-medium">
                {i + 1}. {step}
              </span>
              {i < 4 && <span className="text-gray-500">→</span>}
            </div>
          ))}
          <span className="text-gray-500">→ 🔄 循环</span>
        </div>
      </div>

      {/* Agent Cards */}
      <div>
        <h3 className="text-lg font-semibold text-white mb-4">🤖 Agent 矩阵</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {agents.map((agent) => (
            <div
              key={agent.name}
              className="group relative overflow-hidden rounded-xl border border-gray-700/50 bg-gray-800/50 p-5 hover:border-gray-600/50 transition-all"
            >
              <div className={`absolute inset-0 bg-gradient-to-br ${agent.color} opacity-0 group-hover:opacity-5 transition-opacity`} />
              <div className="relative">
                <div className="text-3xl mb-3">{agent.icon}</div>
                <h4 className="font-semibold text-white">{agent.name}</h4>
                <p className="text-sm text-gray-400 mt-1">{agent.desc}</p>
                <div className="mt-3 pt-3 border-t border-gray-700/50">
                  <p className="text-xs text-gray-500 leading-relaxed">{agent.detail}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* DAG Flow */}
      <div className="bg-gray-800/50 rounded-xl border border-gray-700/50 p-6">
        <h3 className="text-lg font-semibold text-white mb-4">⚡ DAG 调度流程 (双十一场景)</h3>
        <div className="flex flex-col items-center gap-3 text-sm">
          <div className="px-6 py-3 bg-purple-600/20 border border-purple-500/30 rounded-lg text-purple-300 font-medium">
            🎯 用户: "帮我策划双十一大促"
          </div>
          <div className="text-gray-500">↓</div>
          <div className="px-6 py-3 bg-indigo-600/20 border border-indigo-500/30 rounded-lg text-indigo-300 font-medium">
            🎯 MasterAgent → 任务分解 (JSON DAG)
          </div>
          <div className="text-gray-500">↓ ┌─── 并行 ───┐</div>
          <div className="flex gap-4 flex-wrap justify-center">
            <div className="px-5 py-2.5 bg-blue-600/20 border border-blue-500/30 rounded-lg text-blue-300">
              📊 历史数据分析
            </div>
            <div className="px-5 py-2.5 bg-blue-600/20 border border-blue-500/30 rounded-lg text-blue-300">
              📊 竞品趋势分析
            </div>
          </div>
          <div className="text-gray-500">↓ (依赖完成) ↓</div>
          <div className="px-6 py-3 bg-green-600/20 border border-green-500/30 rounded-lg text-green-300 font-medium">
            ✍️ ContentAgent → 制定大促策略
          </div>
          <div className="text-gray-500">↓</div>
          <div className="px-6 py-3 bg-emerald-600/20 border border-emerald-500/30 rounded-lg text-emerald-300 font-medium">
            ✍️ ContentAgent → 生成全渠道文案
          </div>
          <div className="text-gray-500">↓</div>
          <div className="px-6 py-3 bg-orange-600/20 border border-orange-500/30 rounded-lg text-orange-300 font-medium">
            🔍 MonitorAgent → 质量检查 & 告警
          </div>
          <div className="text-gray-500">↓</div>
          <div className="px-6 py-3 bg-gray-600/20 border border-gray-500/30 rounded-lg text-gray-300 font-medium">
            📦 输出: strategy.md + marketing_copy.md + 监控报告
          </div>
        </div>
      </div>

      {/* Tech Stack */}
      <div className="bg-gray-800/50 rounded-xl border border-gray-700/50 p-6">
        <h3 className="text-lg font-semibold text-white mb-4">🛠️ 技术栈</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { name: "LangGraph", desc: "状态机编排" },
            { name: "LangChain", desc: "工具链" },
            { name: "Ollama", desc: "本地LLM" },
            { name: "SQLite", desc: "状态持久化" },
            { name: "ChromaDB", desc: "向量记忆" },
            { name: "Streamlit", desc: "监控面板" },
            { name: "FastAPI", desc: "API服务" },
            { name: "asyncio", desc: "消息总线" },
            { name: "Loguru", desc: "日志系统" },
            { name: "Pydantic", desc: "配置管理" },
            { name: "Plotly", desc: "数据可视化" },
            { name: "Pandas", desc: "数据分析" },
          ].map((tech) => (
            <div
              key={tech.name}
              className="px-3 py-2 bg-gray-900/50 border border-gray-700/50 rounded-lg text-center"
            >
              <div className="font-medium text-white text-sm">{tech.name}</div>
              <div className="text-xs text-gray-500">{tech.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Project Structure */}
      <div className="bg-gray-800/50 rounded-xl border border-gray-700/50 p-6">
        <h3 className="text-lg font-semibold text-white mb-4">📁 项目结构</h3>
        <pre className="text-sm text-gray-300 font-mono leading-relaxed whitespace-pre overflow-x-auto">
          {fileStructure}
        </pre>
      </div>
    </div>
  );
}

/* ─── Setup Guide Tab ─── */
function SetupGuide() {
  const steps = [
    {
      title: "1. 克隆/下载项目",
      code: `mkdir multi_agent_ops && cd multi_agent_ops\n# 将所有源码文件放入对应目录`,
    },
    {
      title: "2. 创建虚拟环境",
      code: `python -m venv venv\nsource venv/bin/activate  # Linux/Mac\n# 或 venv\\Scripts\\activate  # Windows`,
    },
    {
      title: "3. 初始化目录结构",
      code: `python setup_env.py`,
    },
    {
      title: "4. 安装依赖",
      code: `pip install -r requirements.txt`,
    },
    {
      title: "5. 配置环境变量",
      code: `# 编辑 .env 文件\n# 设置 OPENAI_API_KEY 或切换 LLM_PROVIDER=ollama`,
    },
    {
      title: "6. 运行双十一演示",
      code: `python main.py`,
    },
    {
      title: "7. 启动监控面板",
      code: `streamlit run dashboard/app.py`,
    },
  ];

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="text-center space-y-3">
        <h2 className="text-3xl font-bold bg-gradient-to-r from-green-400 to-emerald-400 bg-clip-text text-transparent">
          🚀 快速开始
        </h2>
        <p className="text-gray-400">7步启动本地多Agent运营自动化系统</p>
      </div>

      {steps.map((step, i) => (
        <div
          key={i}
          className="bg-gray-800/50 rounded-xl border border-gray-700/50 overflow-hidden"
        >
          <div className="px-5 py-3 border-b border-gray-700/50">
            <h3 className="font-semibold text-white">{step.title}</h3>
          </div>
          <div className="relative">
            <pre className="p-5 text-sm font-mono text-green-400 overflow-x-auto">
              {step.code}
            </pre>
            <div className="absolute top-3 right-3">
              <CopyButton text={step.code} />
            </div>
          </div>
        </div>
      ))}

      {/* Notes */}
      <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-5 space-y-2">
        <h4 className="font-semibold text-amber-400">⚠️ 注意事项</h4>
        <ul className="text-sm text-amber-300/80 space-y-1 list-disc list-inside">
          <li>需要 Python 3.10+ 环境</li>
          <li>使用 OpenAI 模型需要有效的 API Key</li>
          <li>使用 Ollama 本地模型需先安装 Ollama 并下载对应模型</li>
          <li>模拟销售数据会在首次运行时自动生成到 data/sales.csv</li>
          <li>所有输出文件保存在 outputs/ 目录下</li>
          <li>推理日志实时写入 logs/runtime.log</li>
        </ul>
      </div>

      {/* Switch to Ollama */}
      <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-5 space-y-3">
        <h4 className="font-semibold text-blue-400">🔒 切换到本地 Ollama 模型</h4>
        <div className="text-sm text-gray-300 space-y-2">
          <p>编辑 <code className="px-1.5 py-0.5 bg-gray-800 rounded text-blue-300">.env</code> 文件：</p>
          <pre className="p-3 bg-gray-900 rounded-lg font-mono text-green-400 text-sm overflow-x-auto">
{`LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5:14b`}
          </pre>
          <p className="text-gray-400">
            推荐模型: qwen2.5:14b, llama3.1:8b, deepseek-coder-v2
          </p>
        </div>
      </div>
    </div>
  );
}

/* ─── Code Viewer Tab ─── */
function CodeViewer({ file }: { file: ProjectFile }) {
  const lines = file.content.split("\n");
  const highlighted = highlightCode(file.content, file.language);

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-gray-700/50 bg-gray-800/30">
        <div className="flex items-center gap-3">
          <FileIcon name={file.path} />
          <span className="font-medium text-white">{file.path}</span>
          <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded">
            {file.language}
          </span>
          <span className="text-xs text-gray-500">{lines.length} lines</span>
        </div>
        <CopyButton text={file.content} />
      </div>

      {/* Description */}
      <div className="px-5 py-2 bg-blue-500/5 border-b border-gray-700/30">
        <span className="text-sm text-blue-400">💡 {file.description}</span>
      </div>

      {/* Code */}
      <div className="flex-1 overflow-auto">
        <pre className="text-sm leading-relaxed">
          <code>
            {highlighted.split("\n").map((line, i) => (
              <div key={i} className="flex hover:bg-white/[0.02]">
                <span className="inline-block w-12 flex-shrink-0 text-right pr-4 text-gray-600 select-none text-xs leading-relaxed">
                  {i + 1}
                </span>
                <span
                  className="flex-1 whitespace-pre text-gray-300"
                  dangerouslySetInnerHTML={{ __html: line || "&nbsp;" }}
                />
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}

/* ─── Main App ─── */
type Tab = "files" | "architecture" | "setup";

export default function App() {
  const [selectedPath, setSelectedPath] = useState(projectFiles[0].path);
  const [activeTab, setActiveTab] = useState<Tab>("architecture");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);

  const tree = useMemo(() => buildFileTree(projectFiles), []);
  const selectedFile = useMemo(
    () => projectFiles.find((f) => f.path === selectedPath) || projectFiles[0],
    [selectedPath]
  );

  const tabs: { key: Tab; label: string; icon: string }[] = [
    { key: "architecture", label: "架构概览", icon: "🏗️" },
    { key: "files", label: "源码文件", icon: "📄" },
    { key: "setup", label: "快速开始", icon: "🚀" },
  ];

  const handleDownloadZip = useCallback(async () => {
    setIsDownloading(true);
    try {
      await createAndDownloadZip(projectFiles);
    } finally {
      setIsDownloading(false);
    }
  }, []);

  return (
    <div className="h-screen flex flex-col bg-[#0d1117] text-white overflow-hidden">
      {/* Top Bar */}
      <header className="flex items-center justify-between px-5 py-3 border-b border-gray-800 bg-[#161b22] flex-shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🤖</span>
            <div>
              <h1 className="text-lg font-bold text-white leading-tight">
                Multi-Agent Ops System
              </h1>
              <p className="text-xs text-gray-500">
                本地化多Agent协同运营自动化系统 — 源码查看器
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <nav className="flex items-center gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === tab.key
                  ? "bg-blue-600/20 text-blue-400 border border-blue-500/30"
                  : "text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <span className="mr-1.5">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Stats */}
        <div className="flex items-center gap-3 text-xs text-gray-500">
          <button
            onClick={handleDownloadZip}
            disabled={isDownloading}
            className="px-3 py-2 rounded-lg border border-blue-500/30 bg-blue-500/10 text-blue-300 hover:bg-blue-500/20 hover:text-blue-200 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isDownloading ? "打包中..." : "下载 ZIP"}
          </button>
          <span>{projectFiles.length} 个文件</span>
          <span>•</span>
          <span>{projectFiles.reduce((acc, f) => acc + f.content.split("\n").length, 0)} 行代码</span>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar (only for files tab) */}
        {activeTab === "files" && (
          <>
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="absolute z-20 left-0 top-1/2 -translate-y-1/2 bg-gray-800 border border-gray-700 rounded-r-md p-1 text-gray-400 hover:text-white transition-colors"
              style={{ left: sidebarOpen ? "256px" : "0" }}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d={sidebarOpen ? "M15 19l-7-7 7-7" : "M9 5l7 7-7 7"} />
              </svg>
            </button>

            {sidebarOpen && (
              <aside className="w-64 flex-shrink-0 border-r border-gray-800 bg-[#161b22] overflow-y-auto">
                <div className="p-3 border-b border-gray-800">
                  <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    项目文件
                  </h2>
                </div>
                <div className="py-2">
                  <FileTree
                    node={tree}
                    selectedPath={selectedPath}
                    onSelect={setSelectedPath}
                  />
                </div>
              </aside>
            )}
          </>
        )}

        {/* Content Area */}
        <main className="flex-1 overflow-hidden">
          {activeTab === "files" && (
            <div className="h-full bg-[#0d1117]">
              <CodeViewer file={selectedFile} />
            </div>
          )}
          {activeTab === "architecture" && (
            <div className="h-full overflow-y-auto p-8">
              <ArchitectureView />
            </div>
          )}
          {activeTab === "setup" && (
            <div className="h-full overflow-y-auto p-8">
              <SetupGuide />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
