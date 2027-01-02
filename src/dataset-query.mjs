import { createHash } from "node:crypto";
import { ATTRIBUTE_WITHIN, FAILED_NOTE } from "./catalog.mjs";
import { arrangeAxes } from "./axes.mjs";
import { fieldType, isUnnamed } from "./compute.mjs";
import { choiceName, fieldName } from "./datasets.mjs";
import { allOf, cleanFilters, conditionsOf, emptyFilters } from "./filters.mjs";
import { MEASURE_TIME } from "./measure-table.mjs";
import { resolveMeasure } from "./measures.mjs";
import { allow, LOCAL } from "./permissions.mjs";
import { sortRecords } from "./record-list.mjs";
import { testSelections } from "./selections.mjs";
import { BoardError, enumerateBuckets, relativeDays, utcFromZoned } from "./shared.mjs";
import { groupKey, measureRows, selectTableRows, toDetail, unpricedNote, unusableNote } from "./table-query.mjs";
import { cleanView, degradeView } from "./views.mjs";

const GRAINS = ["day", "week", "month"];
const MAX_MEASURES = 8;
const MAX_LIMIT = 500;
const PREVIEW_ROWS = 20;
const DEFAULT_COLUMNS = 8;
const DETAIL_ROWS = 50;
/** Blank buckets are only added while the whole answer stays below this many rows. */
const MAX_FILLED = 4000;
const TIME = "time";
const OTHER = "other";

/**
 * Answers one QueryRequest on any dataset. Without measures it lists records, with measures it groups and summarises them.
 * `viewOf` finds a saved view; `freshness` says how new the records are.
 */
export function queryDataset(engine, request, options = {}) {
  const plan = planOf(engine, request, options);
  return plan.measures.length ? summarise(engine, plan, options) : listRecords(engine, plan, options);
}

/**
 * The records behind one number of the same request. `drilldown` names the row (`key`, as returned in `_key`) and the measure;
 * without a key it is everything counted in the totals.
 */
export function drilldown(engine, request, options = {}) {
  const plan = planOf(engine, request, options);
  const { key = null, measure: wanted = plan.measures[0]?.id, search = "", offset: from, limit: size } = request.drilldown ?? {};
  const at = plan.measures.findIndex((item) => item.id === wanted);
  if (at < 0) throw new BoardError("要查看明细的指标不在这次查询里", 400, "invalid_measure");
  const { table } = plan;
  const measure = plan.measures[at];
  // Grouped exactly like the numbers were, so "other" holds the same records here.
  const rows = key == null ? rowsOf(engine, plan, measure) : arrange(engine, plan).groups.find((group) => group.key === key)?.rows[at] ?? [];
  const records = measureRows(engine, table.id, measure.column, rows).records;
  const sorted = table.time ? sortRecords(engine, table.id, records, [{ field_id: table.time, direction: "desc" }]) : records;
  const text = String(search).trim().toLowerCase().slice(0, 100);
  const items = sorted.map((row) => toDetail(engine, table, row, measure.column)).filter((item) => !text || item.label.toLowerCase().includes(text));
  const offset = whole(from, 0, Infinity, 0);
  const limit = whole(size, 1, 100, DETAIL_ROWS);
  return { dataset_id: table.id, measure: measure.id, label: measure.label, items: items.slice(offset, offset + limit), total: items.length, offset, limit, ...(offset + limit < items.length ? { next_offset: offset + limit } : {}) };
}

/**
 * Lays the records of a saved component out on its axes. Charts, tables, pivots, their details and their exports are all read from this,
 * and it goes through the same plan as any other request.
 */
export function openGroups(engine, request, { axes, ...options }) {
  const plan = planOf(engine, request, { ...options, saved: true });
  const selected = plan.measures.map((measure) => rowsOf(engine, plan, measure));
  const range = plan.time && { from: plan.time.from, to: plan.time.to, timezone: engine.timezone };
  return { plan, selected, cells: arrangeAxes(engine, plan.table.id, axes, selected, plan.measures.map((measure) => measure.column), range) };
}

/** The records of a saved list, in its order. */
export function openRecords(engine, request, { sorts, ...options }) {
  const plan = planOf(engine, request, { ...options, saved: true });
  return { plan, rows: sortRecords(engine, plan.table.id, rowsOf(engine, plan, null), sorts) };
}

/** Checks the request once, and settles everything the answer depends on. A `saved` component was checked when it was made. */
function planOf(engine, request, { viewOf = () => null, locale = "zh", preview = false, saved = false, access = LOCAL, tests = [] }) {
  if (!request || typeof request !== "object") throw invalid("查询不合法");
  allow(request.permission_context == null || request.permission_context === access.kind ? access : null, "view");
  const view = viewFor(engine, request, viewOf);
  const id = request.dataset_id ?? view?.dataset_id;
  if (typeof id !== "string" || !id) throw invalid("请选择数据集");
  if (view && view.dataset_id !== id) throw invalid("视图不属于这个数据集");
  const table = engine.table(id);
  const time = timeOf(engine, table, request.time, view, saved);
  const ids = listOf(request.measures, MAX_MEASURES, "指标");
  const measures = ids.map((item) => {
    const measure = resolveMeasure(engine, id, item, locale, saved);
    const own = MEASURE_TIME[id];
    const builtIn = Boolean(measure.spec.table);
    if (builtIn && time && measure.spec.time_field !== "" && time.field !== own) throw new BoardError(`「${measure.label}」固定按「${table.byId.get(own).name}」统计，不能换时间字段`, 400, "invalid_measure");
    if (time?.grain && measure.spec.time_field === "") throw new BoardError(`「${measure.label}」看的是现在，不能按时间拆分`, 400, "invalid_measure");
    const [series] = measure.spec.series ?? [];
    return { ...measure, column: series ? { rollup: series.rollup, field_id: series.field_id, format: measure.number_format ?? null } : { rollup: "COUNT" } };
  });
  const dimensions = listOf(request.dimensions ?? view?.group_by, 2, "分组字段").map((item) => engine.field(id, item));
  if (dimensions.length && !measures.length) throw invalid("按字段分组时至少要选一个指标");
  if (time?.grain && dimensions.length > 1) throw invalid("按时间拆分时最多再选一个分组字段");
  const { group: global, ignored } = applicable(request.global_filters, table);
  const filters = allOf(view?.filters, cleanFilters(request.filters, engine, id, { saved }), cleanFilters(global, engine, id, { saved }));
  for (const condition of conditionsOf(filters)) engine.field(id, condition.field_id);
  return {
    request, view, table, time, measures, dimensions, filters, ignored, locale, tests,
    missing_fields: view?.missing_fields ?? [],
    search: searchOf(engine, table, request, view),
    sorts: sortsOf(request, view),
    limit: whole(request.limit, 1, preview ? PREVIEW_ROWS : MAX_LIMIT, Math.min(view?.page_size ?? DETAIL_ROWS, preview ? PREVIEW_ROWS : MAX_LIMIT)),
    offset: whole(request.offset, 0, Infinity, 0),
  };
}

function viewFor(engine, request, viewOf) {
  if (request.view) return cleanView({ ...request.view, dataset_id: request.view.dataset_id ?? request.dataset_id, name: request.view.name?.trim?.() || "预览" }, engine);
  if (request.view_id == null) return null;
  const view = viewOf(request.view_id);
  if (!view) throw new BoardError("这个视图已经不存在", 404, "view_not_found");
  return degradeView(view, engine);
}

/** `{ from, to }` or `{ relative }`, with a field and a grain. Relative days are worked out in the time zone of the query. */
function timeOf(engine, table, time, view, saved) {
  if (time == null) return null;
  const field = engine.field(table.id, time.field || view?.time_field || table.time || missingTime(table));
  if (!saved && fieldType(engine.schema, table.id, field.id) !== "datetime") throw invalid(`「${field.name}」不是时间字段`);
  if (time.grain != null && !GRAINS.includes(time.grain)) throw invalid("时间粒度只能是日、周或月");
  let { from, to } = time;
  if (time.relative) {
    if (!ATTRIBUTE_WITHIN.includes(time.relative)) throw invalid("相对时间不合法");
    [from, to] = relativeDays(time.relative, engine.timezone, engine.now).map((day) => utcFromZoned(day.year, day.month, day.day, engine.timezone));
  }
  const [start, end] = [Date.parse(from), Date.parse(to)];
  if (!(start < end)) throw invalid("时间范围要有开始和结束，并且开始早于结束");
  return { field: field.id, from: new Date(start).toISOString(), to: new Date(end).toISOString(), ...(time.grain ? { grain: time.grain } : {}) };
}

function missingTime(table) {
  throw invalid(`「${table.name}」没有时间字段，不能按时间筛选`);
}

/**
 * Keeps the parts of the dashboard's filters this dataset can answer. An "any of" group is kept or left out whole,
 * because dropping one of its conditions would change what it means.
 */
function applicable(input, table) {
  const ignored = [];
  const has = (condition) => table.byId.has(condition.field_id);
  const visit = (group) => {
    if (group.logic === "or" && conditionsOf(group).some((item) => !has(item))) {
      for (const filter of conditionsOf(group)) ignored.push({ filter, reason: has(filter) ? "同一组里有条件不适用，整组没有应用" : reason(filter) });
      return emptyFilters();
    }
    return { logic: group.logic === "or" ? "or" : "and", items: group.items.flatMap((item) => {
      if (Array.isArray(item?.items)) return [visit(item)];
      if (typeof item?.field_id !== "string" || has(item)) return [item];
      ignored.push({ filter: item, reason: reason(item) });
      return [];
    }) };
  };
  const reason = () => `「${table.name}」没有这个字段，筛选没有应用`;
  return { group: Array.isArray(input?.items) ? visit(input) : input, ignored };
}

function sortsOf(request, view) {
  if (request.sort == null) return view?.sorts ?? [];
  const { field, direction = "desc" } = request.sort;
  if (typeof field !== "string" || !["asc", "desc"].includes(direction)) throw invalid("排序要写明字段和方向");
  return [{ field_id: field, direction }];
}

/** Text looked for in the columns on screen, so every hit can be seen in its row. */
function searchOf(engine, table, request, view) {
  if (request.search == null) return null;
  if (typeof request.search !== "string") throw invalid("搜索内容不合法");
  const text = request.search.trim().toLowerCase().slice(0, 100);
  if (!text) return null;
  const ids = request.columns ? listOf(request.columns, 40, "显示的列") : view?.columns ?? table.fields.filter((field) => !field.helper).slice(0, DEFAULT_COLUMNS).map((field) => field.id);
  return { text, columns: ids.filter((id) => table.byId.has(id)) };
}

/** Records one measure counts: its own definition, the request's filters, then the time range. */
function rowsOf(engine, plan, measure) {
  const { time, table, filters, search, tests } = plan;
  let rows = selectTableRows(engine, {
    table: table.id,
    filters,
    ...(measure?.spec.filter ? { filter: { conjunction: "and", conditions: measure.spec.filter } } : {}),
    time_field: measure?.spec.time_field === "" || !time ? "" : time.field,
  }, time);
  if (tests.length) rows = rows.filter(testSelections(engine, table.id, tests));
  if (!search) return rows;
  const shown = (row, id) => {
    const cell = engine.cell(table.id, row, id);
    return choiceName(table.byId.get(id), cell?.value, plan.locale) ?? cell?.text ?? (cell?.number == null ? "" : String(cell.number));
  };
  return rows.filter((row) => search.columns.some((id) => shown(row, id).toLowerCase().includes(search.text)));
}

/** Groups every measure over the same keys, so a day with runs but no failures still gets both numbers. */
function arrange(engine, plan) {
  const { table, time, dimensions, measures } = plan;
  const parts = [...(time?.grain ? [{ field: time.field, grain: time.grain }] : []), ...dimensions.map((field) => ({ field: field.id, grain: time?.grain }))];
  const found = new Map();
  const group = (keys) => {
    const key = JSON.stringify(keys.map((item) => item.key));
    if (!found.has(key)) found.set(key, { key, keys, rows: measures.map(() => []) });
    return found.get(key);
  };
  const selected = measures.map((measure) => rowsOf(engine, plan, measure));
  selected.forEach((rows, at) => {
    for (const row of rows) group(parts.map((part) => groupKey(engine, engine.value(table.id, row, part.field), part.grain))).rows[at].push(row);
  });
  const warnings = [];
  if (!parts.length) group([]);
  if (time?.grain) {
    const buckets = enumerateBuckets({ from: time.from, to: time.to, timezone: engine.timezone }, time.grain).map(({ key, label }) => ({ key, label }));
    const others = dimensions.length ? [...new Map([...found.values()].map((item) => [item.keys[1].key, item.keys[1]])).values()] : [null];
    if (buckets.length * others.length <= MAX_FILLED) for (const bucket of buckets) for (const other of others) group(other ? [bucket, other] : [bucket]);
    else warnings.push("分组太多，没有记录的时间没有补齐。可以缩短范围、换更粗的粒度或减少分组。");
  }
  const groups = order(engine, plan, [...found.values()]);
  return { ...fold(plan, groups), selected, warnings };
}

function order(engine, plan, groups) {
  const { time, dimensions, table, measures } = plan;
  const names = [...(time?.grain ? [TIME] : []), ...dimensions.map((field) => field.id)];
  const [sort = names[0] === TIME ? { field_id: TIME, direction: "asc" } : { field_id: measures[0].id, direction: "desc" }] = plan.request.sort ? plan.sorts : [];
  const byKeys = (left, right) => {
    for (let at = 0; at < names.length; at += 1) {
      const delta = left.keys[at].label.localeCompare(right.keys[at].label, "zh", { numeric: true }) || left.keys[at].key.localeCompare(right.keys[at].key);
      if (delta) return delta;
    }
    return 0;
  };
  const sign = sort.direction === "asc" ? 1 : -1;
  const at = names.indexOf(sort.field_id);
  if (at >= 0) return groups.sort((left, right) => sign * left.keys[at].label.localeCompare(right.keys[at].label, "zh", { numeric: true }) || byKeys(left, right));
  const column = measures.findIndex((item) => item.id === sort.field_id);
  if (column < 0) throw invalid("只能按这次查询的指标或分组排序");
  const scores = new Map(groups.map((item) => [item.key, measureRows(engine, table.id, measures[column].column, item.rows[column]).value]));
  return groups.sort((left, right) => {
    const [a, b] = [scores.get(left.key), scores.get(right.key)];
    if (a == null || b == null) return (a == null) - (b == null) || byKeys(left, right);
    return sign * (a - b) || byKeys(left, right);
  });
}

/** Everything past the limit becomes one row worked out from its records, so an average or a rate stays right. */
function fold(plan, groups) {
  if (!plan.request.other_bucket || plan.time?.grain || !plan.dimensions.length || groups.length <= plan.limit) return { groups };
  const rest = groups.slice(plan.limit);
  const other = { key: OTHER, keys: plan.dimensions.map(() => ({ key: OTHER, label: plan.locale === "en" ? "Other" : "其他" })), rows: plan.measures.map((_, at) => rest.flatMap((group) => group.rows[at])) };
  return { groups: [...groups.slice(0, plan.limit), other], folded: rest.length };
}

function summarise(engine, plan, options) {
  const { table, measures, dimensions, time, locale } = plan;
  const { groups, folded, selected, warnings } = arrange(engine, plan);
  const names = [...(time?.grain ? [TIME] : []), ...dimensions.map((field) => field.id)];
  const labelOf = (name, key) => (key.key === OTHER || !table.byId.has(name) ? undefined : choiceName(table.byId.get(name), key.key, locale)) ?? key.label;
  const read = (rows) => Object.fromEntries(measures.map((measure, at) => {
    const { value } = measureRows(engine, table.id, measure.column, rows[at]);
    return [measure.id, value ?? (measure.empty === "zero" ? 0 : null)];
  }));
  const page = folded ? groups : groups.slice(plan.offset, plan.offset + plan.limit);
  measures.forEach((measure, at) => {
    for (const note of [unusableNote(engine, table.id, [measure.column], selected[at]), unpricedNote(engine, table.id, [measure.column], selected[at])]) if (note && !warnings.includes(note)) warnings.push(note);
    if (measure.spec.time_field === "" && time) warnings.push(`「${measure.label}」看的是现在，不按时间筛选。`);
  });
  if (measures.some((measure) => measure.id === "failed_count")) warnings.push(FAILED_NOTE);
  if (folded) warnings.push(`另外 ${folded} 组合并为“其他”。`);
  return finish(engine, plan, options, {
    rows: page.map((group) => ({ _key: group.key, ...Object.fromEntries(names.map((name, at) => [name, group.keys[at].key])), ...(names.length ? { _labels: Object.fromEntries(names.map((name, at) => [name, labelOf(name, group.keys[at])])) } : {}), ...read(group.rows) })),
    schema: [
      ...(time?.grain ? [{ id: TIME, label: fieldName(table.byId.get(time.field), locale), format: time.grain, role: "time" }] : []),
      ...dimensions.map((field) => ({ id: field.id, label: fieldName(field, locale), format: "text", role: "dimension" })),
      ...measures.map((measure) => ({ id: measure.id, label: measure.label, format: measure.format, role: "measure", ...(measure.number_format ? { number_format: measure.number_format } : {}) })),
    ],
    totals: read(selected),
    total: groups.length,
    ...(!folded && plan.offset + plan.limit < groups.length ? { next_offset: plan.offset + plan.limit } : {}),
    drilldown_key: { field: "_key", measures: measures.map((measure) => measure.id) },
    warnings,
    blank: selected.every((rows) => !rows.length),
  });
}

function listRecords(engine, plan, options) {
  const { table, view, locale } = plan;
  const own = table.fields.filter((field) => !field.helper);
  const ids = plan.request.columns ? listOf(plan.request.columns, 40, "显示的列").map((id) => engine.field(table.id, id).id) : view?.columns ?? own.slice(0, DEFAULT_COLUMNS).map((field) => field.id);
  const lost = ids.filter((id) => !table.byId.has(id));
  const sorts = plan.sorts.map((sort) => ({ ...sort, field_id: engine.field(table.id, sort.field_id).id }));
  const cell = (row, id) => {
    const found = engine.cell(table.id, row, id);
    if (isUnnamed(engine, table, row, id, found)) return { ...found, unnamed: true };
    // Tables people made are edited in place, and an editor starts from what is stored.
    const stored = table.system || ["formula", "lookup"].includes(table.byId.get(id).type) ? null : row.raw[id];
    if (found && !found.error && found.number == null && stored != null) return { ...found, value: stored };
    return found?.value == null ? found : { ...found, text: choiceName(table.byId.get(id), found.value, locale) ?? found.text };
  };
  let page;
  let total;
  if (!sorts.length && !plan.time && !plan.filters.items.length && !plan.search) {
    // Nothing to compare, so only the rows of this page are read.
    ({ rows: page, total } = engine.page(table.id, plan.offset, plan.limit));
  } else {
    const newest = table.newest ?? table.time;
    const rows = rowsOf(engine, plan, null);
    const sorted = sorts.length ? sortRecords(engine, table.id, rows, sorts) : newest && table.byId.has(newest) ? sortRecords(engine, table.id, rows, [{ field_id: newest, direction: "desc" }]) : rows;
    page = sorted.slice(plan.offset, plan.offset + plan.limit);
    total = sorted.length;
  }
  return finish(engine, plan, options, {
    rows: page.map((row) => {
      const { target, record_id, label } = toDetail(engine, table, row, { rollup: "COUNT" });
      return { _key: row.id, _record: { target, record_id, label }, ...Object.fromEntries(ids.map((id) => [id, table.byId.has(id) ? cell(row, id) : null])) };
    }),
    schema: ids.map((id) => {
      const field = table.byId.get(id);
      if (!field) return { id, label: engine.removed[`${table.id}/${id}`] ?? id, format: "text", role: "dimension", missing: true };
      const type = fieldType(engine.schema, table.id, id);
      return { id, label: fieldName(field, locale), format: type === "number" ? "decimal" : type, role: type === "number" ? "measure" : type === "datetime" ? "time" : "dimension", ...(field.format ? { number_format: field.format } : {}) };
    }),
    total,
    ...(plan.offset + plan.limit < total ? { next_offset: plan.offset + plan.limit } : {}),
    warnings: lost.map((id) => `「${engine.removed[`${table.id}/${id}`] ?? id}」已经删除，这一列是空的。`),
    blank: total === 0,
  });
}

function finish(engine, plan, { freshness = null }, { blank, warnings, ...result }) {
  const { request, table, time } = plan;
  const empty = blank ? whyEmpty(engine, plan) : null;
  return {
    query_id: createHash("sha256").update(JSON.stringify([request, engine.timezone])).digest("hex").slice(0, 16),
    dataset_id: table.id,
    ...result,
    limit: plan.limit,
    offset: plan.offset,
    timezone: engine.timezone,
    ...(time ? { time } : {}),
    freshness: table.system ? freshness : { state: "ready", updated_at: null, source: "local" },
    applied_filters: plan.filters,
    ignored_filters: plan.ignored,
    warnings: [...new Set([
      ...warnings,
      ...plan.missing_fields.map((field) => `「${field.name || field.id}」已经删除，相关排序、分组、时间或筛选已停用。`),
    ])],
    ...(empty ? { empty } : {}),
  };
}

/** Why there is nothing to show, and when the latest matching record was, so the reader knows what to change. */
function whyEmpty(engine, plan) {
  const { table, time } = plan;
  if (engine.page(table.id, 0, 1).total === 0) return { code: "no_records", message: `「${table.name}」里还没有记录。`, latest_at: null };
  // Records are there and a measure counted none of them: 0 failures is an answer, not a gap.
  if (rowsOf(engine, plan, null).length) return null;
  if (time) {
    const rows = rowsOf(engine, { ...plan, time: null }, null);
    let latest = null;
    for (const row of rows) {
      const at = engine.value(table.id, row, time.field);
      if (at instanceof Date && (!latest || at > latest)) latest = at;
    }
    if (latest) return { code: "out_of_range", message: "所选时间内没有记录，换一个时间范围就能看到。", latest_at: latest.toISOString() };
  }
  return { code: "filtered", message: "没有符合条件的记录，可以放宽筛选条件。", latest_at: null };
}

function listOf(value, limit, label) {
  const list = value ?? [];
  if (!Array.isArray(list) || list.length > limit || list.some((item) => typeof item !== "string")) throw invalid(`${label}最多选 ${limit} 个`);
  return [...new Set(list)];
}

function whole(value, least, most, fallback) {
  if (value == null) return fallback;
  if (!Number.isInteger(value) || value < least) throw invalid("分页参数不合法");
  return Math.min(value, most);
}

function invalid(message) {
  return new BoardError(message, 400, "invalid_query");
}
