import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createEngine } from "../src/compute.mjs";
import { drilldownChartWithEngine, drilldownMeasureWithEngine, drilldownTableWithEngine, queryChartWithEngine, queryMeasureWithEngine, queryTableWithEngine } from "../src/dashboard-query.mjs";
import { addRunFields } from "../src/run-fields.mjs";
import { resolveRange } from "../src/shared.mjs";
import { openStore } from "../src/store.mjs";
import { openTables } from "../src/tables.mjs";

const now = new Date("2026-12-03T12:00:00.000Z");

test("migrated number cards and their drilldown share one generic request", () => {
  const root = mkdtempSync(join(tmpdir(), "dashboard-query-"));
  try {
    const store = openStore(join(root, "insights.sqlite"));
    const definitions = { tables: [], system: {} };
    addRunFields(definitions);
    const put = (id, status, at, sequence) => store.apply({
      seq: String(sequence),
      kind: "work_run",
      op: "upsert",
      record_id: id,
      at,
      record: { recipe_id: "recipe-1", status, created_at: at, updated_at: at, output_tokens: 10 },
    });
    put("r1", "completed", "2026-12-01T01:00:00.000Z", 1);
    put("r2", "failed", "2026-12-02T01:00:00.000Z", 2);
    const engine = createEngine(store.database, definitions, { now, timezone: "UTC" });
    const component = { id: "runs", title: "运行次数", dataset: "work_runs", measure: "run_count", presentation: "number" };
    const filter = { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" };
    const range = resolveRange(filter, now);
    const result = queryMeasureWithEngine(engine, component, filter, range);
    assert.deepEqual([result.presentation, result.value, result.style], ["number", 2, "value"]);
    const detail = drilldownMeasureWithEngine(engine, component, filter, range, "all", 0, 50);
    assert.deepEqual([detail.total, detail.items.map((item) => item.record_id).sort()], [2, ["r1", "r2"]]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("migrated custom tables and their drilldown share one generic request", () => {
  const root = mkdtempSync(join(tmpdir(), "dashboard-table-query-"));
  try {
    const store = openStore(join(root, "insights.sqlite"));
    const tables = openTables(join(root, "tables.json"));
    const table = tables.createTable("目标");
    const currentEngine = () => createEngine(store.database, tables.data, { now, timezone: "UTC" });
    const status = tables.saveField(table.id, { name: "状态", type: "select", options: ["完成", "失败"] }, currentEngine().schema).id;
    const amount = tables.saveField(table.id, { name: "金额", type: "number" }, currentEngine().schema).id;
    tables.addRow(table.id, { [status]: "完成", [amount]: 3 });
    tables.addRow(table.id, { [status]: "失败", [amount]: 2 });
    const engine = currentEngine();
    const component = {
      id: "summary",
      title: "按状态",
      table: table.id,
      presentation: "table",
      series: [{ field_id: amount, rollup: "SUM" }],
      group_by: [{ field_id: status }],
    };
    const filter = { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" };
    const range = resolveRange(filter, now);
    const result = queryTableWithEngine(engine, component, filter, range, 0);
    assert.deepEqual(result.rows.map((row) => [row.key, row.value]), [["完成", 3], ["失败", 2]]);
    const detail = drilldownTableWithEngine(engine, component, filter, range, "完成", "summary:0", 0, 50);
    assert.deepEqual([detail.total, detail.items.length], [1, 1]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("migrated custom time charts keep dense buckets and drilldown", () => {
  const root = mkdtempSync(join(tmpdir(), "dashboard-chart-query-"));
  try {
    const store = openStore(join(root, "insights.sqlite"));
    const tables = openTables(join(root, "tables.json"));
    const table = tables.createTable("趋势");
    const currentEngine = () => createEngine(store.database, tables.data, { now, timezone: "UTC" });
    const date = tables.saveField(table.id, { name: "日期", type: "date" }, currentEngine().schema).id;
    const amount = table.fields.find((field) => field.name === "数值").id;
    tables.addRow(table.id, { [date]: "2026-12-01", [amount]: 3 });
    const engine = currentEngine();
    const component = {
      id: "trend",
      title: "金额趋势",
      table: table.id,
      presentation: "bar",
      time_field: date,
      series: [{ field_id: amount, rollup: "SUM" }],
      group_by: [{ field_id: date, grain: "day" }],
    };
    const filter = { range: { kind: "absolute", from: "2026-12-01T00:00:00.000Z", to: "2026-12-03T00:00:00.000Z" }, timezone: "UTC" };
    const range = resolveRange(filter, now);
    const result = queryChartWithEngine(engine, component, filter, range);
    assert.deepEqual(result.buckets.map((bucket) => [bucket.key, bucket.value]), [["2026-12-01", 3], ["2026-12-02", null]]);
    const detail = drilldownChartWithEngine(engine, component, filter, range, "2026-12-01", "trend:0", 0, 50);
    assert.deepEqual([detail.total, detail.items.length], [1, 1]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
