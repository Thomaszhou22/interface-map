# Interface Map（应用接口地图）

> Agent 干活前先查表：**这个软件有哪些可操作接口面？这类任务该走哪条面？**
> 三维路由：**软件的接口清单 × 任务的性质 × agent 自身能力** → 有序的接口链 + 兜底方案。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[English](README.md) | **简体中文**

## 为什么需要它

现有 computer-use agent 在"什么时候用 GUI、什么时候用 shell"上全靠各框架私有策略，没有公共数据。社区共识（aster 的路由顺序、HybridCUA 的实验数据、CUA-Universe 的混合环境）都指向同一条规则，但没人把它做成**社区共建的注册表**：

> **结构化优先（API/MCP/CLI → 脚本面 → DOM），GUI 兜底；视觉类任务反向优先（GUI/截图循环）。**

## 核心设计：三维路由

路由不是一维的"有没有 CLI"。三个轴缺一不可：

```
        轴①：软件的接口清单（注册表数据 data/apps/）
             API？ MCP？ CLI？ 脚本面？ DOM？ 只有 GUI？登录墙？

        轴②：任务的性质（启发式规则 data/task-types.json）
             结构化编辑？ 批量？ 视觉布局调整？ 视觉验证？ 登录墙内操作？

        轴③：执行 agent 的能力声明（caps 参数，可选）
             你自己会执行哪些接口？（无 GUI 的 agent 也能用 headless 截图做视觉验证）

        路由 = 轴②给偏好序 → 轴①过滤出软件实际可用的面 → 轴③过滤出 agent 执行得了的面
        全都做不了时返回 capability_gap（缺什么能力 + 补齐建议，如"插 Playwright MCP 获得 dom/截图"）
```

**轴②存在的理由（关键洞察）**：同一个软件上不同任务的最优接口完全不同——
- GitHub 上"合并 PR"走 `gh` CLI；"审查 PR 的视觉 diff"却走浏览器
- 网页前端项目：改样式**编辑**走代码/DOM（结构化），但改完**验证**必须截图（视觉）
- Figma：导出资源走 CLI；"把这个按钮对齐"走 GUI 或插件

## 快速上手

```bash
# CLI 路由（Node 18+，零依赖）
node router/router.mjs github.com "merge the pull request"
node router/router.mjs web-frontend "调整首页 hero 区域的布局和配色"
node router/router.mjs wechat-mp "发布一篇文章"

# 推荐：调用方 LLM 自行判断任务性质，显式传 task_type（关键词只做兜底）
node router/router.mjs web-frontend "调整配色" --type visual-layout

# 声明 agent 自己可执行的接口（轴③）：链会按能力过滤，缺能力时返回 capability_gap
node router/router.mjs xiaohongshu "发布笔记" --caps cli,api

# 作为模块
import { route } from './router/router.mjs'
const r = route('figma.com', '把标题图层和按钮左对齐')
console.log(r.chain)   // 有序接口链 + 每步理由 + 兜底
```

**MCP 接入**（让任何支持 MCP 的 agent 直接消费）：

```bash
node mcp/server.mjs   # stdio JSON-RPC，暴露 lookup_app / route 两个工具
```

## 数据格式

每个软件一个 JSON 文件（`data/apps/<id>.json`），任务类型规则在 `data/task-types.json`：

```jsonc
{
  "id": "github.com",
  "interfaces": {
    "api":  { "available": true, "quality": "excellent", "detail": "REST + GraphQL，PAT 授权" },
    "cli":  { "available": true, "quality": "excellent", "detail": "gh" },
    "mcp":  { "available": true },
    "dom":  { "available": true, "constraints": ["登录墙（私有仓库）"] },
    "gui":  { "available": true }
  },
  "task_routing": {
    "default": ["api", "cli"],
    "exceptions": [
      { "task_type": "visual-verify", "use": ["dom", "gui"], "why": "PR diff 审查需要视觉上下文" }
    ]
  }
}
```

完整字段见 `schema/entry.schema.json`。

## 路由总原则（v1）

1. **结构化编辑/批量/验证** → API > MCP > CLI > 文件直改 > DOM 脚本 > GUI
2. **视觉布局调整** → 编辑尽量走结构化面（代码/DOM/API），**验证走截图循环**（改完必须看得见效果）
3. **登录墙内操作** → 持久化浏览器 profile（复用登录态）+ DOM 自动化，别硬闯 API
4. **老旧桌面软件** → 先探测脚本面（AppleScript/COM/UXP），真没有才 GUI（优先无障碍树，其次像素）
5. **反自动化严格的环境**（网银等）→ 标记 `risky`，路由结果降级为"建议人工"

## 现状与依据

- 覆盖 **60 个条目**：编程工具链（GitLab/Gitee/npm/PyPI/cargo/Homebrew/GitHub Actions/Jenkins）、云平台（AWS/GCP/Azure/阿里云）、数据库与本地基础设施（MySQL/Postgres/MongoDB/Redis/Nginx/systemd）、Dev 协作（Jira/Linear/Supabase/Netlify/Firebase/HuggingFace）、国内平台（淘宝/抖音/小红书/12306）、桌面/行业/政务/移动端及通用模式（web-frontend/教务/网银）
- **CI 保障**：每次 PR 跑结构校验 + 路由冒烟；每周一自动扫描过期条目并开 issue 催更新
- 设计依据：aster 的 "terminal first, pixels last"、HybridCUA（arXiv 2609.38008）的任务级模态分布、GUI vs CLI 匹配基准（arXiv 2606.24551）、CUA-Universe（arXiv 2609.05374）
- 新贡献者从 [ONBOARDING.md](ONBOARDING.md) 开始，5 分钟上手

## 贡献

加一个软件 = 在 `data/apps/` 加一个 JSON 文件（跑 `node router/router.mjs <id> test` 验证格式）。详见 [CONTRIBUTING.md](CONTRIBUTING.md)。最缺的条目：行业软件（CAD/ERP/税务）、各国内平台、移动端 App。

## License

MIT
