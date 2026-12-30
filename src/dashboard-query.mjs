import { drilldown, queryDataset } from "./dataset-query.mjs";
import { enumerateBuckets, pageStart } from "./shared.mjs";
import { componentQueryRequest } from "./component-query.mjs";
import { MEASURE_SPEC, MEASURE_TIME } from "./measure-table.mjs";

const PAGE_ROWS = 50;
const ROLLUP_NAMES = { SUM: "", AVERAGE: "（平均）", MAX: "（最大）", MIN: "（最小）", MEDIAN: "（中位数）", P90: "（P90）" };

/**
 * The first migration slice uses the generic engine for custom-table number cards and tables.
 * Charts keep the legacy path until their bucket and "other" semantics are adapted together.
 */
export function canQueryTableWithEngine(engine, component) {
  if (!component?.table || !["number", "table"].includes(component.presentation)) return false;
  if (component.group_by?.some((group) => group.sort)) return false;
  const timeField = Object.hasOwn(component, "time_field") ? component.time_field : engine.table(component.table).time;
  return (component.group_by ?? []).every((group) => !group.grain || (group.field_id === timeField && Boolean(timeField)));
}

/** Number cards use one catalog measure and have no chart-only grouping semantics. */
export function canQueryMeasureWithEngine(component) {
  return Boolean(component?.dataset && component.presentation === "number" && component.measure && MEASURE_SPEC[component.measure]
    && !component.split && !component.grain && !component.list_records);
}

/** The next migration slice covers custom charts with one continuous time axis. */
export function canQueryChartWithEngine(engine, component) {
  if (!component?.table || !["bar", "line"].includes(component.presentation)) return false;
  const groups = component.group_by ?? [];
  if (groups.length !== 1 || groups[0].sort || !groups[0].grain) return false;
  const timeField = Object.hasOwn(component, "time_field") ? component.time_field : engine.table(component.table).time;
  return Boolean(timeField) && groups[0].field_id === timeField;
}

export function queryMeasureWithEngine(engine, component, filter, range) {
  const request = measureRequest(component, filter, range);
  const answer = queryDataset(engine, request);
  const value = answer.totals?.[component.measure] ?? null;
  const notes = [
    ...answer.warnings,
    ...answer.ignored_filters.map((item) => item.reason),
    ...(component.measure === "unreplied_count" ? ["不按时间筛选"] : []),
  ].filter(Boolean);
  return {
    presentation: "number",
    style: styleOf(value, component.measure),
    value,
    ...(notes.length ? { note: [...new Set(notes)].join(" ") } : {}),
  };
}

export function drilldownMeasureWithEngine(engine, component, filter, range, key, offset, limit) {
  const request = measureRequest(component, filter, range);
  const answer = drilldown(engine, {
    ...request,
    drilldown: { key: genericKey(key, request), measure: component.measure, offset, limit },
  });
  return { items: answer.items, total: answer.total };
}

export function queryChartWithEngine(engine, component, filter, range) {
  const group = component.group_by?.[0];
  if (!group || enumerateBuckets(range, group.grain).length > 400) return null;
  const request = tableRequest(engine, component, filter, range);
  const answer = queryDataset(engine, request);
  // The old renderer rejects oversized time axes and the generic endpoint caps large responses.
  if (answer.next_offset != null) return null;
  const columns = request.measures.map((id, index) => columnOf(engine, component, id, index));
  const note = [...answer.warnings, ...answer.ignored_filters.map((item) => item.reason)].filter(Boolean).join(" ");
  const result = {
    presentation: component.presentation,
    style: "value",
    columns,
    group_label: engine.field(component.table, group.field_id).name,
    ...(note ? { note } : {}),
  };
  const points = answer.rows.map((row) => ({
    key: row.time,
    label: row._labels?.time ?? row.time,
    values: request.measures.map((measure) => row[measure] ?? null),
  }));
  if (component.presentation === "line") {
    return {
      ...result,
      series: columns.map((column, index) => ({
        key: columns.length === 1 ? "all" : column.key,
        label: columns.length === 1 ? component.title : column.label,
        points: points.map((point) => {
          const value = point.values[index];
          return { key: point.key, label: point.label, value, style: styleOf(value, request.measures[index]) };
        }),
      })),
    };
  }
  return {
    ...result,
    buckets: points.map((point) => {
      const primary = point.values[0];
      return {
        key: point.key,
        label: point.label,
        value: primary,
        style: styleOf(primary, request.measures[0]),
        ...(columns.length > 1 ? {
          series: columns.map((column, index) => {
            const value = point.values[index];
            return { key: column.key, label: column.label, value, style: styleOf(value, request.measures[index]) };
          }),
        } : {}),
      };
    }),
  };
}

export function drilldownChartWithEngine(engine, component, filter, range, key, seriesKey, offset, limit) {
  const request = tableRequest(engine, component, filter, range);
  const columns = request.measures.map((id, index) => columnOf(engine, component, id, index));
  const at = columns.findIndex((column) => column.key === seriesKey);
  const measure = request.measures[at >= 0 ? at : 0];
  const answer = drilldown(engine, {
    ...request,
    drilldown: { key: genericKey(key, request), measure, offset, limit },
  });
  return { items: answer.items, total: answer.total };
}

/** Runs a custom-table component through QueryRequest and adapts the result to the existing page shape. */
export function queryTableWithEngine(engine, component, filter, range, offset = 0) {
  const request = tableRequest(engine, component, filter, range);
  const answer = queryDataset(engine, request);
  // The generic endpoint caps a response at 500 rows. The old table renderer can still page past that point.
  if (answer.next_offset != null) return null;
  const columns = request.measures.map((id, index) => columnOf(engine, component, id, index));
  const note = [...answer.warnings, ...answer.ignored_filters.map((item) => item.reason)].filter(Boolean).join(" ");
  const result = {
    presentation: component.presentation,
    style: "value",
    columns,
    ...(note ? { note } : {}),
  };
  if (component.presentation === "number") {
    const value = answer.totals?.[request.measures[0]] ?? null;
    return { ...result, value, style: styleOf(value, request.measures[0]) };
  }
  const visible = answer.rows.filter((row) => request.time?.grain || request.measures.some((measure) => row[measure] != null));
  const rows = visible.map((row) => rowOf(row, request, columns));
  const total = rows.length;
  const start = pageStart(offset, total, PAGE_ROWS);
  const drawn = rows.slice(start, start + PAGE_ROWS);
  const most = rows.reduce((max, row) => Math.max(max, row.value ?? 0), 0);
  return {
    ...result,
    rows: drawn,
    total,
    offset: start,
    limit: PAGE_ROWS,
    most,
  };
}

/** Uses the same request as the migrated renderer to open the records behind one table cell. */
export function drilldownTableWithEngine(engine, component, filter, range, key, seriesKey, offset, limit) {
  const request = tableRequest(engine, component, filter, range);
  const columns = request.measures.map((id, index) => columnOf(engine, component, id, index));
  const at = columns.findIndex((column) => column.key === seriesKey);
  const measure = request.measures[at >= 0 ? at : 0];
  const answer = drilldown(engine, {
    ...request,
    drilldown: { key: genericKey(key, request), measure, offset, limit },
  });
  return { items: answer.items, total: answer.total };
}

function genericKey(key, request) {
  if (key === "all" || key == null) return null;
  // The legacy result exposes a bare key for one dimension, while Query Engine
  // keeps every grouping key in an array so multi-dimensional drilldown is stable.
  if ((request.dimensions ?? []).length === 1 && !request.time?.grain) return JSON.stringify([key]);
  if (!(request.dimensions ?? []).length && request.time?.grain) return JSON.stringify([key]);
  return key;
}

function tableRequest(engine, component, filter, range) {
  const timeField = Object.hasOwn(component, "time_field") ? component.time_field : engine.table(component.table).time;
  const groups = component.group_by ?? [];
  const timeGroup = groups.find((group) => group.field_id === timeField && group.grain);
  // Tables list only days that have rows. The generic time bucket fills empty days,
  // so a table keeps its date field as an ordinary dimension and uses time only to filter.
  const dimensions = groups.filter((group) => component.presentation === "table" || group !== timeGroup).map((group) => group.field_id);
  const bucketedTime = component.presentation !== "table" && Boolean(timeGroup);
  const declaration = componentQueryRequest(component, { from: range.from, to: range.to, timezone: range.timezone });
  return {
    ...declaration,
    view_id: undefined,
    dimensions,
    ...(timeField ? { time: { field: timeField, from: range.from, to: range.to, ...(bucketedTime && timeGroup?.grain ? { grain: timeGroup.grain } : {}) } } : {}),
    ...boardFilters(filter),
    limit: 500,
    offset: 0,
    ...(component.presentation === "table" && timeGroup ? { sort: { field: timeField, direction: "desc" } } : {}),
  };
}

function measureRequest(component, filter, range) {
  const spec = MEASURE_SPEC[component.measure];
  const declaration = componentQueryRequest(component, { from: range.from, to: range.to, timezone: range.timezone });
  const timeField = spec.time_field === "" ? "" : MEASURE_TIME[component.dataset];
  return {
    ...declaration,
    view_id: undefined,
    measures: [component.measure],
    dimensions: [],
    ...(timeField ? { time: { field: timeField, from: range.from, to: range.to } } : {}),
    ...boardFilters(filter),
  };
}

function boardFilters(filter) {
  if (!filter?.channel && !filter?.recipe_id) return {};
  return { global_filters: { logic: "and", items: [
    ...(filter.channel ? [{ field_id: "channel", operator: "equals", value: filter.channel }] : []),
    ...(filter.recipe_id ? [{ field_id: "recipe_id", operator: "equals", value: filter.recipe_id }] : []),
  ] } };
}

function columnOf(engine, component, id, index) {
  if (id === "count") return { key: `${component.id}:${index}`, label: "记录数", format: component.number_format ?? null };
  const [operator, fieldId] = id.split(":", 2);
  const field = engine.field(component.table, fieldId);
  const rollup = { sum: "SUM", avg: "AVERAGE", max: "MAX", min: "MIN", median: "MEDIAN", p90: "P90" }[operator] ?? "SUM";
  return {
    key: `${component.id}:${index}`,
    label: `${field.name}${ROLLUP_NAMES[rollup]}`,
    format: component.number_format ?? field.format ?? null,
  };
}

function rowOf(row, request, columns) {
  const keys = [];
  const labels = [];
  if (row.time != null) {
    keys.push(row.time);
    labels.push(row._labels?.time ?? row.time);
  }
  for (const dimension of request.dimensions ?? []) {
    keys.push(row[dimension]);
    labels.push(row._labels?.[dimension] ?? row[dimension]);
  }
  const key = keys.length > 1 ? JSON.stringify(keys) : keys[0] ?? "all";
  const label = labels.join(" / ") || "全部";
  const primary = request.measures[0];
  const value = row[primary] ?? null;
  return {
    key,
    label,
    value,
    style: styleOf(value, primary),
    ...(columns.length > 1 ? {
      series: columns.map((column, index) => {
        const measure = request.measures[index];
        const seriesValue = row[measure] ?? null;
        return { key: column.key, label: column.label, value: seriesValue, style: styleOf(seriesValue, measure) };
      }),
    } : {}),
  };
}

function styleOf(value, measure) {
  if (value == null) return "empty";
  if (value === 0 && measure === "count") return "zero";
  return "value";
}
