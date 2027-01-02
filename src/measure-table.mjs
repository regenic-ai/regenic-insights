import { SCALES, tableMeasures } from "./catalog.mjs";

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

/** The main measure first, then the ones compared with it. */
export function measuresOf(component) {
  const measures = [component.measure];
  if (!["bar", "line", "table"].includes(component.presentation) || component.list_records) return measures;
  const allowed = component.presentation === "table" ? tableMeasures(component.dataset, component.measure) : (SCALES.find((group) => group.includes(component.measure)) ?? measures);
  for (const measure of component.measures ?? []) if (allowed.includes(measure) && !measures.includes(measure)) measures.push(measure);
  return measures;
}

/** Fields a built-in component groups by, written the way table components write them. */
export function measureGroups(component) {
  return [
    ...(component.grain ? [{ field_id: MEASURE_TIME[component.dataset], grain: component.grain }] : []),
    ...(component.split ? [{ field_id: SPLIT[component.split] ?? component.split }] : []),
  ];
}
