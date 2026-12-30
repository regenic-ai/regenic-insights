import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createEngine } from "../src/compute.mjs";
import { queryBoard, queryDetail, queryList } from "../src/query.mjs";
import { openStore } from "../src/store.mjs";
import { openTables } from "../src/tables.mjs";
import { openViews } from "../src/views.mjs";

const now = new Date("2026-12-03T12:00:00.000Z");
const WEEK = { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" };
const DAYS = { range: { kind: "absolute", from: "2026-12-01T00:00:00.000Z", to: "2026-12-04T00:00:00.000Z" }, timezone: "UTC" };

/** One table of sales next to a few runs, and a short way to ask for one component. */
function lab(run) {
  const root = mkdtempSync(join(tmpdir(), "dashboard-query-"));
  const store = openStore(join(root, "insights.sqlite"));
  try {
    const tables = openTables(join(root, "tables.json"));
    const views = openViews(join(root, "views.json"));
    const engine = () => createEngine(store.database, tables.data, { now, timezone: "UTC" });
    const { id } = tables.createTable("销售");
    const add = (name, type, extra) => tables.saveField(id, { name, type, ...extra }, engine().schema).id;
    const f = { area: add("地区", "text"), kind: add("品类", "text"), day: add("日期", "date"), amount: add("金额", "number") };
    const row = (area, kind, day, amount) => tables.addRow(id, { [f.area]: area, [f.kind]: kind, [f.day]: day, [f.amount]: amount });
    const board = (component, filter = WEEK) => ({ id: "b", title: "板", filter, components: [component], layout: [{ component_id: component.id, x: 0, y: 0, w: 6, h: 4 }] });
    const chart = (extra) => ({ id: "c", title: "图", table: id, time_field: "", presentation: "bar", series: [{ field_id: f.amount, rollup: "SUM" }], group_by: [{ field_id: f.area }], ...extra });
    const ask = (component, filter) => queryBoard(store.database, board(component, filter), now, tables.data, undefined, views.find).components[0].result;
    const page = (component, offset, filter) => queryList(store.database, board(component, filter), { component_id: component.id, offset }, now, tables.data, undefined, views.find);
    const open = (component, pick, filter) => queryDetail(store.database, board(component, filter), { component_id: component.id, ...pick }, now, tables.data, undefined, views.find);
    let seq = 0;
    const put = (kind, record_id, record, at) => store.apply({ seq: String(++seq), kind, op: "upsert", record_id, at, record });
    const talk = (key, source, at) => put("conversation", key, { display_name: key, source, first_inbound_at: at, last_activity_at: at }, at);
    const item = (key, thread_id, recipe_id, status, at) => put("work_item", key, { thread_id, recipe_id, status, created_at: at, updated_at: at }, at);
    const work = (key, work_item_id, recipe_id, status, at, tokens) => put("work_run", key, { work_item_id, recipe_id, status, created_at: at, updated_at: at, ...(tokens == null ? {} : { output_tokens: tokens }) }, at);
    run({ id, f, row, chart, ask, page, open, tables, views, engine, store, talk, item, work });
  } finally {
    store.database.close();
    rmSync(root, { recursive: true, force: true });
  }
}

const drawn = (result) => result.buckets.map((bucket) => [bucket.key, bucket.value]);

test("a chart keeps eight groups, and other holds the records of the rest", () => lab(({ row, chart, ask, open }) => {
  for (let at = 1; at <= 10; at += 1) row(`区${at}`, "甲", "2026-12-01", at);
  const result = ask(chart());
  assert.deepEqual(drawn(result), [["区10", 10], ["区9", 9], ["区8", 8], ["区7", 7], ["区6", 6], ["区5", 5], ["区4", 4], ["other", 6]]);
  assert.equal(open(chart(), { key: "other" }).total, 3);
  // An average of the rest is worked out from its records, not from the averages.
  assert.equal(drawn(ask(chart({ series: [{ field_id: chart().series[0].field_id, rollup: "AVERAGE" }] }))).at(-1)[1], 2);
}));

test("two fields stack, and every segment opens its own records", () => lab(({ f, row, chart, ask, open }) => {
  row("东", "甲", "2026-12-01", 3);
  row("东", "乙", "2026-12-01", 5);
  row("西", "甲", "2026-12-02", 4);
  const component = chart({ group_by: [{ field_id: f.area }, { field_id: f.kind }] });
  const result = ask(component);
  assert.equal(result.stacked, true);
  assert.deepEqual(result.columns.map((column) => [column.key, column.label]), [["c:g0", "甲"], ["c:g1", "乙"]]);
  assert.deepEqual(result.buckets.map((bucket) => [bucket.key, bucket.value, bucket.series.map((cell) => cell.value)]), [["东", 8, [3, 5]], ["西", 4, [4, null]]]);
  assert.equal(result.group_label, "地区 / 品类");
  assert.deepEqual(open(component, { key: "东", series_key: "c:g1" }).items.map((item) => item.value), [5]);
  assert.equal(open(component, { key: "西", series_key: "c:g1" }).total, 0);
}));

test("a chart over time draws empty days, a table does not", () => lab(({ f, row, chart, ask }) => {
  row("东", "甲", "2026-12-01", 3);
  row("东", "甲", "2026-12-03", 4);
  const byDay = { time_field: f.day, group_by: [{ field_id: f.day, grain: "day" }] };
  assert.deepEqual(drawn(ask(chart(byDay), DAYS)), [["2026-12-01", 3], ["2026-12-02", null], ["2026-12-03", 4]]);
  const table = ask(chart({ ...byDay, presentation: "table" }), DAYS);
  assert.deepEqual(table.rows.map((item) => item.key), ["2026-12-03", "2026-12-01"]);
  assert.deepEqual([table.group_label, table.total, table.most], ["日期", 2, 4]);
}));

test("a component meets the conditions of its view and its own", () => lab(({ id, f, row, chart, ask, open, views, engine }) => {
  row("东", "甲", "2026-12-01", 3);
  row("东", "乙", "2026-12-01", 5);
  row("西", "甲", "2026-12-01", 7);
  const view = views.create({ dataset_id: id, name: "东区", columns: [f.area], filters: { logic: "and", items: [{ field_id: f.area, operator: "equals", value: "东" }] } }, engine());
  const component = chart({ view_id: view.id, filter: { conjunction: "and", conditions: [{ field_id: f.kind, operator: "is", value: "甲" }] } });
  assert.deepEqual(drawn(ask(component)), [["东", 3]]);
  assert.equal(open(component, { key: "东" }).total, 1);
}));

test("top keeps the groups that matter and says how many are left out", () => lab(({ f, row, chart, ask, open }) => {
  for (let at = 1; at <= 5; at += 1) row(`区${at}`, "甲", `2026-12-0${at}`, at);
  const best = ask(chart({ top: { count: 2, order: "desc" } }));
  assert.deepEqual(drawn(best), [["区5", 5], ["区4", 4]]);
  assert.match(best.note, /只显示前 2 组，另有 3 组没有显示/);
  assert.deepEqual(drawn(ask(chart({ top: { count: 2, order: "asc", other: true } }))), [["区1", 1], ["区2", 2], ["other", 12]]);
  assert.equal(open(chart({ top: { count: 2, order: "asc", other: true } }), { key: "other" }).total, 3);
  // Ranked by the second number, and on a table as well.
  const table = chart({ presentation: "table", series: [{ field_id: f.amount, rollup: "SUM" }, { field_id: f.amount, rollup: "MIN" }], top: { count: 1, by: 1 } });
  assert.deepEqual(ask(table).rows.map((item) => item.key), ["区5"]);
  assert.throws(() => ask(chart({ top: { count: 0 } })), /前几名/);
  assert.throws(() => ask(chart({ top: { count: 3, by: 4 } })), /排名用的指标/);
  assert.throws(() => ask(chart({ presentation: "number", group_by: undefined, top: { count: 3 } })), /分组/);
}));

test("a pivot works its totals out from the records", () => lab(({ f, row, chart, ask, open }) => {
  row("东", "甲", "2026-12-01", 1);
  row("东", "甲", "2026-12-01", 3);
  row("东", "乙", "2026-12-01", 8);
  row("西", "甲", "2026-12-01", 6);
  const component = chart({ presentation: "pivot", series: [{ field_id: f.amount, rollup: "AVERAGE" }], pivot_by: { field_id: f.kind } });
  const result = ask(component);
  assert.deepEqual(result.across.map((item) => item.label), ["乙", "甲"]);
  assert.deepEqual(result.rows.map((item) => [item.label, item.cells.map(([value]) => value), item.total[0]]), [["西", [null, 6], 6], ["东", [8, 2], 4]]);
  assert.deepEqual([result.totals.cells.map(([value]) => value), result.totals.total[0]], [[8, 10 / 3], 4.5]);
  assert.equal(open(component, { key: "东", column_key: "甲" }).total, 2);
  assert.equal(open(component, { key: "all", column_key: "甲" }).total, 3);
  assert.equal(open(component, { key: "东" }).total, 3);
  assert.equal(open(component, { key: "东", column_key: "没有" }).total, 0);
  assert.throws(() => ask(chart({ presentation: "pivot" })), /行和列/);
  assert.throws(() => ask(chart({ presentation: "pivot", pivot_by: { field_id: f.area } })), /同一个字段/);
  assert.deepEqual([ask({ ...component, filter: { conditions: [{ field_id: f.area, operator: "is", value: "南" }] } }).rows], [[]]);
}));

test("slicers reach the components that hold the same thing", () => lab(({ f, id, row, chart, ask, open, talk, item, work }) => {
  row("东", "甲", "2026-12-01", 3);
  row("西", "甲", "2026-12-01", 4);
  row(null, "甲", "2026-12-01", 9);
  const pick = (values, extra) => ({ ...WEEK, slicers: [{ dataset_id: id, field_id: f.area, values, ...extra }] });
  assert.deepEqual(drawn(ask(chart(), pick(["东"]))), [["东", 3]]);
  assert.deepEqual(drawn(ask(chart(), pick(["(空)"]))), [["(空)", 9]]);
  assert.equal(drawn(ask(chart(), pick([]))).length, 3);
  assert.equal(open(chart(), { key: "西" }, pick(["东"])).total, 0);
  // Conversations and runs share the channel. A field only this table has does not reach the runs, and they say so.
  talk("t1", "wx", "2026-12-02T00:00:00.000Z");
  talk("t2", "dd", "2026-12-02T00:00:00.000Z");
  for (const at of [1, 2]) item(`i${at}`, `t${at}`, "r", "done", "2026-12-02T00:00:00.000Z");
  work("w1", "i1", "r", "completed", "2026-12-02T00:00:00.000Z");
  work("w2", "i2", "r", "completed", "2026-12-02T00:00:00.000Z");
  const runs = { id: "c", title: "次数", dataset: "work_runs", measure: "run_count", presentation: "number" };
  assert.equal(ask(runs, { ...WEEK, slicers: [{ dataset_id: "conversations", field_id: "channel", values: ["wx"] }] }).value, 1);
  // The id of a conversation and the link to it are the same records.
  assert.equal(ask(runs, { ...WEEK, slicers: [{ dataset_id: "conversations", field_id: "id", values: ["t2"] }] }).value, 1);
  const other = ask(runs, pick(["东"]));
  assert.equal(other.value, 2);
  assert.match(other.note, /「地区」的筛选不作用在这个组件上/);
}));

test("a clicked group filters the other components, and a clicked day narrows their time", () => lab(({ f, id, row, chart, ask, work }) => {
  row("东", "甲", "2026-12-01", 3);
  row("西", "甲", "2026-12-02", 4);
  work("w1", null, "r", "completed", "2026-12-01T05:00:00.000Z");
  work("w2", null, "r", "completed", "2026-12-02T05:00:00.000Z");
  const picked = (extra) => ({ ...DAYS, selections: [{ dataset_id: id, field_id: f.area, values: ["东"], component_id: "other", ...extra }] });
  assert.deepEqual(drawn(ask(chart(), picked())), [["东", 3]]);
  // The chart that was clicked keeps its groups, so another one can be picked.
  assert.equal(drawn(ask(chart(), picked({ component_id: "c" }))).length, 2);
  const day = picked({ field_id: f.day, grain: "day", values: ["2026-12-02"] });
  assert.equal(ask({ id: "c", title: "次数", dataset: "work_runs", measure: "run_count", presentation: "number" }, day).value, 1);
  assert.deepEqual(drawn(ask(chart({ time_field: f.day }), day)), [["西", 4]]);
  // A day outside the board's range leaves nothing.
  assert.equal(ask(chart({ time_field: f.day }), picked({ field_id: f.day, grain: "day", values: ["2026-10-02"] })).buckets.length, 0);
}));

test("a comparison names its dates and stops at the same moment", () => lab(({ ask, work }) => {
  const card = (extra) => ({ id: "c", title: "次数", dataset: "work_runs", measure: "run_count", presentation: "number", ...extra });
  const today = { range: { kind: "relative", preset: "today" }, timezone: "UTC" };
  work("a", null, "r", "completed", "2026-12-03T09:00:00.000Z");
  work("b", null, "r", "completed", "2026-12-03T10:00:00.000Z");
  work("c", null, "r", "completed", "2026-12-02T09:00:00.000Z");
  work("d", null, "r", "completed", "2026-12-02T18:00:00.000Z");
  work("e", null, "r", "completed", "2025-12-03T09:00:00.000Z");
  const { compare } = ask(card({ compare: "previous" }), today);
  assert.deepEqual([compare.value, compare.difference, compare.ratio, compare.partial], [1, 1, 1, true]);
  assert.deepEqual([compare.from, compare.to], ["2026-12-02T00:00:00.000Z", "2026-12-02T12:00:00.000Z"]);
  const year = ask(card({ compare: "year" }), today).compare;
  assert.deepEqual([year.value, year.from], [1, "2025-12-03T00:00:00.000Z"]);
  // A finished period is compared with a whole one, and nothing before it is not "up by infinity".
  const past = ask(card({ compare: "previous" }), { range: { kind: "absolute", from: "2026-12-02T00:00:00.000Z", to: "2026-12-03T00:00:00.000Z" }, timezone: "UTC" }).compare;
  assert.deepEqual([past.value, past.ratio, past.partial, past.to], [0, null, undefined, "2026-12-02T00:00:00.000Z"]);
  assert.match(ask({ ...card({ compare: "previous" }), dataset: "conversations", measure: "unreplied_count" }).compare.error, /不按时间筛选/);
  assert.throws(() => ask(card({ compare: "month" })), /比较/);
}));

test("a target says where it comes from", () => lab(({ id, f, row, chart, ask, tables, engine }) => {
  row("东", "甲", "2026-12-01", 30);
  const card = (target, extra) => chart({ presentation: "progress", group_by: undefined, target, ...extra });
  assert.deepEqual(ask(card({ kind: "value", value: 40, note: "年初定的" })).target, { value: 40, source: "年初定的" });
  assert.deepEqual([ask(card()).value, ask(card()).target], [30, undefined]);
  const goals = tables.createTable("目标");
  const goal = goals.fields.find((field) => field.name === "数值").id;
  tables.addRow(goals.id, { [goal]: 25 });
  tables.addRow(goals.id, { [goal]: 35 });
  const from = { kind: "table", table: goals.id, field_id: goal, rollup: "SUM" };
  assert.deepEqual(ask(card(from)).target, { value: 60, source: "目标：数值" });
  assert.equal(ask(chart({ target: from })).target.value, 60);
  tables.removeField(goals.id, goal, engine().schema);
  const lost = ask(card(from));
  assert.deepEqual([lost.value, lost.target.value], [30, null]);
  assert.match(lost.target.error, /已删除/);
  // Nothing recorded yet is not a zero.
  assert.equal(ask(card({ kind: "value", value: 40 }, { filter: { conditions: [{ field_id: f.area, operator: "is", value: "南" }] } })).value, null);
  assert.throws(() => ask(card({ kind: "value", value: "40" })), /数字/);
  assert.ok(id);
}));

test("built-in measures share one set of groups", () => lab(({ ask, work, talk, item, open }) => {
  for (let at = 1; at <= 10; at += 1) {
    talk(`t${at}`, `s${at}`, "2026-12-02T00:00:00.000Z");
    item(`i${at}`, `t${at}`, "r", "done", "2026-12-02T00:00:00.000Z");
    for (let run = 0; run < at; run += 1) work(`w${at}-${run}`, `i${at}`, "r", at === 1 ? "failed" : "completed", "2026-12-02T00:00:00.000Z");
  }
  const component = { id: "c", title: "结果", dataset: "work_runs", measure: "run_count", measures: ["failed_count"], split: "channel", presentation: "bar" };
  const other = ask(component).buckets.at(-1);
  // Every number in "other" is about the same three channels.
  assert.deepEqual([other.key, other.series.map((cell) => cell.value)], ["other", [6, 1]]);
  assert.equal(open(component, { key: "other", series_key: "failed_count" }).total, 1);
  const list = ask({ id: "c", title: "失败", dataset: "work_runs", measure: "failed_count", presentation: "table", list_records: true });
  assert.deepEqual(list.rows.map((row) => [row.record_id, row.label, row.value]), [["w1-0", "t1", 1]]);
  assert.equal(open({ id: "c", title: "失败", dataset: "work_runs", measure: "failed_count", presentation: "table", list_records: true }, { key: "w1-0" }).total, 1);
}));

test("a conversation list looks up the latest item inside the recipe, whatever the dates", () => lab(({ ask, page, talk, item, work }) => {
  talk("t1", "wx", "2026-12-02T00:00:00.000Z");
  talk("t2", "wx", "2026-12-01T00:00:00.000Z");
  item("old", "t1", "a", "failed", "2026-09-01T00:00:00.000Z");
  item("new", "t1", "b", "done", "2026-12-02T00:00:00.000Z");
  work("w", "old", "a", "failed", "2026-09-01T00:00:00.000Z");
  const list = { id: "c", table: "conversations", presentation: "list", columns: ["item_status"] };
  assert.deepEqual(ask(list).rows.map((row) => [row.key, row.item_status]), [["t1", "done"], ["t2", null]]);
  assert.deepEqual(ask(list, { ...WEEK, recipe_id: "a" }).rows.map((row) => [row.key, row.item_status, row.run_id]), [["t1", "failed", "w"]]);
  assert.deepEqual(ask({ ...list, item_statuses: ["none"] }).rows.map((row) => row.key), ["t2"]);
  assert.deepEqual(page({ ...list, page_size: 10 }, 0).rows[0].cells.item_status, { text: "已完成", value: "done" });
  assert.deepEqual(ask({ ...list, sort: "item_status", sort_dir: "asc" }).rows.map((row) => row.key), ["t2", "t1"]);
  assert.deepEqual(ask(list, { ...WEEK, slicers: [{ dataset_id: "conversations", field_id: "item_status", values: ["done"] }] }).rows.map((row) => row.key), ["t1"]);
}));

test("a point of a split line opens the records of that line only", () => lab(({ ask, open, work }) => {
  work("a", null, "r1", "completed", "2026-12-01T01:00:00.000Z");
  work("b", null, "r1", "completed", "2026-12-01T02:00:00.000Z");
  work("c", null, "r2", "failed", "2026-12-01T03:00:00.000Z");
  const line = { id: "l", title: "运行", dataset: "work_runs", measure: "run_count", presentation: "line", grain: "day", split: "recipe_id" };
  for (const { key, points } of ask(line, DAYS).series) {
    for (const point of points) assert.equal(open(line, { key: point.key, series_key: key }, DAYS).total, point.value ?? 0);
  }
}));

test("older tables get the recipe scope once, after a copy is made, and deleted fields stay deleted", () => {
  const root = mkdtempSync(join(tmpdir(), "tables-rev-"));
  try {
    const path = join(root, "tables.json");
    openTables(path);
    const old = JSON.parse(readFileSync(path, "utf8"));
    old.rev = 2;
    old.system.conversations = old.system.conversations.filter((field) => field.id !== "item_status").map(({ follow_board: follow, ...field }) => (field.id === "latest_item_id" ? field : { ...field, ...(follow ? { follow_board: follow } : {}) }));
    writeFileSync(path, JSON.stringify(old));
    const { data } = openTables(path);
    assert.equal(data.rev, 3);
    assert.equal(data.system.conversations.find((field) => field.id === "latest_item_id").follow_board, "filters");
    assert.equal(data.system.conversations.some((field) => field.id === "item_status"), false);
    assert.equal(existsSync(`${path}.before-rev-3`), true);
    assert.equal(JSON.parse(readFileSync(`${path}.before-rev-3`, "utf8")).rev, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
