import { BOARD_FILTERS, matches } from "./compute.mjs";
import { testFilters } from "./filters.mjs";
import { CellError, isBlank, LinkValue, SelectValue, toText } from "./formula.mjs";
import { addGrain, BoardError, bucketStart, enumerateBuckets, isoDate, nearestRank, pageStart, zonedParts } from "./shared.mjs";
import { cleanFormat } from "./tables.mjs";

/** `COUNT_DISTINCT` is offered by the dataset query only; saved components use the ones listed here. */
export const ROLLUPS = ["SUM", "AVERAGE", "MAX", "MIN", "MEDIAN", "P90"];
const ROLLUP_NAMES = { SUM: "", AVERAGE: "（平均）", MAX: "（最大）", MIN: "（最小）", MEDIAN: "（中位数）", P90: "（P90）", COUNT_DISTINCT: "（去重计数）" };
const GRAINS = ["day", "week", "month"];
const PRESENTATIONS = ["number", "bar", "line", "pie", "table"];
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
const MAX_GROUPS = 400;
const PAGE_ROWS = 50;
const EMPTY_KEY = "(空)";
const ERROR_KEY = "(算不出)";

const fieldId = (value) => typeof value === "string" && value.length > 0 && value.length <= 200;

/** Shape only. Whether the table and fields still exist is answered when the component is computed, so a board can always be saved. */
export function normalizeTableComponent(input) {
  if (!fieldId(input.table)) throw new BoardError("请选择数据表");
  if (!PRESENTATIONS.includes(input.presentation)) throw new BoardError("数据表组件只能是指标卡、柱状图、折线图、饼图或表格");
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
  if (input.presentation === "number" && (groups.length || series.length > 1)) throw new BoardError("指标卡只显示一个数，不能分组");
  if (input.presentation !== "number" && !groups.length) throw new BoardError("请选择按哪个字段分组");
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
    ...(input.time_field != null ? { time_field: input.time_field } : {}),
    ...(format ? { number_format: format } : {}),
  };
}

/** Rows the component is about: board time range, channel and recipe first, then the component's own conditions. */
export function selectTableRows(engine, component, filter, range) {
  const table = engine.table(component.table);
  const notes = [];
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
  if (!timeField) notes.push("不按时间筛选");
  for (const [field, column, label] of BOARD_FILTERS) {
    if (!filter[field]) continue;
    if (table.scope.includes(column)) rows = rows.filter((row) => row.raw[column] === filter[field]);
    else notes.push(`${label}筛选不作用在这个组件上`);
  }
  const conditions = component.filter?.conditions ?? [];
  for (const condition of conditions) engine.field(table.id, condition.field_id);
  if (conditions.length) {
    const any = component.filter.conjunction === "or";
    const test = (row) => (condition) => matches(engine.value(table.id, row, condition.field_id), OPERATORS[condition.operator], condition.value, engine.timezone);
    rows = rows.filter((row) => (any ? conditions.some(test(row)) : conditions.every(test(row))));
  }
  if (component.filters) rows = rows.filter(testFilters(engine, table.id, component.filters));
  return { table, rows, notes, timeField };
}

function columnsOf(engine, component) {
  if (component.count_all) return [{ key: `${component.id}:0`, label: "记录数", rollup: "COUNT", format: component.number_format ?? null }];
  return component.series.map((item, index) => {
    const field = engine.field(component.table, item.field_id);
    return {
      key: `${component.id}:${index}`,
      label: field.name + ROLLUP_NAMES[item.rollup],
      rollup: item.rollup,
      field_id: item.field_id,
      format: component.number_format ?? field.format ?? null,
      ...(field.unit && !component.number_format ? { unit: field.unit } : {}),
    };
  });
}

const adds = (column) => column.rollup === "COUNT" || column.rollup === "SUM";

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

/**
 * Splits rows by one field and sorts. Charts keep `limit` groups, and the rest go to "other"; tables keep all and start from the newest day.
 * Only charts fill in the days without rows, so their axis stays continuous; a table lists the groups that have rows.
 */
function split(engine, tableId, group, rows, columns, { limit = Infinity, range, timeField, fill = true, fold = true }) {
  const field = engine.field(tableId, group.field_id);
  const found = new Map();
  let dated = false;
  for (const row of rows) {
    const value = engine.value(tableId, row, field.id);
    if (value instanceof Date) dated = true;
    const { key, label } = groupKey(engine, value, group.grain);
    const current = found.get(key);
    if (current) current.records.push(row);
    else found.set(key, { key, label, records: [row] });
  }
  const timeline = dated || field.type === "datetime" || field.type === "date";
  if (fill && timeline) {
    // The board's own time field draws every day of the range, including days without rows.
    if (field.id === timeField) {
      for (const bucket of enumerateBuckets(range, group.grain ?? "day")) if (!found.has(bucket.key)) found.set(bucket.key, { key: bucket.key, label: bucket.label, records: [] });
    } else fillTimeline(found, group.grain ?? "day");
    if (found.size > MAX_GROUPS) throw new BoardError(`按这个粒度会超过 ${MAX_GROUPS} 个分组，请换更粗的粒度或缩短时间`);
  }
  const sort = group.sort ?? (timeline ? { type: "group", order: limit === Infinity ? "desc" : "asc" } : { type: "value", order: "desc" });
  const sign = sort.order === "asc" ? 1 : -1;
  // Same rule as the built-in measures: a group that has no value at all is not drawn.
  const shown = [...found.values()].filter((item) => timeline || columns.some((column) => measureRows(engine, tableId, column, item.records).value != null));
  const scored = shown.map((item) => ({ ...item, score: sort.type === "value" ? measureRows(engine, tableId, columns[0], item.records).value : null }));
  const byLabel = (left, right) => left.label.localeCompare(right.label, "zh", { numeric: true }) || left.key.localeCompare(right.key);
  scored.sort((left, right) => {
    if (sort.type === "group") return sign * byLabel(left, right);
    if (left.score == null || right.score == null) return (left.score == null) - (right.score == null) || byLabel(left, right);
    return sign * (left.score - right.score) || byLabel(left, right);
  });
  if (timeline || scored.length <= limit) return { items: scored, timeline };
  // Rates, medians and percentiles cannot be folded: keep the first groups and leave the rest off the chart.
  if (fold === false) return { items: scored.slice(0, limit), timeline };
  // The groups past the chart's limit stay in "other" and are summarised the same way, including an average, a maximum or a minimum.
  const rest = scored.slice(limit - 1).flatMap((item) => item.records);
  return { items: [...scored.slice(0, limit - 1), { key: "other", label: "其他", records: rest }], timeline };
}

function fillTimeline(found, grain) {
  const days = [...found.keys()].filter((key) => /^\d{4}-\d{2}/.test(key)).sort();
  if (days.length < 2) return;
  const [year, month, day = 1] = days[0].split("-").map(Number);
  let cursor = { year, month, day };
  for (let step = 0; step <= MAX_GROUPS; step += 1) {
    const key = grain === "month" ? isoDate(cursor).slice(0, 7) : isoDate(cursor);
    if (key >= days.at(-1)) return;
    if (!found.has(key)) found.set(key, { key, label: key, records: [] });
    cursor = addGrain(cursor, grain);
  }
}

const cell = (key, label, measured) => ({ key, label, value: measured.value, style: measured.style });

/** One pass shared by drawing and drilling down, so a detail list always matches the number that was clicked. */
function arrange(engine, component, filter, range) {
  const { table, rows, notes, timeField } = selectTableRows(engine, component, filter, range);
  const columns = columnsOf(engine, component);
  const failed = unusableNote(engine, table.id, columns, rows);
  if (failed) notes.push(failed);
  const unpriced = unpricedNote(engine, table.id, columns, rows);
  if (unpriced) notes.push(unpriced);
  const [first, second] = component.group_by ?? [];
  const base = { table, columns, note: notes.join(" "), rows };
  if (!first) return base;
  const wide = component.presentation === "table";
  const outer = split(engine, table.id, first, rows, columns, { range, timeField, limit: wide ? Infinity : 8, fill: !wide, fold: component.fold !== false });
  base.groups = outer.items;
  base.groupLabel = engine.field(table.id, first.field_id).name;
  if (!second) return base;
  base.groupLabel += ` / ${engine.field(table.id, second.field_id).name}`;
  if (wide) {
    base.groups = outer.items.flatMap((group) => split(engine, table.id, second, group.records, columns, { range, timeField: "", fill: false }).items
      .map((item) => ({ key: JSON.stringify([group.key, item.key]), label: `${group.label} / ${item.label}`, records: item.records })));
    return base;
  }
  // Second-level groups are chosen once for the whole chart, so a colour means the same thing in every column.
  const inner = split(engine, table.id, second, rows, columns, { range, timeField: "", limit: 8, fold: component.fold !== false });
  const place = new Map(inner.items.flatMap((item, index) => item.records.map((row) => [row, index])));
  base.inner = inner.items.map((item, index) => ({ key: `${component.id}:g${index}`, label: item.label }));
  base.groups = outer.items.map((group) => {
    const parts = inner.items.map(() => []);
    for (const row of group.records) if (place.has(row)) parts[place.get(row)].push(row);
    return { ...group, parts };
  });
  return base;
}

/** `offset` picks the page of a table; the other shapes are always drawn whole. */
export function queryTableComponent(engine, component, filter, range, offset) {
  let view;
  try {
    view = arrange(engine, component, filter, range);
  } catch (error) {
    // One component that lost its table or field must not take the rest of the board down.
    if (error instanceof BoardError) return { presentation: component.presentation, style: "empty", error: error.message };
    throw error;
  }
  const { table, columns, groups, inner } = view;
  const [column] = columns;
  const published = (inner ? inner.map((item) => ({ ...item, format: column.format, ...(column.unit ? { unit: column.unit } : {}) })) : columns.map(({ key, label, format, unit }) => ({ key, label, format, ...(unit ? { unit } : {}) })));
  const result = { presentation: component.presentation, style: "value", columns: published, ...(view.note ? { note: view.note } : {}), ...(groups ? { group_label: view.groupLabel } : {}) };
  if (component.presentation === "number") {
    const { value, style } = measureRows(engine, table.id, column, view.rows);
    return { ...result, value, style };
  }
  /** Lines of a chart: second-level groups, or one per counted field. */
  const lines = inner
    ? inner.map((item, index) => ({ ...item, at: (group) => measureRows(engine, table.id, column, group.parts[index]) }))
    : columns.map((item) => ({ key: item.key, label: item.label, at: (group) => measureRows(engine, table.id, item, group.records) }));
  if (component.presentation === "line") {
    return { ...result, series: lines.map((line) => ({ key: line.key, label: line.label, points: groups.map((group) => cell(group.key, group.label, line.at(group))) })) };
  }
  const paged = component.presentation === "table";
  const start = paged ? pageStart(offset, groups.length, PAGE_ROWS) : 0;
  const drawn = (paged ? groups.slice(start, start + PAGE_ROWS) : groups).map((group) => ({
    ...cell(group.key, group.label, measureRows(engine, table.id, column, group.records)),
    ...(lines.length > 1 || inner ? { series: lines.map((line) => cell(line.key, line.label, line.at(group))) } : {}),
  }));
  if (paged) {
    // Bars behind the rows are compared with the whole table, so a page does not change their length.
    const most = groups.reduce((max, group) => Math.max(max, measureRows(engine, table.id, column, group.records).value ?? 0), 0);
    return { ...result, rows: drawn, total: groups.length, offset: start, limit: PAGE_ROWS, most };
  }
  return { ...result, buckets: drawn, ...(inner && adds(column) ? { stacked: true } : {}) };
}

export function locateTableRows(engine, component, filter, range, key, seriesKey) {
  const { table, columns, groups, inner, rows } = arrange(engine, component, filter, range);
  const group = groups ? groups.find((item) => item.key === key) : { records: rows };
  if (!group) return [];
  const part = inner ? inner.findIndex((item) => item.key === seriesKey) : -1;
  const column = columns.find((item) => item.key === seriesKey) ?? columns[0];
  const records = measureRows(engine, table.id, column, part >= 0 ? group.parts[part] : group.records).records;
  return records.map((row) => toDetail(engine, table, row, column));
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
