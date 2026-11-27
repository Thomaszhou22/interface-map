# 5 分钟上手 interface-map

给两类人：**想让 agent 用它的人**（使用者）和**想给地图补数据的人**（贡献者）。

---

## 第一分钟：它解决什么问题

agent 操作外部软件前要选"用哪只手"（API？CLI？浏览器？硬点 GUI？）。这个库让决策变成一次查询：

```
查：这个软件有哪些接口面（轴①）× 这是什么性质的任务（轴②）
得：排好序的接口链 + 兜底 + 风险提示
```

两条铁律记住了就懂全部：
1. **结构化优先，GUI 兜底**——能走 API/CLI/MCP 的绝不点鼠标
2. **视觉任务反向优先**——改配色/布局这种，编辑可以走代码，但**验证必须截图**（看不见效果的视觉修改等于没改）

## 使用者：查一次

```bash
git clone https://github.com/Thomaszhou22/interface-map
cd interface-map
node router/router.mjs 公众号 "发布一篇文章"
```

返回 JSON 里的 `chain` 就是建议的接口顺序；`recommendation: "manual"` 表示这地方建议人工。

**让 agent 直接用（推荐）**：MCP 接入，任何支持 MCP 的客户端加一条配置：

```yaml
command: node
args: ["/绝对路径/interface-map/mcp/server.mjs"]
```

agent 会自动发现 `route` / `lookup_app` 两个工具。调用时**建议让 agent 自己判断任务性质、显式传 `task_type`**（8 个 id 见 `data/task-types.json`），比关键词分类准。

## 贡献者：加第一个条目

1. 看 `data/apps/vercel.com.json`（结构最简的样例）——核心就三块：
   - `interfaces`：每个面**有没有**、**好不好**（quality 枚举）、**怎么认证**
   - `task_routing.default`：多数任务走什么
   - `task_routing.exceptions`：**哪类任务反直觉地该走别的面**——这是全库最有价值的字段，没有就留空数组
2. 复制成 `data/apps/<你的软件>.json` 填好
3. 自验两步：

```bash
node scripts/validate.mjs                      # 结构校验必须过
node router/router.mjs <你的id> "一个典型任务"  # 路由结果必须合理
```

4. `last_verified` 填今天；没亲手核实的字段把 `source` 标成 `community`，别编 `detail`
5. PR 提交——CI 会自动跑校验和路由冒烟

## 保鲜怎么运作

- 每个条目带 `last_verified` 日期
- CI **每周一**自动扫描，超 180 天的条目会自动开 `data-stale` issue 列清单
- 被点名的条目：有人认领 → 核实 → 更新日期（改一个字段也是有效贡献）

## 常见误解

| 误解 | 事实 |
|---|---|
| "这库教 agent 怎么点按钮" | 不——它教 agent **别**点按钮，先找结构化接口 |
| "GUI 相关的软件不用收录" | 恰恰要收：GUI-only 平台（小红书、政务）标出来才知道哪里是"兜底区" |
| "exceptions 是锦上添花" | exceptions（反直觉路由）是核心价值：Photoshop 有脚本面、Figma 写入只有 GUI、前端改样式要截图验证 |
