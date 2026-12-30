import {
  ADDITIVE,
  ATTRIBUTE_WITHIN,
  DIMENSIONS,
  ENUMS,
  FAILED_NOTE,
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
import { addDays, BoardError, enumerateBuckets, isoDate, nearestRank, pageStart, relativeDays, resolveRange, utcFromZoned } from "./shared.mjs";
import { createEngine, fieldType } from "./compute.mjs";
import { addRunFields } from "./run-fields.mjs";
import { CellError, isBlank, order } from "./formula.mjs";
import { locateMeasureRows, queryMeasureComponent } from "./measure-table.mjs";
import { isRecordList, migrateRecordList, normalizeRecordList, queryRecordList } from "./record-list.mjs";
import { locateTableRows, normalizeTableComponent, queryTableComponent } from "./table-query.mjs";
import { withView } from "./views.mjs";
import { componentQuery } from "./component-query.mjs";
import { canQueryChartWithEngine, canQueryMeasureWithEngine, canQueryTableWithEngine, drilldownChartWithEngine, drilldownMeasureWithEngine, drilldownTableWithEngine, queryChartWithEngine, queryMeasureWithEngine, queryTableWithEngine } from "./dashboard-query.mjs";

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

const TOKEN_FIELDS = ["uncached_input_tokens", "cache_read_tokens", "cache_write_tokens", "output_tokens"];

const TERMINAL = new Set(["completed", "failed", "cancelled"]);

export function validateBoard(input, database) {
  if (!input || typeof input.id !== "string" || !input.id.trim()) throw new BoardError("仪表盘缺少 id");
  if (typeof input.title !== "string" || !input.title.trim()) throw new BoardError("仪表盘缺少标题");
  if (!Array.isArray(input.components) || !Array.isArray(input.layout)) throw new BoardError("仪表盘缺少组件或布局");
  if (input.components.length > 12) throw new BoardError("一个仪表盘最多 12 个组件");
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
 * `viewOf` finds the saved view a component refers to.
 */
export function queryBoard(database, board, now = new Date(), definitions, engineFor = defaultEngine, viewOf = noView) {
  const views = board.list_views && typeof board.list_views === "object" && !Array.isArray(board.list_views)
    ? board.list_views
    : {};
  const valid = validateBoard(board, database);
  const range = resolveRange(valid.filter, now);
  const engine = lazyEngine(database, definitions, now, valid.filter, range, engineFor);
  return {
    from: range.from,
    to: range.to,
    timezone: range.timezone,
    components: valid.components.map((component) => {
      const resolved = withView(component, viewOf, component.view_id ? engine() : null);
      return {
        id: component.id,
        query: componentQuery(resolved),
        result: queryComponent(database, resolved, valid.filter, now, views[component.id], engine),
      };
    }),
  };
}

const noView = () => null;

function defaultEngine(database, definitions, now, timezone, board) {
  const data = definitions ?? { tables: [], system: {} };
  if (!definitions) addRunFields(data);
  return createEngine(database, data, { now, timezone, board });
}

/** Boards without table components never open the tables. */
function lazyEngine(database, definitions, now, filter, range, engineFor) {
  let engine;
  const board = { from: range.from, to: range.to, channel: filter.channel || "", recipe_id: filter.recipe_id || "" };
  return () => (engine ??= engineFor(database, definitions, now, range.timezone, board));
}

export function queryDetail(database, board, body, now = new Date(), definitions, engineFor = defaultEngine, viewOf = noView) {
  const valid = validateBoard(board, database);
  const found = valid.components.find((item) => item.id === body.component_id);
  if (!found) throw new BoardError("组件不存在", 404);
  const range = resolveRange(valid.filter, now);
  const engine = lazyEngine(database, definitions, now, valid.filter, range, engineFor);
  const component = withView(found, viewOf, engine());
  if (component.view_error) throw new BoardError(component.view_error);
  const offset = Math.max(0, Number(body.offset) || 0);
  const limit = Math.min(100, Math.max(1, Number(body.limit) || 50));
  if (component.table) {
    try {
      if (canQueryChartWithEngine(engine(), component)) {
        const migrated = drilldownChartWithEngine(engine(), component, valid.filter, range, body.key, body.series_key, offset, limit);
        if (migrated) return migrated;
      }
      if (canQueryTableWithEngine(engine(), component)) {
        return drilldownTableWithEngine(engine(), component, valid.filter, range, body.key, body.series_key, offset, limit);
      }
    } catch (error) {
      if (!(error instanceof BoardError)) throw error;
    }
  }
  if (canQueryMeasureWithEngine(component)) {
    try {
      return drilldownMeasureWithEngine(engine(), component, valid.filter, range, body.key, offset, limit);
    } catch (error) {
      if (!(error instanceof BoardError)) throw error;
    }
  }
  const items = component.table
    ? locateTableRows(engine(), component, valid.filter, range, body.key, body.series_key)
    : component.presentation !== "list" && !component.list_records
      ? locateMeasureRows(engine(), component, valid.filter, range, body.key, body.series_key).map((row) => ({ ...row, value: row.value }))
      : locate(database, component, valid.filter, body.key, body.series_key, now).map((row) => toDetail(row, component.dataset));
  return { items: items.slice(offset, offset + limit), total: items.length };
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

export function queryList(database, board, body, now = new Date(), definitions, engineFor = defaultEngine, viewOf = noView) {
  const valid = validateBoard(board, database);
  const component = valid.components.find((item) => item.id === body.component_id);
  if (!component) throw new BoardError("组件不存在", 404);
  if (component.presentation !== "list" && !(component.table && component.presentation === "table")) throw new BoardError("这个组件不分页");
  const range = resolveRange(valid.filter, now);
  const engine = lazyEngine(database, definitions, now, valid.filter, range, engineFor);
  return queryComponent(database, withView(component, viewOf, engine()), valid.filter, now, body, engine);
}

function columnFilters(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const text = (value) => (typeof value === "string" ? value.trim().slice(0, 100) : "");
  const activity = text(raw.activity_on);
  return {
    title: text(raw.title),
    source: text(raw.source),
    item_status: LIST_ITEM_STATUSES.includes(raw.item_status) ? raw.item_status : "",
    run_status: LIST_RUN_STATUSES.includes(raw.run_status) ? raw.run_status : "",
    activity_on: /^\d{4}-\d{2}-\d{2}$/.test(activity) ? activity : "",
  };
}

function listPage(database, component, filter, now, offset, filters = {}, engine) {
  const query = listQuery(component, filter, now, filters, database);
  const total = database.prepare(`SELECT COUNT(*) AS total ${query.from}`).get(...query.params).total;
  const size = component.page_size || LIST_PAGE;
  const start = pageStart(offset, total, size);
  const sortField = component.sort?.startsWith("field:") ? component.sort.slice(6) : "";
  const picked = sortField && total > 0
    ? sortByField(database.prepare(`SELECT c.thread_id AS id ${query.from} ORDER BY ${query.order}`).all(...query.params, ...query.orderParams).map((row) => row.id), sortField, sortDirection(component), engine).slice(start, start + size)
    : null;
  const rows = total === 0 ? [] : database.prepare(`
    SELECT c.thread_id, c.display_name, c.source, c.last_activity_at, c.is_unreplied, c.attributes_json,
           i.status AS item_status,
           r.id AS run_id, r.status AS run_status, r.created_at AS run_at, r.result_summary
    ${query.from}
    ${picked ? `AND c.thread_id IN (${picked.map(() => "?").join(", ")})` : ""}
    ORDER BY ${query.order}
    LIMIT ? OFFSET ?
  `).all(...query.params, ...(picked ?? []), ...query.orderParams, size, picked ? 0 : start);
  if (picked) {
    const place = new Map(picked.map((id, index) => [id, index]));
    rows.sort((left, right) => place.get(left.thread_id) - place.get(right.thread_id));
  }
  return {
    presentation: "list",
    style: total === 0 ? "zero" : "value",
    total,
    offset: start,
    limit: size,
    fields: attributeFields(database, listSource(component, filter)),
    rows: withFields(rows.map(listRow), component, engine),
    ...(component.table_fields?.length ? { table_fields: tableFields(component, engine) } : {}),
  };
}

/** Adds the chosen fields of the conversations table to each row. */
function withFields(rows, component, engine) {
  if (!component.table_fields?.length) return rows;
  return rows.map((row) => {
    const record = engine().row(LIST_TABLE, row.record_id);
    return { ...row, cells: Object.fromEntries(component.table_fields.map((id) => [id, record ? engine().cell(LIST_TABLE, record, id) : null])) };
  });
}

/** A field that was deleted keeps its column, and its cells say what is missing. */
function tableFields(component, engine) {
  const { schema, removed } = engine();
  return component.table_fields.map((id) => {
    const field = schema.get(LIST_TABLE).byId.get(id);
    const lost = removed[`${LIST_TABLE}/${id}`];
    return {
      id,
      name: field?.name ?? (lost ? `${lost}（已删除）` : "字段已不存在"),
      ...(field && fieldType(schema, LIST_TABLE, id) === "number" ? { numeric: true } : {}),
      ...(field?.format ? { format: field.format } : {}),
    };
  });
}

/** Computed values are not in the database, so sorting by one reads it for every matching conversation. Rows without a value come last. */
function sortByField(ids, fieldId, direction, engine) {
  const sign = direction === "asc" ? 1 : -1;
  const keyed = ids.map((id) => {
    const record = engine().row(LIST_TABLE, id);
    const value = record ? engine().value(LIST_TABLE, record, fieldId) : null;
    return { id, value: value instanceof CellError || isBlank(value) ? null : value };
  });
  return keyed
    .sort((left, right) => (left.value == null || right.value == null
      ? (left.value == null) - (right.value == null)
      : sign * (order(left.value, right.value, engine().timezone) ?? 0)))
    .map((item) => item.id);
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

/**
 * Each conversation joins its latest work item (inside the board's recipe when one is set)
 * and that item's latest run. Indexed lookups keep this per row, so the page never loads
 * the whole table.
 */
function listQuery(component, filter, now, filters, database) {
  const range = resolveRange(filter, now);
  const params = [];
  const where = [];
  const itemRecipe = filter.recipe_id ? "AND recipe_id = ?" : "";
  if (filter.recipe_id) params.push(filter.recipe_id);
  const same = (sql, value) => {
    where.push(sql);
    params.push(value);
  };
  if (filter.channel) same("c.source = ?", filter.channel);
  if (component.source) same("c.source = ?", component.source);
  if (component.in_range) {
    where.push("c.last_activity_at >= ? AND c.last_activity_at < ?");
    params.push(range.from, range.to);
  }
  if (component.unreplied_only) where.push("c.is_unreplied = 1");
  if (filter.recipe_id) where.push("i.id IS NOT NULL");
  const anyOf = (column, values) => {
    where.push(`COALESCE(${column}, 'none') IN (${values.map(() => "?").join(", ")})`);
    params.push(...values);
  };
  if (component.item_statuses) anyOf("i.status", component.item_statuses);
  if (component.run_statuses) anyOf("r.status", component.run_statuses);
  if (filters.title) same("instr(lower(COALESCE(NULLIF(c.display_name, ''), c.thread_id)), lower(?)) > 0", filters.title);
  if (filters.source) same("COALESCE(c.source, '') = ?", filters.source);
  if (filters.item_status) same("COALESCE(i.status, 'none') = ?", filters.item_status);
  if (filters.run_status) same("COALESCE(r.status, 'none') = ?", filters.run_status);
  if (filters.activity_on) {
    const [year, month, day] = filters.activity_on.split("-").map(Number);
    const next = addDays(year, month, day, 1);
    where.push("c.last_activity_at >= ? AND c.last_activity_at < ?");
      params.push(
      utcFromZoned(year, month, day, range.timezone),
      utcFromZoned(next.year, next.month, next.day, range.timezone),
    );
  }
  const source = listSource(component, filter);
  if (source) {
    applyAttributeFilters(where, params, expandEnumChoices(database, source, component.attribute_filters), range.timezone, now);
  }
  return {
    from: `
      FROM conversations c
      LEFT JOIN work_items i ON i.id = (
        SELECT id FROM work_items
        WHERE thread_id = c.thread_id ${itemRecipe}
        ORDER BY updated_at DESC, rowid
        LIMIT 1
      )
      LEFT JOIN work_runs r ON r.id = (
        SELECT id FROM work_runs
        WHERE work_item_id = i.id
        ORDER BY created_at DESC, rowid
        LIMIT 1
      )
      WHERE ${where.join(" AND ") || "1 = 1"}
    `,
    params,
    ...listOrder(database, source, component),
  };
}

export function sortDirection(component) {
  if (component.sort_dir === "asc" || component.sort_dir === "desc") return component.sort_dir;
  const sort = component.sort || "last_activity";
  return LIST_SORTS_DESC.includes(sort) || sort.startsWith("field:") ? "desc" : "asc";
}

/** Rows without a value sort last in either direction; ties fall back to newest activity. */
function listOrder(database, source, component) {
  const sort = component.sort || "last_activity";
  const dir = sortDirection(component) === "asc" ? "ASC" : "DESC";
  const byActivity = "c.last_activity_at DESC, c.thread_id";
  const last = (expression) => `(${expression}) IS NULL, ${expression} ${dir}, ${byActivity}`;
  const rank = (column, known) => `CASE COALESCE(${column}, 'none') ${known.map((status, index) => `WHEN ${sqlText(status)} THEN ${index}`).join(" ")} ELSE ${known.length} END`;
  const done = (order, orderParams = []) => ({ order, orderParams });
  if (sort === "last_activity") return done(dir === "DESC" ? byActivity : `c.last_activity_at IS NULL, c.last_activity_at ASC, c.thread_id`);
  if (sort === "last_run") return done(last("r.created_at"));
  if (sort === "title") return done(last("lower(COALESCE(NULLIF(c.display_name, ''), c.thread_id))"));
  if (sort === "source") return done(last("c.source"));
  if (sort === "item_status") return done(`${rank("i.status", LIST_ITEM_STATUSES)} ${dir}, ${byActivity}`);
  const key = sort.startsWith("attr:") ? sort.slice(5) : "";
  if (!source || !ATTRIBUTE_KEY.test(key)) return done(byActivity);
  const value = `json_extract(c.attributes_json, '$.${key}')`;
  const field = declaredFields(database, source).find((item) => item?.key === key) ?? {};
  if (field.type === "number") {
    return done(last(`CASE WHEN ${numericShape(value)} THEN CAST(${value} AS REAL) END`));
  }
  if (field.type === "date") {
    return done(last(`CASE WHEN ${value} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' THEN ${value} END`));
  }
  if (field.type === "datetime") {
    return done(last(`CASE WHEN ${value} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*Z' THEN substr(${value}, 1, 19) END`));
  }
  if (field.type === "enum" && Array.isArray(field.options) && field.options.length) {
    const cases = field.options.flatMap((option, index) => {
      if (!option || typeof option.value !== "string") return [];
      const names = [option.value, typeof option.label === "string" && option.label ? option.label : null].filter(Boolean);
      return names.map((name) => `WHEN ${sqlText(name)} THEN ${index}`);
    });
    const position = `CASE ${value} ${cases.join(" ")} ELSE ${field.options.length} END`;
    return done(`(${value}) IS NULL, ${position} ${dir}, ${value} ${dir}, ${byActivity}`);
  }
  return done(last(`lower(${value})`));
}

function sqlText(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function numericShape(value) {
  return `((${value} GLOB '[0-9]*' OR ${value} GLOB '-[0-9]*') AND ${value} NOT GLOB '*[^0-9.-]*' AND ${value} NOT GLOB '*.*.*' AND ${value} NOT GLOB '?*-*')`;
}

function declaredFields(database, source) {
  if (!database || !source) return [];
  const row = database.prepare(`SELECT fields_json FROM source_names WHERE source = ?`).get(source);
  try {
    const parsed = JSON.parse(row?.fields_json ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function listRow(row) {
  return {
    key: row.thread_id,
    target: "thread",
    record_id: row.thread_id,
    label: row.display_name || row.thread_id,
    source: row.source ?? "",
    last_activity_at: row.last_activity_at ?? null,
    unreplied: row.is_unreplied === 1,
    item_status: row.item_status ?? null,
    run_id: row.run_id ?? null,
    run_status: row.run_status ?? null,
    run_at: row.run_at ?? null,
    attributes: attributesOf(row.attributes_json),
    result_summary: row.result_summary ?? null,
  };
}

function queryComponent(database, component, filter, now, listView, engine) {
  const view = listView && typeof listView === "object" ? listView : {};
  if (component.view_error) return { presentation: component.presentation, style: "empty", error: component.view_error };
  if (component.presentation === "list") {
    try {
      return queryRecordList(engine(), component, filter, resolveRange(filter, now), view.offset, columnFilters(view.filters), database);
    } catch (error) {
      // One field that asks for too much must not take the rest of the board down.
      if (error instanceof BoardError) return { presentation: "list", style: "empty", error: error.message };
      throw error;
    }
  }
  if (component.table) {
    const tableEngine = engine();
    const range = resolveRange(filter, now);
    try {
      if (canQueryChartWithEngine(tableEngine, component)) {
        const migrated = queryChartWithEngine(tableEngine, component, filter, range);
        if (migrated) return migrated;
      }
      if (canQueryTableWithEngine(tableEngine, component)) {
        const migrated = queryTableWithEngine(tableEngine, component, filter, range, view.offset);
        if (migrated) return migrated;
      }
    } catch (error) {
      if (!(error instanceof BoardError)) throw error;
    }
    return queryTableComponent(tableEngine, component, filter, range, view.offset);
  }
  if (!component.list_records) {
    const measureEngine = engine();
    const range = resolveRange(filter, now);
    if (canQueryMeasureWithEngine(component)) {
      try {
        return queryMeasureWithEngine(measureEngine, component, filter, range);
      } catch (error) {
        if (!(error instanceof BoardError)) throw error;
      }
    }
    return queryMeasureComponent(measureEngine, component, filter, range, view.offset);
  }
  const selected = selectCohort(database, component, filter, now);
  const note = selected.notes.join(" ");
  if (component.presentation === "number") {
    const measured = measureValue(component.measure, selected.rows);
    return finish(component, measured.style, measured.value, note, measured.unit);
  }
  if (component.list_records) {
    const measured = measureValue(component.measure, selected.rows);
    const ordered = orderRecords(component.measure, measured.records).slice(0, 20);
    return {
      presentation: "table",
      style: measured.style,
      note: note || undefined,
      rows: ordered.map((row) => ({
        ...toDetail(row, component.dataset),
        value: recordValue(component.measure, row),
      })),
    };
  }
  const measures = chartMeasures(component);
  if (component.grain && component.split) {
    const groups = capGroups(groupRows(selected.rows, component.split), component.measure);
    const buckets = enumerateBuckets(selected.range, component.grain);
    return {
      presentation: "line",
      style: "value",
      note: note || undefined,
      series: groups.map((group) => ({
        key: group.key,
        label: group.label,
        points: buckets.map((bucket) => point(component.measure, group.records.filter((row) => inBucket(row, bucket)), bucket)),
      })),
    };
  }
  if (component.grain) {
    const buckets = enumerateBuckets(selected.range, component.grain);
    if (measures.length > 1) {
      return comparedChart(component, note, buckets, (bucket) => selected.rows.filter((row) => inBucket(row, bucket)), measures);
    }
    const drawn = buckets.map((bucket) => {
      const measured = measureValue(component.measure, selected.rows.filter((row) => inBucket(row, bucket)));
      return { key: bucket.key, label: bucket.label, value: measured.value, style: measured.style, ...(measured.unit ? { unit: measured.unit } : {}) };
    });
    if (component.presentation === "line") {
      return {
        presentation: "line",
        style: "value",
        note: note || undefined,
        series: [{ key: "all", label: component.title, points: drawn }],
      };
    }
    return { presentation: "bar", style: "value", note: note || undefined, buckets: drawn };
  }
  const groups = capGroups(groupRows(selected.rows, component.split), component.measure, groupLimit(component), measures);
  if (measures.length > 1 && component.presentation !== "table") {
    return comparedChart(component, note, groups, (group) => group.records, measures);
  }
  const buckets = groups.map((group) => {
    const measured = measureValue(component.measure, group.records);
    return { key: group.key, label: group.label, value: measured.value, style: measured.style, ...(measured.unit ? { unit: measured.unit } : {}) };
  });
  if (component.presentation === "table") {
    if (measures.length > 1) {
      return {
        presentation: "table",
        style: "value",
        note: note || undefined,
        rows: groups.map((group) => {
          const primary = measureValue(component.measure, group.records);
          return {
            key: group.key,
            label: group.label,
            value: primary.value,
            style: primary.style,
            ...(primary.unit ? { unit: primary.unit } : {}),
            series: measures.map((measure) => {
              const measured = measureValue(measure, group.records);
              return {
                key: measure,
                label: measure,
                value: measured.value,
                style: measured.style,
                ...(measured.unit ? { unit: measured.unit } : {}),
              };
            }),
          };
        }),
      };
    }
    return { presentation: "table", style: "value", note: note || undefined, rows: buckets };
  }
  return { presentation: component.presentation, style: "value", note: note || undefined, buckets };
}

function locate(database, component, filter, key, seriesKey, now) {
  if (component.presentation === "list") return [];
  const selected = selectCohort(database, component, filter, now);
  const measures = chartMeasures(component);
  const measure = measures.includes(seriesKey) ? seriesKey : component.measure;
  if (component.presentation === "number") return measureValue(component.measure, selected.rows).records;
  if (component.list_records) {
    const measured = measureValue(component.measure, selected.rows);
    return orderRecords(component.measure, measured.records).filter((row) => recordId(row, component.dataset) === key);
  }
  if (component.grain && component.split) {
    const group = capGroups(groupRows(selected.rows, component.split), component.measure).find((item) => item.key === seriesKey);
    const bucket = enumerateBuckets(selected.range, component.grain).find((item) => item.key === key);
    if (!group || !bucket) return [];
    return measureValue(component.measure, group.records.filter((row) => inBucket(row, bucket))).records;
  }
  if (component.grain) {
    const bucket = enumerateBuckets(selected.range, component.grain).find((item) => item.key === key);
    if (!bucket) return [];
    return measureValue(measure, selected.rows.filter((row) => inBucket(row, bucket))).records;
  }
  const group = capGroups(groupRows(selected.rows, component.split), component.measure, groupLimit(component), measures).find((item) => item.key === key);
  return group ? measureValue(measure, group.records).records : [];
}

function recordValue(measure, row) {
  if (measure.startsWith("first_response")) return row.first_response_ms;
  return TOKEN_FIELDS.includes(measure) ? row[measure] : 1;
}

/** Measures this component may show next to its main one. */
function comparableMeasures(component) {
  return component.presentation === "table" ? tableMeasures(component.dataset, component.measure) : scaleOf(component.measure);
}

function scaleOf(measure) {
  return SCALES.find((group) => group.includes(measure)) ?? [measure];
}

function chartMeasures(component) {
  const comparable = component.presentation === "bar" || component.presentation === "line"
    || (component.presentation === "table" && !component.list_records);
  if (!comparable) return [component.measure];
  const allowed = comparableMeasures(component);
  const measures = [component.measure];
  for (const measure of component.measures ?? []) {
    if (allowed.includes(measure) && !measures.includes(measure)) measures.push(measure);
  }
  return measures;
}

function comparedChart(component, note, slots, rowsOf, measures) {
  const measuredAt = (measure, slot) => measureValue(measure, rowsOf(slot));
  if (component.presentation === "line") {
    return {
      presentation: "line",
      style: "value",
      note: note || undefined,
      series: measures.map((measure) => ({
        key: measure,
        label: measure,
        points: slots.map((slot) => point(measure, rowsOf(slot), slot)),
      })),
    };
  }
  return {
    presentation: "bar",
    style: "value",
    note: note || undefined,
    buckets: slots.map((slot) => ({
      key: slot.key,
      label: slot.label,
      series: measures.map((measure) => {
        const measured = measuredAt(measure, slot);
        return {
          key: measure,
          label: measure,
          value: measured.value,
          style: measured.style,
          ...(measured.unit ? { unit: measured.unit } : {}),
        };
      }),
    })),
  };
}

function comparedMeasures(component) {
  const extra = chartMeasures(component).filter((measure) => measure !== component.measure);
  return extra.length ? { measures: extra } : {};
}

function groupLimit(component) {
  return component.presentation === "table" ? 20 : 8;
}

function selectCohort(database, component, filter, now) {
  const range = resolveRange(filter, now);
  const notes = [];
  if (chartMeasures(component).includes("failed_count")) notes.push(FAILED_NOTE);
  if (component.measure === "unreplied_count") notes.push("不按时间筛选");
  if (filter.recipe_id && component.dataset !== "work_runs") notes.push("链路筛选不作用在这个组件上");
  const rows = loadRows(database, component.dataset, {
    ...(component.measure === "unreplied_count" ? { unreplied: true } : { from: range.from, to: range.to }),
    channel: filter.channel,
    recipe_id: component.dataset === "work_runs" ? filter.recipe_id : undefined,
  }).filter((row) => {
    if (component.measure !== "unreplied_count") {
      if (!(row.time >= range.from && row.time < range.to)) return false;
    }
    if (filter.channel && row.channel !== filter.channel) return false;
    if (component.dataset === "work_runs" && filter.recipe_id && row.recipe_id !== filter.recipe_id) return false;
    if (component.measure === "inbound_count" && row.direction !== "inbound") return false;
    if (component.measure === "unreplied_count" && row.is_unreplied !== 1) return false;
    return true;
  });
  return { rows, range, notes };
}

/** Narrows in SQL; selectCohort still applies the same tests to what comes back. */
function loadRows(database, dataset, scope = {}) {
  const where = [];
  const params = [];
  const narrow = (time, channel) => {
    if (scope.from != null) {
      where.push(`${time} >= ? AND ${time} < ?`);
      params.push(scope.from, scope.to);
    }
    if (scope.channel) {
      where.push(`${channel} = ?`);
      params.push(scope.channel);
    }
  };
  const clause = () => (where.length ? `AND ${where.join(" AND ")}` : "");
  if (dataset === "work_runs") {
    narrow("r.created_at", "c.source");
    if (scope.recipe_id) {
      where.push("r.recipe_id = ?");
      params.push(scope.recipe_id);
    }
    return database.prepare(`
      SELECT r.id, r.recipe_id, r.executor_type, r.trigger_kind, r.status, r.created_at,
             r.uncached_input_tokens, r.cache_read_tokens, r.cache_write_tokens, r.output_tokens,
             c.source AS channel
      FROM work_runs r
      LEFT JOIN work_items i ON i.id = r.work_item_id
      LEFT JOIN conversations c ON c.thread_id = i.thread_id
      WHERE 1 = 1 ${clause()}
    `).all(...params).map((row) => ({ ...row, time: row.created_at, channel: row.channel ?? "" }));
  }
  if (dataset === "conversations") {
    narrow("first_inbound_at", "source");
    if (scope.unreplied) where.push("is_unreplied = 1");
    return database.prepare(`
      SELECT thread_id, display_name, source, first_inbound_at, first_response_ms, is_unreplied
      FROM conversations
      WHERE 1 = 1 ${clause()}
    `).all(...params).map((row) => ({
      ...row,
      time: row.first_inbound_at,
      channel: row.source ?? "",
    }));
  }
  narrow("m.occurred_at", "c.source");
  return database.prepare(`
    SELECT m.record_id, m.thread_id, m.occurred_at, m.direction, c.source AS channel
    FROM messages m
    LEFT JOIN conversations c ON c.thread_id = m.thread_id
    WHERE m.record_class = 'utterance' ${clause()}
  `).all(...params).map((row) => ({ ...row, time: row.occurred_at, channel: row.channel ?? "" }));
}

function measureValue(measure, rows) {
  if (measure === "run_count" || measure === "inbound_count" || measure === "unreplied_count") {
    return counted(rows);
  }
  if (
    measure === "uncached_input_tokens"
    || measure === "cache_read_tokens"
    || measure === "cache_write_tokens"
    || measure === "output_tokens"
  ) return sumTokens(rows, measure);
  if (measure === "completed_count") return counted(rows.filter((row) => row.status === "completed"));
  if (measure === "failed_count") return counted(rows.filter((row) => row.status === "failed"));
  if (measure === "unanswered_count") {
    return counted(rows.filter((row) => row.first_response_ms == null));
  }
  if (measure === "failure_rate") {
    const terminal = rows.filter((row) => TERMINAL.has(row.status));
    if (terminal.length === 0) return { value: null, style: "empty", records: [] };
    const failed = terminal.filter((row) => row.status === "failed").length;
    return { value: failed / terminal.length, style: "value", records: terminal };
  }
  const sample = rows.filter((row) => row.first_response_ms != null);
  const value = nearestRank(sample.map((row) => row.first_response_ms), measure.endsWith("p90") ? 90 : 50);
  return { value, style: value == null ? "empty" : "value", records: sample };
}

function counted(rows) {
  return { value: rows.length, style: rows.length === 0 ? "zero" : "value", records: rows };
}

function attributesOf(raw) {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function sumTokens(rows, field) {
  const present = rows.filter((row) => Number.isInteger(row[field]) && row[field] >= 0);
  if (!present.length) return { value: null, style: "empty", records: [] };
  return { value: present.reduce((sum, row) => sum + row[field], 0), style: "value", records: present };
}

function groupRows(rows, dimension) {
  const groups = new Map();
  for (const row of rows) {
    const key = dimensionKey(row, dimension);
    const current = groups.get(key) ?? [];
    current.push(row);
    groups.set(key, current);
  }
  return [...groups.entries()].map(([key, records]) => ({ key, label: key === "other" ? "其他" : key, records }));
}

function dimensionKey(row, dimension) {
  const raw = row[dimension];
  const value = raw == null || raw === "" ? "" : String(raw);
  const known = ENUMS[dimension];
  if (known && !known.includes(value)) return "other";
  return value || "(空)";
}

/** A group stays when any compared measure has a value; groups without the main one sort last. Counts and token sums fold the rest into "other". Rates and medians keep the first groups only. */
function capGroups(groups, measure, limit = 8, measures = [measure]) {
  const additive = ADDITIVE.has(measure);
  const tokens = TOKEN_FIELDS.includes(measure);
  if (!additive && !tokens) {
    return groups
      .map((group) => ({ ...group, score: measureValue(measure, group.records).value }))
      .sort(byScore)
      .filter((group) => group.score != null || measures.some((item) => measureValue(item, group.records).value != null))
      .slice(0, limit);
  }
  const usable = tokens
    ? groups.filter((group) => measureValue(measure, group.records).value != null || measures.some((item) => measureValue(item, group.records).value != null))
    : groups;
  const named = usable.filter((group) => group.key !== "other");
  const folded = usable.filter((group) => group.key === "other").flatMap((group) => group.records);
  const scored = named
    .map((group) => ({ ...group, score: measureValue(measure, group.records).value ?? 0 }))
    .sort(byScore);
  const keep = scored.length + (folded.length > 0 ? 1 : 0) > limit ? limit - 1 : scored.length;
  const rest = scored.slice(keep).flatMap((group) => group.records).concat(folded);
  const kept = scored.slice(0, keep).map(({ score: _score, ...group }) => group);
  if (rest.length > 0) kept.push({ key: "other", label: "其他", records: rest });
  return kept;
}

function byScore(left, right) {
  return (right.score ?? -Infinity) - (left.score ?? -Infinity) || String(left.key).localeCompare(String(right.key));
}

function point(measure, rows, bucket) {
  const measured = measureValue(measure, rows);
  return {
    key: bucket.key,
    label: bucket.label,
    value: measured.value,
    style: measured.style,
    ...(measured.unit ? { unit: measured.unit } : {}),
  };
}

function finish(component, style, value, note, unit) {
  return {
    presentation: component.presentation,
    style,
    value,
    ...(note ? { note } : {}),
    ...(unit ? { unit } : {}),
  };
}

function orderRecords(measure, rows) {
  const copy = [...rows];
  if (measure === "unreplied_count") {
    return copy.sort((left, right) => String(left.first_inbound_at).localeCompare(String(right.first_inbound_at)));
  }
  if (measure.startsWith("first_response")) {
    return copy.sort((left, right) => left.first_response_ms - right.first_response_ms);
  }
  return copy.sort((left, right) => String(right.time).localeCompare(String(left.time)));
}

function toDetail(row, dataset) {
  if (dataset === "work_runs") {
    return { key: row.id, target: "run", record_id: row.id, label: row.status ?? row.id, at: row.created_at, value: null };
  }
  if (dataset === "conversations") {
    return {
      key: row.thread_id,
      target: "thread",
      record_id: row.thread_id,
      label: row.display_name || row.thread_id,
      at: row.first_inbound_at,
      value: row.first_response_ms ?? null,
    };
  }
  return {
    key: row.record_id,
    target: "message",
    record_id: row.record_id,
    thread_id: row.thread_id,
    label: row.thread_id,
    at: row.occurred_at,
    value: null,
  };
}

function recordId(row, dataset) {
  if (dataset === "work_runs") return row.id;
  if (dataset === "conversations") return row.thread_id;
  return row.record_id;
}

function inBucket(row, bucket) {
  return row.time >= bucket.start && row.time < bucket.end;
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
  if (component.split && !DIMENSIONS[component.dataset]?.includes(component.split)) throw new BoardError("拆分维度不存在");
  if (component.list_records && component.presentation !== "table") throw new BoardError("只有表可以列出记录");
  if (component.list_records && component.split) throw new BoardError("列出记录时不能再拆分");
  if (component.presentation === "number" && (component.split || component.grain || component.list_records)) {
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

function expandEnumChoices(database, source, filters) {
  if (!database || !filters) return filters;
  const fields = declaredFields(database, source);
  const expanded = {};
  for (const [key, filter] of Object.entries(filters)) {
    const declared = fields.find((field) => field?.key === key && field.type === "enum" && Array.isArray(field.options));
    if (!filter.any_of || !declared) {
      expanded[key] = filter;
      continue;
    }
    const values = new Set(filter.any_of);
    for (const option of declared.options) {
      if (!option || typeof option.value !== "string" || typeof option.label !== "string" || !option.label) continue;
      if (values.has(option.value)) values.add(option.label);
      if (values.has(option.label)) values.add(option.value);
    }
    expanded[key] = { any_of: [...values] };
  }
  return expanded;
}

function applyAttributeFilters(where, params, filters, timezone = "UTC", now = new Date()) {
  for (const [key, filter] of Object.entries(filters || {})) {
    if (!ATTRIBUTE_KEY.test(key)) continue;
    const value = `json_extract(c.attributes_json, '$.${key}')`;
    if (typeof filter.empty === "boolean") {
      where.push(filter.empty ? `(${value} IS NULL OR trim(${value}) = '')` : `(${value} IS NOT NULL AND trim(${value}) <> '')`);
    } else if (filter.within) {
      const [start, end] = relativeDays(filter.within, timezone, now);
      where.push(`((${value} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND ${value} >= ? AND ${value} < ?)` +
        ` OR (${value} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*Z'` +
        ` AND substr(${value}, 1, 19) >= ? AND substr(${value}, 1, 19) < ?))`);
      params.push(
        isoDate(start),
        isoDate(end),
        utcFromZoned(start.year, start.month, start.day, timezone).slice(0, 19),
        utcFromZoned(end.year, end.month, end.day, timezone).slice(0, 19),
      );
    } else if (filter.any_of) {
      where.push(`${value} IN (${filter.any_of.map(() => "?").join(", ")})`);
      params.push(...filter.any_of);
    } else if (filter.contains) {
      where.push(`instr(lower(COALESCE(${value}, '')), lower(?)) > 0`);
      params.push(filter.contains);
    } else if (filter.from || filter.to) {
      const sample = filter.from || filter.to;
      const dated = DATE_VALUE.test(sample);
      where.push(dated
        ? `${value} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`
        : `${value} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*Z'`);
      const compared = dated ? value : `substr(${value}, 1, 19)`;
      if (filter.from) {
        where.push(`${compared} >= ?`);
        params.push(dated ? filter.from : filter.from.slice(0, 19));
      }
      if (filter.to) {
        where.push(`${compared} <= ?`);
        params.push(dated ? filter.to : filter.to.slice(0, 19));
      }
    } else if (filter.min != null || filter.max != null) {
      where.push(numericShape(value));
      if (filter.min != null) {
        where.push(`CAST(${value} AS REAL) >= ?`);
        params.push(Number(filter.min));
      }
      if (filter.max != null) {
        where.push(`CAST(${value} AS REAL) <= ?`);
        params.push(Number(filter.max));
      }
    }
  }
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

function overlaps(left, right) {
  return left.x < right.x + right.w && right.x < left.x + left.w && left.y < right.y + right.h && right.y < left.y + left.h;
}
