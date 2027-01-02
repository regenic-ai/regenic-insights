import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { boardTemplates, builtinBoards, openBoards } from "../src/boards.mjs";
import { handleCatalog, legacyCatalog } from "../src/catalog-api.mjs";
import { catalog } from "../src/catalog.mjs";
import { createEngine } from "../src/compute.mjs";
import { drilldown, queryDataset } from "../src/dataset-query.mjs";
import { componentFields, describeDataset, listDatasets } from "../src/datasets.mjs";
import { measureCatalog } from "../src/measures.mjs";
import { queryBoard, queryList } from "../src/query.mjs";
import { openStore } from "../src/store.mjs";
import { handleTables } from "../src/tables-api.mjs";
import { openTables } from "../src/tables.mjs";
import { describe as describeTemplate } from "../src/templates.mjs";
import { openViews } from "../src/views.mjs";
import { change, startKernel } from "./fake-kernel.mjs";

const now = new Date("2026-12-03T12:00:00.000Z");
const WEEK = { from: "2026-11-27T00:00:00.000Z", to: "2026-12-04T00:00:00.000Z" };
const ready = { state: "ready", updated_at: "2026-12-03T11:59:00.000Z", history_from: "2026-11-01T00:00:00.000Z", source: "regenic" };
const code = (wanted, status) => (error) => {
  assert.equal(error.code, wanted, error.message);
  if (status) assert.equal(error.status, status);
  return true;
};

function lab(run) {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  try {
    const store = openStore(join(root, "insights.sqlite"));
    const tables = openTables(join(root, "tables.json"));
    const views = openViews(join(root, "views.json"));
    const boards = openBoards(join(root, "boards.json"), store.database);
    const engine = (timezone = "UTC") => createEngine(store.database, tables.data, { now, timezone });
    const call = (method, path, body = {}, extra = {}) => handleCatalog({ method, url: new URL(`http://x${path}`), body, engine, views, boards, freshness: ready, ...extra });
    return run({ root, store, tables, views, boards, engine, call });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function changes() {
  const at = "2026-12-01T00:00:00.000Z";
  const list = [change("recipe", "recipe-1", { name: "规则一", enabled: true }), change("recipe", "recipe-2", { name: "规则二", enabled: true })];
  for (const [id, status] of [["1", "PUBLISHED"], ["2", "FOLLOWING"], ["3", "FOLLOWING"]]) {
    list.push(change("conversation", `crm:${id}`, { display_name: `订单${id}`, source: "crm", last_activity_at: at, attributes: { status } }));
    list.push(change("work_item", `i${id}`, { thread_id: `crm:${id}`, recipe_id: "recipe-1", status: "done", created_at: at, updated_at: at }));
  }
  const run = (id, item, recipe, status, when, output) => list.push(change("work_run", id, { work_item_id: item, recipe_id: recipe, executor_type: "agent", trigger_kind: "push", status, created_at: when, updated_at: when, output_tokens: output }));
  run("r1", "i1", "recipe-1", "completed", "2026-12-01T01:00:00.000Z", 10);
  run("r2", "i1", "recipe-1", "failed", "2026-12-01T02:00:00.000Z", 20);
  run("r3", "i2", "recipe-1", "completed", "2026-12-02T01:00:00.000Z", 30);
  run("r4", "gone", "recipe-2", "cancelled", "2026-12-02T02:00:00.000Z", null);
  run("r5", "i3", "recipe-2", "running", "2026-12-02T17:00:00.000Z", null);
  return list;
}
const sources = [{ source: "crm", label: "CRM", conversation_fields: [{ key: "status", label: "状态", type: "enum", options: [{ value: "PUBLISHED", label: "已发布" }, { value: "FOLLOWING", label: "跟进中" }] }] }];
const fill = (store) => {
  store.rememberSources(sources);
  changes().forEach((item, at) => store.apply({ ...item, seq: String(at + 1) }));
};

test("datasets list Regenic records and own tables, with what each field can do", () => lab(({ store, tables, engine }) => {
  fill(store);
  const { id } = tables.createTable("目标");
  const found = listDatasets(engine(), { freshness: ready });
  assert.deepEqual(found.filter((item) => item.kind === "system").map((item) => item.id).slice(0, 2), ["work_runs", "conversations"]);
  assert.deepEqual([found.at(-1).id, found.at(-1).kind, found.at(-1).capabilities.edit], [id, "custom", true]);
  const runs = describeDataset(engine(), "work_runs", { freshness: ready, detail: true });
  assert.equal(runs.records, 5);
  assert.equal(runs.freshness.updated_at, ready.updated_at);
  assert.deepEqual([runs.capabilities.edit, runs.capabilities.export], [false, false]);
  const field = (name) => runs.fields.find((item) => item.id === name);
  assert.deepEqual([field("id").role, field("id").nullable, field("status").type, field("created_at").role, field("output_tokens").aggregatable, field("status").aggregatable], ["identifier", false, "select", "time", true, false]);
  assert.equal(runs.fields.filter((item) => item.source === "regenic").every((item) => !item.editable), true);
  assert.equal(describeDataset(engine(), "work_runs", { locale: "en", detail: true }).fields.find((item) => item.id === "status").name, "Status");
  assert.throws(() => describeDataset(engine(), "nothing"), code("dataset_not_found", 404));
}));

test("a computed field that lost its source says so and cannot be used", () => lab(({ tables, engine }) => {
  const table = tables.createTable("账").id;
  const first = tables.saveField(table, { name: "金额", type: "number" }, engine().schema).id;
  const second = tables.saveField(table, { name: "两倍", type: "formula", expression: "[金额] * 2" }, engine().schema).id;
  const third = tables.saveField(table, { name: "四倍", type: "formula", expression: "[两倍] * 2" }, engine().schema).id;
  const read = (id) => describeDataset(engine(), table, { detail: true }).fields.find((item) => item.id === id);
  assert.deepEqual([read(second).type, read(second).value_type, read(second).aggregatable, read(second).editable], ["formula", "number", true, false]);
  tables.removeField(table, first, engine().schema);
  for (const id of [second, third]) {
    assert.match(read(id).unavailable, /「金额」已删除/);
    assert.deepEqual([read(id).aggregatable, read(id).filterable, read(id).operators], [false, false, []]);
  }
}));

test("every recommendation can be added to a board and computed", () => lab(({ store, tables, engine }) => {
  fill(store);
  const { id } = tables.createTable("目标");
  tables.saveField(id, { name: "金额", type: "number" }, engine().schema);
  tables.saveField(id, { name: "哪天", type: "date" }, engine().schema);
  for (const locale of ["zh", "en"]) for (const dataset of listDatasets(engine())) {
    const { recommendations } = describeDataset(engine(), dataset.id, { detail: true, locale });
    assert.ok(recommendations.length && recommendations.some((item) => item.picked), dataset.id);
    assert.equal(new Set(recommendations.map((item) => item.id)).size, recommendations.length);
    const board = { id: "b", title: "板", filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" }, components: recommendations.map((item) => item.component), layout: recommendations.map((item, at) => ({ component_id: item.id, x: 0, y: at * 4, w: 6, h: 4 })) };
    for (const { id: component, result } of queryBoard(store.database, board, now, tables.data).components) assert.equal(result.error, undefined, `${dataset.id} ${component}`);
  }
}));

test("legacy components publish one query declaration", () => lab(({ store, tables, engine }) => {
  const table = tables.createTable("目标").id;
  const amount = tables.saveField(table, { name: "金额", type: "number" }, engine().schema).id;
  const day = tables.saveField(table, { name: "日期", type: "date" }, engine().schema).id;
  const board = {
    id: "query_model",
    title: "查询模型",
    filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
    components: [{
      id: "chart",
      title: "金额",
      table,
      series: [{ field_id: amount, rollup: "SUM" }],
      group_by: [{ field_id: day, grain: "day" }],
      time_field: day,
      filter: { conjunction: "or", conditions: [{ field_id: amount, operator: "isGreater", value: 1 }] },
      presentation: "bar",
    }],
    layout: [{ component_id: "chart", x: 0, y: 0, w: 6, h: 4 }],
  };
  const component = queryBoard(store.database, board, now, tables.data).components[0];
  assert.deepEqual(component.query, {
    dataset_id: table,
    measures: [`sum:${amount}`],
    dimensions: [{ field_id: day, grain: "day" }],
    time_field: day,
    grain: "day",
    filters: { logic: "or", items: [{ field_id: amount, operator: "gt", value: 1 }] },
    presentation: "bar",
  });
  assert.deepEqual(componentFields(board.components[0], {}), [
    { dataset_id: table, field_id: day },
    { dataset_id: table, field_id: amount },
  ]);
}));

test("the older catalog and the new ones describe the same measures", () => lab(({ engine }) => {
  for (const locale of ["zh", "en"]) {
    const [old, next] = [catalog(locale), legacyCatalog(engine(), locale)];
    assert.deepEqual(next.datasets, old.datasets);
    assert.deepEqual(next.measures.map((item) => ({ ...item, description: undefined, format: undefined, time_field: undefined })), old.measures.map((item) => ({ ...item, description: undefined, format: undefined, time_field: undefined })));
    assert.equal(measureCatalog(locale).every((item) => item.description && item.format && item.version && item.empty), true);
  }
}));

test("the dataset query gives the same numbers as the dashboards", () => lab(({ store, tables, engine }) => {
  fill(store);
  const measures = ["run_count", "completed_count", "failed_count", "failure_rate", "output_tokens"];
  const board = { ...builtinBoards().automation, filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" } };
  const drawn = Object.fromEntries(queryBoard(store.database, board, now, tables.data).components.map((item) => [item.id, item.result]));
  const total = queryDataset(engine(), { dataset_id: "work_runs", measures, time: WEEK });
  assert.deepEqual([total.rows[0].run_count, total.rows[0].completed_count, total.rows[0].failed_count, total.rows[0].failure_rate], ["runs", "completed", "failed", "rate"].map((id) => drawn[id].value));
  assert.deepEqual(total.totals, { run_count: 5, completed_count: 2, failed_count: 1, failure_rate: 0.25, output_tokens: 60 });
  const daily = queryDataset(engine(), { dataset_id: "work_runs", measures: ["run_count", "failed_count", "failure_rate"], time: { relative: "last_7_days", grain: "day" } });
  assert.deepEqual(daily.rows.map((row) => [row.time, row.run_count]), drawn.daily_runs.buckets.map((item) => [item.key, item.value]));
  // Days without runs count 0, while a rate without runs stays blank.
  assert.deepEqual([daily.rows[0].run_count, daily.rows[0].failed_count, daily.rows[0].failure_rate], [0, 0, null]);
  const recipes = queryDataset(engine(), { dataset_id: "work_runs", measures: ["run_count", "failed_count"], dimensions: ["recipe_id"], time: WEEK });
  assert.deepEqual(recipes.rows.map((row) => [row._labels.recipe_id, row.run_count, row.failed_count]), [["规则一", 3, 1], ["规则二", 2, 0]]);
}));

test("choices of Regenic fields follow the language, and connector choices keep their own names", () => lab(({ store, engine }) => {
  fill(store);
  const read = (locale) => {
    const rows = queryDataset(engine(), { dataset_id: "work_runs", columns: ["status"], filters: { logic: "and", items: [{ field_id: "id", operator: "equals", value: "r2" }] } }, { locale }).rows;
    const groups = queryDataset(engine(), { dataset_id: "work_runs", measures: ["run_count"], dimensions: ["status"], time: WEEK }, { locale }).rows;
    const options = describeDataset(engine(), "work_runs", { locale, detail: true }).fields.find((item) => item.id === "status").options;
    return [rows[0].status, groups.find((row) => row.status === "failed")._labels.status, options.find((item) => item.value === "failed").label];
  };
  assert.deepEqual(read("zh"), [{ text: "失败", value: "failed" }, "失败", "失败"]);
  assert.deepEqual(read("en"), [{ text: "Failed", value: "failed" }, "Failed", "Failed"]);
  const channel = describeDataset(engine(), "conversations", { locale: "en", detail: true }).fields.find((item) => item.id === "attr:crm:status");
  assert.equal(channel.options[0].label, "已发布");
}));

test("days follow the time zone of the query", () => lab(({ store, engine }) => {
  fill(store);
  const days = (timezone) => queryDataset(engine(timezone), { dataset_id: "work_runs", measures: ["run_count"], time: { relative: "last_7_days", grain: "day" } }).rows.filter((row) => row.run_count).map((row) => [row.time, row.run_count]);
  assert.deepEqual(days("UTC"), [["2026-12-01", 2], ["2026-12-02", 3]]);
  assert.deepEqual(days("Asia/Shanghai"), [["2026-12-01", 2], ["2026-12-02", 2], ["2026-12-03", 1]]);
}));

test("groups past the limit become one row worked out from their records, and open the same records", () => lab(({ store, engine }) => {
  let seq = 0;
  for (let at = 0; at < 12; at += 1) for (let run = 0; run <= at; run += 1) store.apply({ ...change("work_run", `r${at}-${run}`, { recipe_id: `p${at}`, status: run % 2 ? "failed" : "completed", created_at: "2026-12-01T01:00:00.000Z", updated_at: "2026-12-01T01:00:00.000Z" }), seq: String(++seq) });
  const request = { dataset_id: "work_runs", measures: ["run_count", "failed_count", "failure_rate"], dimensions: ["recipe_id"], time: WEEK, limit: 8, other_bucket: true };
  const answer = queryDataset(engine(), request);
  const other = answer.rows.at(-1);
  assert.deepEqual([answer.rows.length, other._key, other.run_count, other.failed_count, other.failure_rate], [9, "other", 10, 4, 0.4]);
  assert.equal(answer.rows.reduce((sum, row) => sum + row.run_count, 0), answer.totals.run_count);
  for (const row of answer.rows) for (const measure of ["run_count", "failed_count"]) assert.equal(drilldown(engine(), { ...request, drilldown: { key: row._key, measure } }).total, row[measure]);
  const page = drilldown(engine(), { ...request, drilldown: { limit: 50 } });
  assert.deepEqual([page.total, page.items.length, page.next_offset], [78, 50, 50]);
  const second = queryDataset(engine(), { ...request, other_bucket: false, offset: 8 });
  assert.deepEqual([second.rows.length, second.total, second.next_offset], [4, 12, undefined]);
}));

test("filters nest, and dashboard filters that do not fit are reported", () => lab(({ store, engine }) => {
  fill(store);
  const count = (filters, extra = {}) => queryDataset(engine(), { dataset_id: "work_runs", measures: ["count"], filters, ...extra });
  const status = (operator, value) => ({ field_id: "status", operator, value });
  assert.equal(count({ logic: "or", items: [status("equals", "failed"), { logic: "and", items: [status("equals", "completed"), { field_id: "output_tokens", operator: "gte", value: 30 }] }] }).rows[0].count, 2);
  assert.equal(count({ logic: "and", items: [status("in", ["failed", "cancelled"])] }).rows[0].count, 2);
  assert.equal(count({ logic: "and", items: [{ field_id: "output_tokens", operator: "between", value: [10, 20] }] }).rows[0].count, 2);
  assert.equal(count({ logic: "and", items: [{ field_id: "created_at", operator: "equals", value: { relative: "yesterday" } }] }).rows[0].count, 3);
  const global = (items, logic = "and") => queryDataset(engine(), { dataset_id: "conversations", measures: ["count"], global_filters: { logic, items } });
  const lost = { field_id: "recipe_id", operator: "equals", value: "recipe-1" };
  const crm = { field_id: "channel", operator: "equals", value: "other" };
  const some = global([lost, crm]);
  assert.deepEqual([some.rows[0].count, some.ignored_filters.length, some.applied_filters.items], [0, 1, [crm]]);
  assert.match(some.ignored_filters[0].reason, /没有这个字段/);
  // Dropping half of "any of" would hide records that should stay, so the group is left out whole.
  assert.deepEqual([global([lost, crm], "or").rows[0].count, global([lost, crm], "or").ignored_filters.length], [3, 2]);
  assert.throws(() => count({ logic: "and", items: [lost && { field_id: "missing", operator: "equals", value: 1 }] }), code("field_not_found"));
  assert.throws(() => count({ logic: "and", items: [status("gt", 1)] }), code("invalid_filter"));
}));

test("requests that cannot be answered say why", () => lab(({ store, engine }) => {
  fill(store);
  const ask = (request) => () => queryDataset(engine(), { dataset_id: "work_runs", ...request });
  assert.throws(ask({ measures: ["sum:status"] }), code("invalid_measure"));
  assert.throws(ask({ measures: ["process.exit()"] }), code("invalid_measure"));
  assert.throws(ask({ measures: ["first_response_median"] }), code("invalid_measure"));
  assert.throws(ask({ measures: ["count"], time: { from: "2020-01-01", to: "2026-12-01", grain: "day" } }), code("too_many_buckets"));
  assert.throws(ask({ measures: ["count"], time: { from: "2026-12-02", to: "2026-12-01" } }), code("invalid_query"));
  assert.throws(ask({ permission_context: "team:1" }), code("permission_unavailable", 403));
  assert.throws(ask({ limit: 0 }), code("invalid_query"));
  assert.throws(ask({ dataset_id: "gone" }), code("dataset_not_found"));
  assert.throws(() => queryDataset(engine(), { dataset_id: "conversations", measures: ["unreplied_count"], time: { ...WEEK, grain: "day" } }), code("invalid_measure"));
}));

test("an empty answer tells apart no records, the wrong period and strict filters", () => lab(({ store, engine }) => {
  const ask = (request = {}) => queryDataset(engine(), { dataset_id: "work_runs", ...request });
  assert.equal(ask().empty.code, "no_records");
  fill(store);
  const past = { from: "2026-01-01T00:00:00.000Z", to: "2026-01-02T00:00:00.000Z" };
  assert.deepEqual([ask({ time: past }).empty.code, ask({ time: past }).empty.latest_at], ["out_of_range", "2026-12-02T17:00:00.000Z"]);
  assert.equal(ask({ filters: { logic: "and", items: [{ field_id: "executor_type", operator: "equals", value: "x" }] } }).empty.code, "filtered");
  // Runs without a failure are an answer.
  const calm = ask({ measures: ["failed_count"], time: { from: "2026-12-02T00:00:00.000Z", to: "2026-12-03T00:00:00.000Z" } });
  assert.deepEqual([calm.rows[0].failed_count, calm.empty], [0, undefined]);
}));

test("records come a page at a time, in the order of the view", () => lab(({ store, engine, views }) => {
  fill(store);
  const view = views.create({ dataset_id: "work_runs", name: "用量", columns: ["status", "output_tokens"], sorts: [{ field_id: "output_tokens", direction: "asc" }], page_size: 10 }, engine());
  const ask = (request = {}) => queryDataset(engine(), { view_id: view.id, ...request }, { viewOf: views.find });
  // Rows without a value come last in both directions.
  assert.deepEqual(ask().rows.map((row) => row.output_tokens?.number ?? null), [10, 20, 30, null, null]);
  assert.deepEqual(ask({ sort: { field: "output_tokens", direction: "desc" } }).rows.map((row) => row.output_tokens?.number ?? null), [30, 20, 10, null, null]);
  assert.deepEqual([ask({ limit: 2 }).next_offset, ask({ limit: 2, offset: 4 }).rows.length, ask().limit], [2, 1, 10]);
  assert.equal(queryDataset(engine(), { dataset_id: "work_runs", limit: 400 }, { preview: true }).limit, 20);
  assert.throws(() => queryDataset(engine(), { view_id: "gone" }), code("view_not_found", 404));
}));

test("two windows cannot overwrite each other's view", () => lab(({ root, engine, call }) => {
  const view = call("POST", "/api/views", { dataset_id: "work_runs", name: "失败的", columns: ["status"], filters: { logic: "and", items: [{ field_id: "status", operator: "equals", value: "failed" }] } });
  assert.deepEqual([view.revision, view.visibility], [1, "private"]);
  const next = call("PUT", `/api/views/${view.id}`, { ...view, name: "失败运行" });
  assert.equal(next.revision, 2);
  assert.throws(() => call("PUT", `/api/views/${view.id}`, { ...view, name: "别的" }), (error) => code("revision_conflict", 409)(error) && error.details.current.name === "失败运行");
  assert.throws(() => call("PUT", `/api/views/${view.id}`, { ...view, revision: undefined }), code("revision_required", 428));
  assert.throws(() => call("DELETE", `/api/views/${view.id}`), code("revision_required", 428));
  assert.throws(() => call("POST", "/api/views", { dataset_id: "work_runs", name: "失败运行", columns: ["status"] }), code("invalid_view"));
  assert.throws(() => call("POST", "/api/views", { dataset_id: "work_runs", name: "透视", kind: "pivot", columns: ["status"] }), code("view_kind_unavailable"));
  assert.throws(() => call("POST", "/api/views", { dataset_id: "work_runs", name: "共享", visibility: "shared", columns: ["status"] }), code("sharing_unavailable", 403));
  assert.equal(openViews(join(root, "views.json")).get(view.id).name, "失败运行");
  call("DELETE", `/api/views/${view.id}`, {}, { ifMatch: '"2"' });
  assert.throws(() => call("GET", `/api/views/${view.id}`), code("view_not_found", 404));
  assert.ok(engine());
}));

test("dashboard revisions reject stale saves", () => lab(({ boards }) => {
  const made = boards.save({
    id: "board_revision", title: "板", builtin: false,
    filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
    components: [], layout: [],
  });
  assert.equal(made.revision, 1);
  const next = boards.save({ ...made, title: "新板" }, made.revision, true);
  assert.equal(next.revision, 2);
  assert.throws(() => boards.save({ ...made, title: "旧板" }, made.revision, true), code("revision_conflict", 409));
  assert.throws(() => boards.save({ ...next, revision: undefined, title: "无版本" }, undefined, true), code("revision_required", 428));
}));

test("older dashboard files receive revision one on open", () => lab(({ root }) => {
  const path = join(root, "old-boards.json");
  writeFileSync(path, JSON.stringify({ boards: {
    old: {
      id: "old",
      title: "旧板",
      builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [],
      layout: [],
    },
  } }));
  const migrated = openBoards(path).get("old");
  assert.equal(migrated.revision, 1);
  assert.equal(JSON.parse(readFileSync(path, "utf8")).boards.old.revision, 1);
}));

test("components read their view, and deleting it names them first", () => lab(({ store, tables, engine, views, boards, call }) => {
  fill(store);
  const view = views.create({ dataset_id: "work_runs", name: "失败的", kind: "list", columns: ["status", "output_tokens"], filters: { logic: "and", items: [{ field_id: "status", operator: "equals", value: "failed" }] }, sorts: [{ field_id: "created_at", direction: "desc" }] }, engine());
  const board = boards.save({
    id: "board_v", title: "板", builtin: false, filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
    components: [{ id: "n", title: "数量", table: "work_runs", count_all: true, presentation: "number", view_id: view.id }, { id: "l", title: "名单", table: "work_runs", presentation: "list", columns: [], view_id: view.id }],
    layout: [{ component_id: "n", x: 0, y: 0, w: 4, h: 3 }, { component_id: "l", x: 0, y: 3, w: 12, h: 6 }],
  });
  const read = () => queryBoard(store.database, board, now, tables.data, undefined, views.find).components.map((item) => item.result);
  assert.equal(read()[0].value, 1);
  const list = queryList(store.database, board, { component_id: "l" }, now, tables.data, undefined, views.find);
  assert.deepEqual([list.total, list.columns.map((item) => item.id)], [1, ["status", "output_tokens"]]);
  assert.deepEqual(call("GET", `/api/views/${view.id}/usage`).components, ["仪表盘「板」的「数量」", "仪表盘「板」的明细列表"]);
  const usage = handleTables({ method: "GET", url: new URL("http://x/api/tables/work_runs/usage"), body: {}, tables, engine, boards: [board], views: views.list() });
  assert.deepEqual([usage.views, usage.components.length], [["视图「失败的」"], 2]);
  call("DELETE", `/api/views/${view.id}`, { revision: 1 });
  assert.match(read()[0].error, /视图已经删除/);
  assert.deepEqual(boards.get("board_v").components.map((item) => item.id), ["n", "l"]);
}));

test("a view keeps the place of a deleted field and says its name", () => lab(({ tables, engine, call, views }) => {
  const table = tables.createTable("账").id;
  const { id } = tables.saveField(table, { name: "金额", type: "number" }, engine().schema);
  tables.addRow(table, { [id]: 3 });
  const first = engine().table(table).primary.id;
  const time = tables.saveField(table, { name: "时间", type: "date" }, engine().schema).id;
  const view = call("POST", "/api/views", { dataset_id: table, name: "表", columns: [first, id], sorts: [{ field_id: id, direction: "desc" }], time_field: time });
  tables.removeField(table, id, engine().schema);
  tables.removeField(table, time, engine().schema);
  assert.deepEqual(call("GET", `/api/views/${view.id}`).missing_fields, [{ id, name: "金额" }, { id: time, name: "时间" }]);
  const answer = queryDataset(engine(), { view_id: view.id }, { viewOf: views.find });
  assert.deepEqual([answer.schema[1].missing, answer.schema[1].label, answer.rows.length], [true, "金额", 1]);
  assert.match(answer.warnings[0], /「金额」已经删除/);
  assert.throws(() => call("PUT", `/api/views/${view.id}`, view), code("field_not_found"));
}));

test("renaming an option carries over to views, and a damaged views file is kept", () => {
  lab(({ root, tables, engine, views }) => {
    const table = tables.createTable("账").id;
    const { id } = tables.saveField(table, { name: "类别", type: "select", options: ["甲", "乙"] }, engine().schema);
    const view = views.create({ dataset_id: table, name: "表", columns: [id], filters: { logic: "and", items: [{ field_id: id, operator: "in", value: ["甲", "乙"] }] } }, engine());
    views.renameOptions({ fields: [`${table}/${id}`], names: { 甲: "丙" } });
    assert.deepEqual([views.get(view.id).filters.items[0].value, views.get(view.id).revision], [["丙", "乙"], 2]);
    writeFileSync(join(root, "views.json"), "{ broken");
    assert.deepEqual(openViews(join(root, "views.json")).list(), []);
    assert.equal(readdirSync(root).some((name) => name.startsWith("views.json.damaged-")), true);
  });
});

test("templates list their needs, install as separate boards and leave nothing behind when they fail", () => lab(({ root, tables, engine, boards, call }) => {
  const list = call("GET", "/api/templates");
  assert.deepEqual(list.map((item) => [item.id, item.installable, item.ready]), [["automation", true, true], ["conversations", true, true], ["rules", true, true], ["operations", false, false]]);
  assert.equal(list.every((item) => item.title && item.description && item.category && Array.isArray(item.required_datasets)), true);
  assert.equal(call("GET", "/api/templates/automation").required_fields.some((item) => item.dataset_id === "work_runs" && item.field_id === "failure_sample"), true);
  assert.deepEqual(call("GET", "/api/templates/rules").components, boardTemplates().rules.components);
  const made = call("POST", "/api/templates/automation/install", { title: "我的效果", timezone: "Asia/Shanghai" });
  assert.match(made.id, /^board_/);
  assert.deepEqual([made.title, made.builtin, made.template, made.filter.timezone], ["我的效果", false, { id: "automation", version: 1 }, "Asia/Shanghai"]);
  boards.save({ ...made, components: made.components.slice(0, 1), layout: made.layout.slice(0, 1) });
  assert.equal(call("GET", "/api/templates/automation").components.length, builtinBoards().automation.components.length);
  assert.deepEqual(openBoards(join(root, "boards.json"), true).get(made.id).template, { id: "automation", version: 1 });
  const before = readFileSync(join(root, "boards.json"), "utf8");
  assert.throws(() => call("POST", "/api/templates/operations/install"), code("template_not_ready", 409));
  assert.throws(() => call("POST", "/api/templates/none/install"), code("template_not_found", 404));
  // The result column is one people can delete, so the template has to notice.
  const lost = tables.data.system.conversations?.[0];
  if (lost) {
    tables.removeField("conversations", lost.id, engine().schema);
    assert.throws(() => call("POST", "/api/templates/conversations/install"), (error) => code("template_requirements_missing", 409)(error) && error.details.missing.length > 0 && error.details.missing.every((item) => item.name && item.suggestion));
  }
  assert.equal(readFileSync(join(root, "boards.json"), "utf8"), before);
}));

test("a template that needs a missing dataset lists every gap", () => lab(({ engine }) => {
  const entry = { id: "x", category: "custom", version: 1, copy: { zh: ["甲", "乙"], en: ["A", "B"] } };
  const found = describeTemplate(entry, engine(), "zh", { x: { components: [{ id: "a", table: "sales", presentation: "number", series: [{ field_id: "amount", rollup: "SUM" }] }, { id: "b", table: "work_runs", presentation: "number", series: [{ field_id: "cost", rollup: "SUM" }] }], layout: [] } });
  assert.deepEqual([found.ready, found.missing.map((item) => [item.dataset_id, item.field_id])], [false, [["sales", undefined], ["work_runs", "cost"]]]);
}));

test("lists get back the connector columns an earlier upgrade dropped", () => lab(({ root, store }) => {
  fill(store);
  const path = join(root, "old.json");
  const board = (component) => ({ id: "own", title: "板", builtin: true, filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" }, components: [component], layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 8 }] });
  const old = { id: "list", title: "列表", dataset: "conversations", measure: "orchestration", presentation: "list", source: "crm", columns: ["status"], base_columns: ["source", "last_activity"], base_columns_rev: 3 };
  const read = () => openBoards(path, store.database).get("own");
  // Straight from the first format.
  writeFileSync(path, JSON.stringify({ rev: 1, boards: { own: board(old) } }));
  const direct = read();
  assert.deepEqual(direct.components[0].columns.slice(0, 2), ["channel", "attr:crm:status"]);
  assert.equal(direct.builtin, false);
  assert.equal(existsSync(`${path}.before-rev-3`), true);
  // From the version that lost them, with the copy it had made.
  writeFileSync(`${path}.before-rev-2`, JSON.stringify({ rev: 1, boards: { own: board(old) } }));
  const { "attr:crm:status": _, ...rest } = {};
  writeFileSync(path, JSON.stringify({ rev: 2, boards: { own: board({ ...direct.components[0], ...rest, columns: ["channel", "last_activity_at"] }) } }));
  assert.deepEqual(read().components[0].columns, ["channel", "attr:crm:status", "last_activity_at"]);
  // Only once: hiding the column afterwards is the reader's choice.
  const saved = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(saved.rev, 3);
  saved.boards.own.components[0].columns = ["channel"];
  writeFileSync(path, JSON.stringify(saved));
  assert.deepEqual(read().components[0].columns, ["channel"]);
}));

test("lists are converted after a rebuild too, and a damaged boards file is kept", () => lab(({ root, store }) => {
  fill(store);
  const path = join(root, "old.json");
  const list = { id: "list", title: "列表", dataset: "conversations", measure: "orchestration", presentation: "list", source: "crm", columns: ["status"], base_columns: ["source"], base_columns_rev: 3 };
  writeFileSync(path, JSON.stringify({ rev: 1, boards: { own: { id: "own", title: "板", builtin: false, filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" }, components: [list], layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 8 }] } } }));
  const boards = openBoards(path, store.database, false);
  assert.equal(boards.get("own").components[0].table, undefined);
  boards.databaseReady();
  assert.deepEqual([boards.get("own").components[0].table, boards.get("own").components[0].columns], ["conversations", ["channel", "attr:crm:status"]]);
  writeFileSync(path, "{ broken");
  assert.deepEqual(openBoards(path, store.database).list().map((item) => item.id), []);
  assert.equal(readdirSync(root).some((name) => name.startsWith("old.json.damaged-")), true);
}));

test("the server answers the new routes, keeps the older ones and says when it is rebuilding", async () => {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  let release;
  const kernel = await startKernel({ changes: changes(), sources, gate: new Promise((resolve) => { release = resolve; }) });
  const child = spawn(process.execPath, ["src/main.mjs"], {
    cwd: join(dirname(fileURLToPath(import.meta.url)), ".."),
    env: { ...process.env, REGENIC_API_ORIGIN: kernel.origin, REGENIC_EXTENSION_TOKEN: "t", REGENIC_EXTENSION_PAGE_SECRET: "secret", REGENIC_EXTENSION_DATA_DIR: root, PORT: "0" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    const port = await new Promise((resolve, reject) => {
      child.stdout.on("data", (chunk) => {
        const found = String(chunk).match(/listening (\d+)/);
        if (found) resolve(found[1]);
      });
      child.on("exit", reject);
    });
    const ask = async (method, path, body, headers = {}) => {
      const response = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { "x-regenic-page-secret": "secret", ...headers }, ...(body ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}) });
      const text = await response.text();
      return { status: response.status, body: text ? JSON.parse(text) : null };
    };
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/datasets`)).status, 401);
    const early = await ask("GET", "/api/datasets");
    assert.deepEqual([early.body.rebuilding, early.body.datasets, early.body.freshness.state], [true, [], "rebuilding"]);
    assert.deepEqual((await ask("POST", "/api/query", { dataset_id: "work_runs", measures: ["run_count"] })).body.rows, []);
    const blocked = await ask("GET", "/api/datasets/work_runs");
    assert.deepEqual([blocked.status, blocked.body.code], [409, "rebuilding"]);
    release();
    for (let tries = 0; tries < 100 && (await ask("GET", "/api/status")).body.rebuilding; tries += 1) await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal((await ask("GET", "/api/datasets?locale=en")).body.datasets[0].name, "Automation runs");
    assert.equal((await ask("GET", "/api/datasets/work_runs/fields")).body.fields.length > 10, true);
    assert.equal((await ask("GET", "/api/measures?dataset_id=messages")).body.measures.length, 1);
    assert.equal((await ask("GET", "/api/catalog")).body.datasets.length, 3);
    const query = await ask("POST", "/api/query", { dataset_id: "work_runs", measures: ["run_count"], timezone: "UTC" });
    assert.equal(query.body.rows[0].run_count, 5);
    assert.equal((await ask("POST", "/api/query/drilldown", { dataset_id: "work_runs", measures: ["failed_count"], drilldown: {} })).body.items[0].record_id, "r2");
    const installed = await ask("POST", "/api/templates/automation/install", {});
    assert.equal((await ask("POST", "/api/query", { board_id: installed.body.id })).body.components.length, 10);
    const view = (await ask("POST", "/api/views", { dataset_id: "work_runs", name: "表", columns: ["status"] })).body;
    assert.equal((await ask("PUT", `/api/views/${view.id}`, { ...view, revision: undefined, name: "新" }, { "if-match": '"1"' })).body.revision, 2);
    const stale = await ask("PUT", `/api/views/${view.id}`, { ...view, name: "旧" });
    assert.deepEqual([stale.status, stale.body.code, stale.body.current.name], [409, "revision_conflict", "新"]);
    assert.equal((await ask("POST", "/api/query", { view_id: view.id })).body.total, 5);
    const made = await ask("POST", "/api/templates/conversations/install", {});
    assert.equal(made.status, 200);
    assert.equal((await ask("GET", "/api/boards")).body.some((board) => board.id === made.body.id), true);
    const savedBoard = await ask("PUT", `/api/boards/${made.body.id}`, { ...made.body, title: "会话新版", revision: made.body.revision });
    assert.equal(savedBoard.body.revision, made.body.revision + 1);
    const staleBoard = await ask("PUT", `/api/boards/${made.body.id}`, { ...made.body, title: "旧版" });
    assert.deepEqual([staleBoard.status, staleBoard.body.code, staleBoard.body.current.title], [409, "revision_conflict", "会话新版"]);
    const missingBoard = await ask("PUT", `/api/boards/${made.body.id}`, { ...savedBoard.body, revision: undefined });
    assert.deepEqual([missingBoard.status, missingBoard.body.code], [428, "revision_required"]);
    assert.deepEqual((await ask("POST", "/api/query", "{ broken")).body.code, "invalid_json");
    assert.equal((await ask("POST", "/api/query", { dataset_id: "work_runs", timezone: "Mars/One" })).body.code, "invalid_timezone");
  } finally {
    child.removeAllListeners("exit");
    child.kill();
    kernel.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("what the data page starts with follows from the fields, also for a table nobody planned for", () => lab(({ store, tables, engine }) => {
  fill(store);
  const { id } = tables.createTable("月度目标");
  const [name] = tables.data.tables[0].fields;
  tables.saveField(id, { name: "部门", type: "select", options: ["销售", "客服"] }, engine().schema, engine());
  tables.saveField(id, { name: "目标", type: "number" }, engine().schema, engine());
  tables.saveField(id, { name: "内部系数", type: "number", helper: true }, engine().schema, engine());
  const own = describeDataset(engine(), id, { freshness: ready, detail: true });
  const names = (ids) => ids.map((field) => own.fields.find((item) => item.id === field).name);
  assert.ok(names(own.default_columns).includes("部门") && names(own.default_columns).includes("目标"));
  assert.ok(!names(own.default_columns).includes("内部系数"));
  assert.equal(own.default_columns[0], name.id);
  assert.equal(own.metrics[0].name, "月度目标记录数");
  assert.equal(own.metrics[0].records, true);
  assert.ok(own.recommendations.length > 0);

  for (const table of ["work_runs", "conversations", "work_items", "recipes", "messages"]) {
    const found = describeDataset(engine(), table, { freshness: ready, detail: true });
    const byId = new Map(found.fields.map((field) => [field.id, field]));
    assert.ok(found.default_columns.length > 0, table);
    assert.deepEqual(found.default_columns.filter((field) => byId.get(field).helper || byId.get(field).role === "identifier"), [], table);
    assert.equal(found.metrics.filter((metric) => metric.records).length, 1, table);
    assert.deepEqual(Object.keys(found.splits).filter((field) => !byId.has(field)), [], table);
    // Everything offered has to work as it is.
    for (const view of found.quick_views) queryDataset(engine(), { dataset_id: table, view: { name: view.name, columns: found.default_columns, filters: view.filters }, dimensions: [], timezone: "UTC" }, { now, freshness: ready });
  }
}));

test("searching looks at the columns on screen, by the words shown there", () => lab(({ store, engine }) => {
  fill(store);
  const ask = (search, columns, locale = "zh") => queryDataset(engine(), { dataset_id: "work_runs", view: { name: "-", columns, filters: { logic: "and", items: [] } }, dimensions: [], search, timezone: "UTC" }, { now, freshness: ready, locale });
  assert.deepEqual(ask("失败", ["status"]).rows.map((row) => row._key), ["r2"]);
  assert.deepEqual(ask("failed", ["status"], "en").rows.map((row) => row._key), ["r2"]);
  assert.equal(ask("失败", ["recipe_id"]).total, 0);
  assert.equal(ask(" 规则一 ", ["recipe_id"]).total, 3);
  assert.equal(ask("", ["recipe_id"]).total, 5);
  assert.throws(() => ask(5, ["status"]));
}));

test("a record without a name is marked, so its id is not shown as one", () => lab(({ store, engine }) => {
  fill(store);
  const { rows } = queryDataset(engine(), { dataset_id: "work_runs", view: { name: "-", columns: ["id", "work_item_id", "recipe_id"], filters: { logic: "and", items: [] } }, dimensions: [], timezone: "UTC" }, { now, freshness: ready });
  const row = rows.find((item) => item._key === "r1");
  assert.deepEqual([row.id.unnamed, row.work_item_id.unnamed, row.recipe_id.unnamed], [undefined, true, undefined]);
}));

test("a table people made returns what is stored next to what is shown", () => lab(({ store, tables, engine }) => {
  fill(store);
  const { id } = tables.createTable("目标");
  const field = tables.saveField(id, { name: "部门", type: "select", options: ["销售"] }, engine().schema, engine());
  const made = tables.addRow(id, { [field.id]: "销售" });
  const { rows } = queryDataset(engine(), { dataset_id: id, view: { name: "-", columns: [field.id], filters: { logic: "and", items: [] } }, dimensions: [], timezone: "UTC" }, { now, freshness: ready });
  assert.equal(rows[0]._key, made.id);
  assert.equal(rows[0][field.id].text, "销售");
  assert.equal(rows[0][field.id].value, "销售");
}));
