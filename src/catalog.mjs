import { words } from "./words.mjs";

export const DATASETS = ["work_runs", "conversations", "messages"];
/** The board the recipe summary opens. */
export const SUMMARY_BOARD = "automation";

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
export const LIST_FIELDS_MAX = 20;
/** Fields every conversations table starts with, see run-fields.mjs. They used to be base columns under the same names. */
export const LIST_RUN_FIELDS = ["run_count", "completed_count", "failed_count", "uncached_input_tokens", "cache_read_tokens", "cache_write_tokens", "output_tokens"];
/** Base columns a list may sort by. A shown field sorts as `attr:<key>` or `field:<id>`. */
export const LIST_SORTS = [
  "last_activity",
  "last_run",
  "title",
  "source",
  "item_status",
];
/** Newest first; names, statuses and attributes start from the top of the alphabet or lifecycle. */
export const LIST_SORTS_DESC = ["last_activity", "last_run"];
export const LIST_BASE_COLUMNS = [
  "source",
  "item_status",
  "run",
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
/** 2 added the run counts, 3 turned everything about runs into fields. */
export const LIST_BASE_COLUMNS_REV = 3;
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

/** What a stack of measures adds up to. */
export const STACK_NAMES = { zh: { tokens: "token 用量" }, en: { tokens: "Token use" } };

export const FAILED_NOTE = "失败次数除以运行次数不等于失败率，失败率的分母不含还在运行的。";

/** One definition per measure: name, unit, whether it adds, stacks, and which way is worse. */
export const MEASURE_INFO = {
  run_count: { name: "运行次数", unit: "count", additive: true, stack: "", tone: "" },
  completed_count: { name: "成功次数", unit: "count", additive: true, stack: "", tone: "" },
  failed_count: { name: "已失败次数", unit: "count", additive: true, stack: "", tone: "bad" },
  failure_rate: { name: "失败率", unit: "ratio", additive: false, stack: "", tone: "bad" },
  uncached_input_tokens: { name: "未缓存输入", unit: "count", additive: false, stack: "tokens", tone: "" },
  cache_read_tokens: { name: "缓存读", unit: "count", additive: false, stack: "tokens", tone: "" },
  cache_write_tokens: { name: "缓存写", unit: "count", additive: false, stack: "tokens", tone: "" },
  output_tokens: { name: "输出 token", unit: "count", additive: false, stack: "tokens", tone: "" },
  first_response_median: { name: "首次响应中位数", unit: "duration", additive: false, stack: "", tone: "" },
  first_response_p90: { name: "首次响应 P90", unit: "duration", additive: false, stack: "", tone: "" },
  unanswered_count: { name: "没有回复的会话", unit: "count", additive: true, stack: "", tone: "" },
  unreplied_count: { name: "当前未回复", unit: "count", additive: true, stack: "", tone: "" },
  inbound_count: { name: "入站消息", unit: "count", additive: true, stack: "", tone: "" },
};

export const DATASET_LABEL = { work_runs: "自动化运行", conversations: "会话", messages: "消息" };
export const DIMENSION_LABEL = {
  recipe_id: "链路", executor_type: "执行器", trigger_kind: "触发方式", status: "状态", channel: "渠道", source: "渠道", direction: "方向",
};

export function catalog(locale = "zh") {
  const copy = words(locale);
  const measures = [];
  for (const dataset of DATASETS) {
    for (const measure of MEASURES[dataset]) {
      measures.push({ dataset, measure, ...MEASURE_INFO[measure], name: copy[measure] ?? MEASURE_INFO[measure].name, available: true });
    }
  }
  for (const item of UNAVAILABLE) {
    measures.push({ ...item, name: item.measure, unit: "", additive: false, stack: "", tone: "", available: false });
  }
  return {
    datasets: DATASETS.map((dataset) => ({
      id: dataset,
      name: copy[dataset] ?? DATASET_LABEL[dataset],
      dimensions: DIMENSIONS[dataset].map((id) => ({ id, name: copy[id] ?? DIMENSION_LABEL[id] ?? id })),
      measures: MEASURES[dataset],
    })),
    measures,
    scales: SCALES,
    presentations: ["number", "bar", "line", "pie", "table", "list"],
    grains: ["day", "week", "month"],
  };
}
