#!/usr/bin/env node
/**
 * 条目结构校验 — CI 用（node scripts/validate.mjs）
 * 校验 data/apps/*.json 与 data/task-types.json 的结构一致性。
 * 发现问题 exit 1 并打印清单。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const IFACE_KEYS = ['api', 'mcp', 'cli', 'script', 'file', 'dom', 'gui'];
const QUALITIES = ['excellent', 'good', 'partial', 'poor'];
const RISKS = ['normal', 'sensitive', 'risky'];

const taskTypes = JSON.parse(readFileSync(join(ROOT, 'data/task-types.json'), 'utf8')).task_types;
const ttIds = new Set(taskTypes.map((t) => t.id));

const errors = [];
const dir = join(ROOT, 'data/apps');
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

for (const f of files) {
  const path = join(dir, f);
  let e;
  try {
    e = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    errors.push(`${f}: JSON 解析失败 ${err.message}`);
    continue;
  }
  const where = `${f}`;
  for (const k of ['id', 'name', 'interfaces', 'task_routing', 'last_verified']) {
    if (!(k in e)) errors.push(`${where}: 缺字段 ${k}`);
  }
  if (e.id && f !== `${e.id}.json`) errors.push(`${where}: 文件名与 id 不一致（期望 ${e.id}.json）`);
  if (e.risk && !RISKS.includes(e.risk)) errors.push(`${where}: risk 枚举无效 ${e.risk}`);
  for (const [k, v] of Object.entries(e.interfaces || {})) {
    if (!IFACE_KEYS.includes(k)) errors.push(`${where}: interfaces 未知键 ${k}`);
    if (!v || typeof v.available !== 'boolean') errors.push(`${where}: interfaces.${k} 缺 available 布尔值`);
    if (v && v.quality && !QUALITIES.includes(v.quality)) errors.push(`${where}: interfaces.${k}.quality 枚举无效 ${v.quality}`);
  }
  const tr = e.task_routing || {};
  if (!Array.isArray(tr.default)) errors.push(`${where}: task_routing.default 必须是数组`);
  for (const i of tr.default || []) {
    if (!IFACE_KEYS.includes(i)) errors.push(`${where}: default 含未知接口 ${i}`);
    if (e.interfaces && e.interfaces[i] && !e.interfaces[i].available)
      errors.push(`${where}: default 引用了 available=false 的接口 ${i}`);
  }
  for (const ex of tr.exceptions || []) {
    if (!ttIds.has(ex.task_type)) errors.push(`${where}: exceptions.task_type 无效 ${ex.task_type}`);
    if (!Array.isArray(ex.use)) errors.push(`${where}: exceptions.use 必须是数组`);
  }
  if (e.last_verified && isNaN(new Date(e.last_verified).getTime()))
    errors.push(`${where}: last_verified 不是合法日期`);
}

const summary = `校验 ${files.length} 个条目 / ${taskTypes.length} 个任务类型：${errors.length ? `${errors.length} 个问题` : '全部通过 ✓'}`;
console.log(summary);
if (errors.length) {
  errors.forEach((e) => console.log('  ✗ ' + e));
  process.exit(1);
}
