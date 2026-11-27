#!/usr/bin/env node
/**
 * Interface Map router — 二维路由：app 接口面 × 任务性质
 * 零依赖，Node 18+
 * CLI:  node router/router.mjs <app> <task...>
 * API:  import { route, classifyTask, resolveApp } from './router.mjs'
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadApps() {
  const dir = join(ROOT, 'data', 'apps');
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) =>
    JSON.parse(readFileSync(join(dir, f), 'utf8'))
  );
}

function loadTaskTypes() {
  return JSON.parse(readFileSync(join(ROOT, 'data', 'task-types.json'), 'utf8')).task_types;
}

const APPS = loadApps();
const TASK_TYPES = loadTaskTypes();

/** 按名称/别名/ID解析 app（支持模糊） */
export function resolveApp(query) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return null;
  const byId = APPS.find((a) => a.id === q);
  if (byId) return byId;
  const byAlias = APPS.find(
    (a) =>
      (a.name || '').toLowerCase() === q ||
      (a.aliases || []).some((x) => String(x).toLowerCase() === q)
  );
  if (byAlias) return byAlias;
  return (
    APPS.find(
      (a) =>
        a.id.includes(q) ||
        (a.name || '').toLowerCase().includes(q) ||
        (a.aliases || []).some((x) => String(x).toLowerCase().includes(q))
    ) || null
  );
}

/** 把自然语言任务归类到 task_type */
export function classifyTask(task) {
  const t = String(task || '').toLowerCase();
  let best = null;
  let bestHits = 0;
  for (const tt of TASK_TYPES) {
    const hits = (tt.keywords || []).filter((k) => t.includes(k.toLowerCase())).length;
    if (hits > bestHits) {
      best = tt;
      bestHits = hits;
    }
  }
  return best || { id: 'structured-edit', name: '结构化编辑（默认）', prefer: ['api', 'mcp', 'cli', 'file', 'script', 'dom'], why: '无法归类时按结构化优先' };
}

const STALE_DAYS = 180;
function daysSince(dateStr) {
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
}

/**
 * 核心路由：route('github.com', 'merge the pull request')
 * route(app, task, taskType?, caps?) — 调用方可显式传 task_type（LLM 自己判断），
 * 并声明自己的可执行接口 caps（如 ['cli','api','dom']）：路由会按能力过滤链，
 * 全都做不了时返回 capability_gap。返回 { app, task_type, recommendation|chain, capability_gap?, notes }
 */
export function route(appQuery, task, taskType, caps) {
  const app = resolveApp(appQuery);
  if (!app) {
    return { error: `app not found: ${appQuery}`, known_apps: APPS.map((a) => a.id) };
  }
  const tt =
    (taskType && TASK_TYPES.find((t) => t.id === taskType)) || classifyTask(task);
  const result = { app: app.id, task_type: tt.id, task_type_name: tt.name };

  // risky 条目直接建议人工
  if (app.risk === 'risky') {
    result.recommendation = 'manual';
    result.why = '该环境标记为 risky（强反自动化/不可逆后果），建议人工操作';
    return result;
  }

  // 例外规则优先于通用偏好
  const exc = (app.task_routing.exceptions || []).find((e) => e.task_type === tt.id);
  const order = exc ? exc.use : tt.prefer;

  // 用 app 实际接口面过滤
  const chain = [];
  for (const iface of order) {
    const info = app.interfaces[iface];
    if (info && info.available) {
      chain.push({
        interface: iface,
        quality: info.quality || 'unknown',
        detail: info.detail || '',
        constraints: info.constraints || [],
        why: exc ? exc.why : tt.why,
      });
    }
  }
  result.chain = chain;
  if (chain.length === 0) {
    result.recommendation = 'manual';
    result.why = '该任务类型的偏好接口在此 app 上均不可用';
    return result;
  }
  // 轴③：按 agent 能力声明过滤（caps = 调用方可执行的接口列表）
  if (Array.isArray(caps) && caps.length) {
    const capSet = new Set(caps.map((c) => String(c).toLowerCase()));
    const filtered = chain.filter((c) => capSet.has(c.interface));
    if (filtered.length === 0) {
      result.capability_gap = [...new Set(chain.map((c) => c.interface))];
      result.recommendation = 'acquire-capability-or-delegate';
      result.why = '你的能力声明中没有该任务需要的任何接口';
      result.suggestion =
        '接入对应能力（如 Playwright MCP 获得 dom/截图）或委托有该能力的执行者/人工';
      return result; // chain 保留在 result 里供参考
    }
    if (filtered.length < chain.length) {
      result.chain = filtered;
      result.chain_note = `已按 agent 能力(${[...capSet].join(',')})过滤，隐去不可执行的接口`;
    }
  }
  if (tt.verify === 'screenshot') {
    result.verify = 'screenshot';
    result.verify_note = '视觉类任务：每轮修改后必须截图验证效果，否则等于没改';
  }
  if (exc) result.exception_applied = true;
  result.notes = app.notes || '';
  if (app.risk === 'sensitive') result.risk_note = 'sensitive：注意风控，降低操作频率';
  const stale = daysSince(app.last_verified);
  if (stale > STALE_DAYS) result.data_stale = `条目已 ${stale} 天未核实，接口可能有变`;
  return result;
}

/* ---------- CLI ---------- */
const argv = process.argv.slice(2);
if (argv.length >= 1 && argv[0] !== '--module') {
  // 支持 --type <task_type> 显式指定任务类型（由调用方 LLM 判断）
  // 支持 --caps cli,api,dom 声明 agent 可执行接口（轴③）
  let typeFlag = null;
  let capsFlag = null;
  const args = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--type' && argv[i + 1]) { typeFlag = argv[i + 1]; i++; }
    else if (argv[i] === '--caps' && argv[i + 1]) { capsFlag = argv[i + 1].split(',').map(s => s.trim()).filter(Boolean); i++; }
    else args.push(argv[i]);
  }
  const [appQ, ...taskWords] = args;
  if (appQ === 'list') {
    console.log(APPS.map((a) => `${a.id.padEnd(22)} ${a.name}`).join('\n'));
  } else if (!taskWords.length) {
    console.log(JSON.stringify(route(appQ, ''), null, 2));
  } else {
    console.log(JSON.stringify(route(appQ, taskWords.join(' '), typeFlag, capsFlag), null, 2));
  }
}
