import { DATASETS, MEASURE_INFO, MEASURES } from "./catalog.mjs";
import { fieldType } from "./compute.mjs";
import { MEASURE_SPEC, MEASURE_TIME } from "./measure-table.mjs";
import { BoardError } from "./shared.mjs";
import { languageOf, words } from "./words.mjs";

export const MEASURES_VERSION = 1;
const FORMATS = { count: "integer", ratio: "percent", duration: "duration" };
const TERMINAL = ["completed", "failed", "cancelled"];
const ROLLUP_OPS = { SUM: "sum", AVERAGE: "avg", MAX: "max", MIN: "min", MEDIAN: "median", P90: "percentile", COUNT_DISTINCT: "count_distinct" };
/** What a request may ask of any field, written `sum:<field>`. */
const FIELD_OPS = { sum: "SUM", avg: "AVERAGE", max: "MAX", min: "MIN", median: "MEDIAN", p90: "P90", count_distinct: "COUNT_DISTINCT" };
const OP_NAMES = {
  zh: { sum: "合计", avg: "平均", max: "最大", min: "最小", median: "中位数", p90: "P90", count_distinct: "去重计数", count: "记录数" },
  en: { sum: "sum", avg: "average", max: "max", min: "min", median: "median", p90: "P90", count_distinct: "distinct", count: "Records" },
};

/** What each built-in number counts, in words a reader can check. */
const DESCRIPTIONS = {
  zh: {
    run_count: "所选时间内创建的运行，每条算一次，包含还在运行的。",
    completed_count: "状态为成功的运行次数。",
    failed_count: "状态为失败的运行次数。除以运行次数不等于失败率，因为失败率不算还在运行的。",
    failure_rate: "失败次数除以已经结束的运行次数（成功、失败、已取消）。没有结束的运行时为空。",
    uncached_input_tokens: "运行上报的未缓存输入 token 合计。没有上报的运行不计入，也不当作 0。",
    cache_read_tokens: "运行上报的缓存读 token 合计。没有上报的运行不计入，也不当作 0。",
    cache_write_tokens: "运行上报的缓存写 token 合计。没有上报的运行不计入，也不当作 0。",
    output_tokens: "运行上报的输出 token 合计。没有上报的运行不计入，也不当作 0。",
    first_response_median: "从首次入站到首次回复的时长，取中位数。没有回复的会话不计入。",
    first_response_p90: "从首次入站到首次回复的时长，90% 的会话不超过它。没有回复的会话不计入。",
    unanswered_count: "所选时间内首次入站、至今没有回复过的会话数。",
    unreplied_count: "最后一条消息还没有回复的会话数。看的是现在，不受时间范围影响。",
    inbound_count: "所选时间内收到的消息条数。",
  },
  en: {
    run_count: "Runs created in the period, including ones still going.",
    completed_count: "Runs that completed.",
    failed_count: "Runs that failed. Dividing by all runs is not the failure rate, which leaves out runs still going.",
    failure_rate: "Failed runs divided by finished runs (completed, failed, cancelled). Empty when nothing has finished.",
    uncached_input_tokens: "Uncached input tokens reported by runs. Runs without a report are left out, not counted as 0.",
    cache_read_tokens: "Cache-read tokens reported by runs. Runs without a report are left out, not counted as 0.",
    cache_write_tokens: "Cache-write tokens reported by runs. Runs without a report are left out, not counted as 0.",
    output_tokens: "Output tokens reported by runs. Runs without a report are left out, not counted as 0.",
    first_response_median: "Median time from first inbound message to first reply. Conversations without a reply are left out.",
    first_response_p90: "90% of conversations got their first reply within this time. Conversations without a reply are left out.",
    unanswered_count: "Conversations that started in the period and never got a reply.",
    unreplied_count: "Conversations whose last message has no reply yet. Shows the present, whatever the period.",
    inbound_count: "Messages received in the period.",
  },
};

/** The built-in measures with everything a reader needs to trust them. Derived from what the engine really computes. */
export function measureCatalog(locale = "zh") {
  const language = languageOf(locale);
  return DATASETS.flatMap((dataset) => MEASURES[dataset].map((id) => builtIn(dataset, id, language)));
}

function builtIn(dataset, id, language) {
  const spec = MEASURE_SPEC[id];
  const info = MEASURE_INFO[id];
  const [series] = spec.series ?? [];
  const status = (spec.filter ?? []).filter((item) => item.field_id === "status").map((item) => item.value);
  const ratio = id === "failure_rate";
  return {
    id,
    dataset_id: dataset,
    name: words(language)[id] ?? info.name,
    kind: ratio ? "business" : series && ["MEDIAN", "P90"].includes(series.rollup) ? "statistical" : "aggregate",
    expression: ratio
      ? { op: "ratio", numerator: { measure: "failed_count" }, denominator: { measure: "run_count", statuses: TERMINAL }, zero_denominator: "empty" }
      : series ? { op: ROLLUP_OPS[series.rollup], field: series.field_id, ...(series.rollup === "P90" ? { percentile: 90 } : {}) } : { op: "count" },
    format: info.stack === "tokens" ? "tokens" : FORMATS[info.unit],
    description: DESCRIPTIONS[language][id],
    built_in: true,
    version: MEASURES_VERSION,
    time_field: spec.time_field === "" ? null : MEASURE_TIME[dataset],
    filters: (spec.filter ?? []).map((item) => ({ field_id: item.field_id, operator: item.operator === "isEmpty" ? "is_empty" : "equals", ...(item.value === undefined ? {} : { value: item.value }) })),
    ...(ratio || status.length ? { statuses: ratio ? TERMINAL : status } : {}),
    empty: spec.count_all ? "zero" : "empty",
    additive: info.additive || info.stack === "tokens",
    drilldown: true,
  };
}

/**
 * Turns a requested measure into what the table engine computes. Accepts a built-in id, `count`, or `<op>:<field>`.
 * Nothing a request sends is run as code or SQL.
 */
export function resolveMeasure(engine, tableId, id, locale = "zh", saved = false) {
  const names = OP_NAMES[languageOf(locale)];
  if (typeof id !== "string") throw unknown("指标不合法");
  if (id === "count") return { id, label: names.count, format: "integer", empty: "zero", spec: { count_all: true } };
  if (Object.hasOwn(MEASURE_SPEC, id)) {
    const spec = MEASURE_SPEC[id];
    if (spec.table !== tableId) throw unknown(`「${words(locale)[id] ?? id}」不属于数据集「${engine.table(tableId).name}」`);
    const [found] = measureCatalog(locale).filter((item) => item.id === id);
    return { id, label: found.name, format: found.format, empty: found.empty, spec };
  }
  const at = id.indexOf(":");
  const op = at > 0 ? id.slice(0, at) : "";
  if (!Object.hasOwn(FIELD_OPS, op)) throw unknown(`没有「${id.slice(0, 60)}」这个指标`);
  const field = engine.field(tableId, id.slice(at + 1));
  const type = fieldType(engine.schema, tableId, field.id);
  if (!saved && op !== "count_distinct" && !["number", "any"].includes(type)) throw unknown(`「${field.name}」不是数字，只能去重计数`);
  return {
    id,
    label: `${field.name}（${names[op]}）`,
    format: op === "count_distinct" ? "integer" : numberFormat(field),
    ...(field.format && op !== "count_distinct" ? { number_format: field.format } : {}),
    empty: op === "count_distinct" ? "zero" : "empty",
    spec: { series: [{ field_id: field.id, rollup: FIELD_OPS[op] }] },
  };
}

function numberFormat(field) {
  const formatter = field.format?.formatter ?? "";
  if (formatter === "percentage_rounded") return "percent";
  return formatter === "cyn_rounded" || formatter === "dollar_rounded" ? "currency" : "decimal";
}

function unknown(message) {
  return new BoardError(message, 400, "invalid_measure");
}
