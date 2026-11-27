#!/usr/bin/env node
/**
 * 保鲜扫描 — 每周 CI 跑（node scripts/stale-check.mjs）
 * 输出 markdown 报告：last_verified 超过 180 天的条目清单。
 * CI 检测到过期条目时自动开 issue（见 .github/workflows/ci.yml）。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STALE_DAYS = 180;

const dir = join(ROOT, 'data/apps');
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const now = Date.now();
const stale = [];
const fresh = [];

for (const f of files) {
  const e = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const days = Math.floor((now - new Date(e.last_verified).getTime()) / 86400000);
  (days > STALE_DAYS ? stale : fresh).push({ id: e.id, days, source: e.source || 'unknown' });
}

stale.sort((a, b) => b.days - a.days);
const lines = [];
lines.push(`# 数据保鲜报告`);
lines.push('');
lines.push(`- 总条目: ${files.length}`);
lines.push(`- 新鲜（≤${STALE_DAYS} 天）: ${fresh.length}`);
lines.push(`- 过期条目: ${stale.length}`);
lines.push('');
if (stale.length) {
  lines.push('| 条目 | 距上次核实(天) | 核实来源 |');
  lines.push('|---|---|---|');
  for (const s of stale) lines.push(`| \`${s.id}\` | ${s.days} | ${s.source} |`);
  lines.push('');
  lines.push('请认领上表条目：核实接口现状后更新 `last_verified`（流程见 ONBOARDING.md）。');
}
console.log(lines.join('\n'));
// 供 CI 判断：退出码 0；过期与否由输出内容判断
