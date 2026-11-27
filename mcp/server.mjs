#!/usr/bin/env node
/**
 * Interface Map MCP server — 零依赖 stdio JSON-RPC 实现
 * 暴露两个工具：
 *   lookup_app(id)          查询单个软件的接口面清单
 *   route(app, task)        二维路由：给定软件 + 任务描述 → 接口链建议
 * 接入方式（任何支持 MCP 的客户端）：
 *   command: node, args: [/absolute/path/to/mcp/server.mjs]
 */
import { createInterface } from 'node:readline';
import { route, resolveApp } from '../router/router.mjs';

const rl = createInterface({ input: process.stdin, terminal: false });

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const TOOLS = [
  {
    name: 'lookup_app',
    description: '查询一个软件/平台暴露给 agent 的全部接口面（API/MCP/CLI/脚本/DOM/GUI）与约束',
    inputSchema: {
      type: 'object',
      properties: { app: { type: 'string', description: 'app id 或名称/别名，如 github.com、公众号' } },
      required: ['app'],
    },
  },
  {
    name: 'route',
    description: '二维路由：给定软件和自然语言任务描述，返回推荐接口链（结构化优先、GUI 兜底、视觉任务截图验证）、兜底方案与风险提示。推荐调用方自行判断任务性质并显式传 task_type，不传则退回关键词分类',
    inputSchema: {
      type: 'object',
      properties: {
        app: { type: 'string', description: 'app id 或名称/别名' },
        task: { type: 'string', description: '任务描述，如 "合并 PR" / "调整首页配色" / "发布一篇文章"' },
        task_type: {
          type: 'string',
          description: '任务类型 id（可选，调用方 LLM 判断后显式传入更准）：structured-edit / bulk-batch / visual-layout / visual-verify / login-gated / data-retrieval / legacy-desktop / content-publish',
        },
        caps: {
          type: 'array',
          items: { type: 'string' },
          description: '调用方可执行的接口列表（轴③，可选，如 ["cli","api","dom","file","script","mcp"]）。传入后链会按能力过滤；全都不具备时返回 capability_gap 与补齐建议',
        },
      },
      required: ['app', 'task'],
    },
  },
];

function handleToolCall(name, args) {
  if (name === 'lookup_app') {
    const app = resolveApp(args.app);
    if (!app) {
      return { content: [{ type: 'text', text: `app not found: ${args.app}` }], isError: true };
    }
    return { content: [{ type: 'text', text: JSON.stringify(app, null, 2) }] };
  }
  if (name === 'route') {
    const r = route(args.app, args.task, args.task_type, args.caps);
    const text = r.error ? JSON.stringify(r) : JSON.stringify(r, null, 2);
    return { content: [{ type: 'text', text }] };
  }
  return { content: [{ type: 'text', text: `unknown tool: ${name}` }], isError: true };
}

rl.on('line', (line) => {
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return; // 忽略无法解析的行
  }
  const { id, method, params } = req;
  if (method === 'initialize') {
    send({
      jsonrpc: '2.0', id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'interface-map', version: '0.1.0' },
      },
    });
  } else if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
  } else if (method === 'tools/call') {
    send({ jsonrpc: '2.0', id, result: handleToolCall(params.name, params.arguments || {}) });
  } else if (method === 'notifications/initialized' || method === 'ping') {
    if (method === 'ping') send({ jsonrpc: '2.0', id, result: {} });
    // notifications 无需响应
  } else if (id !== undefined) {
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } });
  }
});

rl.on('close', () => process.exit(0));
