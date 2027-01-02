import { CellError, containsText, equals, formulaRefs, formulaType, isBlank, LinkValue, matchKeys, midnight, order, parseFormula, rewriteRefs, runFormula, scalar, SelectValue, shownCheckbox, toDate, toText } from "./formula.mjs";
import { BoardError } from "./shared.mjs";

export const RUN_STATUS = { running: "运行中", waiting_human: "等人工", completed: "成功", failed: "失败", cancelled: "已取消" };
export const ITEM_STATUS = { open: "待处理", running: "进行中", waiting_human: "等人工", done: "已完成", failed: "失败", skipped: "已跳过" };
/** Which way a status points. Pages colour by this, and suggest filters for the ones that need someone. */
const STATUS_TONES = { running: "run", waiting_human: "wait", completed: "ok", done: "ok", failed: "bad" };
export const TRIGGERS = { push: "推送", pull: "定时", manual: "手动" };
export const DIRECTIONS = { inbound: "入站", outbound: "出站" };
/** System selects store the code. Saved conditions that still hold the Chinese name are rewritten once. */
export const SYSTEM_CHOICES = {
  work_runs: { status: RUN_STATUS, trigger_kind: TRIGGERS },
  work_items: { status: ITEM_STATUS },
  messages: { direction: DIRECTIONS },
};
export const CHOICES_REV = 1;

export function choiceCode(tableId, fieldId, value) {
  const labels = SYSTEM_CHOICES[tableId]?.[fieldId];
  if (!labels || typeof value !== "string") return value;
  if (Object.hasOwn(labels, value)) return value;
  const found = Object.entries(labels).find(([, label]) => label === value);
  return found ? found[0] : value;
}

export function migrateChoiceConstants(data) {
  if ((data.choices_rev ?? 0) >= CHOICES_REV) return false;
  const rewrite = (tableId, fieldId, value) => choiceCode(tableId, fieldId, value);
  const fields = [...Object.values(data.system ?? {}).flat(), ...(data.tables ?? []).flatMap((table) => table.fields ?? [])];
  for (const field of fields) {
    for (const condition of field.where ?? []) {
      if (condition.value?.type === "constant") condition.value.value = rewrite(field.from, condition.field_id, condition.value.value);
    }
  }
  data.choices_rev = CHOICES_REV;
  return true;
}
/** Comparisons one lookup may make in a single query. Conditions joined by "and" with an "equals" stay far below it. */
const SCAN_LIMIT = 40_000_000;

export const LOOKUP_OPERATORS = ["==", "!=", ">", ">=", "<", "<=", "intersects", "disjoint", "empty", "non_empty"];
/** Board filters that also narrow a table: filter name, column of the table's rows, label. */
export const BOARD_FILTERS = [["channel", "source", "渠道"], ["recipe_id", "recipe_id", "链路"]];
export const AGGREGATES = ["sum", "average", "max", "min", "counta", "unique_counta", "unique", "raw_value", "latest"];

const id = (table) => ({ id: "id", name: "编号", type: "id", link_table: table, read: (raw) => raw.id });
const text = (key, name, read = (raw) => raw[key]) => ({ id: key, name, type: "text", read });
const number = (key, name, read = (raw) => raw[key]) => ({ id: key, name, type: "number", read });
const when = (key, name) => ({ id: key, name, type: "datetime", read: (raw) => raw[key] });
const choice = (key, name, labels, tones) => ({
  id: key, name, type: "select", options: Object.keys(labels), labels, ...(tones ? { tones } : {}),
  read: (raw) => (raw[key] == null || raw[key] === "" ? null : new SelectValue(raw[key], labels[raw[key]] ?? raw[key])),
});
const link = (key, name, table) => ({ id: key, name, type: "link", link_table: table, read: (raw) => raw[key] });
const channel = {
  id: "channel", name: "渠道", type: "select",
  read: (raw, engine) => (raw.source == null || raw.source === "" ? null : new SelectValue(raw.source, engine.sourceLabel(raw.source))),
};

/**
 * Records from the change feed, opened as read-only tables. `time` is the field the board's time range applies to.
 * A field may say how its values read: `unit` for lengths of time (`ms`, `minutes`), `tones` for choices. Pages follow that and never look at field names.
 * Each query also returns `source` and `recipe_id` where they exist, so the board's channel and recipe filters work.
 */
const SYSTEM_TABLES = [
  {
    id: "work_runs", name: "运行", time: "created_at", target: "run", scope: ["source", "recipe_id"],
    sql: `SELECT r.*, i.thread_id AS thread_id, c.source AS source FROM work_runs r
          LEFT JOIN work_items i ON i.id = r.work_item_id
          LEFT JOIN conversations c ON c.thread_id = i.thread_id`,
    timeColumn: "r.created_at", key: "r.id",
    fields: [
      id("work_runs"),
      link("recipe_id", "链路", "recipes"),
      choice("status", "状态", RUN_STATUS, STATUS_TONES),
      { id: "one", name: "一条", type: "number", helper: true, read: () => 1 },
      { id: "completed_sample", name: "成功样本", type: "number", helper: true, read: (raw) => (raw.status === "completed" ? 1 : 0) },
      { id: "failed_sample", name: "失败样本", type: "number", helper: true, read: (raw) => (raw.status === "failed" ? 1 : 0) },
      when("created_at", "创建时间"),
      link("thread_id", "会话", "conversations"),
      link("work_item_id", "工单", "work_items"),
      channel,
      text("executor_type", "执行器"),
      choice("trigger_kind", "触发方式", TRIGGERS),
      number("uncached_input_tokens", "未缓存输入"),
      number("cache_read_tokens", "缓存读"),
      number("cache_write_tokens", "缓存写"),
      number("output_tokens", "输出 token"),
      { id: "failure_sample", name: "失败样本（只算已结束的）", type: "number", helper: true, read: (raw) => (raw.status === "failed" ? 1 : raw.status === "completed" || raw.status === "cancelled" ? 0 : null) },
      text("result_summary", "执行结果"),
    ],
  },
  {
    id: "conversations", name: "会话", time: "first_inbound_at", target: "thread", scope: ["source"],
    sql: `SELECT c.*, c.thread_id AS id FROM conversations c`,
    timeColumn: "c.first_inbound_at", key: "c.thread_id", newest: "last_activity_at",
    fields: [
      { ...text("display_name", "名称", (raw) => raw.display_name || raw.id) },
      id("conversations"),
      channel,
      when("first_inbound_at", "首次入站"),
      when("first_response_at", "首次响应时刻"),
      { ...number("first_response_ms", "首次响应毫秒"), helper: true, unit: "ms" },
      { ...number("first_response_minutes", "首次响应（分钟）", (raw) => (raw.first_response_ms == null ? null : raw.first_response_ms / 60_000)), unit: "minutes" },
      { id: "unanswered", name: "没有回复", type: "number", helper: true, read: (raw) => (raw.first_response_ms == null ? 1 : 0) },
      { id: "is_unreplied", name: "当前未回复", type: "checkbox", read: (raw) => raw.is_unreplied === 1 },
      when("last_activity_at", "最近活动"),
    ],
  },
  {
    id: "work_items", name: "工单", time: "created_at", target: "item", scope: ["source", "recipe_id"],
    sql: `SELECT i.*, c.source AS source FROM work_items i LEFT JOIN conversations c ON c.thread_id = i.thread_id`,
    timeColumn: "i.created_at", key: "i.id",
    fields: [
      id("work_items"),
      link("thread_id", "会话", "conversations"),
      link("recipe_id", "链路", "recipes"),
      choice("status", "状态", ITEM_STATUS, STATUS_TONES),
      text("unit_kind", "类型"),
      channel,
      when("created_at", "创建时间"),
      when("updated_at", "更新时间"),
    ],
  },
  {
    id: "messages", name: "消息", time: "occurred_at", target: "message", scope: ["source"],
    sql: `SELECT m.record_id AS id, m.thread_id, m.occurred_at, m.direction, c.source AS source FROM messages m
          LEFT JOIN conversations c ON c.thread_id = m.thread_id`,
    timeColumn: "m.occurred_at", key: "m.record_id",
    fields: [
      id("messages"),
      link("thread_id", "会话", "conversations"),
      choice("direction", "方向", DIRECTIONS),
      { id: "inbound_sample", name: "入站样本", type: "number", helper: true, read: (raw) => (raw.direction === "inbound" ? 1 : 0) },
      channel,
      when("occurred_at", "时间"),
    ],
  },
  {
    id: "deliveries", name: "投递", time: "created_at", target: "delivery", scope: ["source", "recipe_id"],
    sql: `SELECT d.*, i.thread_id AS thread_id, c.source AS source FROM deliveries d
          LEFT JOIN work_items i ON i.id = d.work_item_id
          LEFT JOIN conversations c ON c.thread_id = i.thread_id`,
    timeColumn: "d.created_at", key: "d.id",
    fields: [
      id("deliveries"),
      link("work_item_id", "工单", "work_items"),
      link("thread_id", "会话", "conversations"),
      link("recipe_id", "链路", "recipes"),
      text("kind", "类型"),
      text("status", "状态"),
      number("attempts", "尝试次数"),
      channel,
      when("created_at", "创建时间"),
    ],
  },
  {
    id: "recipes", name: "链路", time: "", target: "", scope: [],
    // Runs can outlive their recipe, so ids without a name are still rows.
    sql: `SELECT ids.id AS id, COALESCE(r.name, ids.id) AS name, COALESCE(r.enabled, 0) AS enabled, r.updated_at AS updated_at
          FROM (SELECT id FROM recipes
                UNION SELECT recipe_id FROM work_runs WHERE recipe_id IS NOT NULL AND recipe_id <> ''
                UNION SELECT recipe_id FROM work_items WHERE recipe_id IS NOT NULL AND recipe_id <> '') ids
          LEFT JOIN recipes r ON r.id = ids.id`,
    key: "ids.id",
    fields: [
      text("name", "名称"),
      id("recipes"),
      { id: "enabled", name: "已启用", type: "checkbox", read: (raw) => raw.enabled !== 0 },
    ],
  },
];

export const SYSTEM_IDS = SYSTEM_TABLES.map((table) => table.id);
export const SYSTEM_NAMES = new Map(SYSTEM_TABLES.map((table) => [table.id, table.name]));

const attributesOf = (raw) => {
  if (raw.attributes === undefined) {
    try {
      raw.attributes = JSON.parse(raw.attributes_json ?? "null") ?? {};
    } catch {
      raw.attributes = {};
    }
  }
  return raw.attributes;
};

function parsedFields(json) {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Connector fields on conversations. The channel is part of the name, because two channels may use one key for different things. */
function attributeFieldsOf(database) {
  const declared = database.prepare(`SELECT source, label, fields_json FROM source_names ORDER BY source`).all();
  const present = database.prepare(`
    SELECT DISTINCT c.source AS source, j.key AS key FROM conversations c, json_each(c.attributes_json) j
    WHERE c.source IS NOT NULL AND c.attributes_json IS NOT NULL ORDER BY c.source, j.key
  `).all();
  const fields = [];
  const seen = new Set();
  const names = new Set();
  const add = (source, label, field) => {
    const fieldId = `attr:${source}:${field.key}`;
    if (seen.has(fieldId) || typeof field.key !== "string") return;
    seen.add(fieldId);
    const plain = `${label}·${field.label || field.key}`.replace(/[[\]]/g, "");
    const name = names.has(plain) ? `${plain}（${field.key}）` : plain;
    names.add(name);
    const options = Array.isArray(field.options) ? field.options.filter((option) => option?.value && option?.label) : [];
    const labels = Object.fromEntries(options.map((option) => [option.value, option.label]));
    const codes = new Map(options.map((option) => [option.label, option.value]));
    const type = field.type === "number" || field.type === "date" || field.type === "datetime" ? field.type : options.length ? "select" : "text";
    fields.push({
      id: fieldId,
      name,
      type,
      ...(type === "select" ? { options: Object.keys(labels), labels } : {}),
      read: (raw) => {
        if (raw.source !== source) return null;
        const stored = attributesOf(raw)[field.key];
        const value = typeof stored === "string" && !stored.trim() ? null : stored;
        if (type !== "select" || value == null) return value;
        // Some connectors send the option's name instead of its value. Both are the same choice.
        const code = Object.hasOwn(labels, value) ? value : codes.get(value) ?? value;
        return new SelectValue(code, labels[code] ?? code);
      },
    });
  };
  for (const row of declared) for (const field of parsedFields(row.fields_json)) if (field) add(row.source, row.label || row.source, field);
  const labels = new Map(declared.map((row) => [row.source, row.label || row.source]));
  for (const row of present) add(row.source, labels.get(row.source) ?? row.source, { key: row.key });
  return fields;
}

/** Every table with its fields: fixed ones first, then the ones people added. */
export function buildSchema(database, data = { tables: [], system: {} }) {
  const tables = new Map();
  for (const table of SYSTEM_TABLES) {
    const fixed = table.id === "conversations" ? [...table.fields, ...attributeFieldsOf(database)] : table.fields;
    addTable(tables, { ...table, system: true, fields: [...fixed.map((field) => ({ ...field, system: true })), ...(data.system?.[table.id] ?? [])] });
  }
  for (const table of data.tables ?? []) addTable(tables, { ...table, system: false, scope: [], target: "" });
  return tables;
}

function addTable(tables, table) {
  tables.set(table.id, { ...table, byId: new Map(table.fields.map((field) => [field.id, field])), primary: table.fields[0] });
}

const parsed = new Map();

/** Formulas repeat on every row and every query, so the parsed form is kept. */
function treeOf(expression) {
  if (!parsed.has(expression)) {
    if (parsed.size > 500) parsed.clear();
    parsed.set(expression, parseFormula(expression));
  }
  return parsed.get(expression);
}

/** Swaps names for ids before saving. Ids are written `[$id]`, and that form is accepted as input too. */
export function namesToIds(expression, table) {
  return rewriteRefs(expression, (name) => {
    const field = name.startsWith("$") ? table.byId.get(name.slice(1)) : table.fields.find((item) => item.name === name);
    if (!field) throw new CellError(`「${table.name}」里没有「${name.replace(/^\$/, "")}」这个字段`);
    return `$${field.id}`;
  });
}

/** `removed` holds the last names of deleted tables and fields, so a broken formula can say what it is missing. */
export function idsToNames(expression, table, removed = {}) {
  try {
    return rewriteRefs(expression, (name) => {
      const lost = removed[`${table.id}/${name.slice(1)}`];
      return table.byId.get(name.slice(1))?.name ?? (lost ? `${lost}（已删除）` : name);
    });
  } catch {
    return expression;
  }
}

/** Fields this one is computed from, as `table/field`. */
export function dependencies(tableId, field) {
  if (field.type === "formula") return [...formulaRefs(treeOf(field.expression))].map((name) => `${tableId}/${name.slice(1)}`);
  if (field.type !== "lookup") return [];
  return [
    `${field.from}/${field.select}`,
    ...(field.order_by ? [`${field.from}/${field.order_by}`] : []),
    ...field.where.map((condition) => `${field.from}/${condition.field_id}`),
    ...field.where.filter((condition) => condition.value?.type === "field_ref").map((condition) => `${tableId}/${condition.value.field_id}`),
  ];
}

export function fieldType(schema, tableId, fieldId, seen = new Set()) {
  const field = schema.get(tableId)?.byId.get(fieldId);
  const key = `${tableId}/${fieldId}`;
  if (!field || seen.has(key)) return "any";
  const next = new Set(seen).add(key);
  if (field.type === "formula") return formulaType(treeOf(field.expression), (name) => plainType(fieldType(schema, tableId, name.slice(1), next)));
  if (field.type === "lookup") {
    if (["sum", "average", "counta", "unique_counta"].includes(field.aggregate)) return "number";
    return plainType(fieldType(schema, field.from, field.select, next));
  }
  return plainType(field.type);
}

function plainType(type) {
  if (type === "date") return "datetime";
  return type === "select" || type === "link" || type === "id" ? "text" : type;
}

/**
 * Reads tables and computes cells for one query. Rows and computed cells are kept for the life of the engine,
 * so callers reuse one engine only while the stored data, the table definitions, the minute and the board filter stay the same.
 * `board` is `{ from, to, channel, recipe_id }` for lookups that follow the board. Without it they read every record.
 */
export function createEngine(database, data, { now = new Date(), timezone = "UTC", board = null } = {}) {
  const schema = buildSchema(database, data);
  const removed = data?.removed ?? {};
  const loaded = new Map();
  const boarded = new Map();
  const indexes = new Map();
  const lookups = new Map();
  const names = new Map();
  const midnights = new Map();
  const labels = new Map(database.prepare(`SELECT source, label FROM source_names`).all().map((row) => [row.source, row.label || row.source]));

  const engine = {
    schema,
    removed,
    timezone,
    now,
    sourceLabel: (source) => labels.get(source) ?? source ?? null,
    table(tableId) {
      const table = schema.get(tableId);
      if (!table) throw new BoardError(removed[tableId] ? `数据表「${removed[tableId]}」已删除，请重新选择` : "这张数据表已经不存在", 400, "dataset_not_found");
      return table;
    },
    field(tableId, fieldId) {
      const field = engine.table(tableId).byId.get(fieldId);
      if (!field) {
        const lost = removed[`${tableId}/${fieldId}`];
        throw new BoardError(lost ? `「${engine.table(tableId).name}」的字段「${lost}」已删除，请重新选择` : `「${engine.table(tableId).name}」里的字段已经不存在，或不在当前核心的数据里`, 400, "field_not_found");
      }
      return field;
    },
    /** All rows, or the rows whose own time falls in [from, to). */
    rows(tableId, range) {
      const key = range ? `${tableId}\n${range.from}\n${range.to}` : tableId;
      if (!loaded.has(key)) loaded.set(key, load(engine.table(tableId), range));
      return loaded.get(key);
    },
    /** Rows inside the board's time range, channel and recipe, as far as the table has them. */
    boardRows(tableId, dated = true) {
      if (!board) return engine.rows(tableId);
      const key = `${tableId}\n${dated}`;
      if (!boarded.has(key)) {
        const table = engine.table(tableId);
        const wanted = BOARD_FILTERS.filter(([name, column]) => board[name] && table.scope.includes(column));
        boarded.set(key, engine.rows(tableId, dated && table.time ? board : undefined).filter((row) => wanted.every(([name, column]) => row.raw[column] === board[name])));
      }
      return boarded.get(key);
    },
    row(tableId, rowId) {
      if (!indexes.has(tableId)) indexes.set(tableId, new Map(engine.rows(tableId).map((row) => [row.id, row])));
      return indexes.get(tableId).get(rowId);
    },
    /** A cell the way pages receive it. */
    cell(tableId, row, fieldId) {
      const value = engine.value(tableId, row, fieldId);
      if (value == null) return null;
      if (value instanceof CellError) return { error: value.message };
      if (typeof value === "number") return { number: value };
      if (value instanceof SelectValue) return { text: value.text, value: value.code };
      return { text: engine.text(value) };
    },
    page(tableId, offset, limit) {
      const table = engine.table(tableId);
      if (!table.system) return { rows: engine.rows(tableId).slice(offset, offset + limit), total: engine.rows(tableId).length };
      const total = database.prepare(`SELECT COUNT(*) AS total FROM (${table.sql})`).get().total;
      const newest = table.newest ? `${table.newest} DESC,` : table.timeColumn ? `${table.timeColumn} DESC,` : "name,";
      const raws = database.prepare(`${table.sql} ORDER BY ${newest} ${table.key} LIMIT ? OFFSET ?`).all(limit, offset);
      return { rows: raws.map((raw) => ({ id: raw.id, raw, memo: new Map() })), total };
    },
    value(tableId, row, fieldId) {
      if (row.memo.has(fieldId)) {
        const known = row.memo.get(fieldId);
        return known === COMPUTING ? new CellError("字段之间互相引用，算不出来") : known;
      }
      const field = schema.get(tableId)?.byId.get(fieldId);
      if (!field) return missing(tableId, fieldId);
      row.memo.set(fieldId, COMPUTING);
      try {
        const value = compute(tableId, row, field);
        row.memo.set(fieldId, value);
        return value;
      } catch (error) {
        // The engine is reused, and a cell left as "computing" would later be mistaken for a loop.
        row.memo.delete(fieldId);
        throw error;
      }
    },
    /** Drops what was worked out for an unsaved field. */
    forget(tableId, fieldId) {
      lookups.delete(`${tableId}/${fieldId}`);
      for (const [key, rows] of loaded) if (key.split("\n")[0] === tableId) for (const row of rows) row.memo.delete(fieldId);
    },
    text: (value) => (value instanceof CellError ? "#算不出" : toText(value, timezone)),
    linkText,
    /** Whether a link still leads to a record. One that does not is shown as an explanation, which is not its content. */
    resolves: (link) => schema.has(link.table) && (schema.get(link.table).primary.type === "id" || engine.row(link.table, link.id) !== undefined),
    /** Names of the records a link may point to, for pickers. */
    options(tableId, search = "", limit = 50) {
      const wanted = search.trim().toLowerCase();
      const found = [];
      for (const row of engine.rows(tableId)) {
        const label = linkText(tableId, row.id);
        if (wanted && !label.toLowerCase().includes(wanted)) continue;
        found.push({ id: row.id, text: label });
        if (found.length >= limit) break;
      }
      return found;
    },
  };

  function missing(tableId, fieldId) {
    if (!schema.has(tableId)) return new CellError(removed[tableId] ? `引用的数据表「${removed[tableId]}」已删除` : "引用的数据表已经不存在");
    const lost = removed[`${tableId}/${fieldId}`];
    return new CellError(lost ? `引用的字段「${lost}」已删除` : "引用的字段不在当前数据里");
  }

  function load(table, range) {
    if (!table.system) return table.rows.map((row) => ({ id: row.id, raw: row.cells, memo: new Map() }));
    const scoped = range && table.timeColumn;
    const statement = database.prepare(`${table.sql}${scoped ? ` WHERE ${table.timeColumn} >= ? AND ${table.timeColumn} < ?` : ""}`);
    const raws = scoped ? statement.all(range.from, range.to) : statement.all();
    return raws.map((raw) => ({ id: raw.id, raw, memo: new Map() }));
  }

  function linkText(tableId, recordId) {
    const table = schema.get(tableId);
    if (!table) return "关联的表已删除";
    if (table.primary.type === "id") return recordId;
    if (!names.has(tableId)) {
      const map = new Map();
      if (tableId === "conversations") {
        for (const row of database.prepare(`SELECT thread_id, display_name FROM conversations`).all()) map.set(row.thread_id, row.display_name || row.thread_id);
      } else {
        for (const row of engine.rows(tableId)) map.set(row.id, engine.text(engine.value(tableId, row, table.primary.id)));
      }
      names.set(tableId, map);
    }
    // Every kernel has its own records, and this file is shared by all of them.
    return names.get(tableId).get(recordId) ?? `不在当前核心 …${String(recordId).slice(-6)}`;
  }

  function compute(tableId, row, field) {
    if (field.type === "formula") {
      const value = runFormula(treeOf(field.expression), {
        timezone,
        now,
        read: (name) => engine.value(tableId, row, name.slice(1)),
      });
      return value === "" ? null : value;
    }
    if (field.type === "lookup") return lookup(tableId, row, field);
    const stored = field.read ? field.read(row.raw, engine) : row.raw[field.id];
    if (field.type === "checkbox") return stored === true;
    if (stored == null || stored === "") return null;
    if (field.type === "link" || field.type === "id") {
      return new LinkValue(field.link_table, stored, field.type === "id" ? stored : linkText(field.link_table, stored));
    }
    if (field.type === "date" || field.type === "datetime") {
      try {
        return toDate(stored, timezone);
      } catch (error) {
        return error;
      }
    }
    if (field.type === "number" && typeof stored !== "number") {
      const value = Number(stored);
      return Number.isFinite(value) ? value : new CellError(`「${String(stored).slice(0, 20)}」不是数字`);
    }
    return stored;
  }

  /** Rows with the same referenced values share one answer, and an "equals" condition is looked up in an index. */
  function lookup(tableId, row, field) {
    const plan = lookupPlan(tableId, field);
    if (plan instanceof CellError) return plan;
    const wanted = field.where.map((condition, at) => (condition.value?.type === "field_ref" ? dayOf(engine.value(tableId, row, condition.value.field_id), plan.days[at]) : condition.value?.value));
    const failed = wanted.find((value) => value instanceof CellError);
    if (failed) return failed;
    const key = JSON.stringify(wanted.map((value) => (value instanceof LinkValue ? [value.table, value.id] : value instanceof SelectValue ? value.code : value ?? null)));
    if (plan.answers.has(key)) return plan.answers.get(key);
    const value = answer(plan, field, wanted);
    plan.answers.set(key, value);
    return value;
  }

  function lookupPlan(tableId, field) {
    const key = `${tableId}/${field.id}`;
    if (!lookups.has(key)) {
      const source = schema.get(field.from);
      const lost = [field.select, field.order_by, ...field.where.map((condition) => condition.field_id)].filter(Boolean).find((fieldId) => !source?.byId.has(fieldId));
      const indexed = field.conjunction === "or" ? -1 : field.where.findIndex((condition) => condition.operator === "==" && condition.value?.type === "field_ref");
      lookups.set(key, lost === undefined ? { answers: new Map(), indexed, index: null, scanned: 0, days: daysIn(tableId, field) } : missing(field.from, lost));
    }
    return lookups.get(key);
  }

  /** Conditions where one side is a date without a time. The other side is then compared by its day as well. */
  function daysIn(tableId, field) {
    const isDay = (table, fieldId) => {
      const found = schema.get(table)?.byId.get(fieldId);
      return found?.type === "date" || (found?.type === "lookup" && !["counta", "unique_counta"].includes(found.aggregate) && isDay(found.from, found.select));
    };
    return field.where.map((condition) => condition.value?.type === "field_ref" && (isDay(field.from, condition.field_id) || isDay(tableId, condition.value.field_id)));
  }

  function dayOf(value, wanted) {
    if (!wanted) return value;
    if (Array.isArray(value)) return value.map((item) => dayOf(item, true));
    if (!(value instanceof Date)) return value;
    const at = value.getTime();
    if (!midnights.has(at)) midnights.set(at, midnight(value, timezone));
    return midnights.get(at);
  }

  function sourceRows(field) {
    // "filters" follows the channel and the recipe only: which work item is the latest does not depend on the dates.
    return field.follow_board ? engine.boardRows(field.from, field.follow_board !== "filters") : engine.rows(field.from);
  }

  function answer(plan, field, wanted) {
    // A blank reference matches nothing, whatever the comparison: "not equal to nothing" would accept every row.
    const unset = field.where.map((condition, at) => condition.value?.type === "field_ref" && isBlank(wanted[at]));
    if (field.conjunction === "or" ? unset.every(Boolean) : unset.some(Boolean)) return aggregate(field, []);
    const candidates = plan.indexed >= 0 ? narrow(plan, field, wanted[plan.indexed]) : sourceRows(field);
    plan.scanned += candidates.length;
    if (plan.scanned > SCAN_LIMIT) throw new BoardError(`查找引用「${field.name}」要比对的数据太多，请用「所有条件都满足」，并至少有一个「等于」条件`);
    const every = field.conjunction !== "or";
    const matched = candidates.filter((candidate) => {
      const test = (condition, at) => !unset[at] && matches(dayOf(engine.value(field.from, candidate, condition.field_id), plan.days[at]), condition.operator, wanted[at], timezone);
      return every ? field.where.every(test) : field.where.some(test);
    });
    return aggregate(field, matched);
  }

  /** Every row the "equals" condition could accept. It may return more, never less: `matches` has the last word. */
  function narrow(plan, field, wanted) {
    // Several values are equal only when each of them is found, so looking up one is enough.
    const against = Array.isArray(wanted) ? wanted.find((item) => !isBlank(item)) : wanted;
    const found = new Set();
    const add = (kind, value, as = kind) => {
      plan.index ??= new Map();
      if (!plan.index.has(kind)) plan.index.set(kind, buildIndex(field, field.where[plan.indexed].field_id, kind, plan.days[plan.indexed]));
      for (const row of plan.index.get(kind).get(indexKey(as, value)) ?? []) found.add(row);
    };
    if (against instanceof Date) {
      add("date", against);
      // A cell holding a day as text stands for that whole day.
      add("date", dayOf(against, true));
      return [...found];
    }
    // A link is matched by id against links to the same table and by its text against everything else.
    const kind = against instanceof LinkValue ? `link:${against.table}` : "text";
    add(kind, against);
    if (kind !== "text") add(kind, against, "text");
    const text = toText(against, timezone);
    if (against instanceof SelectValue) add("text", against.code);
    if (isDayText(text)) add("day", text);
    else if (/^\d{4}-\d{2}-\d{2}T/.test(text)) add("date", text);
    return [...found];
  }

  function indexKey(kind, value) {
    if (value instanceof LinkValue && kind === `link:${value.table}`) return `id\n${value.id}`;
    if (kind === "date" || kind === "day") {
      try {
        return `at\n${toDate(kind === "day" ? dayOf(value, true) : value, timezone).getTime()}`;
      } catch {
        return "";
      }
    }
    // A checkbox equals both spellings of its value, so they share a key.
    if (value instanceof SelectValue && kind === "text") return `text\n${value.code}`;
    return `text\n${shownCheckbox(toText(value, timezone).trim())}`;
  }

  /** Only narrows the candidates; every condition is still tested on what it returns. */
  function buildIndex(field, fieldId, kind, byDay) {
    const index = new Map();
    for (const row of sourceRows(field)) {
      const value = dayOf(engine.value(field.from, row, fieldId), byDay);
      if (value instanceof CellError) continue;
      for (const item of Array.isArray(value) ? value : [value]) {
        if (isBlank(item)) continue;
        const key = indexKey(kind, item);
        if (item instanceof SelectValue && kind === "text" && item.text !== item.code) {
          const named = `text\n${item.text}`;
          const extra = index.get(named);
          if (extra) extra.push(row);
          else index.set(named, [row]);
        }
        const list = index.get(key);
        if (list) list.push(row);
        else index.set(key, [row]);
      }
    }
    return index;
  }

  function aggregate(field, rows) {
    const values = rows.flatMap((row) => engine.value(field.from, row, field.select)).filter((value) => value instanceof CellError || !isBlank(value));
    const failed = values.find((value) => value instanceof CellError);
    if (failed) return failed;
    if (field.aggregate === "counta") return values.length;
    const distinct = () => [...new Map(values.map((value) => [String(matchKeys(value, value, timezone)[0]), value])).values()];
    if (field.aggregate === "unique_counta") return distinct().length;
    if (!values.length) return null;
    if (field.aggregate === "unique") return single(distinct());
    if (field.aggregate === "raw_value") return single(values);
    if (field.aggregate === "latest") return latestOf(field, rows);
    if ((field.aggregate === "max" || field.aggregate === "min") && values.every((value) => value instanceof Date)) {
      return values.reduce((best, value) => ((field.aggregate === "max" ? value > best : value < best) ? value : best));
    }
    const numbers = values.map((value) => (typeof value === "string" && value.trim() !== "" ? Number(value) : value));
    if (numbers.some((value) => typeof value !== "number" || !Number.isFinite(value))) return new CellError("查找到的内容不是数字，不能这样汇总");
    if (field.aggregate === "max") return numbers.reduce((best, value) => Math.max(best, value));
    if (field.aggregate === "min") return numbers.reduce((best, value) => Math.min(best, value));
    const sum = numbers.reduce((total, value) => total + value, 0);
    return field.aggregate === "average" ? sum / numbers.length : sum;
  }

  /** The selected value on the matched row whose order field is greatest. Blank order values lose to any real one. A blank selected value on that row stays blank. */
  function latestOf(field, rows) {
    let best = null;
    let bestOrder = null;
    let found = false;
    for (const row of rows) {
      const ranked = field.order_by ? engine.value(field.from, row, field.order_by) : null;
      if (ranked instanceof CellError) return ranked;
      if (!found || later(ranked, bestOrder)) {
        const value = engine.value(field.from, row, field.select);
        if (value instanceof CellError) return value;
        best = value;
        bestOrder = ranked;
        found = true;
      }
    }
    return found ? best : null;
  }

  function later(next, previous) {
    if (isBlank(next)) return false;
    if (isBlank(previous)) return true;
    const compared = order(next, previous, timezone);
    return compared != null && compared > 0;
  }

  return engine;
}

const COMPUTING = Symbol("computing");

function single(values) {
  return values.length === 1 ? values[0] : values;
}

const isDayText = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Someone who writes a day means the whole day, not its first moment. */
function byDay(value, other, timezone) {
  if (!isDayText(other)) return value;
  if (Array.isArray(value)) return value.map((item) => byDay(item, other, timezone));
  return value instanceof Date ? midnight(value, timezone) : value;
}

/** One condition on one cell. Lookups and component filters share it, so the same words always mean the same thing. */
export function matches(raw, operator, compared, timezone) {
  if (raw instanceof CellError) return false;
  const value = byDay(raw, compared, timezone);
  const wanted = byDay(compared, raw, timezone);
  if (operator === "empty") return isBlank(value);
  if (operator === "non_empty") return !isBlank(value);
  const cells = Array.isArray(value) ? value : [value];
  const against = Array.isArray(wanted) ? wanted : [wanted];
  if (operator === "intersects") return against.some((item) => !isBlank(item) && cells.some((cell) => equals(cell, item, timezone)));
  if (operator === "disjoint") return !against.some((item) => !isBlank(item) && cells.some((cell) => equals(cell, item, timezone)));
  if (operator === "contains" || operator === "not_contains") {
    const found = containsText(value, wanted, timezone, true);
    return operator === "contains" ? found : !found;
  }
  // A blank never equals anything. "Is empty" is the way to ask for blanks.
  if (operator === "==") return !isBlank(value) && against.length === cells.length && against.every((item) => cells.some((cell) => equals(cell, item, timezone)));
  if (operator === "!=") return !(against.length === cells.length && against.every((item) => cells.some((cell) => equals(cell, item, timezone))));
  let one;
  try {
    one = order(scalar(value), scalar(wanted), timezone);
  } catch {
    return false;
  }
  if (one == null) return false;
  return operator === ">" ? one > 0 : operator === ">=" ? one >= 0 : operator === "<" ? one < 0 : one <= 0;
}

/** Whether a cell shows the id of a record nobody named. It has to be said, because an id does not read as a name. */
export function isUnnamed(engine, table, row, id, cell) {
  if (!cell?.text || table.byId.get(id)?.type === "id") return false;
  const value = engine.value(table.id, row, id);
  return value instanceof LinkValue ? value.text === value.id : id === table.primary.id && value === row.id;
}
