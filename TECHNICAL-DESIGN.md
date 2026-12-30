# 通用仪表盘技术设计

- **状态**：协作基线。数据集目录、视图、统一查询声明和模板安装已实现，接口见 [`DESIGN.md`](DESIGN.md)。仪表盘 revision、缺失字段降级和组件查询适配已实现。所有组件、下钻、分页和导出都走同一个查询引擎（`src/dashboard-query.mjs`），旧的兼容路径已经删除。透视表、前几名、切片器、联动、对比、目标、导出、只读链接和模板升级已实现。团队权限要等身份系统，透视视图还没有做
- **对应产品文档**：[`PRODUCT-FRAMEWORK.md`](PRODUCT-FRAMEWORK.md)
- **对应验收文档**：[`ACCEPTANCE.md`](ACCEPTANCE.md)
- **当前实现基线**：`src/main.mjs`、`src/catalog.mjs`、`src/boards.mjs`、`src/query.mjs`、`src/tables.mjs`、`src/tables-api.mjs`

本文区分当前已经存在的实现和通用仪表盘目标实现。没有标注“当前已有”的内容，不能被视为已完成。

## 1. 当前实现基线

### 1.1 当前数据集

当前 `src/catalog.mjs` 的内置数据集为：

- `work_runs`
- `conversations`
- `messages`

当前内置指标和维度由 `catalog.mjs` 定义。`query.mjs` 校验仪表盘，`dashboard-query.mjs` 负责筛选、分组、汇总和下钻，`record-list.mjs` 负责会话列表。自建表由 `tables.mjs`、`formula.mjs` 和 `table-query.mjs` 提供。

### 1.2 当前 HTTP 接口

当前 `src/main.mjs` 已提供：

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/api/status` | 分析库状态和重建状态 |
| GET | `/api/catalog` | 内置数据集、指标和维度目录 |
| GET | `/api/boards` | 仪表盘列表 |
| GET | `/api/templates` | 当前模板摘要 |
| GET | `/api/templates/:id` | 模板详情 |
| GET/POST | `/api/boards/:id` | 仪表盘读取、保存、复制和重置 |
| POST | `/api/query` | 组件查询 |
| POST | `/api/detail` | 图表下钻明细 |
| POST | `/api/list` | 记录列表查询 |
| GET | `/api/attributes` | 渠道字段目录 |
| GET | `/api/attribute-values` | 渠道字段候选值 |
| GET | `/api/sources` | 渠道目录 |
| GET | `/api/recipes` | 链路目录 |
| GET/POST/PUT/DELETE | `/api/tables...` | 自建表和字段接口 |

这些接口继续兼容。通用化采用增量演进，不能一次删除当前路径。

### 1.3 当前模板事实

新装时没有仪表盘。`automation`、`conversations` 和 `rules` 都是模板，安装后成为普通仪表盘。文档中的 `operations` 还没有对应实现，必须先补代码、测试和模板元数据，完成后再显示为可安装模板。

## 2. 目标分层

```text
数据源适配层
  ↓
数据集目录和字段目录
  ↓
视图与查询声明
  ↓
指标目录和计算引擎
  ↓
仪表盘、模板、权限和分享
  ↓
渲染、下钻和导出
```

### 2.1 模块职责

| 模块 | 责任 | 建议文件 |
|---|---|---|
| Dataset Catalog | 注册数据集、字段、能力、更新时间和权限 | `src/datasets.mjs` |
| Measure Catalog | 内置指标、聚合指标、业务指标和口径 | `src/measures.mjs` |
| View Store | 保存表格、透视和记录列表视图 | `src/views.mjs` |
| Query Engine | 过滤、排序、聚合、分组、分页和缓存 | `src/dashboard-query.mjs`、`src/axes.mjs`、`src/dataset-query.mjs` |
| Selections | 切片器和联动怎样作用到各组件 | `src/selections.mjs` |
| Dashboard Store | 仪表盘配置、版本和迁移 | 扩展 `src/boards.mjs` |
| Template Store | 模板版本、依赖、安装和升级差异 | `src/templates.mjs`、`src/template-upgrade.mjs` |
| Drilldown | 从组件查询生成明细查询 | `src/dashboard-query.mjs` |
| Permission | 仪表盘、数据集、记录和导出鉴权 | `src/permissions.mjs`、`src/shares.mjs`、`src/share-api.mjs` |
| Freshness | 数据新鲜度、重建和延迟状态 | 扩展 `src/main.mjs` |
| Export | 导出当前明细或汇总结果 | `src/export.mjs` |

## 3. 统一数据模型

### 3.1 Dataset

```ts
interface Dataset {
  id: string;
  name: string;
  description?: string;
  kind: "system" | "custom" | "imported" | "connector";
  version: number;
  fields: DatasetField[];
  capabilities: {
    read: boolean;
    edit: boolean;
    aggregate: boolean;
    drilldown: boolean;
    export: boolean;
  };
  freshness?: Freshness;
  permission_scope?: string;
}
```

当前 `work_runs`、`conversations`、`messages` 映射为 `kind: "system"`。自建表先映射为 `kind: "custom"`。`imported` 和 `connector` 在后续阶段接入，不能在没有适配器的情况下出现在数据集选择器中。

### 3.2 DatasetField

```ts
interface DatasetField {
  id: string;
  name: string;
  type: "text" | "number" | "boolean" | "date" | "datetime" | "select" | "multi_select" | "link" | "formula" | "duration" | "currency";
  role: "identifier" | "dimension" | "measure" | "time";
  nullable: boolean;
  editable: boolean;
  options?: Array<{ value: string; label: string }>;
  link?: { dataset_id: string; multiple: boolean };
  format?: { unit?: string; precision?: number };
  source?: string;
}
```

系统字段只读。自建字段按 `tables.mjs` 当前支持的类型映射。未支持的类型不得伪装成文字字段，必须标记为不可用于聚合或筛选。

### 3.3 Measure

```ts
interface Measure {
  id: string;
  dataset_id: string;
  name: string;
  kind: "aggregate" | "statistical" | "business" | "formula";
  expression: MeasureExpression;
  format: "integer" | "decimal" | "percent" | "duration" | "tokens" | "currency";
  description: string;
  built_in: boolean;
  version: number;
}

type MeasureExpression =
  | { op: "count"; field?: string }
  | { op: "count_distinct"; field: string }
  | { op: "sum" | "avg" | "min" | "max"; field: string }
  | { op: "median" | "percentile"; field: string; percentile?: number }
  | { op: "ratio"; numerator: MeasureRef; denominator: MeasureRef; zero_denominator: "empty" | "zero" }
  | { op: "formula"; formula_id: string };
```

禁止直接执行用户提交的 JavaScript、SQL 或任意代码。公式只能由现有 `formula.mjs` 的受限语法或新的白名单 AST 执行。

内置业务指标必须声明：时间字段、过滤口径、分母、空值规则、状态集合、下钻支持和测试样例。

### 3.4 FilterGroup

```ts
interface FilterGroup {
  logic: "and" | "or";
  items: Array<FilterCondition | FilterGroup>;
}

interface FilterCondition {
  field_id: string;
  operator: "equals" | "not_equals" | "contains" | "not_contains" | "is_empty" | "is_not_empty" | "gt" | "gte" | "lt" | "lte" | "between" | "in";
  value?: unknown;
}
```

过滤器必须验证字段属于数据集。时间相对条件保存为语义值，例如 `last_7_days`，查询时按仪表盘时区解析。跨数据集全局筛选器只有在字段映射明确时才生效，组件要显示“未应用原因”。

### 3.5 DatasetView

```ts
interface DatasetView {
  id: string;
  dataset_id: string;
  name: string;
  kind: "table" | "pivot" | "list";
  columns: string[];
  filters: FilterGroup;
  sorts: Array<{ field_id: string; direction: "asc" | "desc" }>;
  group_by?: string[];
  time_field?: string;
  grain?: "day" | "week" | "month";
  page_size?: 10 | 20 | 50 | 100;
  visibility: "private" | "shared";
  owner_id?: string;
  revision: number;
}
```

视图属于数据集，不属于某一个组件。组件可以引用视图并覆盖展示样式，但不能悄悄修改共享视图。

### 3.6 DashboardComponent

```ts
interface DashboardComponent {
  id: string;
  title?: string;
  dataset_id: string;
  view_id?: string;
  measures: string[];
  dimensions?: string[];
  time_field?: string;
  grain?: "day" | "week" | "month";
  filters?: FilterGroup;
  sort?: { field: string; direction: "asc" | "desc" };
  limit?: number;
  other_bucket?: boolean;
  presentation: "number" | "table" | "bar" | "line" | "pie" | "funnel" | "progress" | "pivot" | "list" | "text";
  interaction: {
    drilldown: boolean;
    cross_filter: boolean;
    open_record: boolean;
  };
  style?: ComponentStyle;
}
```

现有 `boards.json` 仍保留旧组件字段以兼容内置仪表盘和页面渲染器。查询结果同时返回 `query` 声明，将旧的 `dataset`、`table`、`measure`、`series`、`split` 和 `group_by` 统一为 `dataset_id`、`measures`、`dimensions`、`filters` 与时间字段。新代码应优先读取这份声明，旧渲染器可以继续消费原有字段。

`ComponentStyle` 至少包括数字格式、颜色主题、图例可见性、空值文案、列宽和排序。样式不能改变查询口径。

### 3.7 Dashboard

```ts
interface Dashboard {
  id: string;
  title: string;
  description?: string;
  revision: number;
  global_filters: FilterGroup;
  timezone: string;
  components: DashboardComponent[];
  layout: LayoutSpec;
  theme: ThemeSpec;
  template?: { id: string; version: number };
  permission: PermissionSpec;
}

interface LayoutSpec {
  columns: 12;
  items: Array<{ component_id: string; x: number; y: number; width: number; height: number }>;
}

interface ThemeSpec {
  mode: "system" | "light" | "dark";
  accent?: string;
  density: "comfortable" | "compact";
}

interface PermissionSpec {
  visibility: "private" | "team" | "link_readonly";
  editors?: string[];
  viewers?: string[];
  share_tokens?: string[];
}
```

## 4. 查询声明和结果

### 4.1 QueryRequest

```ts
interface QueryRequest {
  dataset_id: string;
  view_id?: string;
  measures: string[];
  dimensions?: string[];
  time?: { field: string; from: string; to: string; grain?: "day" | "week" | "month" };
  filters?: FilterGroup;
  sort?: { field: string; direction: "asc" | "desc" };
  limit?: number;
  offset?: number;
  timezone: string;
  permission_context: string;
}
```

### 4.2 QueryResult

```ts
interface QueryResult {
  query_id: string;
  dataset_id: string;
  rows: Array<Record<string, unknown>>;
  schema: Array<{ id: string; label: string; format: string }>;
  totals?: Record<string, unknown>;
  freshness: Freshness;
  applied_filters: FilterGroup;
  ignored_filters: Array<{ filter: FilterCondition; reason: string }>;
  drilldown_key?: DrilldownKey;
  warnings: string[];
  next_offset?: number;
}
```

`ignored_filters` 不能静默丢弃筛选。当前 `query.mjs` 对不适用筛选有既有规则，通用接口要将这些原因暴露给页面。

### 4.3 结果规则

- 计数类空桶显示 `0`
- 比率和统计值没有样本时显示空值文案
- 依赖状态历史而未记录的时间段显示 `not_recorded`
- 负数允许出现在折线和柱状图，饼图拒绝并给出切换建议
- 图表默认展示前 8 个维度，其余可以合并为 `other`
- 下钻使用和结果一致的时间、筛选、维度和权限条件

## 5. API 演进

保留当前 API，新增通用接口。第一阶段不删除旧接口。下面是目标形状，已经实现的接口以 [`DESIGN.md`](DESIGN.md) 第 8 节为准：分享、升级和导出已实现，路径挂在 `/api/boards/:id` 下。

```text
GET    /api/datasets
GET    /api/datasets/:id
GET    /api/datasets/:id/fields
GET    /api/measures
GET    /api/views?dataset_id=...
POST   /api/views
GET    /api/views/:id
PUT    /api/views/:id
DELETE /api/views/:id
POST   /api/query/preview
POST   /api/query
POST   /api/query/drilldown
GET    /api/dashboards
POST   /api/dashboards
GET    /api/dashboards/:id
PUT    /api/dashboards/:id
DELETE /api/dashboards/:id
GET    /api/templates
GET    /api/templates/:id
POST   /api/templates/:id/install
POST   /api/templates/:id/upgrade-preview
POST   /api/dashboards/:id/share
DELETE /api/dashboards/:id/share/:token
POST   /api/export
```

所有写接口都需要：

- `revision` 或 `If-Match` 乐观锁
- 输入结构校验
- 权限校验
- 可读错误码
- 不写入半份配置

## 6. 现有配置迁移

当前 `boards.json` 继续作为旧格式。迁移由 `boards.mjs` 在打开配置时完成，并在迁移前保存备份。

### 6.1 迁移映射

| 旧字段 | 新字段 |
|---|---|
| `board.id` | `dashboard.id` |
| `board.title` | `dashboard.title` |
| `board.filter` | `dashboard.global_filters` 和 `timezone` |
| `component.dataset` | `component.dataset_id` |
| `component.measure` | `component.measures[0]` |
| `component.measures` | `component.measures` |
| `component.split` | `component.dimensions[0]` |
| `component.grain` | `component.grain` |
| `layout.x/y/w/h` | `layout.x/y/width/height` |

### 6.2 迁移要求

- 迁移前备份原文件
- 迁移失败时保留原文件并显示原因
- 旧内置仪表盘先保持可读
- 不支持的新组件显示“需要升级”而不是删除
- 迁移可重复执行且结果一致
- 迁移后保留旧版本号和迁移时间
- 提供测试覆盖当前 `boards.mjs` 的所有迁移函数

## 7. 模板实现

模板文件建议放在：

```text
templates/
  automation.json
  conversations.json
  operations.json
```

模板必须满足：

```ts
interface DashboardTemplate {
  id: string;
  name: string;
  description: string;
  category: "automation" | "conversation" | "operations" | "custom";
  version: number;
  required_datasets: string[];
  required_fields: Array<{ dataset_id: string; field_id: string }>;
  components: DashboardComponent[];
  layout: LayoutSpec;
  installable: boolean;
}
```

当前只有 `automation` 和 `conversations` 可以标记为已安装模板。`operations` 先保持 `installable: false`，直到补齐实现和验收。

安装流程：

```text
读取模板 → 检查权限 → 检查数据集和字段 → 展示缺失项 → 复制配置 → 生成新 dashboard id → 打开结果
```

模板升级必须生成：

```text
新增组件、删除组件、修改指标、修改筛选、修改布局、修改口径
```

用户可以选择逐项合并。禁止自动覆盖用户已经修改的组件。

## 8. 权限与安全

第一阶段权限最小模型：

```text
owner > editor > viewer > link_readonly
```

每次查询、下钻和导出都必须校验：

1. 仪表盘权限
2. 数据集读取权限
3. 原始记录权限
4. 组件或链接分享权限

当前本地 sidecar 主要面向单机环境。团队分享需要服务端身份和权限来源，未接入身份系统前只实现本机私有和明确的只读链接能力，不假设桌面端用户信息可以直接作为团队权限。

只读链接用单独的本机端口，不接触页面凭据。链接只存哈希，撤销后立即失效。访问者带来的组件一律忽略，只用拥有者保存的那一份；拥有者设的筛选只能收窄，不能放宽。查看明细、列表内搜索和导出是同一项权限。列表组件本身会显示每一条记录，不受这项权限限制，分享窗口里写明了这一点。

## 9. 性能与可靠性

- 先在数据库过滤，再进行内存分桶
- 大结果默认分页
- 组件独立查询和加载
- 查询缓存绑定查询参数、数据版本、配置版本和权限上下文
- 预览查询使用限制范围
- 超过桶数或维度数时返回可操作建议
- 分析库重建期间返回明确状态，不返回伪造数字
- 保存配置采用事务或临时文件替换，不能留下半份 JSON
- 追流和页面查询错误分离，追流失败不应损坏已保存仪表盘

## 10. 实现待办

### Phase 0

- [x] 新增 `Dataset`、`DatasetField`、`DatasetView`、`Measure` 类型和校验
- [x] 建立 `src/datasets.mjs` 和 `src/measures.mjs`
- [ ] 定义 `FilterGroup`、`LayoutSpec`、`PermissionSpec`
- [x] 写旧配置迁移测试
- [x] 明确当前第三个模板的状态

### Phase 1

- [x] 实现数据集目录 API
- [x] 实现视图保存和查询
- [x] 将当前 `/api/catalog` 映射到统一目录
- [x] 增加通用 query preview
- [x] 增加空数据和 ignored filter 结果
- [x] 实现模板安装接口
- [x] 保持现有 `/api/boards` 兼容
- [x] 自建表指标卡和汇总表通过统一 QueryRequest 查询
- [x] 自建表汇总表下钻复用同一 QueryRequest
- [x] 内置指标卡及其下钻通过统一 QueryRequest 查询
- [x] 自建表单时间轴柱状图、折线图及其下钻通过统一 QueryRequest 查询
- [x] 自建表多维图表、其他分组、堆叠语义、饼图和内置图表迁移并保持原口径
- [x] 会话编排列表迁移并保持属性筛选、排序和分页口径

### Phase 2+

- [x] 透视表组件
- [ ] 透视视图
- [x] TopN 和切片器
- [x] 联动筛选
- [x] 对比、目标值和进度图
- [x] 导出 CSV
- [x] 只读分享链接和操作记录
- [x] 模板升级差异、逐项接受和撤回
- [ ] 团队权限（需要身份系统）
- [ ] 导入和外部连接器

## 11. 技术决策记录

- 查询先在 `query.mjs` 上扩展，迁移完成后旧路径已删除，不保留两套口径
- 先做通用仪表盘，不建设完整多维表格
- 先保持本地 sidecar 兼容，再引入团队分享所需的身份和服务端权限
- 内置业务指标继续由目录和测试固定口径
- 视图独立于仪表盘，避免把同一份表格筛选复制到多个组件后失去一致性
