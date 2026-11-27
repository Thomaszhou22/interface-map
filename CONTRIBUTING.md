# 贡献指南

## 加一个软件（最常见的贡献）

1. 在 `data/apps/` 新建 `<id>.json`（id 用小写域名或 slug）
2. 按模板填写（字段说明见 `schema/entry.schema.json`）：
   - `interfaces`：如实标注每个面**有没有**、**好不好用**、**怎么认证**
   - `task_routing.default`：多数任务走什么
   - `task_routing.exceptions`：哪类任务**反直觉地**该走别的面（这是本库最有价值的部分）
3. 自验：`node router/router.mjs <id> "随便一个任务"` 能出合理结果
4. `last_verified` 填今天，`source` 标明 official-doc / community / hands-on

## 修改任务类型规则

改 `data/task-types.json`：关键词列表照顾中英文；`prefer` 序列改动请在 PR 里说明依据（实测/论文/文档）。

## 优先征集的条目

- 行业桌面软件：CAD（AutoCAD/SolidWorks）、用友/金蝶、税务/工商申报
- 国内平台：淘宝/京东商家后台、抖音创作平台、12306
- 移动端 App（ADB/无障碍/仅 GUI 的情况）
- 更多的 "看起来只有 GUI，其实有脚本面" 的桌面软件

## 原则

- 宁缺毋滥：没有亲手核实就标 `source: community`，别编 `detail`
- `risk: risky` 是严肃标记（网银/政务/医疗类），加之前想清楚
