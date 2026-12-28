export const DATASETS = ["work_runs", "conversations", "messages"];

export const MEASURES = {
  work_runs: ["run_count", "completed_count", "failure_rate", "failed_count", "uncached_input_tokens", "cache_read_tokens", "cache_write_tokens", "output_tokens"],
  conversations: ["first_response_median", "first_response_p90", "unanswered_count", "unreplied_count"],
  messages: ["inbound_count"],
};

export const DIMENSIONS = {
  work_runs: ["recipe_id", "executor_type", "trigger_kind", "status", "channel"],
  conversations: ["source"],
  messages: ["direction"],
};

export const LIST_MEASURE = "orchestration";
/** A list row is one record of this table, so its fields can be shown as columns. */
export const LIST_TABLE = "conversations";
export const LIST_FIELDS_MAX = 8;
/** Base columns a list may sort by. A shown field sorts as `attr:<key>`. */
export const LIST_SORTS = [
  "last_activity",
  "last_run",
  "title",
  "source",
  "item_status",
  "run_count",
  "completed_count",
  "failed_count",
  "uncached_input_tokens",
  "cache_read_tokens",
  "cache_write_tokens",
  "output_tokens",
];
/** Newest and largest first; names, statuses and fields start from the top of the alphabet or lifecycle. */
export const LIST_SORTS_DESC = ["last_activity", "last_run", "run_count", "completed_count", "failed_count", "uncached_input_tokens", "cache_read_tokens", "cache_write_tokens", "output_tokens"];
export const LIST_BASE_COLUMNS = [
  "source",
  "item_status",
  "run",
  "run_count",
  "completed_count",
  "failed_count",
  "uncached_input_tokens",
  "cache_read_tokens",
  "cache_write_tokens",
  "output_tokens",
  "last_activity",
  "result",
];
/** Column order before run counts were inserted and the result column moved to the end. */
export const LIST_BASE_COLUMNS_BEFORE_RUN_COUNTS = [
  "source",
  "item_status",
  "run",
  "result",
  "uncached_input_tokens",
  "cache_read_tokens",
  "cache_write_tokens",
  "output_tokens",
  "last_activity",
];
/** Columns added after lists could already save a column whitelist. */
export const LIST_BASE_COLUMNS_ADDED = ["run_count", "completed_count", "failed_count"];
export const LIST_BASE_COLUMNS_REV = 2;
export const LIST_FROZEN_COLUMNS_REV = 2;
/** Calendar windows in the board's time zone; weeks start on Monday, "this" windows cover the whole week or month. */
export const ATTRIBUTE_WITHIN = ["today", "yesterday", "this_week", "last_7_days", "this_month", "last_month", "last_30_days"];
export const LIST_ITEM_STATUSES = ["none", "open", "running", "waiting_human", "done", "failed", "skipped"];
export const LIST_RUN_STATUSES = ["none", "running", "waiting_human", "completed", "failed", "cancelled"];

/** Measures that share one axis. A chart may compare inside one group, never across groups. */
export const SCALES = [
  ["run_count", "completed_count", "failed_count"],
  ["uncached_input_tokens", "cache_read_tokens", "cache_write_tokens", "output_tokens"],
  ["first_response_median", "first_response_p90"],
];

/** Every column of a summary table has its own scale, so any measures of one dataset may share a table. */
export function tableMeasures(dataset, measure) {
  // Unreplied conversations ignore the time range, so they count a different set of records.
  if (measure === "unreplied_count") return [measure];
  return (MEASURES[dataset] ?? [measure]).filter((item) => item !== "unreplied_count");
}

export const ADDITIVE = new Set([
  "run_count",
  "completed_count",
  "failed_count",
  "unanswered_count",
  "unreplied_count",
  "inbound_count",
]);

export const ENUMS = {
  status: ["running", "waiting_human", "completed", "failed", "cancelled"],
  trigger_kind: ["push", "pull", "manual"],
  direction: ["inbound", "outbound"],
};

export const UNAVAILABLE = [
  { dataset: "work_runs", measure: "duration_median", reason: "变更流还没有运行的开始和结束时刻" },
  { dataset: "work_runs", measure: "duration_p90", reason: "变更流还没有运行的开始和结束时刻" },
  { dataset: "work_runs", measure: "over_baseline", reason: "变更流还没有运行的开始和结束时刻" },
  { dataset: "work_runs", measure: "outcome", reason: "变更流还没有运行的 outcome" },
  { dataset: "deliveries", measure: "delivery_success_rate", reason: "投递状态还没有区分成功、跳过和失败" },
];

export const FAILED_NOTE = "失败次数除以运行次数不等于失败率，失败率的分母不含还在运行的。";

export function catalog() {
  const measures = [];
  for (const dataset of DATASETS) {
    for (const measure of MEASURES[dataset]) {
      measures.push({ dataset, measure, additive: ADDITIVE.has(measure), available: true });
    }
  }
  for (const item of UNAVAILABLE) {
    measures.push({ ...item, additive: false, available: false });
  }
  return {
    datasets: DATASETS.map((dataset) => ({
      id: dataset,
      dimensions: DIMENSIONS[dataset],
      measures: MEASURES[dataset],
    })),
    measures,
    presentations: ["number", "bar", "line", "pie", "table", "list"],
    grains: ["day", "week", "month"],
  };
}
