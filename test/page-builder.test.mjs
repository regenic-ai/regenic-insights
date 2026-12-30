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
  for (const id of Object.keys(details)) for (const type of ["number", "bar", "line", "pie", "table"]) for (const metric of details[id].metrics) {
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
