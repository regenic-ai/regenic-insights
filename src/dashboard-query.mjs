import { FAILED_NOTE } from "./catalog.mjs";
import { componentQueryRequest } from "./component-query.mjs";
import { BOARD_FILTERS } from "./compute.mjs";
import { openGroups } from "./dataset-query.mjs";
import { MEASURE_SPEC, MEASURE_TIME, measureGroups, measuresOf } from "./measure-table.mjs";
import { allow } from "./permissions.mjs";
import { sortRecords } from "./record-list.mjs";
import { selectionsFor } from "./selections.mjs";
import { BoardError, comparedRange, pageStart } from "./shared.mjs";
import { measureRows, ROLLUP_NAMES, toDetail, unpricedNote, unusableNote } from "./table-query.mjs";
import { withView } from "./views.mjs";

const PAGE_ROWS = 50;
const CHART_GROUPS = 8;
const PIVOT_COLUMNS = 30;
const LISTED = 20;

/**
 * Every chart, table, pivot and card of a dashboard is answered here, whichever way it was saved, and so are the records behind them.
 * `all` leaves out the paging, for exports. `context` is `{ filter, range, now, access, engineAt, viewOf }`; `engineAt(range)` opens the records for one stretch of time.
 */
export function queryComponent(component, context, offset = 0, all = false) {
  allow(context.access, "view");
  const shape = component.presentation;
  try {
    const view = open(component, context);
    const size = all ? Infinity : PAGE_ROWS;
    if (component.list_records) return listed(view, component, all ? Infinity : LISTED);
    const result = { presentation: shape, style: "value", ...(view.spec.table || view.cells.columns ? { columns: published(view, component) } : {}), ...(view.note ? { note: view.note } : {}), ...(view.label ? { group_label: view.label, group_fields: fieldsOf(view, shape) } : {}) };
    if (shape === "number" || shape === "progress") return { ...result, ...cellOf(view, view.cells.rows[0], 0), ...extrasOf(component, context, view) };
    if (shape === "pivot") return { ...result, ...pivoted(view, offset, size) };
    if (shape === "table") return { ...result, ...tabled(view, offset, size) };
    return { ...result, ...charted(view, component), ...targetOf(component, context, view) };
  } catch (error) {
    // One component that lost its table or field must not take the rest of the board down.
    if (error instanceof BoardError && error.status !== 403) return { presentation: shape, style: "empty", error: error.message };
    throw error;
  }
}

/** Everything behind one number. It opens the component the same way it was drawn, so the list always matches the number. */
export function drillComponent(component, context, { key, series_key: seriesKey, column_key: columnKey, search = "", offset = 0, limit = 50 }) {
  allow(context.access, "records");
  const view = open(component, context);
  const { engine, spec, cells, plan } = view;
  const table = plan.table;
  const text = String(search ?? "").trim().toLowerCase().slice(0, 100);
  const page = (rows, column) => {
    const items = rows.map((row) => toDetail(engine, table, row, column)).filter((item) => !text || item.label.toLowerCase().includes(text));
    return { items: items.slice(offset, offset + limit), total: items.length };
  };
  if (component.list_records) return page(ordered(view, component).filter((row) => row.id === key), spec.columns[0]);
  const whole = component.presentation === "number" || component.presentation === "progress" || key === "all" || key == null;
  const row = whole ? { rows: view.selected } : cells.rows.find((item) => item.key === key);
  if (!row) return { items: [], total: 0 };
  const across = cells.columns ? (view.pivot ? cells.columns.findIndex((item) => item.key === columnKey) : cells.columns.findIndex((_, at) => groupName(component, at) === seriesKey)) : -1;
  const at = Math.max(0, spec.columns.findIndex((column) => column.key === seriesKey));
  // Named but not found means the group is gone since the page was drawn. Showing the whole row instead would be a different number.
  if (view.pivot && columnKey != null && columnKey !== "all" && across < 0) return { items: [], total: 0 };
  const { records } = measureRows(engine, table.id, spec.columns[at], across < 0 ? row.rows[spec.at[at]] : cells.at(row, across, spec.at[at]));
  return page(table.time ? sortRecords(engine, table.id, records, [{ field_id: table.time, direction: "desc" }]) : records, spec.columns[at]);
}

/** Reads a component of either kind as the same thing: one dataset, some numbers, and the fields they are laid out by. */
function describe(engine, component) {
  const table = Boolean(component.table);
  const datasetId = component.table ?? component.dataset;
  const request = componentQueryRequest(component);
  const own = engine.table(datasetId).time;
  if (table) {
    const columns = component.count_all
      ? [{ key: `${component.id}:0`, label: "记录数", rollup: "COUNT", format: component.number_format ?? null }]
      : component.series.map((item, index) => {
        const field = engine.field(datasetId, item.field_id);
        return {
          key: `${component.id}:${index}`, label: field.name + ROLLUP_NAMES[item.rollup], rollup: item.rollup, field_id: item.field_id,
          format: component.number_format ?? field.format ?? null, ...(field.unit && !component.number_format ? { unit: field.unit } : {}),
        };
      });
    const ids = [...new Set(request.measures)];
    return { table, datasetId, request, columns, at: request.measures.map((id) => ids.indexOf(id)), groups: component.group_by ?? [], timeField: component.time_field ?? own ?? "", fold: true };
  }
  const measures = measuresOf(component);
  return {
    table, datasetId, request: { ...request, measures }, measures,
    columns: measures.map((id) => {
      const [series] = MEASURE_SPEC[id].series ?? [];
      return { key: id, label: id, format: null, ...(series ? { rollup: series.rollup, field_id: series.field_id } : { rollup: "COUNT" }) };
    }),
    at: measures.map((_, index) => index),
    groups: component.list_records ? [] : measureGroups(component),
    timeField: MEASURE_SPEC[component.measure].time_field ?? MEASURE_TIME[datasetId],
    fold: MEASURE_SPEC[component.measure].fold !== false,
  };
}

function open(component, context, range = context.range, settled = null) {
  let engine = context.engineAt(range);
  const spec = describe(engine, component);
  const picked = settled ?? selectionsFor(engine, context.filter, { id: component.id, dataset_id: spec.datasetId, time_field: spec.timeField }, range);
  // Fields that follow the board have to follow the narrower time as well.
  if (picked.range !== range) engine = context.engineAt(picked.range);
  const pivot = component.presentation === "pivot";
  const axes = axesOf(engine, spec, component, pivot);
  const view = openGroups(engine, {
    dataset_id: spec.datasetId,
    measures: [...new Set(spec.request.measures)],
    ...(spec.request.filters ? { filters: spec.request.filters } : {}),
    global_filters: boardFilters(context.filter),
    ...(spec.timeField ? { time: { field: spec.timeField, from: picked.range.from, to: picked.range.to } } : {}),
    permission_context: context.access.kind,
  }, { axes, tests: picked.tests, access: context.access });
  if (pivot && view.cells.columns.length > 60) throw new BoardError("透视表的列超过 60 个，请换更粗的粒度，或把这个字段放到行上", 400, "too_many_buckets");
  const { table } = view.plan;
  const names = (fields) => fields.map((group) => engine.field(table.id, group.field_id).name);
  const notes = [
    ...(spec.timeField ? [] : ["不按时间筛选"]),
    ...BOARD_FILTERS.filter(([name, column]) => context.filter[name] && !table.scope.includes(column)).map(([, , label]) => `${label}筛选不作用在这个组件上`),
    ...picked.ignored.map((name) => `「${name}」的筛选不作用在这个组件上`),
    unusableNote(engine, table.id, spec.columns, view.selected[0]),
    unpricedNote(engine, table.id, spec.columns, view.selected[0]),
    spec.measures?.includes("failed_count") ? FAILED_NOTE : "",
    spec.measures?.slice(1).includes("unreplied_count") ? "未回复数看的是现在，不按时间筛选" : "",
    view.cells.cut ? `只显示前 ${component.top.count} 组，另有 ${view.cells.cut} 组没有显示。` : "",
  ];
  return { ...view, engine, spec, pivot, range: picked.range, tests: picked.tests, note: [...new Set(notes.filter(Boolean))].join(" "), label: names(spec.groups).join(" / "), ...(pivot ? { across: names([component.pivot_by])[0] } : {}) };
}

/** Which fields nest in the rows, which one runs across, and how many groups there is room for. */
function axesOf(engine, spec, component, pivot) {
  const wide = component.presentation === "table";
  const [first, second] = spec.groups;
  const top = component.top;
  const limits = wide || pivot ? {} : { limit: CHART_GROUPS, fold: spec.fold };
  const main = first && {
    ...first, ...limits,
    ...(wide ? { newest: true } : {}),
    ...(top
      ? { top: top.count, other: top.other, sort: { type: "value", order: top.order, measure: spec.at[top.by] } }
      // Days without records are drawn on charts, so the axis has no gaps. A table lists only what is there.
      : wide || pivot ? {} : { fill: first.field_id === spec.timeField ? "range" : "seen" }),
  };
  if (!main) return { rows: [] };
  if (pivot) return { rows: [main, ...(second ? [second] : [])], columns: [{ ...component.pivot_by, limit: PIVOT_COLUMNS }] };
  if (wide) return { rows: [main, ...(second ? [{ ...second, newest: true }] : [])] };
  return { rows: [main], ...(second ? { columns: [{ ...second, ...limits, fill: "seen" }] } : {}) };
}

function boardFilters(filter) {
  const items = BOARD_FILTERS.filter(([name]) => filter[name]).map(([name]) => ({ field_id: name, operator: "equals", value: filter[name] }));
  return items.length ? { logic: "and", items } : undefined;
}

/** The fields a group on the page stands for, so clicking it can filter the other components. With two of them the key of a group is a JSON list. */
const fieldsOf = ({ spec }, shape) => spec.groups.slice(0, shape === "table" || shape === "pivot" ? 2 : 1).map(({ field_id, grain }) => ({ dataset_id: spec.datasetId, field_id, ...(grain ? { grain } : {}) }));

const groupName = (component, at) => `${component.id}:g${at}`;
const adds = (column) => column.rollup === "COUNT" || column.rollup === "SUM";

function published({ spec, cells, pivot }, component) {
  const describeColumn = ({ key, label, format, unit }) => ({ key, label, format, ...(unit ? { unit } : {}) });
  if (!cells.columns || pivot) return spec.columns.map(describeColumn);
  const [column] = spec.columns;
  return cells.columns.map((item, at) => describeColumn({ ...column, key: groupName(component, at), label: item.label }));
}

function cellOf({ engine, spec, plan, cells }, row, at, across = null) {
  const { value, style } = measureRows(engine, plan.table.id, spec.columns[at], cells.at(row, across, spec.at[at]));
  return { value, style };
}

/** Lines of a chart: the groups of the second field, or one per number. */
function linesOf(view, component) {
  return view.cells.columns
    ? view.cells.columns.map((item, index) => ({ key: groupName(component, index), label: item.label, at: (row) => cellOf(view, row, 0, index) }))
    : view.spec.columns.map((column, index) => ({ key: column.key, label: column.label, at: (row) => cellOf(view, row, index) }));
}

function charted(view, component) {
  const lines = linesOf(view, component);
  const { rows, columns } = view.cells;
  if (component.presentation === "line") {
    const alone = lines.length === 1 && !columns && !view.spec.table;
    return { series: lines.map((line) => ({ key: alone ? "all" : line.key, label: alone ? component.title : line.label, points: rows.map((row) => ({ key: row.key, label: row.label, ...line.at(row) })) })) };
  }
  return { buckets: rows.map((row) => drawn(view, row, lines)), ...(columns && adds(view.spec.columns[0]) ? { stacked: true } : {}) };
}

function drawn(view, row, lines) {
  return {
    key: row.key, label: row.label, ...cellOf(view, row, 0),
    ...(lines.length > 1 || view.cells.columns ? { series: lines.map((line) => ({ key: line.key, label: line.label, ...line.at(row) })) } : {}),
  };
}

function tabled(view, offset, size) {
  const { rows } = view.cells;
  const start = size === Infinity ? 0 : pageStart(offset, rows.length, size);
  const lines = linesOf(view, {});
  // Bars behind the rows are compared with the whole table, so a page does not change their length.
  const most = rows.reduce((max, row) => Math.max(max, cellOf(view, row, 0).value ?? 0), 0);
  return { rows: rows.slice(start, start + size).map((row) => drawn(view, row, lines)), total: rows.length, offset: start, limit: size, most };
}

/** Totals are worked out from the records again. Averages and medians of the cells would not add up to the right number. */
function pivoted(view, offset, size) {
  const { rows, columns } = view.cells;
  const numbers = view.spec.columns.map((_, at) => at);
  const start = size === Infinity ? 0 : pageStart(offset, rows.length, size);
  const everything = { rows: view.selected };
  const line = (row) => ({ cells: columns.map((_, across) => numbers.map((at) => cellOf(view, row, at, across).value)), total: numbers.map((at) => cellOf(view, row, at).value) });
  return {
    across_label: view.across,
    across: columns.map(({ key, label }) => ({ key, label })),
    rows: rows.slice(start, start + size).map((row) => ({ key: row.key, label: row.label, parts: row.parts.map((part) => part.label), ...line(row) })),
    totals: line(everything),
    total: rows.length, offset: start, limit: size,
  };
}

/** The newest records of a measure, or the ones waiting longest when that is what the measure is about. */
function ordered({ engine, spec, plan, selected }, component) {
  const { records } = measureRows(engine, plan.table.id, spec.columns[0], selected[0]);
  const time = MEASURE_TIME[component.dataset];
  const sort = component.measure === "unreplied_count" ? { field_id: time, direction: "asc" }
    : component.measure.startsWith("first_response") ? { field_id: "first_response_ms", direction: "asc" }
      : { field_id: time, direction: "desc" };
  return sortRecords(engine, plan.table.id, records, [sort]);
}

function listed(view, component, size) {
  const { engine, spec, plan } = view;
  const rows = ordered(view, component);
  const { style } = measureRows(engine, plan.table.id, spec.columns[0], view.selected[0]);
  return {
    presentation: "table", style, ...(view.note ? { note: view.note } : {}),
    rows: rows.slice(0, size).map((row) => {
      const detail = toDetail(engine, plan.table, row, spec.columns[0]);
      return { ...detail, value: detail.value ?? 1 };
    }),
  };
}

function extrasOf(component, context, view) {
  return { ...compareOf(component, context, view), ...targetOf(component, context, view) };
}

/** The same number for an earlier period, with the dates it stands for, so nobody has to guess what it is compared with. */
function compareOf(component, context, view) {
  if (!component.compare) return {};
  const kind = component.compare;
  if (!view.spec.timeField) return { compare: { kind, error: "这个数不按时间筛选，不能和其他时段比较" } };
  const range = comparedRange(view.range, kind, context.now);
  // A picked day already narrowed the range, so only the other picks apply to the earlier period.
  const past = open(component, context, range, { tests: view.tests, range, ignored: [] });
  const { value } = cellOf(past, past.cells.rows[0], 0);
  const now = cellOf(view, view.cells.rows[0], 0).value;
  return { compare: {
    kind, value, from: range.from, to: range.to, ...(range.partial ? { partial: true } : {}),
    difference: now == null || value == null ? null : now - value,
    ratio: now == null || !value ? null : (now - value) / Math.abs(value),
  } };
}

/** A target always says where it comes from: typed in by hand, or a field of a table. */
function targetOf(component, context, view) {
  const target = component.target;
  if (!target) return {};
  if (target.kind === "value") return { target: { value: target.value, source: target.note || "手动填写" } };
  try {
    const { engine } = view;
    const card = withView({ id: component.id, table: target.table, presentation: "number", time_field: "", series: [{ field_id: target.field_id, rollup: target.rollup }], ...(target.view_id ? { view_id: target.view_id } : {}) }, context.viewOf, engine);
    if (card.view_error) throw new BoardError(card.view_error);
    // The board's filters are about what is measured. The rows of a target are picked by its view.
    const found = open({ ...card, time_field: "" }, { ...context, filter: {} });
    const named = target.view_id ? context.viewOf(target.view_id)?.name : "";
    return { target: { value: cellOf(found, found.cells.rows[0], 0).value, source: `${engine.table(target.table).name}${named ? ` · ${named}` : ""}：${found.spec.columns[0].label}` } };
  } catch (error) {
    if (!(error instanceof BoardError)) throw error;
    return { target: { value: null, error: error.message } };
  }
}
