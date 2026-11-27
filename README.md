# Interface Map

> Agents check the map before acting: **what operable interfaces does this software expose, and which surface fits this task?**
> Three-axis routing: **the software's interface inventory × the nature of the task × the agent's own capabilities** → an ordered interface chain with fallbacks.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**English** | [简体中文](README.zh-CN.md)

## Why it exists

Computer-use agents currently decide "GUI vs shell" with private, per-framework heuristics — there is no shared data. Community consensus (aster's routing order, HybridCUA's experiments, CUA-Universe's hybrid environments) all points to the same rule, but nobody has turned it into a community-maintained registry:

> **Structured interfaces first (API/MCP/CLI → scripting surfaces → DOM), GUI as the fallback; visual tasks invert the order (GUI/screenshot loop).**

## Core design: three-axis routing

Routing is not one-dimensional ("does it have a CLI?"). All three axes matter:

```
Axis 1 — the software's interface inventory (registry data, data/apps/)
         API? MCP? CLI? scripting surface? DOM? GUI-only? login wall?

Axis 2 — the nature of the task (heuristics, data/task-types.json)
         structured edit? bulk? visual layout? visual verification? login-gated?

Axis 3 — the executing agent's capability declaration (caps, optional)
         which interfaces can you actually execute?
         (GUI-less agents can still do visual verification via headless screenshots)

Routing = axis 2 gives the preference order
        → axis 1 filters to what the software actually has
        → axis 3 filters to what the agent can actually run.
When nothing is executable, the router returns capability_gap
(what's missing + how to fix it, e.g. "plug in Playwright MCP for dom/screenshots").
```

**Why axis 2 exists (the key insight):** the optimal interface differs per task, on the same software —
- On GitHub, "merge the PR" goes through the `gh` CLI; "review the PR's visual diff" goes through the browser
- On a web frontend project, style **edits** go through code/DOM (structured), but verifying the edit **requires a screenshot** (visual)
- Figma: exporting assets goes through the CLI; "align this button" goes through the GUI or plugin API

## Quick start

```bash
# CLI routing (Node 18+, zero dependencies)
node router/router.mjs github.com "merge the pull request"
node router/router.mjs web-frontend "adjust the hero section layout and colors"
node router/router.mjs wechat-mp "publish an article"

# Recommended: let the calling LLM classify the task and pass task_type explicitly
# (keyword classification is only the fallback)
node router/router.mjs web-frontend "adjust colors" --type visual-layout

# Declare the agent's executable interfaces (axis 3): the chain gets filtered by
# capability; missing capabilities return capability_gap
node router/router.mjs xiaohongshu "publish a note" --caps cli,api

# As a module
import { route } from './router/router.mjs'
const r = route('figma.com', 'align the title layer and the button')
console.log(r.chain)   // ordered interface chain + per-step rationale + fallback
```

**MCP integration** (any MCP-capable agent can consume it directly):

```bash
node mcp/server.mjs   # stdio JSON-RPC, exposes lookup_app / route tools
```

## Data format

One JSON file per piece of software (`data/apps/<id>.json`); task-type rules live in `data/task-types.json`:

```jsonc
{
  "id": "github.com",
  "interfaces": {
    "api":  { "available": true, "quality": "excellent", "detail": "REST + GraphQL, PAT auth" },
    "cli":  { "available": true, "quality": "excellent", "detail": "gh" },
    "mcp":  { "available": true },
    "dom":  { "available": true, "constraints": ["login wall (private repos)"] },
    "gui":  { "available": true }
  },
  "task_routing": {
    "default": ["api", "cli"],
    "exceptions": [
      { "task_type": "visual-verify", "use": ["dom", "gui"], "why": "PR diff review needs visual context" }
    ]
  }
}
```

Full field reference: `schema/entry.schema.json`.

## Routing principles (v1)

1. **Structured edits / bulk / verification** → API > MCP > CLI > direct file edits > DOM scripting > GUI
2. **Visual layout changes** → edit via structured surfaces (code/DOM/API), **verify via screenshot loop** — a visual change you can't see is a change you didn't make
3. **Login-gated operations** → persistent browser profile (reuse the login state) + DOM automation; don't brute-force the API
4. **Legacy desktop software** → probe scripting surfaces first (AppleScript/COM/UXP); only then GUI (accessibility tree preferred, pixels last)
5. **Strongly anti-automation environments** (online banking etc.) → flagged `risky`; routing degrades to "recommend a human"

## Status & evidence

- **60 entries**: dev toolchain (GitLab/Gitee/npm/PyPI/cargo/Homebrew/GitHub Actions/Jenkins), clouds (AWS/GCP/Azure/Aliyun), databases & local infra (MySQL/Postgres/MongoDB/Redis/Nginx/systemd), dev collaboration (Jira/Linear/Supabase/Netlify/Firebase/HuggingFace), Chinese platforms (Taobao/Douyin/Xiaohongshu/12306), plus desktop/industry/government/mobile and generic patterns (web-frontend / university portals / online banking)
- **CI guarantees**: every PR runs structural validation + routing smoke tests; every Monday, stale entries (180+ days unverified) are scanned and a `data-stale` issue is filed automatically
- Design evidence: aster's "terminal first, pixels last"; HybridCUA (arXiv 2609.38008) task-level modality distribution; the GUI-vs-CLI matched benchmark (arXiv 2606.24551); CUA-Universe (arXiv 2609.05374)
- New contributors: start with [ONBOARDING.md](ONBOARDING.md) — a 5-minute tour

## Contributing

Adding software = adding one JSON file under `data/apps/` (validate with `node router/router.mjs <id> test`). See [CONTRIBUTING.md](CONTRIBUTING.md). Most-wanted: industry software (CAD/ERP/tax), regional platforms, mobile apps.

## License

MIT
