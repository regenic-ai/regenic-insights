import { LIST_ITEM_STATUSES, LIST_RUN_FIELDS, LIST_RUN_STATUSES, LIST_TABLE } from "./catalog.mjs";
import { componentQueryRequest } from "./component-query.mjs";
import { BOARD_FILTERS, fieldType, isUnnamed } from "./compute.mjs";
import { openRecords } from "./dataset-query.mjs";
import { CellError, isBlank, LinkValue, order, SelectValue, toText } from "./formula.mjs";
import { allow } from "./permissions.mjs";
import { selectionsFor } from "./selections.mjs";
import { BoardError, pageStart } from "./shared.mjs";
import { toDetail } from "./table-query.mjs";

const LIST_PAGE = 20;
const ATTRIBUTE_KEY = /^[a-z][a-z0-9_]{0,31}$/;
const DATE_VALUE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_VALUE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
/** Conversation preset: the columns the old orchestration list showed, now as table fields. */
export const CONVERSATION_LIST_COLUMNS = ["channel", "item_status", "latest_run_status", "latest_run_at", ...LIST_RUN_FIELDS, "last_activity_at", "latest_run_result"];
const BASE_TO_FIELD = { source: "channel", item_status: "item_status", run: "latest_run_status", last_activity: "last_activity_at", result: "latest_run_result" };
/** Drawn as badges next to the name, not as ordinary cells. */
const STATE_COLUMNS = ["channel", "item_status", "latest_run_status", "latest_run_at", "last_activity_at", "latest_run_result"];
const SORT_TO_FIELD = { last_activity: "last_activity_at", last_run: "latest_run_at", title: "display_name", source: "channel", item_status: "item_status" };

export function isRecordList(component) {
  return component?.presentation === "list";
}

/** Connector columns of a list, as field ids of the conversations table. */
export function connectorColumns(component, filter = {}) {
  const source = component.source || filter.channel || "";
  if (!source || !Array.isArray(component.columns)) return [];
  return component.columns.filter((key) => ATTRIBUTE_KEY.test(key)).map((key) => `attr:${source}:${key}`);
}

/** Connector columns stand right after the channel. */
export function insertConnectorColumns(columns, added) {
  const at = columns.indexOf("channel") + 1;
  return [...new Set([...columns.slice(0, at), ...added, ...columns.slice(at)])];
}

/** Old conversation lists become a conversations table preset. Already-current lists stay as they are. */
export function migrateRecordList(component, filter = {}) {
  if (component?.presentation !== "list" || component.table) return false;
  const base = Array.isArray(component.base_columns) ? component.base_columns : ["source", "item_status", "run", "last_activity", "result"];
  const fields = Array.isArray(component.table_fields) ? component.table_fields : [];
  const connector = connectorColumns(component, filter);
  const columns = [];
  for (const key of base) {
    if (key === "source") columns.push("channel");
    else if (key === "run") columns.push("latest_run_status", "latest_run_at");
    else if (BASE_TO_FIELD[key]) columns.push(BASE_TO_FIELD[key]);
  }
  for (const id of fields) if (!columns.includes(id)) columns.push(id);
  const tail = ["last_activity_at", "latest_run_result"].filter((id) => columns.includes(id));
  component.table = LIST_TABLE;
  component.columns = insertConnectorColumns([...columns.filter((id) => !tail.includes(id)), ...tail], connector);
  component.sort = SORT_TO_FIELD[component.sort] ?? component.sort;
  component.time_field = component.in_range ? "last_activity_at" : "";
  delete component.dataset;
  delete component.measure;
  delete component.base_columns;
  delete component.base_columns_rev;
  delete component.table_fields;
  delete component.in_range;
  return true;
}

export function normalizeRecordList(input) {
  if (input.series || input.group_by || input.count_all) throw new BoardError("记录列表不能按字段汇总或分组");
  if (!input.table || typeof input.table !== "string") throw new BoardError("请选择要列出的数据表");
  const columns = input.columns ?? [];
  if (!Array.isArray(columns) || columns.some((id) => typeof id !== "string" || !id || id.length > 200) || columns.length > 40) {
    throw new BoardError("列表的列不合法");
  }
  if (input.sort != null && (typeof input.sort !== "string" || !input.sort || input.sort.length > 200)) throw new BoardError("列表的排序不存在");
  if (input.sort_dir != null && input.sort_dir !== "asc" && input.sort_dir !== "desc") throw new BoardError("列表的排序方向只能是升序或降序");
  if (input.page_size != null && ![10, 20, 50, 100].includes(input.page_size)) throw new BoardError("列表的每页条数只能是 10、20、50 或 100");
  if (input.time_field != null && typeof input.time_field !== "string") throw new BoardError("时间字段不合法");
  if (input.source != null && typeof input.source !== "string") throw new BoardError("列表的渠道不合法");
  if (input.view_id != null && typeof input.view_id !== "string") throw new BoardError("视图不合法");
  const conditions = input.filter?.conditions ?? [];
  if (!Array.isArray(conditions) || conditions.length > 10) throw new BoardError("最多 10 个筛选条件");
  return {
    id: input.id,
    title: typeof input.title === "string" ? input.title.trim() : "",
    presentation: "list",
    table: input.table,
    ...(input.view_id ? { view_id: input.view_id } : {}),
    columns: [...new Set(columns)],
    ...(input.sort ? { sort: input.sort } : {}),
    ...(input.sort_dir ? { sort_dir: input.sort_dir } : {}),
    ...(input.page_size && input.page_size !== LIST_PAGE ? { page_size: input.page_size } : {}),
    ...(input.time_field != null ? { time_field: input.time_field } : {}),
    ...(input.source ? { source: input.source } : {}),
    ...(input.unreplied_only ? { unreplied_only: true } : {}),
    ...(input.item_statuses?.length ? { item_statuses: input.item_statuses } : {}),
    ...(input.run_statuses?.length ? { run_statuses: input.run_statuses } : {}),
    ...(input.attribute_filters ? { attribute_filters: input.attribute_filters } : {}),
    ...(conditions.length ? { filter: { conjunction: input.filter.conjunction === "or" ? "or" : "and", conditions } } : {}),
    ...(input.column_widths ? { column_widths: input.column_widths } : {}),
    ...(input.frozen_columns > 0 ? { frozen_columns: input.frozen_columns, ...(input.frozen_columns_rev ? { frozen_columns_rev: input.frozen_columns_rev } : {}) } : {}),
  };
}

function codeOf(value) {
  if (value instanceof SelectValue) return value.code;
  if (value instanceof LinkValue) return value.id;
  if (value instanceof Date) return value.toISOString();
  return value;
}

function attributesOf(raw) {
  if (!raw) return {};
  if (raw.attributes && typeof raw.attributes === "object") return raw.attributes;
  try {
    const value = JSON.parse(raw.attributes_json ?? "null");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/** Old statuses say "none" for a conversation nobody has worked on. In the fields that is simply blank. */
function statusFilter(fieldId, statuses) {
  const named = statuses.filter((status) => status !== "none");
  return { logic: "or", items: [...(named.length ? [{ field_id: fieldId, operator: "in", value: named }] : []), ...(statuses.includes("none") ? [{ field_id: fieldId, operator: "is_empty" }] : [])] };
}

/** One saved condition on a connector field. Undescribed fields hold text, so the condition says what to read it as. */
function attributeConditions(table, id, filter) {
  if (!table.byId.has(id)) return filter.empty === true ? [] : [{ field_id: table.primary.id, operator: "in", value: [] }];
  const condition = (operator, value, as) => ({ field_id: id, operator, ...(value === undefined ? {} : { value }), ...(as ? { as } : {}) });
  if (typeof filter.empty === "boolean") return [condition(filter.empty ? "is_empty" : "is_not_empty")];
  if (filter.within) return [condition("equals", { relative: filter.within }, "datetime")];
  if (filter.any_of) return [condition("in", filter.any_of)];
  if (filter.contains) return [condition("contains", String(filter.contains))];
  // Seconds are the finest thing a picker shows, so "until 10:00:05" includes that whole second.
  const until = (value) => (DATETIME_VALUE.test(value) ? `${value.slice(0, 19)}.999Z` : value);
  return [
    ...(filter.from ? [condition("gte", filter.from, "datetime")] : []),
    ...(filter.to ? [condition("lte", until(filter.to), "datetime")] : []),
    ...(filter.min != null ? [condition("gte", Number(filter.min), "number")] : []),
    ...(filter.max != null ? [condition("lte", Number(filter.max), "number")] : []),
  ];
}

/** What people type into the column headers. It lasts as long as the page does. */
function headerFilters(table, raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const text = (value) => (typeof value === "string" ? value.trim().slice(0, 100) : "");
  const list = table.id === LIST_TABLE;
  return [
    ...(text(raw.title) ? [{ field_id: list ? "display_name" : table.primary.id, operator: "contains", value: text(raw.title) }] : []),
    ...(text(raw.source) && table.byId.has("channel") ? [{ field_id: "channel", operator: "equals", value: text(raw.source) }] : []),
    ...(list && LIST_ITEM_STATUSES.includes(raw.item_status) ? [statusFilter("item_status", [raw.item_status])] : []),
    ...(list && LIST_RUN_STATUSES.includes(raw.run_status) ? [statusFilter("latest_run_status", [raw.run_status])] : []),
    ...(list && DATE_VALUE.test(text(raw.activity_on)) ? [{ field_id: "last_activity_at", operator: "equals", value: text(raw.activity_on) }] : []),
  ];
}

/** Everything a list narrows by, as one group of conditions. */
function listConditions(table, component, filter, raw) {
  const source = component.source || filter.channel || "";
  const own = componentQueryRequest(component)?.filters;
  return { logic: "and", items: [
    ...(filter.channel && table.scope.includes("source") ? [{ field_id: "channel", operator: "equals", value: filter.channel }] : []),
    // A conversation answers the recipe through its latest work item, which the field looks up inside that recipe.
    ...(filter.recipe_id && table.scope.includes("recipe_id") ? [{ field_id: "recipe_id", operator: "equals", value: filter.recipe_id }]
      : filter.recipe_id && table.id === LIST_TABLE && table.byId.has("latest_item_id") ? [{ field_id: "latest_item_id", operator: "is_not_empty" }] : []),
    ...(component.source ? [{ field_id: "channel", operator: "equals", value: component.source }] : []),
    ...(component.unreplied_only ? [{ field_id: "is_unreplied", operator: "equals", value: true }] : []),
    ...(component.item_statuses?.length ? [statusFilter("item_status", component.item_statuses)] : []),
    ...(component.run_statuses?.length ? [statusFilter("latest_run_status", component.run_statuses)] : []),
    ...(table.id === LIST_TABLE && source ? Object.entries(component.attribute_filters ?? {}).filter(([key]) => ATTRIBUTE_KEY.test(key)).flatMap(([key, item]) => attributeConditions(table, `attr:${source}:${key}`, item)) : []),
    ...(own ? [own] : []),
    ...headerFilters(table, raw),
  ] };
}

/** The order of a list: its own column, or the view's, or the newest first. Equal rows fall back to the newest one. */
function listSorts(table, component, filter) {
  if (!component.sort && component.sorts?.length) return component.sorts;
  const list = table.id === LIST_TABLE;
  const source = component.source || filter.channel || "";
  const wanted = component.sort ? (list ? SORT_TO_FIELD[component.sort] ?? component.sort : component.sort) : list ? "last_activity_at" : table.time || table.primary.id;
  let id = wanted.startsWith("field:") ? wanted.slice(6) : wanted === "title" ? table.primary.id : wanted;
  // Older lists name a connector field by its key alone.
  if (id.startsWith("attr:") && !table.byId.has(id)) id = `attr:${source}:${id.slice(5)}`;
  const newest = ["last_activity_at", "latest_run_at", "created_at", "occurred_at", "first_inbound_at"].includes(id) || wanted.startsWith("field:");
  const direction = component.sort_dir ?? (newest ? "desc" : "asc");
  const field = table.byId.get(id);
  const tie = list ? "last_activity_at" : table.time;
  return [
    ...(field ? [{ field_id: id, direction, ...(id === "item_status" ? { ranks: LIST_ITEM_STATUSES } : id.startsWith("attr:") && field.type === "select" ? { ranks: field.options } : {}), ...(id === table.primary.id ? { folded: true } : {}) }] : []),
    ...(tie && tie !== id ? [{ field_id: tie, direction: "desc" }] : []),
  ];
}

/**
 * Sorts by several fields in turn. Rows without a value come last in either direction, and equal rows keep a fixed order.
 * `ranks` sorts choices by their place in a list instead of by name; "none" in it is the place of a blank.
 */
export function sortRecords(engine, tableId, rows, sorts) {
  const read = (row, { field_id: id, ranks, folded }) => {
    const value = engine.value(tableId, row, id);
    const blank = value instanceof CellError || isBlank(value);
    if (ranks) {
      const at = ranks.indexOf(blank ? "none" : codeOf(value));
      return at >= 0 ? at : blank ? null : ranks.length;
    }
    return blank ? null : folded ? toText(value, engine.timezone).toLowerCase() : value;
  };
  const keyed = rows.map((row) => ({ row, values: sorts.map((sort) => read(row, sort)) }));
  keyed.sort((left, right) => {
    for (const [at, { direction }] of sorts.entries()) {
      const [a, b] = [left.values[at], right.values[at]];
      if (a == null && b == null) continue;
      if (a == null || b == null) return a == null ? 1 : -1;
      const delta = order(a, b, engine.timezone) ?? 0;
      if (delta) return direction === "asc" ? delta : -delta;
    }
    return String(left.row.id).localeCompare(String(right.row.id));
  });
  return keyed.map((item) => item.row);
}

/** Opens a list the way it is drawn: same records, same order. The page and the export both read from here. */
export function openList(component, context, raw = {}) {
  const { filter, range, access } = context;
  const view = component.table ? component : migratedView(component, filter);
  let engine = context.engineAt(range);
  let table = engine.table(view.table);
  const timeField = view.time_field ?? (table.id === LIST_TABLE ? "" : table.time ?? "");
  const picked = selectionsFor(engine, filter, { id: component.id, dataset_id: table.id, time_field: timeField }, range);
  if (picked.range !== range) {
    engine = context.engineAt(picked.range);
    table = engine.table(view.table);
  }
  const { rows } = openRecords(engine, {
    dataset_id: table.id,
    filters: listConditions(table, view, filter, raw),
    ...(timeField ? { time: { field: timeField, from: picked.range.from, to: picked.range.to } } : {}),
    permission_context: access.kind,
  }, { sorts: listSorts(table, view, filter), tests: picked.tests, access });
  const columns = view.columns?.length ? view.columns : table.id === LIST_TABLE ? CONVERSATION_LIST_COLUMNS : [table.primary.id, table.time].filter(Boolean);
  const answered = (name) => name === "recipe_id" && table.id === LIST_TABLE && table.byId.has("latest_item_id");
  const notes = [
    ...BOARD_FILTERS.filter(([name, column]) => filter[name] && !table.scope.includes(column) && !answered(name)).map(([, , label]) => `${label}筛选不作用在这个组件上`),
    ...picked.ignored.map((name) => `「${name}」的筛选不作用在这个组件上`),
  ];
  return { engine, table, view, rows, columns, note: notes.join(" ") };
}

const conversationText = (engine, row, id) => {
  const value = engine.table(LIST_TABLE).byId.has(id) ? engine.value(LIST_TABLE, row, id) : null;
  return value instanceof CellError || isBlank(value) ? null : codeOf(value);
};

function conversationRow(engine, row) {
  const read = (id) => conversationText(engine, row, id);
  return {
    key: row.id,
    target: "thread",
    record_id: row.id,
    label: read("display_name") || row.id,
    source: row.raw.source ?? "",
    last_activity_at: read("last_activity_at"),
    unreplied: row.raw.is_unreplied === 1,
    item_status: read("item_status"),
    run_id: read("latest_run_id"),
    run_status: read("latest_run_status"),
    run_at: read("latest_run_at"),
    attributes: attributesOf(row.raw),
    result_summary: read("latest_run_result"),
  };
}

function genericRow(engine, table, row) {
  const { target, record_id, thread_id, label } = toDetail(engine, table, row, { rollup: "COUNT" });
  const named = engine.text(engine.value(table.id, row, table.primary.id));
  return { key: row.id, target, record_id, ...(thread_id ? { thread_id } : {}), label: named || label };
}

/** Pages the records of one table. Conversation lists carry the orchestration state next to their cells, for the badges. */
export function queryRecordList(component, context, { offset = 0, filters } = {}) {
  allow(context.access, "view");
  try {
    const { engine, table, view, rows, columns, note } = openList(component, context, filters);
    const list = table.id === LIST_TABLE;
    const size = view.page_size || LIST_PAGE;
    const start = pageStart(offset, rows.length, size);
    const shown = columns.filter((id) => table.byId.has(id));
    const headOf = (id) => {
      const field = table.byId.get(id);
      const lost = engine.removed?.[`${table.id}/${id}`];
      if (!field) return { id, name: lost ? `${lost}（已删除）` : "字段已不存在" };
      return { id, name: field.name, ...(fieldType(engine.schema, table.id, id) === "number" ? { numeric: true } : {}), ...(field.format ? { format: field.format } : {}) };
    };
    return {
      presentation: "list",
      style: rows.length === 0 ? "zero" : "value",
      total: rows.length,
      offset: start,
      limit: size,
      ...(note ? { note } : {}),
      table: table.id,
      columns: shown.map(headOf),
      rows: rows.slice(start, start + size).map((row) => ({
        ...(list ? conversationRow(engine, row) : genericRow(engine, table, row)),
        cells: Object.fromEntries(shown.map((id) => [id, listCell(engine, table, row, id)])),
      })),
      ...(list ? {
        fields: attributeFields(context.database, view.source || context.filter.channel || ""),
        table_fields: columns.filter((id) => !id.startsWith("attr:") && !STATE_COLUMNS.includes(id)).map(headOf),
      } : {}),
    };
  } catch (error) {
    // One field that asks for too much must not take the rest of the board down.
    if (error instanceof BoardError && error.status !== 403) return { presentation: "list", style: "empty", error: error.message };
    throw error;
  }
}

function listCell(engine, table, row, id) {
  const cell = engine.cell(table.id, row, id);
  return isUnnamed(engine, table, row, id, cell) ? { ...cell, unnamed: true } : cell;
}

function migratedView(component, filter) {
  const next = structuredClone(component);
  migrateRecordList(next, filter);
  return next;
}

function attributeFields(database, source) {
  if (!database || !source) return [];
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
