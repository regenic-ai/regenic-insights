import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createEngine } from "../src/compute.mjs";
import { drilldownMeasureWithEngine, queryMeasureWithEngine } from "../src/dashboard-query.mjs";
import { addRunFields } from "../src/run-fields.mjs";
import { resolveRange } from "../src/shared.mjs";
import { openStore } from "../src/store.mjs";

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
