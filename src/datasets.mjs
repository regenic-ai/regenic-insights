import { DIMENSIONS, MEASURE_INFO, MEASURES, STACK_NAMES } from "./catalog.mjs";
import { dependencies, DIRECTIONS, fieldType, ITEM_STATUS, RUN_STATUS, TRIGGERS } from "./compute.mjs";
import { FILTER_OPERATORS } from "./filters.mjs";
import { MEASURE_SPEC, MEASURE_TIME, SPLIT } from "./measure-table.mjs";
import { componentQuery } from "./component-query.mjs";
import { BoardError } from "./shared.mjs";
import { languageOf, words } from "./words.mjs";

/** Name and description of the records that come from Regenic. People's own tables carry their own. */
const SYSTEM_COPY = {
  zh: {
    work_runs: ["自动化运行", "链路每执行一次是一条，带状态、触发方式和 token。"],
    conversations: ["会话", "每个会话一条，带渠道、首次响应时长和渠道自己的字段。"],
    messages: ["消息", "收到和发出的每条消息，只有时间和方向，没有正文。"],
    work_items: ["工单", "会话触发的处理单，记录处理到哪一步。"],
    deliveries: ["投递", "把结果发回外部系统的每次尝试。"],
    recipes: ["链路", "自动化链路的名称和启用状态。"],
  },
  en: {
    work_runs: ["Automation runs", "One record per recipe run, with its status, trigger and tokens."],
    conversations: ["Conversations", "One record per conversation, with its channel, first response time and connector fields."],
    messages: ["Messages", "Every message in or out: time and direction only, no content."],
    work_items: ["Work items", "What a conversation set in motion, and how far it got."],
    deliveries: ["Deliveries", "Each attempt to send a result back to an outside system."],
    recipes: ["Recipes", "Names of automation recipes and whether they are on."],
  },
};
/** Field names in English. Fields people added keep the name they gave them. */
const FIELD_NAMES = {
  id: "ID", recipe_id: "Recipe", status: "Status", created_at: "Created", updated_at: "Updated", thread_id: "Conversation", work_item_id: "Work item", channel: "Channel",
  executor_type: "Executor", trigger_kind: "Trigger", uncached_input_tokens: "Uncached input", cache_read_tokens: "Cache read", cache_write_tokens: "Cache write", output_tokens: "Output tokens",
  result_summary: "Result", display_name: "Name", first_inbound_at: "First inbound", first_response_at: "First response at", first_response_ms: "First response (ms)", first_response_minutes: "First response (min)",
  is_unreplied: "Unreplied now", last_activity_at: "Last activity", unit_kind: "Kind", direction: "Direction", occurred_at: "Time", kind: "Kind", attempts: "Attempts", name: "Name", enabled: "Enabled",
  one: "One", completed_sample: "Completed sample", failed_sample: "Failed sample", failure_sample: "Failure sample", unanswered: "No reply", inbound_sample: "Inbound sample",
};
/** Choices of Regenic's own fields in English. Connector and own choices keep the label they came with. */
const CHOICE_NAMES = new Map([
  [RUN_STATUS, { running: "Running", waiting_human: "Waiting", completed: "Completed", failed: "Failed", cancelled: "Cancelled" }],
  [ITEM_STATUS, { open: "Open", running: "Running", waiting_human: "Waiting", done: "Done", failed: "Failed", skipped: "Skipped" }],
  [TRIGGERS, { push: "Push", pull: "Scheduled", manual: "Manual" }],
  [DIRECTIONS, { inbound: "Inbound", outbound: "Outbound" }],
]);
const OWN_NOTE = { zh: "自建的数据集，可以直接填写和修改。", en: "Your own dataset. Rows can be typed in and changed." };
const VERSION = 1;
const MAX_CHOICES = 200;

export function datasetName(table, locale = "zh") {
  return table.system ? SYSTEM_COPY[languageOf(locale)][table.id]?.[0] ?? table.name : table.name;
}

export function fieldName(field, locale = "zh") {
  return field.system && languageOf(locale) === "en" ? FIELD_NAMES[field.id] ?? field.name : field.name;
}

export function choiceName(field, value, locale = "zh") {
  return (languageOf(locale) === "en" ? CHOICE_NAMES.get(field.labels)?.[value] : undefined) ?? field.labels?.[value];
}

/**
 * Everything that can be read right now: records from Regenic and tables people made. Imported and connector datasets
 * are not listed, because nothing reads them yet.
 */
export function listDatasets(engine, options = {}) {
  return [...engine.schema.values()].map((table) => describeDataset(engine, table.id, options));
}

export function describeDataset(engine, id, { locale = "zh", freshness = null, detail = false } = {}) {
  const table = engine.schema.get(id);
  if (!table) throw new BoardError(engine.removed[id] ? `数据集「${engine.removed[id]}」已经删除` : "这个数据集不存在", 404, "dataset_not_found");
  const copy = table.system ? SYSTEM_COPY[languageOf(locale)][id] : null;
  const plain = datasetFields(engine, id, locale);
  const fields = detail ? withChoices(engine, table, plain) : plain;
  return {
    id,
    name: datasetName(table, locale),
    description: copy?.[1] ?? (table.note || OWN_NOTE[languageOf(locale)]),
    kind: table.system ? "system" : "custom",
    version: VERSION,
    time_field: table.time || null,
    default_columns: defaultColumns(engine, table, fields),
    records: engine.page(id, 0, 1).total,
    field_count: fields.filter((field) => !field.helper).length,
    capabilities: { read: true, edit: !table.system, aggregate: true, drilldown: true, export: false },
    // Rows typed in here are always current; records from Regenic are as new as the last change that was read.
    freshness: table.system ? freshness : { state: "ready", updated_at: null, source: "local" },
    ...(detail ? { fields, metrics: metricsOf(table, locale), splits: splitsOf(table), quick_views: quickViews(table, fields, locale), recommendations: recommend(engine, table, fields, locale) } : {}),
  };
}

/**
 * What a reader sees first, worked out from what the fields are, so every dataset gets it without a list of its own:
 * the name, a few categories, the main number and the main time. Tables people made show everything they put in.
 */
function defaultColumns(engine, table, fields) {
  const usable = fields.filter((field) => !field.helper && !field.unavailable);
  if (!table.system) return usable.slice(0, 40).map((field) => field.id);
  const plain = usable.filter((field) => field.source === "regenic" && field.role !== "identifier" && !field.id.startsWith("attr:"));
  const primary = plain.filter((field) => field.id === table.primary.id);
  const rest = plain.filter((field) => field.id !== table.primary.id);
  const kinds = rest.filter((field) => field.type === "boolean" || isCategory(engine, field)).slice(0, 4);
  const linked = rest.filter((field) => field.type === "link" && !isCategory(engine, field)).slice(0, 1);
  // One number says what a record is about. With several, none of them does.
  const measures = rest.filter((field) => field.role === "measure");
  const numbers = measures.length === 1 ? measures : [];
  const times = rest.filter((field) => field.role === "time");
  const time = [times.find((field) => field.id === (table.newest ?? table.time)) ?? times[0]].filter(Boolean);
  const picked = [...primary, ...linked, ...kinds, ...numbers, ...time];
  return (picked.length ? picked : usable.slice(0, 1)).map((field) => field.id);
}

/** Choices and links to a list of names. A link to records that keep coming in, such as messages, does not sort anything into kinds. */
function isCategory(engine, field) {
  return field.type === "select" || (field.type === "link" && !engine.schema.get(field.link.dataset_id)?.time);
}

export function datasetFields(engine, id, locale = "zh") {
  const table = engine.schema.get(id) ?? engine.table(id);
  return table.fields.map((field) => describeField(engine, table, field, locale));
}

/** `type` says what the field is, `value_type` what its cells end up holding, and `unavailable` why it cannot be used. */
function describeField(engine, table, field, locale) {
  const result = fieldType(engine.schema, table.id, field.id);
  const computed = field.type === "formula" || field.type === "lookup";
  const lost = computed ? brokenReference(engine, table.id, field) : "";
  const valueType = result === "checkbox" ? "boolean" : result === "any" ? "unknown" : result;
  const usable = !lost;
  return {
    id: field.id,
    name: fieldName(field, locale),
    type: field.type === "id" ? "text" : field.type === "checkbox" ? "boolean" : computed ? "formula" : field.type,
    value_type: valueType,
    role: field.type === "id" ? "identifier" : result === "datetime" ? "time" : result === "number" ? "measure" : "dimension",
    nullable: field.type !== "id",
    editable: !table.system && !computed,
    aggregatable: usable && (result === "number" || result === "any") && field.type !== "id",
    groupable: usable && field.type !== "id",
    filterable: usable,
    operators: usable ? FILTER_OPERATORS[result] ?? FILTER_OPERATORS.any : [],
    source: field.system ? "regenic" : computed ? field.type : "own",
    ...(field.helper ? { helper: true } : {}),
    ...(field.options ? { options: field.options.map((value) => ({ value, label: choiceName(field, value, locale) ?? value, ...(field.tones?.[value] ? { tone: field.tones[value] } : {}) })) } : {}),
    ...(field.type === "link" ? { link: { dataset_id: field.link_table, multiple: false } } : {}),
    ...(field.format ? { format: field.format } : {}),
    ...(field.unit ? { unit: field.unit } : {}),
    ...(lost ? { unavailable: lost } : {}),
  };
}

/** Says which reference a computed field lost, following fields it reads through others. */
function brokenReference(engine, tableId, field, seen = new Set()) {
  const key = `${tableId}/${field.id}`;
  if (seen.has(key)) return "";
  seen.add(key);
  for (const used of dependencies(tableId, field)) {
    const at = used.indexOf("/");
    const [from, id] = [used.slice(0, at), used.slice(at + 1)];
    const found = engine.schema.get(from)?.byId.get(id);
    if (!found) {
      const name = engine.schema.has(from) ? engine.removed[used] : engine.removed[from];
      return name ? `引用的「${name}」已删除` : "引用的字段已经不存在";
    }
    const deeper = found.type === "formula" || found.type === "lookup" ? brokenReference(engine, from, found, seen) : "";
    if (deeper) return deeper;
  }
  return "";
}

/**
 * What can be counted here, first the number of records. `query` is the same number written as a table component,
 * so a chart can go on from a built-in measure when it needs conditions or groups of its own.
 */
function metricsOf(table, locale) {
  const copy = words(locale);
  const built = (MEASURES[table.id] ?? []).map((id) => {
    const spec = MEASURE_SPEC[id];
    const info = MEASURE_INFO[id];
    return {
      id, name: copy[id] ?? info.name, measure: id, unit: info.unit, additive: info.additive, stack: info.stack,
      ...(spec.count_all && !spec.filter ? { records: true } : {}),
      ...(spec.time_field === "" ? { now: true } : {}),
      query: {
        ...(spec.count_all ? { count_all: true } : { series: spec.series }),
        conditions: spec.filter ?? [],
        ...(info.unit === "ratio" ? { number_format: { formatter: "percentage_rounded" } } : {}),
      },
    };
  });
  if (built.some((item) => item.records)) return built;
  const name = datasetName(table, locale);
  // A table people made can be called anything, "target" for one, so its name alone does not say that records are counted.
  const counted = languageOf(locale) === "en" ? table.system ? `Number of ${name.toLowerCase()}` : `Records in ${name}` : `${name}${table.system ? "" : "记录"}数`;
  return [{ id: "count", name: counted, unit: "count", additive: true, stack: "", records: true, query: { count_all: true, conditions: [] } }, ...built];
}

/** Filters worth one click, worked out from the fields: flags, choices that need someone, and the latest days. */
function quickViews(table, fields, locale) {
  const usable = fields.filter((field) => !field.helper && !field.unavailable && !field.id.startsWith("attr:"));
  const one = (id, name, field, rest) => ({ id, name, filters: { logic: "and", items: [{ field_id: field.id, operator: "equals", ...rest }] } });
  const flags = usable.filter((field) => field.value_type === "boolean").map((field) => one(field.id, field.name, field, { value: true }));
  const choices = usable.flatMap((field) => (field.options ?? []).filter((option) => ["bad", "wait"].includes(option.tone)).map((option) => one(`${field.id}_${option.value}`, option.label, field, { value: option.value })));
  const times = usable.filter((field) => field.role === "time");
  const time = times.find((field) => field.id === (table.newest ?? table.time)) ?? times[0];
  return [...flags.slice(0, 2), ...choices.slice(0, 2), ...(time ? [one("recent", words(locale).last_7_days, time, { value: { relative: "last_7_days" } })] : [])];
}

/** Choices that are only known from the records, such as channels. */
function withChoices(engine, table, fields) {
  const open = fields.filter((field) => field.type === "select" && !field.options);
  if (!open.length) return fields;
  const rows = engine.rows(table.id);
  return fields.map((field) => {
    if (!open.includes(field)) return field;
    const found = new Map();
    for (const row of rows) {
      const cell = engine.cell(table.id, row, field.id);
      if (cell?.value != null && found.size < MAX_CHOICES) found.set(cell.value, cell.text);
    }
    return { ...field, options: [...found].map(([value, label]) => ({ value, label })).sort((left, right) => left.label.localeCompare(right.label)) };
  });
}

/**
 * Charts to start from, best first. Everything follows from the metrics, the dimensions and the roles of the fields,
 * so a table made a minute ago gets suggestions too.
 */
function recommend(engine, table, fields, locale) {
  const language = languageOf(locale);
  const english = language === "en";
  const usable = fields.filter((field) => !field.helper && !field.unavailable);
  const own = usable.filter((field) => field.source !== "regenic");
  const time = usable.find((field) => field.id === table.time) ?? usable.find((field) => field.role === "time");
  const metrics = metricsOf(table, locale);
  const records = metrics.find((item) => item.records);
  const splits = splitsOf(table);
  const groups = usable.filter((field) => field.role === "dimension" && isCategory(engine, field) && !field.id.startsWith("attr:"));
  const ranked = [...groups.filter((field) => splits[field.id]), ...groups.filter((field) => !splits[field.id])];
  const numbers = (table.system ? own : usable).filter((field) => field.aggregatable && field.value_type === "number");
  const by = (label, field) => (english ? `${label} by ${field}` : `各${field}的${spaced(label)}`);
  const daily = (label) => (english ? `${label} per day` : `每天的${spaced(label)}`);
  const list = [];
  const add = (id, title, reason, component, picked = false) => list.push({ id, title, reason, picked, component: { id, title, ...component } });
  /** The metric as a component, in the built-in form when there is one. */
  const chart = (metric, presentation, field = null) => {
    if (metric.measure && (!field || field === time || splits[field.id])) return { dataset: table.id, measure: metric.measure, presentation, ...(!field ? {} : field === time ? { grain: "day" } : { split: splits[field.id] }) };
    const { conditions, ...query } = metric.query;
    return { table: table.id, ...query, presentation, ...(conditions.length ? { filter: { conjunction: "and", conditions } } : {}), ...(field ? { group_by: [{ field_id: field.id, ...(field === time ? { grain: "day" } : {}) }] } : {}) };
  };
  for (const metric of metrics.filter((item) => !item.stack)) add(metric.id, metric.name, "number", chart(metric, "number"), list.length < 4);
  if (time) add("over_time", daily(records.name), "trend", chart(records, "bar", time), true);
  const [main, ...others] = ranked;
  if (main) add(`by_${main.id}`, by(records.name, main.name), "breakdown", chart(records, "table", main), true);
  for (const field of [...others.filter((item) => item.options?.some((option) => option.tone)), ...others.filter((item) => !item.options?.some((option) => option.tone))].slice(0, 2)) {
    add(`by_${field.id}`, by(records.name, field.name), "share", chart(records, "pie", field));
  }
  for (const stack of new Set(metrics.map((item) => item.stack).filter(Boolean))) {
    const [first, ...rest] = metrics.filter((item) => item.stack === stack).map((item) => item.measure);
    if (time) add(`stack_${stack}`, daily(STACK_NAMES[language][stack] ?? stack), "trend", { dataset: table.id, measure: first, measures: rest, presentation: "bar", grain: "day" });
  }
  const spread = metrics.find((item) => item.measure && !item.additive && !item.stack);
  if (time && spread) add(`${spread.id}_daily`, daily(spread.name), "trend", chart(spread, "line", time));
  for (const field of numbers.slice(0, 4)) {
    const label = english ? `Total ${field.name}` : `${field.name}合计`;
    add(`sum_${field.id}`, label, "number", { table: table.id, series: [{ field_id: field.id, rollup: "SUM" }], presentation: "number" }, !table.system && list.length < 5);
  }
  return list;
}

/** Chinese text leaves a space before a Latin word. */
const spaced = (label) => (/^[\x21-\x7e]/.test(label) ? ` ${label}` : label);

/** Which split of the built-in measures a field stands for. */
function splitsOf(table) {
  return Object.fromEntries((DIMENSIONS[table.id] ?? []).map((id) => [SPLIT[id] ?? id, id]));
}

/** Fields a saved component reads, as `{ dataset_id, field_id }`. Templates list their needs from this, so the two cannot drift apart. */
export function componentFields(component, spec) {
  const query = componentQuery(component);
  if (query) {
    const at = (dataset, ids) => [...new Set(ids.filter(Boolean))].map((id) => ({ dataset_id: dataset, field_id: id }));
    const filters = [];
    const visit = (group) => {
      for (const item of group?.items ?? []) {
        if (Array.isArray(item?.items)) visit(item);
        else if (item?.field_id) filters.push(item.field_id);
      }
    };
    visit(query.filters);
    const fields = [
      ...(component.table ? [] : [MEASURE_TIME[query.dataset_id]]),
      query.time_field,
      ...(query.dimensions ?? []).map((item) => item.field_id),
      ...filters,
      ...(query.columns ?? []),
      ...query.measures.flatMap((id) => {
        const [operator, field] = id.split(":");
        if (field) return [field];
        const measure = spec[id];
        return [...(measure?.series ?? []), ...(measure?.filter ?? [])].map((part) => part.field_id);
      }),
    ];
    return at(query.dataset_id, fields);
  }
  const at = (dataset, ids) => [...new Set(ids.filter(Boolean))].map((id) => ({ dataset_id: dataset, field_id: id }));
  if (component.table) {
    return at(component.table, [component.time_field, ...(component.presentation === "list" ? component.columns ?? [] : []), ...(component.series ?? []).map((item) => item.field_id), ...(component.group_by ?? []).map((item) => item.field_id), ...(component.filter?.conditions ?? []).map((item) => item.field_id)]);
  }
  const measures = [component.measure, ...(component.measures ?? [])].map((id) => spec[id]).filter(Boolean);
  const split = component.split === "source" ? "channel" : component.split;
  return at(component.dataset, [MEASURE_TIME[component.dataset], split, ...measures.flatMap((item) => [...(item.series ?? []), ...(item.filter ?? [])].map((part) => part.field_id))]);
}
