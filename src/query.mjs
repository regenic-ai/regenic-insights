import {
  ADDITIVE,
  ATTRIBUTE_WITHIN,
  DIMENSIONS,
  LIST_BASE_COLUMNS,
  LIST_BASE_COLUMNS_ADDED,
  LIST_BASE_COLUMNS_BEFORE_RUN_COUNTS,
  LIST_BASE_COLUMNS_REV,
  LIST_FIELDS_MAX,
  LIST_FROZEN_COLUMNS_REV,
  LIST_ITEM_STATUSES,
  LIST_MEASURE,
  LIST_RUN_FIELDS,
  LIST_RUN_STATUSES,
  LIST_SORTS,
  LIST_SORTS_DESC,
  LIST_TABLE,
  MEASURES,
  SCALES,
  SUMMARY_BOARD,
  tableMeasures,
} from "./catalog.mjs";
import { cleanExtras } from "./component-extras.mjs";
import { componentQuery } from "./component-query.mjs";
import { createEngine } from "./compute.mjs";
import { drillComponent, queryComponent } from "./dashboard-query.mjs";
import { measuresOf } from "./measure-table.mjs";
import { allow, LOCAL } from "./permissions.mjs";
import { isRecordList, normalizeRecordList, queryRecordList } from "./record-list.mjs";
import { addRunFields } from "./run-fields.mjs";
import { cleanSelections, cleanSlicers } from "./selections.mjs";
import { BoardError, nearestRank, resolveRange } from "./shared.mjs";
import { normalizeTableComponent } from "./table-query.mjs";
import { withView } from "./views.mjs";

export { BoardError, nearestRank, resolveRange };

const LIST_PAGE = 20;
const LIST_PAGE_SIZES = [10, 20, 50, 100];
const ATTRIBUTE_KEY = /^[a-z][a-z0-9_]{0,31}$/;
const COLUMN_WIDTH_MIN = 60;
const COLUMN_WIDTH_MAX = 800;
const LIST_FROZEN_MAX = 5;
const DATE_VALUE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_VALUE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const NUMBER_VALUE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;

export function validateBoard(input, database) {
  if (!input || typeof input.id !== "string" || !input.id.trim()) throw new BoardError("仪表盘缺少 id");
  if (typeof input.title !== "string" || !input.title.trim()) throw new BoardError("仪表盘缺少标题");
  if (!Array.isArray(input.components) || !Array.isArray(input.layout)) throw new BoardError("仪表盘缺少组件或布局");
  const filter = input.filter ?? {};
  const components = input.components;
  const seen = new Set();
  for (const component of components) validateComponent(component, seen);
  const placed = new Set();
  for (const cell of input.layout) {
    if (!seen.has(cell.component_id)) throw new BoardError("布局指向了不存在的组件");
    if (placed.has(cell.component_id)) throw new BoardError("组件不能重复摆放");
    placed.add(cell.component_id);
    for (const name of ["x", "y", "w", "h"]) {
      if (!Number.isInteger(cell[name])) throw new BoardError("布局坐标必须是整数");
    }
    if (cell.x < 0 || cell.y < 0 || cell.w < 3 || cell.h < 2 || cell.x + cell.w > 12) {
      throw new BoardError("组件超出 12 列网格，或小于最小尺寸");
    }
  }
  if (placed.size !== input.components.length) throw new BoardError("每个组件都要有布局");
  for (let left = 0; left < input.layout.length; left += 1) {
    for (let right = left + 1; right < input.layout.length; right += 1) {
      if (overlaps(input.layout[left], input.layout[right])) throw new BoardError("组件重叠");
    }
  }
  const range = filter.range;
  if (!range || (range.kind === "relative" && !["today", "last_7_days", "last_30_days"].includes(range.preset))) {
    if (!(range?.kind === "absolute" && range.from && range.to)) throw new BoardError("筛选时间不合法");
  }
  if (range.kind === "absolute" && !(range.from < range.to)) throw new BoardError("绝对时间必须左早于右");
  if (filter.timezone) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: filter.timezone });
    } catch {
      throw new BoardError("时区不合法");
    }
  }
  const slicers = cleanSlicers(filter.slicers);
  const selections = cleanSelections(filter.selections);
  return {
    id: input.id,
    revision: Number.isInteger(input.revision) && input.revision > 0 ? input.revision : 1,
    title: input.title.trim(),
    builtin: input.builtin === true,
    filter: {
      range: range.kind === "absolute"
        ? { kind: "absolute", from: range.from, to: range.to }
        : { kind: "relative", preset: range.preset },
      timezone: filter.timezone || "",
      ...(filter.channel ? { channel: filter.channel } : {}),
      ...(filter.recipe_id ? { recipe_id: filter.recipe_id } : {}),
      ...(slicers.length ? { slicers } : {}),
      ...(selections.length ? { selections } : {}),
    },
    ...(typeof input.template?.id === "string" && Number.isInteger(input.template.version) ? { template: { id: input.template.id, version: input.template.version } } : {}),
    components: components.map(normalizeComponent),
    layout: input.layout.map((cell) => ({
      component_id: cell.component_id,
      x: cell.x,
      y: cell.y,
      w: cell.w,
      h: cell.h,
    })),
  };
}

/**
 * `definitions` holds the table definitions; pass a ready engine through `engineFor` to reuse rows across queries.
 * `viewOf` finds the saved view a component refers to. `access` says who is asking.
 */
export function queryBoard(database, board, now = new Date(), definitions, engineFor = defaultEngine, viewOf = noView, access = LOCAL) {
  const views = board.list_views && typeof board.list_views === "object" && !Array.isArray(board.list_views) ? board.list_views : {};
  const context = contextOf(database, board, now, definitions, engineFor, viewOf, access);
  const { range } = context;
  return {
    from: range.from,
    to: range.to,
    timezone: range.timezone,
    components: context.board.components.map(({ id }) => {
      const component = resolved(context, id);
      return { id, query: componentQuery(component), result: answerOf(component, context, { offset: views[id]?.offset, filters: views[id]?.filters }) };
    }),
  };
}

const noView = () => null;

function defaultEngine(database, definitions, now, timezone, board) {
  const data = definitions ?? { tables: [], system: {} };
  if (!definitions) addRunFields(data);
  return createEngine(database, data, { now, timezone, board });
}

export function queryDetail(database, board, body, now = new Date(), definitions, engineFor = defaultEngine, viewOf = noView, access = LOCAL) {
  const context = contextOf(database, board, now, definitions, engineFor, viewOf, access);
  const component = resolved(context, body.component_id);
  if (component.view_error) throw new BoardError(component.view_error);
  allow(access, "records");
  if (component.presentation === "list") return { items: [], total: 0 };
  return drillComponent(component, context, { ...body, offset: Math.max(0, Math.floor(Number(body.offset)) || 0), limit: Math.min(100, Math.max(1, Math.floor(Number(body.limit)) || 50)) });
}

export function recipeSummary(database, recipeId, timezone, now = new Date()) {
  const result = queryBoard(database, {
    id: "summary",
    title: "摘要",
    builtin: false,
    filter: {
      range: { kind: "relative", preset: "last_7_days" },
      timezone: timezone || "UTC",
      recipe_id: recipeId,
    },
    components: [
      { id: "runs", title: "近 7 天运行", dataset: "work_runs", measure: "run_count", presentation: "number" },
      { id: "rate", title: "失败率", dataset: "work_runs", measure: "failure_rate", presentation: "number" },
    ],
    layout: [
      { component_id: "runs", x: 0, y: 0, w: 6, h: 2 },
      { component_id: "rate", x: 6, y: 0, w: 6, h: 2 },
    ],
  }, now);
  const runs = result.components.find((item) => item.id === "runs").result;
  const rate = result.components.find((item) => item.id === "rate").result;
  return {
    ratio: rate.value,
    items: [
      { label: "近 7 天运行", value: String(runs.value ?? 0) },
      { label: "失败率", value: rate.value == null ? "—" : `${Math.round(rate.value * 1000) / 10}%` },
    ].slice(0, 4),
    page: {
      page_id: "main",
      query: `board=${SUMMARY_BOARD}&recipe_id=${encodeURIComponent(recipeId)}`,
    },
  };
}

export function queryList(database, board, body, now = new Date(), definitions, engineFor = defaultEngine, viewOf = noView, access = LOCAL) {
  const context = contextOf(database, board, now, definitions, engineFor, viewOf, access);
  const component = resolved(context, body.component_id);
  if (!["list", "table", "pivot"].includes(component.presentation)) throw new BoardError("这个组件不分页");
  return answerOf(component, context, { offset: body.offset, filters: body.filters });
}

/** Everything one answer depends on. Drawing, details and exports all start from it. */
export function contextOf(database, board, now, definitions, engineFor = defaultEngine, viewOf = noView, access = LOCAL) {
  const valid = validateBoard(board, database);
  allow(access, "view", valid.id);
  const range = resolveRange(valid.filter, now);
  const engines = new Map();
  const engineAt = ({ from, to }) => {
    const scope = { from, to, channel: valid.filter.channel || "", recipe_id: valid.filter.recipe_id || "" };
    const key = JSON.stringify(scope);
    if (!engines.has(key)) engines.set(key, engineFor(database, definitions, now, range.timezone, scope));
    return engines.get(key);
  };
  return { database, board: valid, filter: valid.filter, range, now, access, viewOf, engineAt };
}

/** A component with the conditions, columns and order of the view it names. */
export function resolved(context, id) {
  const component = context.board.components.find((item) => item.id === id);
  if (!component) throw new BoardError("组件不存在", 404);
  return withView(component, context.viewOf, component.view_id ? context.engineAt(context.range) : null);
}

export function answerOf(component, context, view = {}) {
  if (component.view_error) return { presentation: component.presentation, style: "empty", error: component.view_error };
  return component.presentation === "list" ? queryRecordList(component, context, view) : queryComponent(component, context, view.offset, view.all === true);
}

/** Every recipe the board can filter by: named ones, plus ids still on runs after the recipe is gone. */
export function recipeOptions(database) {
  return database.prepare(`
    SELECT ids.recipe_id AS recipe_id, r.name AS name, r.enabled AS enabled, r.id IS NULL AS deleted,
           (SELECT COUNT(*) FROM work_runs w WHERE w.recipe_id = ids.recipe_id) AS runs
    FROM (
      SELECT id AS recipe_id FROM recipes
      UNION SELECT recipe_id FROM work_runs WHERE recipe_id IS NOT NULL AND recipe_id <> ''
      UNION SELECT recipe_id FROM work_items WHERE recipe_id IS NOT NULL AND recipe_id <> ''
    ) ids
    LEFT JOIN recipes r ON r.id = ids.recipe_id
    ORDER BY r.id IS NULL, lower(COALESCE(r.name, ids.recipe_id)), ids.recipe_id
  `).all().map((row) => ({
    recipe_id: row.recipe_id,
    name: row.name || row.recipe_id,
    enabled: row.deleted ? false : row.enabled !== 0,
    deleted: row.deleted === 1,
    runs: row.runs,
  }));
}

export function attributeValues(database, source, key) {
  if (!source || !ATTRIBUTE_KEY.test(key || "")) return [];
  return database.prepare(`
    SELECT json_extract(attributes_json, '$.' || ?) AS value, COUNT(*) AS total
    FROM conversations
    WHERE source = ?
      AND json_valid(attributes_json)
      AND json_type(attributes_json) = 'object'
      AND json_extract(attributes_json, '$.' || ?) IS NOT NULL
    GROUP BY value
    ORDER BY total DESC, value
    LIMIT 50
  `).all(key, source, key)
    .map((row) => (typeof row.value === "string" ? row.value : ""))
    .filter((value) => value.trim());
}

export function attributeFields(database, source) {
  if (!source) return [];
  return database.prepare(`
    SELECT DISTINCT j.key AS key
    FROM conversations c, json_each(c.attributes_json) j
    WHERE c.source = ? AND json_valid(c.attributes_json) AND json_type(c.attributes_json) = 'object'
    ORDER BY j.key
  `).all(source)
    .map((row) => row.key)
    .filter((key) => ATTRIBUTE_KEY.test(key))
    .map((key) => ({ key }));
}

function listSource(component, filter) {
  if (component.source && filter.channel && component.source !== filter.channel) return "";
  return component.source || filter.channel || "";
}

export function sortDirection(component) {
  if (component.sort_dir === "asc" || component.sort_dir === "desc") return component.sort_dir;
  const sort = component.sort || "last_activity";
  return LIST_SORTS_DESC.includes(sort) || sort.startsWith("field:") ? "desc" : "asc";
}

/** Measures this component may show next to its main one. */
function comparableMeasures(component) {
  return component.presentation === "table" ? tableMeasures(component.dataset, component.measure) : (SCALES.find((group) => group.includes(component.measure)) ?? [component.measure]);
}

function comparedMeasures(component) {
  const extra = measuresOf(component).slice(1);
  return extra.length ? { measures: extra } : {};
}

function validateComponent(component, seen) {
  if (!component?.id || seen.has(component.id)) throw new BoardError("组件 id 重复或缺失");
  seen.add(component.id);
  if (isRecordList(component) && component.table) {
    normalizeRecordList(component);
    return;
  }
  if (component.table != null) {
    normalizeTableComponent(component);
    return;
  }
  if (component.presentation === "list" || component.measure === LIST_MEASURE) {
    if (component.presentation !== "list" || component.dataset !== "conversations" || component.measure !== LIST_MEASURE) {
      throw new BoardError("分页列表只能列会话和它的编排状态");
    }
    if (component.split || component.grain || component.list_records) throw new BoardError("分页列表不能拆分或分桶");
    if (component.sort && !LIST_SORTS.includes(component.sort) && !/^attr:[a-z][a-z0-9_]{0,31}$/.test(component.sort) && !fieldColumn(component.sort)) {
      throw new BoardError("分页列表的排序不存在");
    }
    if (component.sort_dir != null && component.sort_dir !== "asc" && component.sort_dir !== "desc") {
      throw new BoardError("分页列表的排序方向只能是升序或降序");
    }
    if (component.source != null && typeof component.source !== "string") throw new BoardError("分页列表的渠道不合法");
    checkColumns(component.columns);
    if (component.page_size != null && !LIST_PAGE_SIZES.includes(component.page_size)) {
      throw new BoardError("分页列表的每页条数只能是 10、20、50 或 100");
    }
    if (component.base_columns != null) {
      if (!Array.isArray(component.base_columns) || component.base_columns.some((key) => !LIST_BASE_COLUMNS.includes(key))) {
        throw new BoardError("分页列表的列不合法");
      }
    }
    checkStatuses(component.item_statuses, LIST_ITEM_STATUSES, "编排状态");
    checkStatuses(component.run_statuses, LIST_RUN_STATUSES, "最近运行状态");
    checkAttributeFilters(component.attribute_filters);
    checkColumnWidths(component.column_widths);
    if (component.frozen_columns != null && !(Number.isInteger(component.frozen_columns) && component.frozen_columns >= 0 && component.frozen_columns <= LIST_FROZEN_MAX)) {
      throw new BoardError("分页列表的冻结列数不合法");
    }
    checkTableFields(component.table_fields);
    return;
  }
  if (!MEASURES[component.dataset]?.includes(component.measure)) throw new BoardError("指标不属于这个数据集");
  checkMeasures(component);
  if (!["number", "progress", "bar", "line", "pie", "table"].includes(component.presentation)) throw new BoardError("这个指标没有这种图表");
  extrasOf(component);
  if (component.split && !DIMENSIONS[component.dataset]?.includes(component.split)) throw new BoardError("拆分维度不存在");
  if (component.list_records && component.presentation !== "table") throw new BoardError("只有表可以列出记录");
  if (component.list_records && component.split) throw new BoardError("列出记录时不能再拆分");
  if (["number", "progress"].includes(component.presentation) && (component.split || component.grain || component.list_records)) {
    throw new BoardError("数字组件不能拆分或分桶");
  }
  if (component.presentation === "bar" && Boolean(component.split) === Boolean(component.grain)) {
    throw new BoardError("柱必须在拆分和粒度里选一个");
  }
  if (component.presentation === "line" && !component.grain) throw new BoardError("折线必须有时间粒度");
  if (component.presentation === "pie") {
    if (!component.split || component.grain) throw new BoardError("饼图必须按维度拆分，不能按时间");
    if (!ADDITIVE.has(component.measure)) throw new BoardError("饼图只能用于能加总的次数");
  }
  if (component.presentation === "table" && component.grain) throw new BoardError("表不能按时间粒度");
  if (component.presentation === "table" && !component.split && !component.list_records) {
    throw new BoardError("表要有拆分，或列出记录");
  }
}

function checkMeasures(component) {
  if (component.measures == null) return;
  if (!Array.isArray(component.measures)) throw new BoardError("对比的指标不合法");
  const comparable = component.presentation === "bar" || component.presentation === "line"
    || (component.presentation === "table" && !component.list_records);
  if (!comparable) {
    if (component.measures.length > 0) throw new BoardError("只有柱状图、折线图和汇总表可以对比多个指标");
    return;
  }
  const allowed = comparableMeasures(component);
  const seen = new Set();
  for (const measure of component.measures) {
    if (measure === component.measure) continue;
    if (typeof measure !== "string" || !allowed.includes(measure) || seen.has(measure)) {
      throw new BoardError(component.presentation === "table" ? "这个指标不能放进同一张表" : "对比的指标不在同一类");
    }
    seen.add(measure);
  }
  if (component.presentation !== "table" && seen.size > 3) throw new BoardError("一张图最多对比 4 个指标");
  if (component.presentation === "line" && component.split && seen.size > 0) {
    throw new BoardError("对比多个指标时折线不能再拆分");
  }
}

function checkColumns(value) {
  if (value == null) return;
  if (!Array.isArray(value) || value.length > 8) throw new BoardError("分页列表的字段不合法");
  const seen = new Set();
  for (const key of value) {
    if (typeof key !== "string" || !ATTRIBUTE_KEY.test(key) || seen.has(key)) {
      throw new BoardError("分页列表的字段不合法");
    }
    seen.add(key);
  }
}

function checkTableFields(value) {
  if (value == null) return;
  if (!Array.isArray(value) || value.some((id) => !fieldColumn(`field:${id}`)) || new Set(value).size !== value.length) throw new BoardError("分页列表的会话表字段不合法");
  if (value.length > LIST_FIELDS_MAX) throw new BoardError(`分页列表最多显示 ${LIST_FIELDS_MAX} 个会话表字段`);
}

/** Columns and sorts that read a field of the conversations table are written `field:<id>`. */
function fieldColumn(key) {
  return typeof key === "string" && /^field:[^\s]{1,200}$/.test(key);
}

function checkStatuses(value, known, label) {
  if (value == null) return;
  if (!Array.isArray(value) || value.some((status) => !known.includes(status))) {
    throw new BoardError(`分页列表的${label}筛选不合法`);
  }
}

function pickStatuses(value, known) {
  return known.filter((status) => value?.includes(status));
}

function numberBound(value) {
  const text = typeof value === "number" && Number.isFinite(value) ? String(value) : typeof value === "string" ? value.trim() : "";
  return NUMBER_VALUE.test(text) ? text : "";
}

function checkAttributeFilters(value) {
  if (value == null) return;
  if (typeof value !== "object" || Array.isArray(value)) throw new BoardError("分页列表的字段筛选不合法");
  const entries = Object.entries(value);
  if (entries.length > 8) throw new BoardError("分页列表的字段筛选不合法");
  for (const [key, filter] of entries) {
    if (!ATTRIBUTE_KEY.test(key) || !filter || typeof filter !== "object" || Array.isArray(filter)) {
      throw new BoardError("分页列表的字段筛选不合法");
    }
    const names = Object.keys(filter);
    if (!names.length || names.some((name) => !["contains", "any_of", "from", "to", "min", "max", "within", "empty"].includes(name))) {
      throw new BoardError("分页列表的字段筛选不合法");
    }
    const present = (name) => filter[name] != null && filter[name] !== "";
    const modes = [
      present("contains"),
      filter.any_of != null,
      present("from") || present("to"),
      present("min") || present("max"),
      present("within"),
      filter.empty != null,
    ].filter(Boolean).length;
    if (modes !== 1) throw new BoardError("分页列表的字段筛选不合法");
    if (filter.empty != null && typeof filter.empty !== "boolean") throw new BoardError("分页列表的字段筛选不合法");
    if (present("within") && !ATTRIBUTE_WITHIN.includes(filter.within)) throw new BoardError("分页列表的字段筛选不合法");
    if (present("contains") && (typeof filter.contains !== "string" || !filter.contains.trim() || filter.contains.trim().length > 100)) {
      throw new BoardError("分页列表的字段筛选不合法");
    }
    if (filter.any_of != null) {
      const choices = filter.any_of;
      if (!Array.isArray(choices) || !choices.length || choices.length > 50 || choices.some((item) => typeof item !== "string" || !item.trim() || item.trim().length > 200)) {
        throw new BoardError("分页列表的字段筛选不合法");
      }
    }
    if (present("from") || present("to")) {
      const edges = ["from", "to"].filter(present).map((name) => filter[name]);
      if (edges.some((edge) => typeof edge !== "string" || (!DATE_VALUE.test(edge) && !DATETIME_VALUE.test(edge)))) {
        throw new BoardError("分页列表的字段筛选不合法");
      }
      if (edges.length === 2 && DATE_VALUE.test(edges[0]) !== DATE_VALUE.test(edges[1])) {
        throw new BoardError("分页列表的字段筛选不合法");
      }
    }
    if ((present("min") || present("max")) && ["min", "max"].some((name) => present(name) && !numberBound(filter[name]))) {
      throw new BoardError("分页列表的字段筛选不合法");
    }
  }
}

/** Widths are keyed by "title", a base column, "attr:<key>" or "field:<id>", so a field named like a base column stays apart. */
function columnWidthKey(key) {
  return key === "title" || LIST_BASE_COLUMNS.includes(key) || (key.startsWith("attr:") && ATTRIBUTE_KEY.test(key.slice(5))) || fieldColumn(key);
}

function checkColumnWidths(value) {
  if (value == null) return;
  if (typeof value !== "object" || Array.isArray(value)) throw new BoardError("分页列表的列宽不合法");
  const entries = Object.entries(value);
  if (entries.length > 1 + LIST_BASE_COLUMNS.length + 8 + LIST_FIELDS_MAX) throw new BoardError("分页列表的列宽不合法");
  for (const [key, width] of entries) {
    if (!columnWidthKey(key) || !Number.isInteger(width) || width < COLUMN_WIDTH_MIN || width > COLUMN_WIDTH_MAX) {
      throw new BoardError("分页列表的列宽不合法");
    }
  }
}

const asField = (key) => (LIST_RUN_FIELDS.includes(key) ? `field:${key}` : key);

/**
 * Brings a saved list to the current columns, once. Whitelists from before the run counts get those added, and everything
 * about runs moves from the base columns to the fields of the conversations table that carry the same names.
 */
export function migrateListBaseColumns(component) {
  if (component?.presentation !== "list" || component.table != null || component.base_columns_rev === LIST_BASE_COLUMNS_REV) return false;
  const saved = Array.isArray(component.base_columns) ? new Set(component.base_columns) : null;
  if (saved) {
    if (component.base_columns_rev !== 2) for (const key of LIST_BASE_COLUMNS_ADDED) saved.add(key);
    component.base_columns = [...saved].filter((key) => !LIST_RUN_FIELDS.includes(key));
  }
  // A list could be sorted by a column it did not show; a field has to be shown for that.
  const shown = LIST_RUN_FIELDS.filter((id) => !saved || saved.has(id) || component.sort === id);
  if (component.table_fields == null || Array.isArray(component.table_fields)) component.table_fields = [...new Set([...shown, ...(component.table_fields ?? [])])];
  if (component.sort) component.sort = asField(component.sort);
  if (component.column_widths && typeof component.column_widths === "object" && !Array.isArray(component.column_widths)) {
    component.column_widths = Object.fromEntries(Object.entries(component.column_widths).map(([key, width]) => [asField(key), width]));
  }
  component.base_columns_rev = LIST_BASE_COLUMNS_REV;
  return true;
}

function listColumnIds(baseOrder, shownBase, columns, hideSource) {
  const shown = new Set(shownBase);
  const base = baseOrder.filter((key) => shown.has(key) && !(key === "source" && hideSource));
  const source = base.filter((key) => key === "source");
  const rest = base.filter((key) => key !== "source");
  return source.concat((columns || []).map((key) => `attr:${key}`), rest);
}

/** Attribute columns only occupy a place when the list is actually showing them. */
function shownAttributeColumns(component, filter, database) {
  const source = listSource(component, filter);
  if (!source) return [];
  const saved = component.columns || [];
  if (!database) return saved;
  const present = new Set(attributeFields(database, source).map((field) => field.key));
  return saved.filter((key) => present.has(key));
}

/**
 * Keep freeze on the same columns after the list order changed.
 * Pass `false` as the database while it is being rebuilt: which columns show is unknown, so nothing changes yet.
 */
export function migrateListFrozenColumns(component, filter = {}, database) {
  if (database === false) return false;
  if (component?.presentation !== "list" || !(component.frozen_columns > 0)) return false;
  if (component.frozen_columns_rev === LIST_FROZEN_COLUMNS_REV) return false;
  const hideSource = Boolean(component.source || filter.channel);
  const columns = shownAttributeColumns(component, filter, database);
  const fields = (component.table_fields ?? []).map((id) => `field:${id}`);
  const shown = [...(component.base_columns ?? LIST_BASE_COLUMNS), ...fields];
  const oldIds = listColumnIds(LIST_BASE_COLUMNS_BEFORE_RUN_COUNTS.map(asField), shown, columns, hideSource);
  const tail = LIST_BASE_COLUMNS.indexOf("last_activity");
  const newIds = listColumnIds([...LIST_BASE_COLUMNS.slice(0, tail), ...fields, ...LIST_BASE_COLUMNS.slice(tail)], shown, columns, hideSource);
  const kept = oldIds.slice(0, component.frozen_columns);
  let next = 0;
  for (const id of kept) {
    const index = newIds.indexOf(id) + 1;
    if (index > 0 && index <= LIST_FROZEN_MAX) next = Math.max(next, index);
  }
  if (next > 0) component.frozen_columns = next;
  else delete component.frozen_columns;
  component.frozen_columns_rev = LIST_FROZEN_COLUMNS_REV;
  return true;
}

function keptFrozenColumns(component) {
  if (!(component.frozen_columns > 0)) return {};
  return {
    frozen_columns: component.frozen_columns,
    ...(component.frozen_columns_rev === LIST_FROZEN_COLUMNS_REV ? { frozen_columns_rev: LIST_FROZEN_COLUMNS_REV } : {}),
  };
}

function keptBaseColumns(component) {
  return {
    ...(Array.isArray(component.base_columns) ? { base_columns: LIST_BASE_COLUMNS.filter((key) => component.base_columns.includes(key)) } : {}),
    base_columns_rev: LIST_BASE_COLUMNS_REV,
  };
}

function keptColumnWidths(component) {
  const base = Array.isArray(component.base_columns) ? component.base_columns : LIST_BASE_COLUMNS;
  const attributes = component.columns || [];
  const fields = component.table_fields || [];
  const kept = {};
  for (const [key, width] of Object.entries(component.column_widths || {})) {
    const shown = key === "title" || base.includes(key) || (key.startsWith("attr:") && attributes.includes(key.slice(5))) || (key.startsWith("field:") && fields.includes(key.slice(6)));
    if (shown) kept[key] = width;
  }
  return Object.keys(kept).length ? { column_widths: kept } : {};
}

/** A field sort only lasts while that field is still a column. */
function keptSort(component) {
  const wanted = component.sort || "last_activity";
  const shown = wanted.startsWith("attr:") ? (component.columns || []).includes(wanted.slice(5))
    : !wanted.startsWith("field:") || (component.table_fields || []).includes(wanted.slice(6));
  const sort = shown ? wanted : "last_activity";
  const kept = { sort };
  const dir = shown ? sortDirection(component) : "desc";
  if (dir !== sortDirection({ sort })) kept.sort_dir = dir;
  return kept;
}

function keptAttributeFilters(component) {
  const columns = new Set(component.columns || []);
  const kept = {};
  for (const [key, filter] of Object.entries(component.attribute_filters || {})) {
    if (!columns.has(key)) continue;
    if (typeof filter.empty === "boolean") {
      kept[key] = { empty: filter.empty };
    } else if (ATTRIBUTE_WITHIN.includes(filter.within)) {
      kept[key] = { within: filter.within };
    } else if (typeof filter.contains === "string" && filter.contains.trim()) {
      kept[key] = { contains: filter.contains.trim().slice(0, 100) };
    } else if (Array.isArray(filter.any_of)) {
      const choices = [...new Set(filter.any_of.map((item) => item.trim()))].filter(Boolean).slice(0, 50);
      if (choices.length) kept[key] = { any_of: choices };
    } else if (filter.from || filter.to) {
      const next = {};
      if (typeof filter.from === "string" && filter.from) next.from = filter.from;
      if (typeof filter.to === "string" && filter.to) next.to = filter.to;
      if (next.from || next.to) kept[key] = next;
    } else if (filter.min != null || filter.max != null) {
      const next = {};
      if (numberBound(filter.min)) next.min = numberBound(filter.min);
      if (numberBound(filter.max)) next.max = numberBound(filter.max);
      if (next.min || next.max) kept[key] = next;
    }
  }
  return Object.keys(kept).length ? { attribute_filters: kept } : {};
}

function normalizeComponent(component) {
  if (component.presentation === "list" && component.table) return normalizeRecordList(component);
  if (component.table != null) return normalizeTableComponent(component);
  return {
    id: component.id,
    title: component.title || component.measure,
    dataset: component.dataset,
    measure: component.measure,
    presentation: component.presentation,
    ...(component.split ? { split: component.split } : {}),
    ...(component.grain ? { grain: component.grain } : {}),
    ...comparedMeasures(component),
    ...(component.list_records ? { list_records: true } : {}),
    ...(component.presentation === "list" ? {} : extrasOf(component)),
    ...(component.presentation === "list"
      ? {
          ...keptSort(component),
          ...(component.source ? { source: component.source } : {}),
          ...(component.columns?.length ? { columns: component.columns } : {}),
          ...(component.page_size && component.page_size !== LIST_PAGE ? { page_size: component.page_size } : {}),
          ...keptBaseColumns(component),
          ...(component.in_range ? { in_range: true } : {}),
          ...(component.item_statuses?.length ? { item_statuses: pickStatuses(component.item_statuses, LIST_ITEM_STATUSES) } : {}),
          ...(component.run_statuses?.length ? { run_statuses: pickStatuses(component.run_statuses, LIST_RUN_STATUSES) } : {}),
          ...(component.unreplied_only ? { unreplied_only: true } : {}),
          ...(component.table_fields?.length ? { table_fields: component.table_fields } : {}),
          ...keptAttributeFilters(component),
          ...keptColumnWidths(component),
          ...keptFrozenColumns(component),
        }
      : {}),
  };
}

const extrasOf = (component) => cleanExtras(component, { measures: 1 + (component.measures ?? []).filter((id) => id !== component.measure).length, grouped: Boolean(component.split || component.grain) });

function overlaps(left, right) {
  return left.x < right.x + right.w && right.x < left.x + left.w && left.y < right.y + right.h && right.y < left.y + left.h;
}
