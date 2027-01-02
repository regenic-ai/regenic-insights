import { ATTRIBUTE_WITHIN } from "./catalog.mjs";
import { fieldType, matches } from "./compute.mjs";
import { CellError, toDate, toText } from "./formula.mjs";
import { BoardError, relativeDays, utcFromZoned } from "./shared.mjs";

/** Operator names of a FilterGroup and the comparison each one shares with lookups and components. */
const COMPARISONS = {
  equals: "==",
  not_equals: "!=",
  contains: "contains",
  not_contains: "not_contains",
  is_empty: "empty",
  is_not_empty: "non_empty",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
};
const RANGED = ["equals", "not_equals", "gt", "gte", "lt", "lte", "between", "is_empty", "is_not_empty"];
const TEXTUAL = ["equals", "not_equals", "contains", "not_contains", "in", "is_empty", "is_not_empty"];
/** What a field can be compared with, by the type its cells end up having. */
export const FILTER_OPERATORS = {
  text: TEXTUAL,
  number: [...RANGED, "in"],
  datetime: RANGED,
  checkbox: ["equals"],
  any: [...new Set([...TEXTUAL, ...RANGED])],
};
const BARE = ["is_empty", "is_not_empty"];
const MAX_CONDITIONS = 20;
const MAX_DEPTH = 3;
const MAX_CHOICES = 50;

export const emptyFilters = () => ({ logic: "and", items: [] });
const isGroup = (item) => Array.isArray(item?.items);

/**
 * Checks a FilterGroup against one dataset and returns only what should be stored.
 * `saved` conditions were accepted when their component was made. A field whose type changed since then finds nothing,
 * which is no reason to refuse the whole chart, so only the field itself has to exist.
 */
export function cleanFilters(input, engine, tableId, { saved = false } = {}) {
  if (input == null) return emptyFilters();
  let count = 0;
  const visit = (group, depth) => {
    if (!isGroup(group) || (group.logic != null && !["and", "or"].includes(group.logic))) throw invalid("筛选要写成“全部满足”或“满足任意一个”的条件组");
    if (depth > MAX_DEPTH) throw invalid(`筛选条件最多嵌套 ${MAX_DEPTH} 层`);
    const items = group.items.map((item) => {
      if (isGroup(item)) return visit(item, depth + 1);
      count += 1;
      if (saved) return engine.field(tableId, item.field_id) && item;
      if (count > MAX_CONDITIONS) throw invalid(`最多 ${MAX_CONDITIONS} 个筛选条件`);
      return cleanCondition(item, engine, tableId);
    }).filter((item) => !isGroup(item) || item.items.length);
    return { logic: group.logic === "or" ? "or" : "and", items };
  };
  return visit(input, 1);
}

function cleanCondition(input, engine, tableId) {
  if (typeof input?.field_id !== "string" || !input.field_id) throw invalid("有一个筛选条件还没有选字段");
  const field = engine.field(tableId, input.field_id);
  const type = fieldType(engine.schema, tableId, field.id);
  const allowed = FILTER_OPERATORS[type] ?? FILTER_OPERATORS.any;
  if (!allowed.includes(input.operator)) throw invalid(`「${field.name}」不能用这种方式筛选`);
  const condition = { field_id: field.id, operator: input.operator };
  if (BARE.includes(input.operator)) return condition;
  return { ...condition, value: cleanValue(input.operator, input.value, type, field) };
}

function cleanValue(operator, value, type, field) {
  if (operator === "in") {
    if (!Array.isArray(value) || !value.length || value.length > MAX_CHOICES) throw invalid(`「${field.name}」要选 1 到 ${MAX_CHOICES} 个值`);
    return [...new Set(value.map((item) => single(item, type, field)))];
  }
  if (operator === "between") {
    if (!Array.isArray(value) || value.length !== 2) throw invalid(`「${field.name}」要填开始和结束两个值`);
    const [from, to] = value.map((item) => single(item, type, field));
    if (type === "number" ? from > to : Date.parse(from) > Date.parse(to)) throw invalid(`「${field.name}」的开始值不能大于结束值`);
    return [from, to];
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (type !== "datetime" || operator !== "equals" || !ATTRIBUTE_WITHIN.includes(value.relative)) throw invalid(`「${field.name}」的相对时间不合法`);
    return { relative: value.relative };
  }
  return single(value, type, field);
}

function single(value, type, field) {
  if (type === "checkbox") {
    if (typeof value !== "boolean") throw invalid(`「${field.name}」要选是或否`);
    return value;
  }
  if (type === "number") {
    const number = typeof value === "string" && value.trim() ? Number(value) : value;
    if (typeof number !== "number" || !Number.isFinite(number)) throw invalid(`「${field.name}」要填数字`);
    return number;
  }
  if (type === "datetime") {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(T.+)?$/.test(value) || Number.isNaN(Date.parse(value))) throw invalid(`「${field.name}」要填日期`);
    return value;
  }
  if (!["string", "number", "boolean"].includes(typeof value) || String(value).trim() === "") throw invalid(`「${field.name}」还没有填值`);
  if (String(value).length > 200) throw invalid(`「${field.name}」的筛选值最长 200 个字`);
  return value;
}

/** Returns a test for the rows of one table. Relative times are worked out here, in the time zone of the query. */
export function testFilters(engine, tableId, group) {
  if (!group?.items?.length) return () => true;
  const tests = group.items.map((item) => (isGroup(item) ? testFilters(engine, tableId, item) : testCondition(engine, tableId, item)));
  return group.logic === "or" ? (row) => tests.some((test) => test(row)) : (row) => tests.every((test) => test(row));
}

function testCondition(engine, tableId, condition) {
  const field = engine.field(tableId, condition.field_id);
  const { operator, value } = condition;
  const read = (row) => readAs(engine.value(tableId, row, field.id), condition.as, engine.timezone);
  const compare = (comparison, wanted) => (row) => matches(read(row), comparison, wanted, engine.timezone);
  if (value?.relative) {
    const [from, to] = relativeDays(value.relative, engine.timezone, engine.now).map((day) => Date.parse(utcFromZoned(day.year, day.month, day.day, engine.timezone)));
    return (row) => {
      const at = read(row);
      return at instanceof Date && at.getTime() >= from && at.getTime() < to;
    };
  }
  if (operator === "in") {
    const tests = value.map((item) => compare("==", item));
    return (row) => tests.some((test) => test(row));
  }
  if (operator === "between") {
    const [least, most] = [compare(">=", value[0]), compare("<=", value[1])];
    return (row) => least(row) && most(row);
  }
  return compare(COMPARISONS[operator], value);
}

/** Connector fields nobody described arrive as text. A condition can say what to read them as; text that does not fit matches nothing. */
function readAs(value, kind, timezone) {
  if (!kind) return value;
  if (kind === "text") return value instanceof CellError ? value.message : value;
  if (value == null || value instanceof CellError) return value;
  const text = toText(value, timezone).trim();
  if (kind === "number") return typeof value === "number" ? value : /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text) ? Number(text) : new CellError("不是数字");
  if (value instanceof Date) return value;
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/.test(text)) return new CellError("不是日期");
  return toDate(text, timezone);
}

/** Every condition of a group, however deep. */
export function conditionsOf(group) {
  return (group?.items ?? []).flatMap((item) => (isGroup(item) ? conditionsOf(item) : [item]));
}

/** All groups must hold. Empty ones are left out, so the answer stays readable. */
export function allOf(...groups) {
  const items = groups.filter((group) => group?.items?.length).flatMap((group) => (group.logic === "and" || group.items.length === 1 ? group.items : [group]));
  return { logic: "and", items };
}

function invalid(message) {
  return new BoardError(message, 400, "invalid_filter");
}
