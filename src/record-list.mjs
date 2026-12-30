import { LIST_ITEM_STATUSES, LIST_RUN_FIELDS, LIST_RUN_STATUSES, LIST_TABLE } from "./catalog.mjs";
import { BOARD_FILTERS, fieldType, isUnnamed, matches } from "./compute.mjs";
import { CellError, isBlank, LinkValue, order, SelectValue, toText } from "./formula.mjs";
import { testFilters } from "./filters.mjs";
import { addDays, BoardError, isoDate, pageStart, relativeDays, utcFromZoned } from "./shared.mjs";

const LIST_PAGE = 20;
const ATTRIBUTE_KEY = /^[a-z][a-z0-9_]{0,31}$/;
const DATE_VALUE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_VALUE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const NUMBER_VALUE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;
const OPERATORS = {
  is: "==", isNot: "!=", contains: "contains", doesNotContain: "not_contains",
  isEmpty: "empty", isNotEmpty: "non_empty", isGreater: ">", isGreaterEqual: ">=", isLess: "<", isLessEqual: "<=",
};

/** Conversation preset: the columns the old orchestration list showed, now as table fields. */
export const CONVERSATION_LIST_COLUMNS = ["channel", "item_status", "latest_run_status", "latest_run_at", ...LIST_RUN_FIELDS, "last_activity_at", "latest_run_result"];
const BASE_TO_FIELD = { source: "channel", item_status: "item_status", run: "latest_run_status", last_activity: "last_activity_at", result: "latest_run_result" };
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

function textOf(engine, value) {
  if (value instanceof CellError) return "";
  return toText(value, engine.timezone);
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

function attributeMatches(raw, filter, timezone, now) {
  const text = raw == null ? "" : String(raw);
  const blank = text.trim() === "";
  if (typeof filter.empty === "boolean") return filter.empty ? blank : !blank;
  if (filter.within) {
    const [start, end] = relativeDays(filter.within, timezone, now);
    if (DATE_VALUE.test(text)) return text >= isoDate(start) && text < isoDate(end);
    if (DATETIME_VALUE.test(text)) {
      const from = utcFromZoned(start.year, start.month, start.day, timezone).slice(0, 19);
      const to = utcFromZoned(end.year, end.month, end.day, timezone).slice(0, 19);
      return text.slice(0, 19) >= from && text.slice(0, 19) < to;
    }
    return false;
  }
  if (filter.any_of) return filter.any_of.includes(text);
  if (filter.contains) return text.toLowerCase().includes(String(filter.contains).toLowerCase());
  if (filter.from || filter.to) {
    const sample = filter.from || filter.to;
    const dated = DATE_VALUE.test(sample);
    if (dated ? !DATE_VALUE.test(text) : !DATETIME_VALUE.test(text)) return false;
    const compared = dated ? text : text.slice(0, 19);
    if (filter.from && compared < (dated ? filter.from : filter.from.slice(0, 19))) return false;
    if (filter.to && compared > (dated ? filter.to : filter.to.slice(0, 19))) return false;
    return true;
  }
  if (filter.min != null || filter.max != null) {
    if (!NUMBER_VALUE.test(text)) return false;
    const number = Number(text);
    if (filter.min != null && number < Number(filter.min)) return false;
    if (filter.max != null && number > Number(filter.max)) return false;
  }
  return true;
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

function conversationPreset(component) {
  return component.table === LIST_TABLE && (component.item_statuses || component.run_statuses || component.unreplied_only || component.source || component.attribute_filters || component.time_field === "" || component.time_field === "last_activity_at" || !component.time_field);
}

function selectRows(engine, component, filter, range, database) {
  const table = engine.table(component.table);
  const timeField = component.time_field ?? (conversationPreset(component) ? "" : table.time ?? "");
  if (timeField) engine.field(table.id, timeField);
  let rows = engine.rows(table.id, timeField && timeField === table.time ? range : undefined);
  if (timeField && timeField !== table.time) {
    const from = Date.parse(range.from);
    const to = Date.parse(range.to);
    rows = rows.filter((row) => {
      const value = engine.value(table.id, row, timeField);
      return value instanceof Date && value.getTime() >= from && value.getTime() < to;
    });
  }
  for (const [name, column] of BOARD_FILTERS) {
    if (!filter[name]) continue;
    if (table.scope.includes(column)) rows = rows.filter((row) => row.raw[column] === filter[name]);
  }
  if (table.id === LIST_TABLE) {
    for (const row of rows) row.state = orchestration(database, row, filter.recipe_id);
    if (filter.recipe_id) rows = rows.filter((row) => row.state.latest_item_id);
  }
  if (component.source) rows = rows.filter((row) => row.raw.source === component.source);
  if (component.unreplied_only) rows = rows.filter((row) => row.raw.is_unreplied === 1);
  if (component.item_statuses?.length) {
    rows = rows.filter((row) => component.item_statuses.includes(row.state?.item_status || "none"));
  }
  if (component.run_statuses?.length) {
    rows = rows.filter((row) => component.run_statuses.includes(row.state?.latest_run_status || "none"));
  }
  const source = component.source || filter.channel || "";
  if (table.id === LIST_TABLE && source && component.attribute_filters) {
    const filters = expandEnumChoices(database, source, component.attribute_filters);
    rows = rows.filter((row) => Object.entries(filters).every(([key, item]) => ATTRIBUTE_KEY.test(key) && attributeMatches(attributesOf(row.raw)[key], item, range.timezone, engine.now ?? new Date())));
  }
  for (const condition of component.filter?.conditions ?? []) {
    engine.field(table.id, condition.field_id);
  }
  if (component.filter?.conditions?.length) {
    const any = component.filter.conjunction === "or";
    const test = (row) => (condition) => matches(engine.value(table.id, row, condition.field_id), OPERATORS[condition.operator] ?? condition.operator, condition.value, engine.timezone);
    rows = rows.filter((row) => (any ? component.filter.conditions.some(test(row)) : component.filter.conditions.every(test(row))));
  }
  if (component.filters) rows = rows.filter(testFilters(engine, table.id, component.filters));
  // A conversation list answers the recipe through its latest item; other tables say when a board filter does not reach them.
  const notes = BOARD_FILTERS.filter(([name, column]) => filter[name] && !table.scope.includes(column) && !(table.id === LIST_TABLE && name === "recipe_id"))
    .map(([, , label]) => `${label}筛选不作用在这个组件上`);
  return { table, rows, notes };
}

function sortValue(engine, tableId, row, sort, database, source) {
  if (!sort || sort === "display_name" || sort === "title") return textOf(engine, engine.value(tableId, row, tableId === LIST_TABLE ? "display_name" : engine.table(tableId).primary.id)).toLowerCase();
  // A field id of the conversations table also starts with "attr:", followed by the channel.
  if (sort.startsWith("attr:") && !engine.table(tableId).byId.has(sort)) return attributeSortValue(database, source, sort.slice(5), attributesOf(row.raw)[sort.slice(5)]);
  if (sort.startsWith("field:")) sort = sort.slice(6);
  if (row.state && Object.hasOwn(row.state, sort)) return row.state[sort];
  const value = engine.value(tableId, row, sort);
  if (value instanceof CellError || isBlank(value)) return null;
  return value;
}

function attributeSortValue(database, source, key, raw) {
  if (raw == null || String(raw).trim() === "") return null;
  const text = String(raw);
  const field = declaredFields(database, source).find((item) => item?.key === key) ?? {};
  if (field.type === "number") return NUMBER_VALUE.test(text) ? Number(text) : null;
  if (field.type === "date") return DATE_VALUE.test(text) ? text : null;
  if (field.type === "datetime") return DATETIME_VALUE.test(text) ? text.slice(0, 19) : null;
  if (field.type === "enum" && Array.isArray(field.options)) {
    const at = field.options.findIndex((option) => option?.value === text || option?.label === text);
    return at < 0 ? field.options.length : at;
  }
  return text;
}

function compareRows(engine, tableId, sort, direction, left, right, database, source) {
  const sign = direction === "asc" ? 1 : -1;
  const a = sortValue(engine, tableId, left, sort, database, source);
  const b = sortValue(engine, tableId, right, sort, database, source);
  if (sort === "item_status") {
    const rank = (value) => {
      const code = value instanceof SelectValue ? value.code : value || "none";
      const at = LIST_ITEM_STATUSES.indexOf(code);
      return at < 0 ? LIST_ITEM_STATUSES.length : at;
    };
    const delta = rank(a) - rank(b);
    if (delta) return sign * delta;
  } else if (a == null || b == null) {
    if (a == null && b == null) {
      // fall through to the time tie-break
    } else return a == null ? 1 : -1;
  } else {
    const delta = order(a, b, engine.timezone);
    if (delta) return sign * delta;
  }
  const timeField = engine.table(tableId).time;
  const leftTime = timeField ? engine.value(tableId, left, tableId === LIST_TABLE ? "last_activity_at" : timeField) : null;
  const rightTime = timeField ? engine.value(tableId, right, tableId === LIST_TABLE ? "last_activity_at" : timeField) : null;
  return (order(rightTime, leftTime, engine.timezone) ?? 0) || String(left.id).localeCompare(String(right.id));
}

/** Sorts by several fields in turn. Rows without a value come last in either direction, and equal rows keep a fixed order. */
export function sortRecords(engine, tableId, rows, sorts) {
  const read = (row, id) => {
    const value = engine.value(tableId, row, id);
    return value instanceof CellError || isBlank(value) ? null : value;
  };
  return [...rows].sort((left, right) => {
    for (const { field_id: id, direction } of sorts) {
      const a = read(left, id);
      const b = read(right, id);
      if (a == null && b == null) continue;
      if (a == null || b == null) return a == null ? 1 : -1;
      const delta = order(a, b, engine.timezone) ?? 0;
      if (delta) return direction === "asc" ? delta : -delta;
    }
    return String(left.id).localeCompare(String(right.id));
  });
}

function defaultSort(component, table) {
  if (component.sort) return table.id === LIST_TABLE ? SORT_TO_FIELD[component.sort] ?? component.sort : component.sort;
  if (table.id === LIST_TABLE) return "last_activity_at";
  return table.time || table.primary.id;
}

function defaultDir(component, sort) {
  if (component.sort_dir === "asc" || component.sort_dir === "desc") return component.sort_dir;
  const field = sort?.startsWith("field:") ? sort.slice(6) : sort;
  return field === "last_activity_at" || field === "latest_run_at" || field === "created_at" || field === "occurred_at" || field === "first_inbound_at" || sort?.startsWith("field:") ? "desc" : "asc";
}

function applyViewFilters(engine, table, rows, filters, range) {
  if (!filters) return rows;
  const text = (value) => (typeof value === "string" ? value.trim().slice(0, 100) : "");
  const title = text(filters.title);
  const source = text(filters.source);
  const item = LIST_ITEM_STATUSES.includes(filters.item_status) ? filters.item_status : "";
  const run = LIST_RUN_STATUSES.includes(filters.run_status) ? filters.run_status : "";
  const activity = /^\d{4}-\d{2}-\d{2}$/.test(text(filters.activity_on)) ? text(filters.activity_on) : "";
  return rows.filter((row) => {
    if (title) {
      const label = textOf(engine, engine.value(table.id, row, table.id === LIST_TABLE ? "display_name" : table.primary.id)).toLowerCase();
      if (!label.includes(title.toLowerCase())) return false;
    }
    if (source && (row.raw.source ?? "") !== source) return false;
    if (item && (row.state?.item_status || "none") !== item) return false;
    if (run && (row.state?.latest_run_status || "none") !== run) return false;
    if (activity) {
      const value = engine.value(table.id, row, "last_activity_at");
      if (!(value instanceof Date)) return false;
      const [year, month, day] = activity.split("-").map(Number);
      const next = addDays(year, month, day, 1);
      const from = Date.parse(utcFromZoned(year, month, day, range.timezone));
      const to = Date.parse(utcFromZoned(next.year, next.month, next.day, range.timezone));
      if (value.getTime() < from || value.getTime() >= to) return false;
    }
    return true;
  });
}

function laterStamp(left, right) {
  return String(left ?? "") > String(right ?? "");
}

/** Latest work item, then that item's latest run. Recipe narrows the item; the board's dates do not. */
function orchestration(database, row, recipeId) {
  if (!database) return { latest_item_id: null, item_status: null, latest_run_id: null, latest_run_status: null, latest_run_at: null, latest_run_result: null };
  const item = database.prepare(`
    SELECT id, status FROM work_items
    WHERE thread_id = ? ${recipeId ? "AND recipe_id = ?" : ""}
    ORDER BY updated_at DESC, rowid LIMIT 1
  `).get(...(recipeId ? [row.id, recipeId] : [row.id]));
  const run = item ? database.prepare(`
    SELECT id, status, created_at, result_summary FROM work_runs
    WHERE work_item_id = ?
    ORDER BY created_at DESC, rowid LIMIT 1
  `).get(item.id) : null;
  return {
    latest_item_id: item?.id ?? null,
    item_status: item?.status ?? null,
    latest_run_id: run?.id ?? null,
    latest_run_status: run?.status ?? null,
    latest_run_at: run?.created_at ?? null,
    latest_run_result: run?.result_summary ?? null,
  };
}

function conversationRow(engine, row) {
  const state = row.state ?? { latest_item_id: null, item_status: null, latest_run_id: null, latest_run_status: null, latest_run_at: null, latest_run_result: null };
  const activity = engine.value(LIST_TABLE, row, "last_activity_at");
  return {
    key: row.id,
    target: "thread",
    record_id: row.id,
    label: textOf(engine, engine.value(LIST_TABLE, row, "display_name")) || row.id,
    source: row.raw.source ?? "",
    last_activity_at: activity instanceof Date ? activity.toISOString() : row.raw.last_activity_at ?? null,
    unreplied: row.raw.is_unreplied === 1,
    item_status: state.item_status,
    run_id: state.latest_run_id,
    run_status: state.latest_run_status,
    run_at: state.latest_run_at,
    attributes: attributesOf(row.raw),
    result_summary: state.latest_run_result,
  };
}

function genericRow(engine, table, row, columns) {
  const primary = table.primary.id;
  const label = textOf(engine, engine.value(table.id, row, primary)) || row.id;
  const thread = row.raw.thread_id ?? (table.id === "conversations" ? row.id : null);
  const own = { work_runs: ["run", row.id], conversations: ["thread", row.id], messages: ["message", row.id] }[table.id];
  const [target, recordId] = own ?? (thread ? ["thread", thread] : ["", ""]);
  return {
    key: row.id,
    target,
    record_id: recordId,
    ...(thread ? { thread_id: thread } : {}),
    label,
    cells: Object.fromEntries(columns.map((id) => [id, listCell(engine, table, row, id)])),
  };
}

/** Pages records of one table. Conversation lists keep the old row shape so the same card can draw them. */
export function queryRecordList(engine, component, filter, range, offset, filters, database) {
  const view = component.table ? component : migratedView(component, filter);
  const { table, rows: selected, notes } = selectRows(engine, view, filter, range, database);
  const rows = applyViewFilters(engine, table, selected, filters, range);
  const sort = defaultSort(view, table);
  const direction = defaultDir(view, sort);
  const source = view.source || filter.channel || "";
  const ordered = !component.sort && view.sorts?.length
    ? sortRecords(engine, table.id, rows, view.sorts)
    : [...rows].sort((left, right) => compareRows(engine, table.id, sort, direction, left, right, database, source));
  const size = view.page_size || LIST_PAGE;
  const start = pageStart(offset, ordered.length, size);
  const page = ordered.slice(start, start + size);
  const columns = view.columns?.length ? view.columns : table.id === LIST_TABLE ? CONVERSATION_LIST_COLUMNS : [table.primary.id, table.time].filter(Boolean);
  const drawn = page.map((row) => {
    const base = table.id === LIST_TABLE ? conversationRow(engine, row) : genericRow(engine, table, row, columns);
    const cells = Object.fromEntries(columns.filter((id) => table.byId.has(id)).map((id) => [id, row.state && Object.hasOwn(row.state, id) ? stateCell(row.state[id]) : listCell(engine, table, row, id)]));
    return { ...base, cells };
  });
  return {
    presentation: "list",
    style: ordered.length === 0 ? "zero" : "value",
    total: ordered.length,
    offset: start,
    limit: size,
    ...(notes.length ? { note: notes.join(" ") } : {}),
    table: table.id,
    columns: columns.filter((id) => table.byId.has(id)).map((id) => {
      const field = table.byId.get(id);
      return { id, name: field.name, ...(field.type === "number" ? { numeric: true } : {}), ...(field.format ? { format: field.format } : {}) };
    }),
    rows: drawn,
    ...(table.id === LIST_TABLE ? { fields: attributeFields(database, view.source || filter.channel || ""), table_fields: columns.filter((id) => !id.startsWith("attr:")).filter((id) => LIST_RUN_FIELDS.includes(id) || !["channel", "item_status", "latest_run_status", "latest_run_at", "last_activity_at", "latest_run_result"].includes(id)).map((id) => {
      const field = table.byId.get(id);
      const lost = engine.removed?.[`${table.id}/${id}`];
      return field ? { id, name: field.name, ...(fieldType(engine.schema, table.id, id) === "number" ? { numeric: true } : {}), ...(field.format ? { format: field.format } : {}) } : { id, name: lost ? `${lost}（已删除）` : "字段已不存在" };
    }) } : {}),
  };
}

function listCell(engine, table, row, id) {
  const cell = engine.cell(table.id, row, id);
  return isUnnamed(engine, table, row, id, cell) ? { ...cell, unnamed: true } : cell;
}

function stateCell(value) {
  if (value == null || value === "") return null;
  return typeof value === "number" ? { number: value } : { text: String(value) };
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
