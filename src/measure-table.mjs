import { FAILED_NOTE, SCALES, tableMeasures } from "./catalog.mjs";
import { BoardError } from "./shared.mjs";
import { locateTableRows, queryTableComponent } from "./table-query.mjs";

export const MEASURE_TIME = { work_runs: "created_at", conversations: "first_inbound_at", messages: "occurred_at" };
/** Splits that are not named after their field. */
export const SPLIT = { source: "channel" };

/** How each built-in measure reads its table. Boards, the measure catalog and the dataset query all start from here. */
export const MEASURE_SPEC = {
  run_count: { table: "work_runs", count_all: true },
  completed_count: { table: "work_runs", count_all: true, filter: [{ field_id: "status", operator: "is", value: "completed" }] },
  failed_count: { table: "work_runs", count_all: true, filter: [{ field_id: "status", operator: "is", value: "failed" }] },
  failure_rate: { table: "work_runs", series: [{ field_id: "failure_sample", rollup: "AVERAGE" }], fold: false },
  uncached_input_tokens: { table: "work_runs", series: [{ field_id: "uncached_input_tokens", rollup: "SUM" }] },
  cache_read_tokens: { table: "work_runs", series: [{ field_id: "cache_read_tokens", rollup: "SUM" }] },
  cache_write_tokens: { table: "work_runs", series: [{ field_id: "cache_write_tokens", rollup: "SUM" }] },
  output_tokens: { table: "work_runs", series: [{ field_id: "output_tokens", rollup: "SUM" }] },
  first_response_median: { table: "conversations", series: [{ field_id: "first_response_ms", rollup: "MEDIAN" }], fold: false },
  first_response_p90: { table: "conversations", series: [{ field_id: "first_response_ms", rollup: "P90" }], fold: false },
  unanswered_count: { table: "conversations", count_all: true, filter: [{ field_id: "first_response_ms", operator: "isEmpty" }] },
  unreplied_count: { table: "conversations", count_all: true, time_field: "", filter: [{ field_id: "is_unreplied", operator: "is", value: true }] },
  inbound_count: { table: "messages", count_all: true, filter: [{ field_id: "direction", operator: "is", value: "inbound" }] },
};

function measuresOf(component) {
  const allowed = component.presentation === "table" ? tableMeasures(component.dataset, component.measure) : (SCALES.find((group) => group.includes(component.measure)) ?? [component.measure]);
  const measures = [component.measure];
  if (component.presentation === "bar" || component.presentation === "line" || component.presentation === "table") {
    for (const measure of component.measures ?? []) if (allowed.includes(measure) && !measures.includes(measure)) measures.push(measure);
  }
  return measures;
}

function tableOf(component, measure) {
  const spec = MEASURE_SPEC[measure];
  const group_by = [];
  if (component.grain) group_by.push({ field_id: MEASURE_TIME[component.dataset], grain: component.grain });
  if (component.split) group_by.push({ field_id: SPLIT[component.split] ?? component.split });
  const presentation = component.presentation === "pie" || component.presentation === "number" || component.presentation === "line" || component.presentation === "bar" || component.presentation === "table"
    ? component.presentation
    : "number";
  return {
    id: component.id,
    title: component.title,
    table: spec.table,
    presentation: group_by.length || presentation === "number" ? presentation : "number",
    ...(spec.count_all ? { count_all: true } : { series: spec.series }),
    ...(group_by.length && presentation !== "number" ? { group_by } : {}),
    ...(spec.filter ? { filter: { conjunction: "and", conditions: spec.filter } } : {}),
    ...(spec.time_field != null ? { time_field: spec.time_field } : {}),
    ...(spec.fold === false ? { fold: false } : {}),
  };
}

function noteOf(component, result) {
  const measures = measuresOf(component);
  return [result?.note, measures.includes("failed_count") ? FAILED_NOTE : "", component.measure === "unreplied_count" ? "不按时间筛选" : ""].filter(Boolean).join(" ");
}

function renameSeries(item, measure) {
  return { ...item, key: measure, label: measure };
}

/** Built-in measures computed by the table engine, with series still named after the measure. */
export function queryMeasureComponent(engine, component, filter, range, offset) {
  const measures = measuresOf(component);
  const parts = measures.map((measure) => queryTableComponent(engine, tableOf(component, measure), filter, range, offset));
  const failed = parts.find((part) => part.error);
  if (failed) {
    if (/超过/.test(failed.error)) throw new BoardError(failed.error);
    return failed;
  }
  const [first] = parts;
  const note = noteOf(component, first);
  if (component.presentation === "number") {
    const value = first.value == null && component.measure.endsWith("_count") ? 0 : first.value;
    return { presentation: "number", style: value == null ? "empty" : value === 0 && component.measure.endsWith("_count") ? "zero" : first.style, value, ...(note ? { note } : {}) };
  }
  if (component.presentation === "line") {
    if (measures.length === 1 && !component.split) {
      const points = (first.series?.[0]?.points ?? []).map((point) => {
        const value = point.value == null && component.measure.endsWith("_count") ? 0 : point.value;
        return { ...point, value, style: value === 0 && component.measure.endsWith("_count") ? "zero" : point.style };
      });
      return { presentation: "line", style: "value", ...(note ? { note } : {}), series: [{ key: "all", label: component.title, points }] };
    }
    if (component.grain && component.split) return { ...first, ...(note ? { note } : {}) };
    return {
      presentation: "line",
      style: "value",
      ...(note ? { note } : {}),
      series: parts.map((part, index) => ({
        key: measures[index],
        label: measures[index],
        points: (part.series?.[0]?.points ?? []).map((point) => {
          const value = point.value == null && measures[index].endsWith("_count") ? 0 : point.value;
          return { ...point, value, style: value === 0 && measures[index].endsWith("_count") ? "zero" : point.style };
        }),
      })),
    };
  }
  const keys = [];
  for (const part of parts) for (const group of part.buckets ?? part.rows ?? []) if (!keys.some((item) => item.key === group.key)) keys.push(group);
  const drawn = keys.map((group) => {
    const series = parts.map((part, index) => {
      const found = (part.buckets ?? part.rows ?? []).find((item) => item.key === group.key) ?? { value: null, style: "empty" };
      const value = found.value == null && measures[index].endsWith("_count") ? 0 : found.value;
      return renameSeries({ key: measures[index], value, style: value === 0 && measures[index].endsWith("_count") ? "zero" : found.style }, measures[index]);
    });
    return {
      key: group.key,
      label: group.label,
      value: series[0].value,
      style: series[0].style,
      ...(measures.length > 1 ? { series } : {}),
    };
  });
  if (component.presentation === "table") return { presentation: "table", style: "value", ...(note ? { note } : {}), rows: drawn };
  return { presentation: component.presentation, style: "value", ...(note ? { note } : {}), buckets: drawn, ...(first.stacked ? { stacked: true } : {}) };
}

export function locateMeasureRows(engine, component, filter, range, key, seriesKey) {
  const measures = measuresOf(component);
  const measure = measures.includes(seriesKey) ? seriesKey : component.measure;
  const table = tableOf(component, measure);
  const series = table.count_all ? `${component.id}:0` : `${component.id}:0`;
  return locateTableRows(engine, table, filter, range, key === "all" ? key : key, series);
}
