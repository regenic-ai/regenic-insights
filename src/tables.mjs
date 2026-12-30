import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { AGGREGATES, CHOICES_REV, dependencies, LOOKUP_OPERATORS, migrateChoiceConstants, namesToIds, SYSTEM_IDS, SYSTEM_NAMES } from "./compute.mjs";
import { CellError, LinkValue, mentionsText, parseFormula } from "./formula.mjs";
import { markPriceHelpers, priceTables, readPrices } from "./prices.mjs";
import { mergePreset, presetTables, syncCurrency } from "./preset-tables.mjs";
import { addRunFields, scopeStateFields } from "./run-fields.mjs";
import { BoardError } from "./shared.mjs";

export const STORED_TYPES = ["text", "number", "select", "date", "checkbox", "link"];
export const FIELD_TYPES = [...STORED_TYPES, "lookup", "formula"];
export const FORMATTERS = ["digital", "digital_without_separator", "percentage_rounded", "cyn_rounded", "dollar_rounded"];
const MAX_TABLES = 20;
const MAX_FIELDS = 40;
const MAX_ROWS = 2000;
const MAX_TEXT = 2000;
const NUMBER_LIMIT = 1e15;
/** 1 added the run fields and marked the price lookups as helpers. 2 added the latest item and run on conversations. 3 made the latest item follow the board's recipe. */
const DATA_REV = 3;

function newId(prefix) {
  return `${prefix}_${randomBytes(6).toString("hex")}`;
}

function cleanName(value, label) {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name) throw new BoardError(`${label}不能为空`);
  if (name.length > 60) throw new BoardError(`${label}最长 60 个字`);
  if (/[[\]\n]/.test(name)) throw new BoardError(`${label}不能包含 [ 或 ]`);
  if (name.startsWith("$")) throw new BoardError(`${label}不能以 $ 开头`);
  return name;
}

export function cleanFormat(value) {
  if (value == null) return {};
  if (typeof value !== "object" || !FORMATTERS.includes(value.formatter)) throw new BoardError("数字格式不合法");
  if (value.precision != null && !(Number.isInteger(value.precision) && value.precision >= 0 && value.precision <= 9)) throw new BoardError("小数位只能是 0 到 9");
  return { format: { formatter: value.formatter, ...(value.precision == null ? {} : { precision: value.precision }) } };
}

function cleanLookup(input, table, schema) {
  const from = schema.get(input.from);
  if (!from) throw new BoardError("请选择从哪张表查找");
  if (!from.byId.has(input.select)) throw new BoardError("请选择要取哪个字段");
  if (!AGGREGATES.includes(input.aggregate)) throw new BoardError("请选择汇总方式");
  if (input.aggregate === "latest" && !from.byId.has(input.order_by)) throw new BoardError("请选择按哪个字段取最新的一条");
  if (!Array.isArray(input.where) || input.where.length < 1 || input.where.length > 10) throw new BoardError("查找引用要有 1 到 10 个条件");
  const where = input.where.map((condition) => {
    if (!from.byId.has(condition?.field_id)) throw new BoardError("有一个条件还没有选字段");
    if (!LOOKUP_OPERATORS.includes(condition.operator)) throw new BoardError("查找条件不合法");
    if (condition.operator === "empty" || condition.operator === "non_empty") return { field_id: condition.field_id, operator: condition.operator };
    if (condition.value?.type === "field_ref") {
      if (!table.byId.has(condition.value.field_id)) throw new BoardError("有一个条件还没有选要比较的字段");
      return { field_id: condition.field_id, operator: condition.operator, value: { type: "field_ref", field_id: condition.value.field_id } };
    }
    const value = condition.value?.value;
    if (condition.value?.type !== "constant" || !["string", "number", "boolean"].includes(typeof value) || value === "") throw new BoardError("有一个条件还没有填写要比较的值");
    if (typeof value === "string" && value.length > 200) throw new BoardError("条件里的文字最长 200 个字");
    return { field_id: condition.field_id, operator: condition.operator, value: { type: "constant", value } };
  });
  // Only records from Regenic have a time, a channel or a recipe the board can filter by.
  const follows = input.follow_board === true && Boolean(from.time || from.scope.length);
  return { from: input.from, select: input.select, conjunction: input.conjunction === "or" ? "or" : "and", where, aggregate: input.aggregate, ...(input.aggregate === "latest" ? { order_by: input.order_by } : {}), ...(follows ? { follow_board: true } : input.follow_board === "filters" && from.scope.length ? { follow_board: "filters" } : {}) };
}

/** Checks one field against the tables as they are now and returns what to store. */
export function cleanField(input, table, schema) {
  if (!input || typeof input !== "object") throw new BoardError("字段不合法");
  const existing = table.byId.get(input.id);
  if (existing?.system) throw new BoardError("来自 Regenic 的字段不能修改");
  const name = cleanName(input.name, "字段名");
  if (table.fields.some((field) => field.name === name && field.id !== input.id)) throw new BoardError(`已经有一个叫「${name}」的字段`);
  if (!FIELD_TYPES.includes(input.type)) throw new BoardError("字段类型不合法");
  const computed = input.type === "lookup" || input.type === "formula";
  if (table.system && !computed) throw new BoardError("系统表只能添加查找引用和公式，原始数据不能改");
  // A helper only feeds other fields, so pickers list it last.
  const base = { id: existing?.id ?? newId("f"), name, type: input.type, ...(input.helper === true ? { helper: true } : {}) };
  if (table.primary?.id === base.id && computed) throw new BoardError("第一个字段用来标识这一行，不能是公式或查找引用");
  if (input.type === "select") {
    const options = [...new Set((Array.isArray(input.options) ? input.options : []).map((option) => String(option).trim()).filter(Boolean))];
    if (!options.length || options.length > 100 || options.some((option) => option.length > 60)) throw new BoardError("单选要有 1 到 100 个选项，每个最长 60 个字");
    return { ...base, options };
  }
  if (input.type === "link") {
    // A link whose table was deleted can still be renamed.
    const same = existing?.type === "link" && Boolean(input.link_table) && existing.link_table === input.link_table;
    if (!schema.has(input.link_table) && !same) throw new BoardError("请选择要关联的表");
    if (table.primary?.id === base.id && !SYSTEM_IDS.includes(input.link_table)) throw new BoardError("第一个字段只能关联系统表");
    return { ...base, link_table: input.link_table };
  }
  if (input.type === "lookup") return { ...base, ...cleanLookup(input, table, schema), ...cleanFormat(input.format) };
  if (input.type === "formula") {
    try {
      const expression = namesToIds(String(input.expression ?? ""), table);
      parseFormula(expression);
      return { ...base, expression, ...cleanFormat(input.format) };
    } catch (error) {
      if (error instanceof CellError) throw new BoardError(error.message);
      throw error;
    }
  }
  return { ...base, ...(input.type === "number" ? cleanFormat(input.format) : {}) };
}

function computedFields(data) {
  const found = [];
  for (const [tableId, fields] of Object.entries(data.system)) for (const field of fields) found.push({ tableId, field });
  for (const table of data.tables) for (const field of table.fields) found.push({ tableId: table.id, field });
  return found.filter((item) => item.field.type === "lookup" || item.field.type === "formula");
}

/** "「运行」表的「输出金额」", so the user knows where to look. */
function placeOf(data, item) {
  return `「${SYSTEM_NAMES.get(item.tableId) ?? data.tables.find((table) => table.id === item.tableId)?.name ?? ""}」表的「${item.field.name}」`;
}

/** Computed fields that stop working without this table or field, including those that only read it through another one. */
export function dependents(data, tableId, fieldId) {
  const lost = new Set([fieldId ? `${tableId}/${fieldId}` : tableId]);
  const others = computedFields(data).filter((item) => fieldId || item.tableId !== tableId);
  const found = fieldId ? [] : data.tables.filter((table) => table.id !== tableId)
    .flatMap((table) => table.fields.filter((field) => field.link_table === tableId).map((field) => ({ tableId: table.id, field })))
    .map((item) => ({ key: `${item.tableId}/${item.field.id}`, place: placeOf(data, item) }));
  for (const item of found) lost.add(item.key);
  for (let grew = true; grew;) {
    grew = false;
    for (const item of others) {
      const key = `${item.tableId}/${item.field.id}`;
      if (lost.has(key)) continue;
      if (!lost.has(item.field.from) && !dependencies(item.tableId, item.field).some((used) => lost.has(used))) continue;
      lost.add(key);
      found.push({ key, place: placeOf(data, item) });
      grew = true;
    }
  }
  return found;
}

/** A renamed option: the field it belongs to, plus every lookup that hands its text on unchanged, as `table/field`. */
function renamedOptions(data, tableId, fieldId, names) {
  const fields = new Set([`${tableId}/${fieldId}`]);
  const lookups = computedFields(data).filter(({ field }) => field.type === "lookup" && ["raw_value", "unique"].includes(field.aggregate));
  for (let size = 0; size !== fields.size;) {
    size = fields.size;
    for (const { tableId: at, field } of lookups) if (fields.has(`${field.from}/${field.select}`)) fields.add(`${at}/${field.id}`);
  }
  return { fields: [...fields], names };
}

/** Conditions store an option by its text, so they follow when it is renamed. */
function renameInLookups(data, { fields, names }) {
  for (const { field } of computedFields(data)) {
    for (const condition of field.where ?? []) {
      const { value } = condition;
      if (value?.type === "constant" && fields.includes(`${field.from}/${condition.field_id}`) && Object.hasOwn(names, value.value)) value.value = names[value.value];
    }
  }
}

/** Formulas that still spell out an old name. The text may mean something else there, so they are pointed out instead of changed. */
function formulasNaming(data, { fields, names }) {
  return computedFields(data)
    .filter(({ tableId, field }) => field.type === "formula" && dependencies(tableId, field).some((used) => fields.includes(used)) && mentionsText(field.expression, Object.keys(names)))
    .map((item) => placeOf(data, item));
}

/** Refuses a field that would end up depending on itself, in the same table or through others. */
export function checkCycle(data, tableId, field) {
  const uses = new Map(computedFields(data).map((item) => [`${item.tableId}/${item.field.id}`, dependencies(item.tableId, item.field)]));
  const start = `${tableId}/${field.id}`;
  uses.set(start, dependencies(tableId, field));
  const seen = new Set();
  const pending = [...uses.get(start)];
  while (pending.length) {
    const key = pending.pop();
    if (key === start) throw new BoardError("这个字段绕了一圈又用到了自己，算不出来");
    if (seen.has(key)) continue;
    seen.add(key);
    pending.push(...(uses.get(key) ?? []));
  }
}

function cleanCell(field, value) {
  if (value == null || value === "") return null;
  if (field.type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > NUMBER_LIMIT) throw new BoardError(`「${field.name}」要填数字`);
    return value;
  }
  if (field.type === "checkbox") return value === true ? true : null;
  if (typeof value !== "string" || value.length > MAX_TEXT) throw new BoardError(`「${field.name}」的内容不合法或太长`);
  if (field.type === "date") {
    const real = /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
    if (!real) throw new BoardError(`「${field.name}」要填日期`);
  }
  if (field.type === "select" && !field.options.includes(value)) throw new BoardError(`「${field.name}」没有「${value}」这个选项`);
  return value;
}

/** What a cell becomes when its field changes type, or null when it has no counterpart. `value` is the old cell, `text` how it was shown. */
function convertCell(field, { value, text, lost }, recordOf) {
  if (lost) return null;
  const shown = text.trim();
  let next = null;
  if (field.type === "text") next = value === false ? null : text;
  else if (field.type === "number") {
    const digits = shown.replace(/[,，\s¥￥$]/g, "");
    next = typeof value === "number" ? value : typeof value === "boolean" || digits === "" || !Number.isFinite(Number(digits)) ? null : Number(digits);
  } else if (field.type === "date") {
    const day = typeof value === "number" ? null : shown.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})(?!\d)/);
    next = day && `${day[1]}-${day[2].padStart(2, "0")}-${day[3].padStart(2, "0")}`;
  } else if (field.type === "checkbox") next = value === true || /^(是|true|yes|1)$/i.test(shown);
  else if (field.type === "select") next = shown;
  else if (field.type === "link") next = recordOf(shown);
  try {
    return cleanCell(field, next);
  } catch {
    return null;
  }
}

/**
 * Opens the tables of one install. Old prices become a table the first time this file is created.
 * The starter price table is added once after that, including when the old price file is still there.
 */
export function openDataTables(dataDir) {
  const saved = priceTables(readPrices(join(dataDir, "prices.json")));
  const tables = openTables(join(dataDir, "tables.json"), { initial: () => saved ?? presetTables() });
  tables.ensurePreset();
  return tables;
}

/**
 * Table definitions and hand-typed rows, next to the boards. Rebuilding the analysis database leaves them alone.
 * `initial` supplies the first definitions and is only asked when this file does not exist yet.
 */
export function openTables(path, { initial = () => null } = {}) {
  let data = read(path);
  let revision = 0;
  let undoable = null;
  const own = (tableId) => {
    const table = data.tables.find((item) => item.id === tableId);
    if (!table) throw new BoardError(SYSTEM_IDS.includes(tableId) ? "系统表的数据来自 Regenic，不能修改" : "这张数据表已经不存在", 404);
    return table;
  };
  /** Applies a change to a copy and keeps it only once it is on disk. */
  const commit = (change) => {
    const next = structuredClone(data);
    const result = change(next);
    mkdirSync(dirname(path), { recursive: true });
    const draft = `${path}.tmp`;
    writeFileSync(draft, JSON.stringify(next));
    renameSync(draft, path);
    data = next;
    revision += 1;
    return result;
  };
  /** Same as commit, and hands back a token that takes the change back while nothing else has changed. */
  const commitUndoable = (change, renamed) => {
    const before = data;
    commit(change);
    undoable = { token: newId("u"), revision, before, renamed };
    return undoable.token;
  };
  if (!data) {
    data = initial() ?? { tables: [], system: {} };
  }
  if (data.rev !== DATA_REV) {
    if (existsSync(path)) copyFileSync(path, `${path}.before-rev-${DATA_REV}`);
    commit((next) => {
      // Fields people deleted after revision 2 stay deleted.
      if ((next.rev ?? 0) < 2) {
        addRunFields(next);
        markPriceHelpers(next);
      }
      scopeStateFields(next);
      next.rev = DATA_REV;
    });
  }
  if ((data.choices_rev ?? 0) < CHOICES_REV) {
    commit((next) => {
      migrateChoiceConstants(next);
    });
  }
  const tableIn = (next, tableId) => next.tables.find((item) => item.id === tableId);

  return {
    get data() {
      return data;
    },
    get revision() {
      return revision;
    },
    createTable(name) {
      const title = cleanName(name, "表名");
      if (data.tables.length >= MAX_TABLES) throw new BoardError(`最多建 ${MAX_TABLES} 张表`);
      const table = {
        id: newId("t"),
        name: title,
        fields: [{ id: newId("f"), name: "名称", type: "text" }, { id: newId("f"), name: "数值", type: "number" }],
        rows: [],
      };
      return commit((next) => {
        checkTableName(next, title);
        next.tables.push(table);
        return table;
      });
    },
    renameTable(tableId, name) {
      own(tableId);
      const title = cleanName(name, "表名");
      commit((next) => {
        checkTableName(next, title, tableId);
        tableIn(next, tableId).name = title;
      });
    },
    removeTable(tableId) {
      const table = own(tableId);
      return commitUndoable((next) => {
        next.tables = next.tables.filter((item) => item.id !== tableId);
        next.removed = { ...next.removed, [tableId]: table.name, ...Object.fromEntries(table.fields.map((field) => [`${tableId}/${field.id}`, field.name])) };
      });
    },
    /** Returns the option names that went back, when the change had renamed any. */
    undo(token) {
      if (!undoable || undoable.token !== token || undoable.revision !== revision) throw new BoardError("后面又有新的修改，不能撤销了");
      const { before, renamed } = undoable;
      undoable = null;
      commit((next) => {
        for (const key of Object.keys(next)) delete next[key];
        Object.assign(next, structuredClone(before));
      });
      return renamed && { fields: renamed.fields, names: Object.fromEntries(Object.entries(renamed.names).map(([from, to]) => [to, from])) };
    },
    /**
     * Adds or changes a field. When the type or the linked table changes, `engine` reads the old cells so they can be converted;
     * the answer then says how many could not be, and carries a token to take the change back.
     * `renamed` lists renamed options for the caller to pass on to the boards, `check` the formulas that still use an old name.
     */
    saveField(tableId, input, schema, engine) {
      const table = schema.get(tableId);
      if (!table) throw new BoardError("这张数据表已经不存在", 404);
      const old = table.byId.get(input?.id);
      const changed = Boolean(old) && !table.system && (old.type !== input.type || (old.type === "link" && old.link_table !== input.link_table));
      const cells = !changed || !engine ? [] : engine.rows(tableId).map((row) => {
        const value = engine.value(tableId, row, old.id);
        const lost = [value].flat().some((item) => item instanceof LinkValue && !engine.resolves(item));
        return { rowId: row.id, value, lost, text: lost || value == null || value === false || value instanceof CellError ? "" : engine.text(value) };
      }).filter((cell) => cell.lost || cell.text.trim());
      if (changed && input.type === "select" && !(input.options ?? []).some((option) => String(option).trim())) {
        input = { ...input, options: [...new Set(cells.map((cell) => cell.text.trim()))].filter((text) => text && text.length <= 60).slice(0, 100) };
      }
      const field = cleanField(input, table, schema);
      const isNew = !table.byId.has(field.id);
      if (isNew && table.fields.filter((item) => !item.system).length >= MAX_FIELDS) throw new BoardError(`一张表最多添加 ${MAX_FIELDS} 个字段`);
      if (field.type === "lookup" || field.type === "formula") checkCycle(data, tableId, field);
      if (changed) {
        const records = new Map();
        // Two records with one name leave no way to tell which was meant.
        if (field.type === "link" && cells.length) for (const { id, text } of engine.options(field.link_table, "", Infinity)) records.set(text.trim(), records.has(text.trim()) ? null : id);
        const stored = STORED_TYPES.includes(field.type);
        const kept = new Map(stored ? cells.map((cell) => [cell.rowId, convertCell(field, cell, (text) => records.get(text) ?? null)]) : []);
        const undo = commitUndoable((next) => {
          const target = tableIn(next, tableId);
          target.fields[target.fields.findIndex((item) => item.id === field.id)] = field;
          for (const row of target.rows) {
            if (kept.get(row.id) == null) delete row.cells[field.id];
            else row.cells[field.id] = kept.get(row.id);
          }
        });
        return { id: field.id, undo, lost: STORED_TYPES.includes(old.type) ? cells.filter((cell) => kept.get(cell.rowId) == null).length : 0 };
      }
      // Editing an option in place renames it, and cells follow. Cells whose option is gone are cleared, which can be undone.
      const choices = field.type === "select" && !isNew ? new Map(old.options.map((option, at) => {
        if (field.options.includes(option)) return [option, option];
        const renamed = field.options.length === old.options.length && !old.options.includes(field.options[at]);
        return [option, renamed ? field.options[at] : null];
      })) : null;
      const lost = choices ? own(tableId).rows.filter((row) => row.cells[field.id] != null && choices.get(row.cells[field.id]) == null).length : 0;
      const names = Object.fromEntries([...(choices ?? [])].filter(([from, to]) => to != null && to !== from));
      const renamed = Object.keys(names).length ? renamedOptions(data, tableId, field.id, names) : null;
      const change = (next) => {
        const target = table.system ? (next.system[tableId] ??= []) : tableIn(next, tableId).fields;
        const at = target.findIndex((item) => item.id === field.id);
        if (at < 0) target.push(field);
        else target[at] = field;
        for (const row of choices ? tableIn(next, tableId).rows : []) {
          const option = choices.get(row.cells[field.id]);
          if (option == null) delete row.cells[field.id];
          else row.cells[field.id] = option;
        }
        if (renamed) renameInLookups(next, renamed);
      };
      const undo = lost ? commitUndoable(change, renamed) : void commit(change);
      const check = renamed ? formulasNaming(data, renamed) : [];
      return { id: field.id, ...(undo ? { undo, lost } : {}), ...(renamed ? { renamed } : {}), ...(check.length ? { check } : {}) };
    },
    removeField(tableId, fieldId, schema) {
      const table = schema.get(tableId);
      const field = table?.byId.get(fieldId);
      if (!field) throw new BoardError("这个字段已经不存在", 404);
      if (field.system) throw new BoardError("来自 Regenic 的字段不能删除");
      if (table.primary.id === fieldId) throw new BoardError("第一个字段用来识别每一行，不能单独删除。可以改名，或删除整张表");
      return commitUndoable((next) => {
        next.removed = { ...next.removed, [`${tableId}/${fieldId}`]: field.name };
        if (table.system) {
          next.system[tableId] = next.system[tableId].filter((item) => item.id !== fieldId);
          return;
        }
        const target = tableIn(next, tableId);
        target.fields = target.fields.filter((item) => item.id !== fieldId);
        for (const row of target.rows) delete row.cells[fieldId];
      });
    },
    addRow(tableId, cells = {}) {
      const table = own(tableId);
      if (table.rows.length >= MAX_ROWS) throw new BoardError(`一张表最多 ${MAX_ROWS} 行`);
      const row = { id: newId("r"), cells: {} };
      writeCells(table, row, cells);
      return commit((next) => {
        tableIn(next, tableId).rows.push(row);
        return row;
      });
    },
    saveRow(tableId, rowId, cells) {
      const table = own(tableId);
      if (!table.rows.some((row) => row.id === rowId)) throw new BoardError("这一行已经不存在", 404);
      return commit((next) => {
        const row = tableIn(next, tableId).rows.find((item) => item.id === rowId);
        writeCells(table, row, cells);
        if (tableId === "t_recipe_prices") syncCurrency(next);
        return row;
      });
    },
    removeRow(tableId, rowId) {
      own(tableId);
      return commitUndoable((next) => {
        const table = tableIn(next, tableId);
        table.rows = table.rows.filter((row) => row.id !== rowId);
      });
    },
    /** Adds the starter price table and amount fields once. Later deletions stay deleted. */
    ensurePreset() {
      if ((data.preset_rev ?? 0) >= 2) return false;
      commit((next) => {
        mergePreset(next);
      });
      return true;
    },
  };
}

function checkTableName(data, name, except) {
  if (data.tables.some((table) => table.name === name && table.id !== except)) throw new BoardError(`已经有一张叫「${name}」的表`);
}

function writeCells(table, row, cells) {
  if (!cells || typeof cells !== "object" || Array.isArray(cells)) throw new BoardError("这一行的内容不合法");
  for (const [fieldId, value] of Object.entries(cells)) {
    const field = table.fields.find((item) => item.id === fieldId);
    if (!field) throw new BoardError("这个字段已经不存在");
    if (!STORED_TYPES.includes(field.type)) throw new BoardError(`「${field.name}」是算出来的，不能直接填`);
    const cell = cleanCell(field, value);
    if (cell == null) delete row.cells[fieldId];
    else row.cells[fieldId] = cell;
  }
}

/** A damaged file is set aside instead of being overwritten, so hand-typed rows can still be recovered. */
function read(path) {
  if (!existsSync(path)) return null;
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    if (!Array.isArray(parsed.tables)) throw new Error("tables");
    return { ...(Number.isInteger(parsed.rev) ? { rev: parsed.rev } : {}), ...(Number.isInteger(parsed.preset_rev) ? { preset_rev: parsed.preset_rev } : {}), ...(Number.isInteger(parsed.choices_rev) ? { choices_rev: parsed.choices_rev } : {}), tables: parsed.tables, system: parsed.system && typeof parsed.system === "object" ? parsed.system : {}, removed: parsed.removed && typeof parsed.removed === "object" ? parsed.removed : {} };
  } catch {
    try {
      renameSync(path, `${path}.damaged-${Date.now()}`);
    } catch {
      // The original stays where it is; the next save replaces it.
    }
    return null;
  }
}
