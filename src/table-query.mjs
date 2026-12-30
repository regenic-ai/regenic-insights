import { matches } from "./compute.mjs";
import { testFilters } from "./filters.mjs";
import { CellError, isBlank, LinkValue, SelectValue, toText } from "./formula.mjs";
import { cleanExtras } from "./component-extras.mjs";
import { BoardError, bucketStart, isoDate, nearestRank, zonedParts } from "./shared.mjs";
import { cleanFormat } from "./tables.mjs";

/** `COUNT_DISTINCT` is offered by the dataset query only; saved components use the ones listed here. */
export const ROLLUPS = ["SUM", "AVERAGE", "MAX", "MIN", "MEDIAN", "P90"];
export const ROLLUP_NAMES = { SUM: "", AVERAGE: "（平均）", MAX: "（最大）", MIN: "（最小）", MEDIAN: "（中位数）", P90: "（P90）", COUNT_DISTINCT: "（去重计数）" };
const GRAINS = ["day", "week", "month"];
const PRESENTATIONS = ["number", "progress", "bar", "line", "pie", "table", "pivot"];
/** Names follow the dashboard filters of Feishu Base; the right side is the comparison shared with lookups. */
const OPERATORS = {
  is: "==",
  isNot: "!=",
  contains: "contains",
  doesNotContain: "not_contains",
  isEmpty: "empty",
  isNotEmpty: "non_empty",
  isGreater: ">",
  isGreaterEqual: ">=",
  isLess: "<",
  isLessEqual: "<=",
};
const MAX_CONDITIONS = 10;
const EMPTY_KEY = "(空)";
const ERROR_KEY = "(算不出)";

const fieldId = (value) => typeof value === "string" && value.length > 0 && value.length <= 200;

/** Shape only. Whether the table and fields still exist is answered when the component is computed, so a board can always be saved. */
export function normalizeTableComponent(input) {
  if (!fieldId(input.table)) throw new BoardError("请选择数据表");
  if (!PRESENTATIONS.includes(input.presentation)) throw new BoardError("数据表组件只能是指标卡、进度、柱状图、折线图、饼图、表格或透视表");
  const series = input.series ?? [];
  if (!Array.isArray(series) || series.some((item) => !fieldId(item?.field_id) || !ROLLUPS.includes(item.rollup))) throw new BoardError("统计的字段不合法");
  const countAll = input.count_all === true;
  if (countAll === series.length > 0) throw new BoardError("统计记录数和统计字段要选其中一种");
  if (series.length > (input.presentation === "table" ? 8 : 4)) throw new BoardError(input.presentation === "table" ? "一张表最多统计 8 个字段" : "一张图最多统计 4 个字段");
  const groups = input.group_by ?? [];
  if (!Array.isArray(groups) || groups.length > 2 || groups.some((group) => !fieldId(group?.field_id) || (group.grain != null && !GRAINS.includes(group.grain)))) {
    throw new BoardError("最多按 2 个字段分组");
  }
  if (groups.length === 2 && groups[0].field_id === groups[1].field_id) throw new BoardError("两个分组不能是同一个字段");
  for (const { sort } of groups) {
    if (sort != null && !(["group", "value"].includes(sort.type) && ["asc", "desc"].includes(sort.order))) throw new BoardError("分组的排序不合法");
  }
  const single = input.presentation === "number" || input.presentation === "progress";
  if (single && (groups.length || series.length > 1)) throw new BoardError("指标卡只显示一个数，不能分组");
  if (!single && !groups.length) throw new BoardError("请选择按哪个字段分组");
  const across = input.pivot_by;
  if ((input.presentation === "pivot") !== (across != null)) throw new BoardError("透视表要选行和列两边的字段");
  if (across && (!fieldId(across.field_id) || (across.grain != null && !GRAINS.includes(across.grain)) || groups.some((group) => group.field_id === across.field_id))) throw new BoardError("透视表的行和列不能用同一个字段");
  if (input.presentation === "pie" && (groups.length > 1 || series.length > 1)) throw new BoardError("饼图只能统计一个字段、按一个字段分组");
  if (input.presentation === "pie" && series.length && series[0].rollup !== "SUM") throw new BoardError("饼图只能用记录数或求和");
  if (["bar", "line"].includes(input.presentation) && groups.length === 2 && series.length > 1) throw new BoardError("按两个字段分组时只能统计一个字段");
  const filter = input.filter ?? {};
  const conditions = filter.conditions ?? [];
  if (!Array.isArray(conditions) || conditions.length > MAX_CONDITIONS) throw new BoardError(`最多 ${MAX_CONDITIONS} 个筛选条件`);
  for (const condition of conditions) {
    if (!fieldId(condition?.field_id) || !Object.hasOwn(OPERATORS, condition.operator)) throw new BoardError("筛选条件不合法");
    const bare = condition.operator === "isEmpty" || condition.operator === "isNotEmpty";
    if (!bare && !(["string", "number", "boolean"].includes(typeof condition.value) && condition.value !== "" && String(condition.value).length <= 200)) throw new BoardError("有一个筛选条件还没有填值");
  }
  if (input.view_id != null && typeof input.view_id !== "string") throw new BoardError("视图不合法");
  if (input.time_field != null && typeof input.time_field !== "string") throw new BoardError("时间字段不合法");
  const { format } = cleanFormat(input.number_format);
  return {
    id: input.id,
    // Empty means the page names it after what it shows, so the name follows later changes.
    title: typeof input.title === "string" ? input.title.trim() : "",
    table: input.table,
    ...(input.view_id ? { view_id: input.view_id } : {}),
    presentation: input.presentation,
    ...(countAll ? { count_all: true } : { series: series.map((item) => ({ field_id: item.field_id, rollup: item.rollup })) }),
    ...(groups.length
      ? { group_by: groups.map((group) => ({ field_id: group.field_id, ...(group.grain ? { grain: group.grain } : {}), ...(group.sort ? { sort: { type: group.sort.type, order: group.sort.order } } : {}) })) }
      : {}),
    ...(conditions.length
      ? {
          filter: {
            conjunction: filter.conjunction === "or" ? "or" : "and",
            conditions: conditions.map((condition) => ({
              field_id: condition.field_id,
              operator: condition.operator,
              ...(condition.operator === "isEmpty" || condition.operator === "isNotEmpty" ? {} : { value: condition.value }),
            })),
          },
        }
      : {}),
    ...(across ? { pivot_by: { field_id: across.field_id, ...(across.grain ? { grain: across.grain } : {}) } } : {}),
    ...(input.time_field != null ? { time_field: input.time_field } : {}),
    ...(format ? { number_format: format } : {}),
    ...cleanExtras(input, { measures: countAll ? 1 : series.length, grouped: groups.length > 0 }),
  };
}

/** Rows inside the time range that meet every condition. Notes about what does not apply are the caller's business. */
export function selectTableRows(engine, component, range) {
  const table = engine.table(component.table);
  const timeField = component.time_field ?? table.time ?? "";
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
  const conditions = component.filter?.conditions ?? [];
  for (const condition of conditions) engine.field(table.id, condition.field_id);
  if (conditions.length) {
    const any = component.filter.conjunction === "or";
    const test = (row) => (condition) => matches(engine.value(table.id, row, condition.field_id), OPERATORS[condition.operator], condition.value, engine.timezone);
    rows = rows.filter((row) => (any ? conditions.some(test(row)) : conditions.every(test(row))));
  }
  if (component.filters) rows = rows.filter(testFilters(engine, table.id, component.filters));
  return rows;
}

export function measureRows(engine, tableId, column, rows) {
  if (column.rollup === "COUNT") return { value: rows.length, style: rows.length ? "value" : "zero", records: rows };
  if (column.rollup === "COUNT_DISTINCT") {
    const records = rows.filter((row) => {
      const value = engine.value(tableId, row, column.field_id);
      return !(value instanceof CellError) && !isBlank(value);
    });
    const distinct = new Set(records.map((row) => distinctKey(engine.value(tableId, row, column.field_id), engine)));
    return { value: distinct.size, style: distinct.size ? "value" : "zero", records };
  }
  let count = 0;
  let result = null;
  const records = [];
  const samples = [];
  for (const row of rows) {
    const value = numeric(engine.value(tableId, row, column.field_id));
    if (value == null) continue;
    records.push(row);
    samples.push(value);
    count += 1;
    if (result == null) result = value;
    else if (column.rollup === "MAX") result = Math.max(result, value);
    else if (column.rollup === "MIN") result = Math.min(result, value);
    else result += value;
  }
  if (column.rollup === "MEDIAN" || column.rollup === "P90") {
    const ranked = nearestRank(samples, column.rollup === "P90" ? 90 : 50);
    return ranked == null ? { value: null, style: "empty", records } : { value: ranked, style: "value", records };
  }
  if (result == null) return { value: null, style: "empty", records };
  return { value: column.rollup === "AVERAGE" ? result / count : result, style: "value", records };
}

function distinctKey(value, engine) {
  if (value instanceof LinkValue) return value.id;
  if (value instanceof SelectValue) return value.code;
  return value instanceof Date ? value.getTime() : toText(value, engine.timezone);
}

function numeric(value) {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim())) return Number(value);
  return null;
}

/** A partial amount must not look complete when some tokens have no price. */
export function unpricedNote(engine, tableId, columns, rows) {
  const flag = tableId === "work_runs" ? "amount_unpriced" : tableId === "conversations" ? "conversation_amount_unpriced" : "";
  if (!flag || !columns.some((column) => String(column.field_id || "").includes("amount"))) return "";
  if (!engine.schema.get(tableId)?.byId.has(flag)) return "";
  const hit = rows.some((row) => {
    const value = engine.value(tableId, row, flag);
    return typeof value === "number" && value > 0;
  });
  return hit ? "有未定价的 token，金额只含已经定价的部分。" : "";
}

/** Blank cells are left out in silence; cells that hold something unusable are counted and reported. */
export function unusableNote(engine, tableId, columns, rows) {
  let failed = 0;
  let sample = "";
  for (const row of rows) {
    for (const column of columns) {
      if (column.rollup === "COUNT" || column.rollup === "COUNT_DISTINCT") continue;
      const value = engine.value(tableId, row, column.field_id);
      if (isBlank(value) || numeric(value) != null) continue;
      failed += 1;
      if (!sample) sample = value instanceof CellError ? value.message : `「${toText(value).slice(0, 20)}」不是数字`;
      break;
    }
  }
  return failed ? `有 ${failed.toLocaleString("zh-CN")} 行算不出数字，没有计入：${sample}。` : "";
}

export function groupKey(engine, value, grain) {
  if (value instanceof CellError) return { key: ERROR_KEY, label: ERROR_KEY };
  if (isBlank(value)) return { key: EMPTY_KEY, label: EMPTY_KEY };
  if (value instanceof Date) {
    const start = bucketStart(zonedParts(value, engine.timezone), grain ?? "day");
    const key = grain === "month" ? isoDate(start).slice(0, 7) : isoDate(start);
    return { key, label: key };
  }
  if (value instanceof LinkValue) return { key: value.id, label: value.text };
  if (value instanceof SelectValue) return { key: value.code, label: value.text };
  return { key: toText(value, engine.timezone), label: toText(value, engine.timezone) };
}

export function toDetail(engine, table, row, column) {
  const at = table.time ? row.raw[table.time] : null;
  const thread = row.raw.thread_id ?? null;
  const own = { run: ["run", row.id], thread: ["thread", row.id], message: ["message", row.id] }[table.target];
  const [target, recordId] = own ?? (thread ? ["thread", thread] : ["", ""]);
  const label = table.id === "work_runs"
    ? engine.text(engine.value(table.id, row, "thread_id")) || engine.text(engine.value(table.id, row, "status"))
    : engine.text(engine.value(table.id, row, table.primary.id));
  return {
    key: row.id,
    target,
    record_id: recordId,
    ...(thread ? { thread_id: thread } : {}),
    label: label || row.id,
    at,
    value: column.field_id ? numeric(engine.value(table.id, row, column.field_id)) : null,
    ...(column.field_id ? { format: column.format } : {}),
  };
}
