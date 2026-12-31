import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { builtinBoards } from "../src/boards.mjs";
import { createEngine } from "../src/compute.mjs";
import { describeDataset } from "../src/datasets.mjs";
import { builderScript } from "../src/page-builder.mjs";
import { queryBoard } from "../src/query.mjs";
import { openStore } from "../src/store.mjs";
import { openTables } from "../src/tables.mjs";
import { WORDS } from "../src/words.mjs";

const now = new Date("2026-12-03T12:00:00.000Z");
const OPS = { equals: "is", not_equals: "isNot", contains: "contains", not_contains: "doesNotContain", gt: "isGreater", gte: "isGreaterEqual", lt: "isLess", lte: "isLessEqual", is_empty: "isEmpty", is_not_empty: "isNotEmpty" };
const stable = (value) => JSON.stringify(value, (_, item) => item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : 1)) : item);

/** The part of the page that turns a chart into its stored form and back, run without a browser. */
function builder(details) {
  const from = builderScript.indexOf("/* ---------- specs ---------- */");
  const to = builderScript.indexOf("/* ---------- the page ---------- */");
  const names = ["startSpec", "specOf", "settleSpec", "chartOf", "titleOf"];
  const globals = {
    DETAILS: details, TEXT: WORDS.zh, CHART_OPS: OPS, FILTER_OPS: Object.fromEntries(Object.entries(OPS).map(([key, value]) => [value, key])), stableJson: stable,
    say: (key) => key, finished: (group) => ({ logic: group.logic, items: group.items.filter((item) => item.value != null || /empty/.test(item.operator)) }),
    lostName: () => "?", comparableWith: () => [], autoTitle: () => "",
    phrase: (what, by) => by.map((item) => item.name + (item.grain ?? "")).join("、") + "/" + what.join("、"),
  };
  return new Function(...Object.keys(globals), `${builderScript.slice(from, to)}\nreturn { ${names.join(", ")} };`)(...Object.values(globals));
}
function lab(run) {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  try {
    const store = openStore(join(root, "insights.sqlite"));
    const tables = openTables(join(root, "tables.json"));
    const own = tables.createTable("月度目标").id;
    const read = () => createEngine(store.database, tables.data, { now, timezone: "UTC" });
    tables.saveField(own, { name: "部门", type: "select", options: ["销售", "客服"] }, read().schema, read());
    const engine = read();
    const details = Object.fromEntries(["work_runs", "conversations", "work_items", "recipes", "messages", own].map((id) => [id, describeDataset(engine, id, { detail: true, freshness: { state: "ready" } })]));
    const works = (component) => queryBoard(store.database, { id: "b", title: "b", filter: { range: "last_7_days", timezone: "UTC" }, components: [component], layout: [{ component_id: component.id, x: 0, y: 0, w: 6, h: 4 }] }, now, tables.data).components[0].result;
    return run({ page: builder(details), details, own, works });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const plain = (value) => JSON.parse(JSON.stringify(value));

test("every dataset opens on a chart that works, in every style", () => lab(({ page, details, works }) => {
  for (const id of Object.keys(details)) for (const type of ["number", "progress", "bar", "line", "pie", "table", "pivot"]) for (const metric of details[id].metrics) {
    const spec = page.settleSpec({ ...page.startSpec(id), type, metrics: [{ metric: metric.id }] });
    const { component, problem } = page.chartOf(spec);
    assert.equal(problem, undefined);
    assert.equal(works(plain(component)).error, undefined, `${id} ${type} ${metric.id} ${JSON.stringify(component)}`);
    assert.deepEqual(plain(page.chartOf(page.specOf(plain(component))).component), plain(component), "opening it again changes nothing");
  }
}));

test("opening a chart that came with the product and closing it changes nothing", () => lab(({ page }) => {
  let seen = 0;
  for (const board of Object.values(builtinBoards())) for (const component of board.components) {
    if (component.presentation === "list") continue;
    seen += 1;
    assert.deepEqual(plain(page.chartOf(page.specOf(plain(component))).component), plain(component));
  }
  assert.ok(seen > 5);
}));

test("a built-in measure keeps its own conditions once filters are added", () => lab(({ page, works }) => {
  const spec = page.startSpec("work_runs");
  spec.metrics = [{ metric: "completed_count" }];
  spec.filters = { logic: "and", items: [{ field_id: "recipe_id", operator: "equals", value: "recipe-1" }] };
  const { component } = page.chartOf(page.settleSpec(spec));
  assert.equal(component.table, "work_runs");
  assert.equal(component.filter.conditions.at(-1).value, "recipe-1");
  assert.equal(works(plain(component)).error, undefined);
  const again = page.specOf(plain(component));
  assert.deepEqual(plain(again.metrics), [{ metric: "completed_count" }]);
  assert.deepEqual(plain(again.filters.items), [{ field_id: "recipe_id", operator: "equals", value: "recipe-1" }]);
}));

test("pivots, rankings, targets and clicks survive being opened again", () => lab(({ page, own, works }) => {
  const again = (component) => plain(page.chartOf(page.specOf(plain(component))).component);
  const made = (change) => {
    const spec = page.startSpec("work_runs");
    Object.assign(spec, change);
    const { component, problem } = page.chartOf(page.settleSpec(spec));
    assert.equal(problem, undefined);
    assert.equal(works(plain(component)).error, undefined, JSON.stringify(component));
    assert.deepEqual(again(component), plain(component));
    return plain(component);
  };
  const pivot = made({ type: "pivot", by: [{ field_id: "channel" }, { field_id: "status" }], across: { field_id: "created_at" }, top: { count: 5, by: 0, order: "desc", other: true }, on_click: "filter" });
  assert.deepEqual([pivot.group_by.length, pivot.pivot_by, pivot.top.count, pivot.on_click], [2, { field_id: "created_at", grain: "day" }, 5, "filter"]);
  assert.equal(made({ type: "number", compare: "year", target: { kind: "value", value: 0, note: "计划" } }).target.value, 0);
  assert.equal("target" in made({ type: "progress", target: { kind: "value" } }), false, "a target without a number is not saved");
  assert.ok(own);
}));

test("changing the style drops what the new one cannot show and keeps the split", () => lab(({ page }) => {
  const spec = page.settleSpec({ ...page.startSpec("work_runs"), type: "pivot", by: [{ field_id: "channel" }], across: { field_id: "status" }, top: { count: 3, by: 0, order: "desc", other: false } });
  const bar = page.settleSpec({ ...plain(spec), type: "bar" });
  assert.deepEqual([bar.across, plain(bar.by).map((item) => item.field_id)], [undefined, ["channel", "status"]]);
  const card = page.settleSpec({ ...plain(bar), type: "number", target: { kind: "value", value: 5 } });
  assert.deepEqual([card.top, card.on_click, card.target.value], [undefined, undefined, 5]);
  assert.equal(page.settleSpec({ ...plain(card), type: "pie" }).target, undefined);
}));

test("business metrics are offered before internal fields", () => {
  assert.match(builderScript, /optionGroup\(TEXT\.commonMetrics/);
  assert.match(builderScript, /internalField\(field\)/);
  assert.doesNotMatch(builderScript, /optionGroup\(TEXT\.sourceHelper/);
});
