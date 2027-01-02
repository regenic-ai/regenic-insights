import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { boardTemplates, builtinBoards, openBoards } from "../src/boards.mjs";
import { LIST_RUN_FIELDS } from "../src/catalog.mjs";
import { attributeFields, attributeValues, BoardError, migrateListBaseColumns, migrateListFrozenColumns, nearestRank, queryBoard, queryDetail, queryList, recipeOptions, recipeSummary, resolveRange, validateBoard } from "../src/query.mjs";
import { pageHtml } from "../src/page.mjs";
import { addRunFields } from "../src/run-fields.mjs";
import { openStore } from "../src/store.mjs";

const now = new Date("2026-12-03T12:00:00.000Z");

/** The definitions everyone starts with. */
const definitions = { tables: [], system: {} };
addRunFields(definitions);
const total = (row, id) => row.cells[id]?.number ?? null;

test("failure rate excludes running runs and daily bars stay dense", () => {
  const { store, root } = tempStore();
  try {
    store.apply(run("r1", "failed", "2026-12-01T00:00:00.000Z", "1"));
    store.apply(run("r2", "running", "2026-12-01T01:00:00.000Z", "2"));
    store.apply(run("r3", "completed", "2026-12-02T02:00:00.000Z", "3"));
    const draft = automationDraft();
    const board = {
      ...draft,
      components: [
        ...draft.components,
        { id: "daily_failed", title: "每日已失败", dataset: "work_runs", measure: "failed_count", presentation: "bar", grain: "day" },
      ],
      layout: [...draft.layout, { component_id: "daily_failed", x: 0, y: 19, w: 6, h: 4 }],
    };
    const result = queryBoard(store.database, board, now);
    const rate = component(result, "rate");
    const daily = component(result, "daily_runs");
    const failed = component(result, "daily_failed");
    assert.equal(rate.value, 0.5);
    assert.equal(daily.buckets.find((bucket) => bucket.key === "2026-12-01").value, 2);
    assert.equal(daily.buckets.find((bucket) => bucket.key === "2026-12-02").value, 1);
    assert.ok(daily.buckets.some((bucket) => bucket.key === "2026-11-27" && bucket.value === 0));
    assert.equal(failed.buckets.find((bucket) => bucket.key === "2026-12-01").value, 1);
    assert.match(failed.note, /不等于失败率/);
    const summary = recipeSummary(store.database, "recipe-1", "UTC", now);
    const compared = queryBoard(store.database, {
      ...board,
      filter: { ...board.filter, timezone: "UTC", recipe_id: "recipe-1" },
    }, now);
    assert.equal(summary.items[0].value, String(component(compared, "runs").value));
    assert.equal(summary.ratio, component(compared, "rate").value);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("moving a message recomputes both conversations and medians are per day", () => {
  const { store, root } = tempStore();
  try {
    store.apply(message("m1", "thread-a", "2026-12-01T01:00:00.000Z", "inbound", "1"));
    store.apply(message("m2", "thread-a", "2026-12-01T01:00:10.000Z", "outbound", "2"));
    store.apply(message("m1", "thread-b", "2026-12-01T01:00:00.000Z", "inbound", "3"));
    store.apply(message("m3", "thread-b", "2026-12-02T03:00:00.000Z", "outbound", "4"));
    store.apply(message("m4", "thread-c", "2026-12-01T00:00:00.000Z", "inbound", "5"));
    store.apply(message("m5", "thread-c", "2026-12-01T00:00:10.000Z", "outbound", "6"));
    const result = queryBoard(store.database, {
      id: "days",
      title: "按日",
      builtin: false,
      filter: {
        range: { kind: "absolute", from: "2026-12-01T00:00:00.000Z", to: "2026-12-03T00:00:00.000Z" },
        timezone: "UTC",
      },
      components: [
        { id: "median", title: "中位数", dataset: "conversations", measure: "first_response_median", presentation: "bar", grain: "day" },
        { id: "threads", title: "按会话", dataset: "conversations", measure: "first_response_median", presentation: "table", list_records: true },
      ],
      layout: [
        { component_id: "median", x: 0, y: 0, w: 6, h: 4 },
        { component_id: "threads", x: 6, y: 0, w: 6, h: 4 },
      ],
    }, now);
    const buckets = component(result, "median").buckets;
    assert.equal(buckets.find((bucket) => bucket.key === "2026-12-01").value, 10_000);
    assert.equal(buckets.find((bucket) => bucket.key === "2026-12-02").value, null);
    const threads = component(result, "threads").rows.map((row) => row.record_id);
    assert.deepEqual(threads, ["thread-c", "thread-b"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("rejects a pie of failure rate, keeps boards outside the analytics file, and drills the other bucket", () => {
  const { store, root } = tempStore();
  const saved = openBoards(join(root, "boards.json"));
  try {
    assert.throws(() => saved.save({
      ...builtinBoards().automation,
      components: [
        ...builtinBoards().automation.components,
        { id: "pie", title: "饼", dataset: "work_runs", measure: "failure_rate", presentation: "pie", split: "status" },
      ],
      layout: [
        ...builtinBoards().automation.layout,
        { component_id: "pie", x: 0, y: 19, w: 4, h: 4 },
      ],
    }), (error) => error instanceof BoardError);
    for (let index = 0; index < 9; index += 1) {
      store.apply(run(`r${index}`, "completed", "2026-12-01T00:00:00.000Z", String(index + 1), `recipe-${index}`));
    }
    const board = {
      id: "split",
      title: "拆分",
      builtin: false,
      filter: {
        range: { kind: "absolute", from: "2026-12-01T00:00:00.000Z", to: "2026-12-02T00:00:00.000Z" },
        timezone: "UTC",
      },
      components: [
        { id: "by", title: "按链路", dataset: "work_runs", measure: "run_count", presentation: "bar", split: "recipe_id" },
      ],
      layout: [{ component_id: "by", x: 0, y: 0, w: 6, h: 4 }],
    };
    const result = queryBoard(store.database, board, now);
    const buckets = component(result, "by").buckets;
    assert.equal(buckets.length, 8);
    assert.equal(buckets.at(-1).key, "other");
    const detail = queryDetail(store.database, board, { component_id: "by", key: "other" }, now);
    assert.equal(detail.total, 2);
    store.reset();
    assert.equal(saved.list().length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("token charts fold extra recipes into other, and failure rate keeps the first eight", () => {
  const { store, root } = tempStore();
  try {
    for (let index = 1; index <= 10; index += 1) {
      store.apply({
        ...run(`t${index}`, index === 10 ? "failed" : "completed", "2026-12-01T00:00:00.000Z", String(index), `recipe-${index}`),
        record: {
          ...run(`t${index}`, index === 10 ? "failed" : "completed", "2026-12-01T00:00:00.000Z", String(index), `recipe-${index}`).record,
          output_tokens: index,
        },
      });
    }
    const board = (measure) => ({
      id: "split",
      title: "拆分",
      builtin: false,
      filter: { range: { kind: "absolute", from: "2026-12-01T00:00:00.000Z", to: "2026-12-02T00:00:00.000Z" }, timezone: "UTC" },
      components: [{ id: "by", title: "按链路", dataset: "work_runs", measure, presentation: "bar", split: "recipe_id" }],
      layout: [{ component_id: "by", x: 0, y: 0, w: 6, h: 4 }],
    });
    const tokens = queryBoard(store.database, board("output_tokens"), now);
    const buckets = component(tokens, "by").buckets;
    assert.equal(buckets.length, 8);
    assert.deepEqual(buckets.map((bucket) => bucket.label), ["recipe-10", "recipe-9", "recipe-8", "recipe-7", "recipe-6", "recipe-5", "recipe-4", "其他"]);
    assert.equal(buckets.at(-1).value, 6);
    assert.equal(queryDetail(store.database, board("output_tokens"), { component_id: "by", key: "other" }, now).total, 3);
    const rates = component(queryBoard(store.database, board("failure_rate"), now), "by").buckets;
    assert.equal(rates.length, 8);
    assert.equal(rates.some((bucket) => bucket.key === "other"), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("saved list columns pick up the new run counts once", () => {
  const { root } = tempStore();
  try {
    const path = join(root, "boards.json");
    writeFileSync(path, JSON.stringify({
      boards: {
        orders: {
          id: "orders",
          title: "订单",
          builtin: false,
          filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
          components: [{
            id: "list",
            title: "订单",
            dataset: "conversations",
            measure: "orchestration",
            presentation: "list",
            base_columns: ["last_activity", "result"],
          }],
          layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 8 }],
        },
      },
    }));
    const first = openBoards(path).get("orders").components[0];
    assert.equal(first.table, "conversations");
    assert.deepEqual(first.columns, ["run_count", "completed_count", "failed_count", "last_activity_at", "latest_run_result"]);
    const stored = JSON.parse(readFileSync(path, "utf8")).boards.orders.components[0];
    assert.deepEqual(stored.columns, first.columns);
    stored.columns = stored.columns.filter((id) => id === "last_activity_at" || id === "latest_run_result");
    writeFileSync(path, JSON.stringify({ rev: 2, boards: { orders: { ...openBoards(path).get("orders"), components: [stored] } } }));
    const again = openBoards(path).get("orders").components[0];
    assert.deepEqual(again.columns, ["last_activity_at", "latest_run_result"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("lists saved with fixed run columns show the same things as fields", () => {
  const list = (component) => {
    const next = { id: "list", dataset: "conversations", measure: "orchestration", presentation: "list", ...component };
    migrateListBaseColumns(next);
    return validateBoard({
      id: "b", title: "板", filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [next],
      layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 8 }],
    }).components[0];
  };
  const all = list({ sort: "failed_count", column_widths: { run_count: 99, title: 300 }, table_fields: ["f_mine"] });
  assert.equal(all.sort, "field:failed_count");
  assert.equal(all.sort_dir, undefined);
  assert.deepEqual(all.column_widths, { "field:run_count": 99, title: 300 });
  assert.deepEqual([all.table_fields.length, all.table_fields[0], all.table_fields.at(-1)], [8, "run_count", "f_mine"]);
  assert.deepEqual(list(all), all);
  // Sorting by a column that was hidden still works, because the column is shown now.
  const hidden = list({ sort: "output_tokens", sort_dir: "asc", base_columns: ["last_activity"], base_columns_rev: 2 });
  assert.deepEqual([hidden.sort, hidden.sort_dir, hidden.table_fields, hidden.base_columns], ["field:output_tokens", "asc", ["output_tokens"], ["last_activity"]]);
  for (const board of Object.values(builtinBoards())) assert.deepEqual(validateBoard(board).components.map((item) => item.table_fields), board.components.map((item) => item.table_fields));
});

test("saved frozen columns stay on the same list columns after the order change", () => {
  const board = (component, filter = {}) => ({
    id: "orders",
    title: "订单",
    builtin: false,
    filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC", ...filter },
    components: [{
      id: "list",
      dataset: "conversations",
      measure: "orchestration",
      presentation: "list",
      ...component,
    }],
    layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 8 }],
  });
  const frozen = (component, filter) => {
    const next = board(component, filter);
    migrateListBaseColumns(next.components[0]);
    migrateListFrozenColumns(next.components[0], next.filter);
    return validateBoard(next).components[0].frozen_columns;
  };
  assert.equal(frozen({ frozen_columns: 3 }), 3);
  assert.equal(frozen({ frozen_columns: 4 }), 3);
  assert.equal(frozen({ frozen_columns: 5 }), 3);
  assert.equal(frozen({ source: "crm-delivery", frozen_columns: 3 }), 2);
  assert.equal(validateBoard(board({ frozen_columns: 4, frozen_columns_rev: 2 })).components[0].frozen_columns, 4);
  const { root } = tempStore();
  try {
    const path = join(root, "boards.json");
    writeFileSync(path, JSON.stringify({ boards: { orders: board({ frozen_columns: 4 }) } }));
    const first = openBoards(path).get("orders").components[0];
    assert.equal(first.frozen_columns, 3);
    assert.equal(first.frozen_columns_rev, 2);
    first.frozen_columns = 4;
    writeFileSync(path, JSON.stringify({ boards: { orders: { ...openBoards(path).get("orders"), components: [first] } } }));
    assert.equal(openBoards(path).get("orders").components[0].frozen_columns, 4);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("frozen column migration ignores attribute columns the list is not showing", () => {
  const board = (component, filter = {}) => ({
    id: "orders",
    title: "订单",
    builtin: false,
    filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC", ...filter },
    components: [{
      id: "list",
      dataset: "conversations",
      measure: "orchestration",
      presentation: "list",
      ...component,
    }],
    layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 8 }],
  });
  const frozen = (component, filter, database) => {
    const next = board(component, filter);
    migrateListBaseColumns(next.components[0]);
    migrateListFrozenColumns(next.components[0], next.filter, database);
    return validateBoard(next, database).components[0].frozen_columns;
  };
  assert.equal(frozen({ columns: ["stage"], frozen_columns: 4 }), 3);
  assert.equal(frozen({ source: "shop", columns: ["stage"], frozen_columns: 3 }, { channel: "other" }), 2);
  const { store, root } = tempStore();
  try {
    store.apply({
      seq: "1",
      kind: "conversation",
      op: "upsert",
      record_id: "shop:1",
      at: "2026-12-01T00:00:00.000Z",
      record: { display_name: "店铺会话", source: "shop", last_activity_at: "2026-12-01T00:00:00.000Z", attributes: { stage: "OPEN" } },
    });
    assert.equal(frozen({ source: "shop", columns: ["stage"], frozen_columns: 4 }, {}, store.database), 3);
    assert.equal(frozen({ source: "shop", columns: ["gone"], frozen_columns: 4 }, {}, store.database), 2);
    const path = join(root, "boards.json");
    writeFileSync(path, JSON.stringify({
      boards: { orders: board({ columns: ["stage"], frozen_columns: 4, frozen_columns_rev: 1 }) },
    }));
    const opened = openBoards(path, store.database).get("orders").components[0];
    assert.equal(opened.frozen_columns, 3);
    assert.equal(opened.frozen_columns_rev, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("frozen column migration waits until the database is rebuilt", () => {
  const { store, root } = tempStore();
  try {
    const path = join(root, "boards.json");
    const saved = {
      id: "orders",
      title: "订单",
      builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [{ id: "list", dataset: "conversations", measure: "orchestration", presentation: "list", source: "shop", columns: ["stage"], frozen_columns: 4 }],
      layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 8 }],
    };
    writeFileSync(path, JSON.stringify({ boards: { orders: saved } }));
    const boards = openBoards(path, store.database, false);
    const list = () => boards.get("orders").components[0];
    assert.equal(list().frozen_columns, 4);
    assert.equal(list().frozen_columns_rev, undefined);
    boards.save({ ...boards.get("orders"), title: "改名" });
    assert.equal(list().frozen_columns, 4);
    assert.equal(list().frozen_columns_rev, undefined);
    store.apply({
      seq: "1",
      kind: "conversation",
      op: "upsert",
      record_id: "shop:1",
      at: "2026-12-01T00:00:00.000Z",
      record: { display_name: "店铺会话", source: "shop", last_activity_at: "2026-12-01T00:00:00.000Z", attributes: { stage: "OPEN" } },
    });
    boards.databaseReady();
    assert.equal(list().frozen_columns, 3);
    assert.equal(list().frozen_columns_rev, 2);
    boards.databaseReady();
    assert.equal(list().frozen_columns, 3);
    assert.equal(openBoards(path, store.database).get("orders").components[0].frozen_columns, 3);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("token comparisons keep groups that lack the main measure", () => {
  const { store, root } = tempStore();
  try {
    const tokens = (record, values) => ({ ...record, record: { ...record.record, ...values } });
    store.apply(tokens(run("r1", "completed", "2026-12-02T01:00:00.000Z", "1"), { uncached_input_tokens: 100, output_tokens: 10 }));
    store.apply(tokens(run("r2", "failed", "2026-12-02T02:00:00.000Z", "2"), { output_tokens: 70 }));
    store.apply(run("r3", "cancelled", "2026-12-02T03:00:00.000Z", "3"));
    const item = (id, presentation, measures) => ({ id, title: id, dataset: "work_runs", measure: "uncached_input_tokens", measures, presentation, split: "status" });
    const board = {
      id: "tokens",
      title: "token",
      builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [item("table", "table", ["output_tokens"]), item("bar", "bar", ["output_tokens"]), item("single", "table", [])],
      layout: ["table", "bar", "single"].map((id, index) => ({ component_id: id, x: 0, y: index * 4, w: 12, h: 4 })),
    };
    const result = queryBoard(store.database, board, now);
    const values = (groups) => groups.map((group) => [group.key, ...group.series.map((entry) => entry.value)]);
    assert.deepEqual(values(component(result, "table").rows), [["completed", 100, 10], ["failed", null, 70]]);
    assert.deepEqual(values(component(result, "bar").buckets), [["completed", 100, 10], ["failed", null, 70]]);
    assert.deepEqual(component(result, "single").rows.map((row) => row.key), ["completed"]);
    for (const id of ["table", "bar"]) {
      assert.equal(queryDetail(store.database, board, { component_id: id, key: "failed", series_key: "output_tokens" }, now).total, 1);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("page script keeps the backslashes in its patterns", () => {
  const html = pageHtml();
  const source = html.match(/if \(!\/(\^-\?.*?\$)\/\.test\(value\)\) pending/)?.[1];
  assert.ok(source);
  const number = new RegExp(source);
  for (const value of ["0", "7", "50", "-12", "1200.75"]) assert.ok(number.test(value), value);
  for (const value of ["", "abc", "05", "1.", "1d"]) assert.ok(!number.test(value), value);
  assert.ok(html.includes(String.raw`replace(/\.\d{3}Z$/, "Z")`));
});

test("list token sorts follow the period totals shown in the cells", () => {
  const { store, root } = tempStore();
  try {
    const put = (seq, kind, id, at, record) => store.apply({ seq, kind, op: "upsert", record_id: id, at, record });
    put("1", "conversation", "crm:a", "2026-12-02T03:00:00.000Z", { display_name: "A", source: "crm", last_activity_at: "2026-12-02T03:00:00.000Z" });
    put("2", "work_item", "ia", "2026-12-02T03:00:00.000Z", { thread_id: "crm:a", recipe_id: "recipe-1", status: "done", created_at: "2026-12-01T01:00:00.000Z", updated_at: "2026-12-02T03:00:00.000Z" });
    put("3", "work_run", "a1", "2026-12-01T01:00:00.000Z", { work_item_id: "ia", recipe_id: "recipe-1", status: "completed", created_at: "2026-12-01T01:00:00.000Z", updated_at: "2026-12-01T01:00:00.000Z", output_tokens: 100 });
    put("4", "work_run", "a2", "2026-12-02T03:00:00.000Z", { work_item_id: "ia", recipe_id: "recipe-1", status: "completed", created_at: "2026-12-02T03:00:00.000Z", updated_at: "2026-12-02T03:00:00.000Z" });
    put("5", "conversation", "crm:b", "2026-12-02T04:00:00.000Z", { display_name: "B", source: "crm", last_activity_at: "2026-12-02T04:00:00.000Z" });
    put("6", "work_item", "ib", "2026-12-02T04:00:00.000Z", { thread_id: "crm:b", recipe_id: "recipe-1", status: "done", created_at: "2026-12-02T04:00:00.000Z", updated_at: "2026-12-02T04:00:00.000Z" });
    put("7", "work_run", "b1", "2026-12-02T04:00:00.000Z", { work_item_id: "ib", recipe_id: "recipe-1", status: "completed", created_at: "2026-12-02T04:00:00.000Z", updated_at: "2026-12-02T04:00:00.000Z", output_tokens: 10 });
    put("8", "conversation", "crm:c", "2026-12-02T05:00:00.000Z", { display_name: "C", source: "crm", last_activity_at: "2026-12-02T05:00:00.000Z" });
    put("9", "work_item", "ic", "2026-12-02T05:00:00.000Z", { thread_id: "crm:c", recipe_id: "recipe-1", status: "done", created_at: "2026-12-02T05:00:00.000Z", updated_at: "2026-12-02T05:00:00.000Z" });
    put("10", "work_run", "c1", "2026-12-02T05:00:00.000Z", { work_item_id: "ic", recipe_id: "recipe-1", status: "completed", created_at: "2026-12-02T05:00:00.000Z", updated_at: "2026-12-02T05:00:00.000Z" });
    const board = (sortDir) => ({
      id: "orders",
      title: "订单",
      builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [{
        id: "list",
        dataset: "conversations",
        measure: "orchestration",
        presentation: "list",
        sort: "field:output_tokens",
        table_fields: [...LIST_RUN_FIELDS],
        base_columns_rev: 3,
        ...(sortDir ? { sort_dir: sortDir } : {}),
      }],
      layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 8 }],
    });
    const names = (sortDir) => queryList(store.database, board(sortDir), { component_id: "list" }, now, definitions).rows.map((row) => row.label);
    assert.deepEqual(names(), ["A", "B", "C"]);
    assert.deepEqual(names("asc"), ["B", "A", "C"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("deleting a conversation drops its messages", () => {
  const { store, root } = tempStore();
  try {
    store.apply(message("m1", "thread-a", "2026-12-01T01:00:00.000Z", "inbound", "1"));
    store.apply(message("m2", "thread-b", "2026-12-01T02:00:00.000Z", "inbound", "2"));
    store.apply({ seq: "3", kind: "conversation", op: "delete", record_id: "thread-a", at: "2026-12-01T03:00:00.000Z" });
    const left = store.database.prepare("SELECT record_id FROM messages ORDER BY record_id").all();
    assert.deepEqual(left.map((row) => row.record_id), ["m2"]);
    const conversations = store.database.prepare("SELECT thread_id FROM conversations").all();
    assert.deepEqual(conversations.map((row) => row.thread_id), ["thread-b"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("ranges that need too many buckets are rejected, not truncated", () => {
  const { store, root } = tempStore();
  try {
    const board = {
      id: "long",
      title: "长区间",
      builtin: false,
      filter: {
        range: { kind: "absolute", from: "2024-01-01T00:00:00.000Z", to: "2026-01-01T00:00:00.000Z" },
        timezone: "UTC",
      },
      components: [{ id: "daily", title: "每日", dataset: "work_runs", measure: "run_count", presentation: "bar", grain: "day" }],
      layout: [{ component_id: "daily", x: 0, y: 0, w: 6, h: 4 }],
    };
    // The rest of the board still opens, and the chart says what to change.
    assert.match(component(queryBoard(store.database, board, now), "daily").error, /超过 400 个分组/);
    const monthly = { ...board, components: [{ ...board.components[0], grain: "month" }] };
    assert.equal(component(queryBoard(store.database, monthly, now), "daily").buckets.length, 24);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the orchestration list pages conversations with their latest work item and run", () => {
  const { store, root } = tempStore();
  try {
    let seq = 1;
    for (let index = 0; index < 25; index += 1) {
      const at = new Date(Date.UTC(2026, 11, 1, 0, index)).toISOString();
      store.apply({
        seq: String(seq++),
        kind: "conversation",
        op: "upsert",
        record_id: `crm-delivery:${index}`,
        at,
        record: { display_name: `订单 ${index}`, source: index < 22 ? "crm-delivery" : "feishu", last_activity_at: at },
      });
    }
    store.apply({
      seq: String(seq++),
      kind: "work_item",
      op: "upsert",
      record_id: "item-a",
      at: "2026-12-01T01:00:00.000Z",
      record: { thread_id: "crm-delivery:3", recipe_id: "recipe-1", status: "running", created_at: "2026-12-01T01:00:00.000Z", updated_at: "2026-12-01T01:00:00.000Z" },
    });
    store.apply({ ...run("run-old", "failed", "2026-12-01T01:01:00.000Z", String(seq++)), record_id: "run-old", record: { ...run("x", "failed", "2026-12-01T01:01:00.000Z", "0").record, work_item_id: "item-a" } });
    store.apply({ ...run("run-new", "completed", "2026-12-01T01:02:00.000Z", String(seq++)), record_id: "run-new", record: { ...run("x", "completed", "2026-12-01T01:02:00.000Z", "0").record, work_item_id: "item-a" } });
    const board = {
      id: "orders",
      title: "订单",
      builtin: false,
      filter: { range: { kind: "relative", preset: "today" }, timezone: "UTC" },
      components: [{ id: "list", title: "订单", dataset: "conversations", measure: "orchestration", presentation: "list", source: "crm-delivery" }],
      layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 8 }],
    };
    const first = component(queryBoard(store.database, board, now), "list");
    assert.equal(first.total, 22);
    assert.equal(first.rows.length, 20);
    assert.equal(first.rows[0].key, "crm-delivery:21");
    const viewed = component(queryBoard(store.database, {
      ...board,
      list_views: { list: { offset: 20, filters: { title: "订单 0" } } },
    }, now), "list");
    assert.deepEqual(viewed.rows.map((row) => row.key), ["crm-delivery:0"]);
    assert.equal(viewed.offset, 0);
    const second = queryList(store.database, board, { component_id: "list", offset: 20 }, now);
    assert.deepEqual(second.rows.map((row) => row.key), ["crm-delivery:1", "crm-delivery:0"]);
    assert.equal(queryList(store.database, board, { component_id: "list", offset: 999 }, now).offset, 20);
    const byRun = queryList(store.database, {
      ...board,
      components: [{ ...board.components[0], sort: "last_run" }],
    }, { component_id: "list", offset: 0 }, now);
    assert.equal(byRun.rows[0].key, "crm-delivery:3");
    assert.equal(byRun.rows[0].item_status, "running");
    assert.equal(byRun.rows[0].run_status, "completed");
    const inRecipe = queryList(store.database, {
      ...board,
      filter: { ...board.filter, recipe_id: "recipe-1" },
    }, { component_id: "list" }, now);
    assert.equal(inRecipe.total, 1);
    assert.equal(component(queryBoard(store.database, { ...board, components: [{ ...board.components[0], in_range: true }] }, now), "list").total, 0);
    const filtered = (extra, filters) => queryList(store.database, {
      ...board,
      components: [{ ...board.components[0], ...extra }],
    }, { component_id: "list", filters }, now);
    assert.deepEqual(filtered({ item_statuses: ["running"] }).rows.map((row) => row.key), ["crm-delivery:3"]);
    assert.equal(filtered({ item_statuses: ["none"] }).total, 21);
    assert.deepEqual(filtered({ run_statuses: ["completed"] }).rows.map((row) => row.key), ["crm-delivery:3"]);
    assert.equal(filtered({ run_statuses: ["failed"] }).total, 0);
    assert.equal(filtered({ unreplied_only: true }).total, 0);
    assert.deepEqual(filtered({}, { title: "订单 1" }).rows.map((row) => row.key).sort(), [
      "crm-delivery:1", "crm-delivery:10", "crm-delivery:11", "crm-delivery:12", "crm-delivery:13",
      "crm-delivery:14", "crm-delivery:15", "crm-delivery:16", "crm-delivery:17", "crm-delivery:18", "crm-delivery:19",
    ]);
    assert.equal(filtered({}, { title: "crm-delivery" }).total, 0);
    assert.deepEqual(filtered({}, { item_status: "running" }).rows.map((row) => row.key), ["crm-delivery:3"]);
    assert.equal(filtered({}, { activity_on: "2026-12-01" }).total, 22);
    assert.equal(filtered({}, { activity_on: "2026-12-02" }).total, 0);
    assert.throws(() => filtered({ item_statuses: ["bogus"] }), BoardError);
    assert.throws(() => queryBoard(store.database, { ...board, components: [{ ...board.components[0], presentation: "table" }] }, now), BoardError);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("saved attribute filters compare each shown field by its declared shape", () => {
  const { store, root } = tempStore();
  try {
    const talk = (id, attributes) => store.apply({
      seq: id,
      kind: "conversation",
      op: "upsert",
      record_id: `shop:${id}`,
      at: "2026-12-01T00:00:00.000Z",
      record: { display_name: id, source: "shop", last_activity_at: "2026-12-01T00:00:00.000Z", attributes },
    });
    talk("1", { stage: "OPEN", due_on: "2026-11-02", budget: "10", posted_at: "2026-11-01T08:00:00.500Z", note: "alpha" });
    talk("2", { stage: "CLOSED", due_on: "2026-12-01", budget: "99", posted_at: "2026-12-01T00:00:00Z", note: "beta", owner: "Ada" });
    talk("3", { stage: "OPEN", due_on: "not-a-date", budget: "n/a", posted_at: "soon", note: "alphabet" });
    talk("4", { stage: "营业", due_on: "2026-12-02", budget: "1", posted_at: "2026-12-02T00:00:00Z", note: "gamma", owner: "  " });
    store.rememberSources([{
      source: "shop",
      label: "店铺",
      conversation_fields: [
        {
          key: "stage",
          label: "阶段",
          type: "enum",
          options: [{ value: "OPEN", label: "营业" }, { value: "CLOSED", label: "停业" }],
        },
        { key: "budget", label: "预算", type: "number" },
        { key: "due_on", label: "截止", type: "date" },
      ],
    }]);
    const list = (filters) => ({
      id: "list",
      dataset: "conversations",
      measure: "orchestration",
      presentation: "list",
      source: "shop",
      columns: ["stage", "due_on", "budget", "posted_at", "note", "owner"],
      ...(filters ? { attribute_filters: filters } : {}),
    });
    const board = (component) => ({
      id: "shop",
      title: "店铺",
      builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [component],
      layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 4 }],
    });
    const keys = (filters) => component(queryBoard(store.database, board(list(filters)), now), "list").rows.map((row) => row.key);
    assert.deepEqual(keys({ stage: { any_of: ["OPEN"] } }), ["shop:1", "shop:3", "shop:4"]);
    assert.deepEqual(keys({ due_on: { from: "2026-11-01", to: "2026-11-30" } }), ["shop:1"]);
    assert.deepEqual(keys({ budget: { min: "50" } }), ["shop:2"]);
    assert.deepEqual(keys({ posted_at: { from: "2026-11-01T08:00:00Z", to: "2026-11-01T08:00:00Z" } }), ["shop:1"]);
    assert.deepEqual(keys({ note: { contains: "alpha" } }), ["shop:1", "shop:3"]);
    assert.deepEqual(keys({ note: { any_of: ["beta"] } }), ["shop:2"]);
    assert.deepEqual(attributeValues(store.database, "shop", "note"), ["alpha", "alphabet", "beta", "gamma"]);
    const hidden = validateBoard(board({ ...list({ note: { contains: "alpha" } }), columns: ["stage"] }));
    assert.equal(hidden.components[0].attribute_filters, undefined);
    const unscoped = validateBoard(board({ ...list({ stage: { any_of: ["OPEN"] } }), source: undefined }));
    assert.equal(component(queryBoard(store.database, unscoped, now), "list").rows.length, 4);
    const sorted = (sort, sortDir) => component(queryBoard(store.database, board({ ...list(), sort, ...(sortDir ? { sort_dir: sortDir } : {}) }), now), "list")
      .rows.map((row) => row.key);
    assert.deepEqual(sorted("attr:budget", "desc"), ["shop:2", "shop:1", "shop:4", "shop:3"]);
    assert.deepEqual(sorted("attr:budget", "asc"), ["shop:4", "shop:1", "shop:2", "shop:3"]);
    assert.deepEqual(sorted("attr:due_on"), ["shop:1", "shop:2", "shop:4", "shop:3"]);
    assert.deepEqual(sorted("attr:stage"), ["shop:1", "shop:3", "shop:4", "shop:2"]);
    assert.deepEqual(sorted("title", "desc"), ["shop:4", "shop:3", "shop:2", "shop:1"]);
    const forgotten = validateBoard(board({ ...list(), columns: ["stage"], sort: "attr:budget", sort_dir: "asc" }));
    assert.equal(forgotten.components[0].sort, "last_activity");
    assert.equal(forgotten.components[0].sort_dir, undefined);
    assert.equal(validateBoard(board({ ...list(), sort: "title" })).components[0].sort_dir, undefined);
    assert.equal(validateBoard(board({ ...list(), sort: "title", sort_dir: "desc" })).components[0].sort_dir, "desc");
    assert.throws(() => validateBoard(board({ ...list(), sort: "attr:Budget" })), BoardError);
    assert.throws(() => validateBoard(board({ ...list(), sort_dir: "up" })), BoardError);
    assert.throws(() => validateBoard(board(list({ stage: { any_of: ["OPEN"], contains: "x" } }))), BoardError);
    assert.throws(() => validateBoard(board(list({ budget: { min: "ten" } }))), BoardError);

    assert.deepEqual(keys({ owner: { empty: true } }), ["shop:1", "shop:3", "shop:4"]);
    assert.deepEqual(keys({ owner: { empty: false } }), ["shop:2"]);
    assert.deepEqual(keys({ due_on: { within: "this_month" } }), ["shop:2", "shop:4"]);
    assert.deepEqual(keys({ due_on: { within: "last_month" } }), ["shop:1"]);
    assert.deepEqual(keys({ posted_at: { within: "yesterday" } }), ["shop:4"]);
    assert.deepEqual(keys({ posted_at: { within: "this_week" } }), ["shop:2", "shop:4"]);
    assert.deepEqual(keys({ posted_at: { within: "today" } }), []);
    const kept = validateBoard(board(list({ owner: { empty: false }, due_on: { within: "last_7_days" } }))).components[0];
    assert.deepEqual(kept.attribute_filters, { owner: { empty: false }, due_on: { within: "last_7_days" } });
    assert.throws(() => validateBoard(board(list({ due_on: { within: "next_year" } }))), BoardError);
    assert.throws(() => validateBoard(board(list({ owner: { empty: "yes" } }))), BoardError);
    assert.throws(() => validateBoard(board(list({ owner: { empty: true, contains: "x" } }))), BoardError);

    const laidOut = validateBoard(board({
      ...list(),
      column_widths: { title: 300, "attr:budget": 120, "attr:gone": 90, result: 200 },
      frozen_columns: 2,
    })).components[0];
    assert.deepEqual(laidOut.column_widths, { title: 300, "attr:budget": 120, result: 200 });
    assert.equal(laidOut.frozen_columns, 2);
    assert.equal(validateBoard(board({ ...list(), frozen_columns: 0 })).components[0].frozen_columns, undefined);
    assert.throws(() => validateBoard(board({ ...list(), column_widths: { title: 30 } })), BoardError);
    assert.throws(() => validateBoard(board({ ...list(), column_widths: { budget: 120 } })), BoardError);
    assert.throws(() => validateBoard(board({ ...list(), frozen_columns: 9 })), BoardError);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("order attributes and reported run usage stay empty until present", () => {
  const { store, root } = tempStore();
  try {
    store.apply({
      seq: "1",
      kind: "conversation",
      op: "upsert",
      record_id: "crm-delivery:1",
      at: "2026-12-01T00:00:00.000Z",
      record: {
        display_name: "订单 1",
        source: "crm-delivery",
        last_activity_at: "2026-12-01T00:00:00.000Z",
        attributes: {
          delivery_status: "待发布",
          collection_status: "回款中",
          creator_name: "Ada",
          creator_url: "https://example.test/ada",
          selected_on: "2026-11-02",
        },
      },
    });
    store.apply({
      seq: "2",
      kind: "work_item",
      op: "upsert",
      record_id: "item-1",
      at: "2026-12-01T01:00:00.000Z",
      record: { thread_id: "crm-delivery:1", recipe_id: "recipe-1", status: "done", created_at: "2026-12-01T01:00:00.000Z", updated_at: "2026-12-01T01:00:00.000Z" },
    });
    store.apply({
      seq: "3",
      kind: "work_run",
      op: "upsert",
      record_id: "run-1",
      at: "2026-12-01T01:02:00.000Z",
      record: {
        work_item_id: "item-1",
        recipe_id: "recipe-1",
        executor_type: "agent",
        trigger_kind: "push",
        status: "completed",
        created_at: "2026-12-01T01:02:00.000Z",
        updated_at: "2026-12-01T01:02:00.000Z",
      },
    });
    store.apply({
      seq: "4",
      kind: "work_run",
      op: "upsert",
      record_id: "run-2",
      at: "2026-12-01T02:00:00.000Z",
      record: {
        work_item_id: "item-1",
        recipe_id: "recipe-1",
        executor_type: "agent",
        trigger_kind: "push",
        status: "completed",
        created_at: "2026-12-01T02:00:00.000Z",
        updated_at: "2026-12-01T02:00:00.000Z",
        result_summary: "已回复达人",
        uncached_input_tokens: 100,
        cache_read_tokens: 40,
        cache_write_tokens: 0,
        output_tokens: 10,
      },
    });
    const board = {
      id: "orders",
      title: "订单",
      builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [
        { id: "list", dataset: "conversations", measure: "orchestration", presentation: "list", source: "crm-delivery", table_fields: [...LIST_RUN_FIELDS], base_columns_rev: 3 },
        { id: "uncached", dataset: "work_runs", measure: "uncached_input_tokens", presentation: "number" },
        { id: "read", dataset: "work_runs", measure: "cache_read_tokens", presentation: "number" },
        { id: "out", dataset: "work_runs", measure: "output_tokens", presentation: "number" },
      ],
      layout: [
        { component_id: "list", x: 0, y: 0, w: 12, h: 4 },
        { component_id: "uncached", x: 0, y: 4, w: 4, h: 2 },
        { component_id: "read", x: 4, y: 4, w: 4, h: 2 },
        { component_id: "out", x: 8, y: 4, w: 4, h: 2 },
      ],
    };
    const result = queryBoard(store.database, board, now, definitions);
    const row = component(result, "list").rows[0];
    assert.equal(row.attributes.delivery_status, "待发布");
    assert.equal(row.attributes.creator_name, "Ada");
    assert.equal(row.attributes.selected_on, "2026-11-02");
    assert.equal(row.result_summary, "已回复达人");
    assert.equal(total(row, "run_count"), 2);
    assert.equal(total(row, "completed_count"), 2);
    assert.equal(total(row, "failed_count"), 0);
    assert.equal(total(row, "uncached_input_tokens"), 100);
    assert.equal(total(row, "cache_read_tokens"), 40);
    assert.equal(total(row, "cache_write_tokens"), 0);
    assert.equal(total(row, "output_tokens"), 10);
    assert.deepEqual(component(result, "list").fields.map((field) => field.key), [
      "collection_status", "creator_name", "creator_url", "delivery_status", "selected_on",
    ]);
    assert.equal("label" in component(result, "list").fields[0], false);
    const picked = validateBoard({
      ...board,
      components: [{ ...board.components[0], columns: ["creator_name", "selected_on"] }, ...board.components.slice(1)],
    });
    assert.deepEqual(picked.components[0].columns, ["creator_name", "selected_on"]);
    assert.throws(() => validateBoard({
      ...board,
      components: [{ ...board.components[0], columns: ["Delivery"] }, ...board.components.slice(1)],
    }), BoardError);
    assert.deepEqual(attributeFields(store.database, "feishu"), []);
    const older = { ...board.components[0], base_columns: ["last_activity", "output_tokens"], base_columns_rev: 1, table_fields: undefined };
    migrateListBaseColumns(older);
    const trimmed = validateBoard({
      ...board,
      components: [older, ...board.components.slice(1)],
    });
    assert.deepEqual(trimmed.components[0].base_columns, ["last_activity"]);
    assert.deepEqual(trimmed.components[0].table_fields, ["run_count", "completed_count", "failed_count", "output_tokens"]);
    assert.equal(trimmed.components[0].base_columns_rev, 3);
    assert.deepEqual(validateBoard(trimmed), trimmed);
    const empty = { ...board.components[0], base_columns: [], base_columns_rev: 1, table_fields: undefined };
    migrateListBaseColumns(empty);
    assert.deepEqual(validateBoard({
      ...board,
      components: [empty, ...board.components.slice(1)],
    }).components[0].table_fields, ["run_count", "completed_count", "failed_count"]);
    const rev2 = { ...board.components[0], base_columns: ["output_tokens", "last_activity"], base_columns_rev: 2, table_fields: undefined };
    migrateListBaseColumns(rev2);
    assert.deepEqual(validateBoard({
      ...board,
      components: [rev2, ...board.components.slice(1)],
    }).components[0].table_fields, ["output_tokens"]);
    assert.throws(() => validateBoard({
      ...board,
      components: [{ ...board.components[0], base_columns: ["prompt"] }, ...board.components.slice(1)],
    }), BoardError);
    const small = { ...board, components: [{ ...board.components[0], page_size: 10 }, ...board.components.slice(1)] };
    assert.equal(validateBoard(small).components[0].page_size, 10);
    assert.equal(component(queryBoard(store.database, small, now), "list").limit, 10);
    assert.throws(() => validateBoard({
      ...board,
      components: [{ ...board.components[0], page_size: 30 }, ...board.components.slice(1)],
    }), BoardError);
    assert.equal(component(result, "uncached").value, 100);
    assert.equal(component(result, "read").value, 40);
    assert.equal(component(result, "out").value, 10);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("success count and list totals follow the selected time and recipe", () => {
  const { store, root } = tempStore();
  try {
    store.apply({
      seq: "1",
      kind: "conversation",
      op: "upsert",
      record_id: "crm-delivery:1",
      at: "2026-12-01T00:00:00.000Z",
      record: { display_name: "订单 1", source: "crm-delivery", last_activity_at: "2026-12-02T03:00:00.000Z" },
    });
    store.apply({
      seq: "2",
      kind: "work_item",
      op: "upsert",
      record_id: "item-1",
      at: "2026-12-01T01:00:00.000Z",
      record: { thread_id: "crm-delivery:1", recipe_id: "recipe-1", status: "done", created_at: "2026-12-01T01:00:00.000Z", updated_at: "2026-12-02T03:00:00.000Z" },
    });
    store.apply({
      seq: "3",
      kind: "work_item",
      op: "upsert",
      record_id: "item-2",
      at: "2026-12-02T01:00:00.000Z",
      record: { thread_id: "crm-delivery:1", recipe_id: "recipe-2", status: "failed", created_at: "2026-12-02T01:00:00.000Z", updated_at: "2026-12-02T04:00:00.000Z" },
    });
    store.apply({
      seq: "4",
      kind: "work_run",
      op: "upsert",
      record_id: "run-ok",
      at: "2026-12-01T01:02:00.000Z",
      record: {
        work_item_id: "item-1",
        recipe_id: "recipe-1",
        executor_type: "agent",
        trigger_kind: "push",
        status: "completed",
        created_at: "2026-12-01T01:02:00.000Z",
        updated_at: "2026-12-01T01:02:00.000Z",
        result_summary: "昨天成功",
        uncached_input_tokens: 30,
        output_tokens: 4,
      },
    });
    store.apply({
      seq: "5",
      kind: "work_run",
      op: "upsert",
      record_id: "run-fail",
      at: "2026-12-02T02:00:00.000Z",
      record: {
        work_item_id: "item-2",
        recipe_id: "recipe-2",
        executor_type: "agent",
        trigger_kind: "push",
        status: "failed",
        created_at: "2026-12-02T02:00:00.000Z",
        updated_at: "2026-12-02T02:00:00.000Z",
        result_summary: "今天失败",
        uncached_input_tokens: 70,
        output_tokens: 6,
      },
    });
    const board = {
      id: "runs",
      title: "运行",
      builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [
        { id: "ok", title: "成功次数", dataset: "work_runs", measure: "completed_count", presentation: "number" },
        { id: "bad", title: "已失败次数", dataset: "work_runs", measure: "failed_count", presentation: "number" },
        { id: "list", dataset: "conversations", measure: "orchestration", presentation: "list", source: "crm-delivery", table_fields: [...LIST_RUN_FIELDS], base_columns_rev: 3 },
      ],
      layout: [
        { component_id: "ok", x: 0, y: 0, w: 4, h: 2 },
        { component_id: "bad", x: 4, y: 0, w: 4, h: 2 },
        { component_id: "list", x: 0, y: 2, w: 12, h: 4 },
      ],
    };
    const week = queryBoard(store.database, board, now, definitions);
    assert.equal(component(week, "ok").value, 1);
    assert.equal(component(week, "bad").value, 1);
    const weekRow = component(week, "list").rows[0];
    assert.equal(total(weekRow, "run_count"), 2);
    assert.equal(total(weekRow, "completed_count"), 1);
    assert.equal(total(weekRow, "failed_count"), 1);
    assert.equal(total(weekRow, "uncached_input_tokens"), 100);
    assert.equal(total(weekRow, "output_tokens"), 10);
    assert.equal(weekRow.result_summary, "今天失败");
    const today = queryBoard(store.database, {
      ...board,
      filter: { range: { kind: "relative", preset: "today" }, timezone: "UTC" },
    }, now, definitions);
    assert.equal(component(today, "ok").value, 0);
    assert.equal(component(today, "bad").value, 0);
    const todayRow = component(today, "list").rows[0];
    assert.equal(total(todayRow, "run_count"), 0);
    assert.equal(total(todayRow, "completed_count"), 0);
    assert.equal(total(todayRow, "failed_count"), 0);
    assert.equal(total(todayRow, "uncached_input_tokens"), null);
    assert.equal(todayRow.result_summary, "今天失败");
    const recipe = queryBoard(store.database, {
      ...board,
      filter: { ...board.filter, recipe_id: "recipe-1" },
    }, now, definitions);
    const recipeRow = component(recipe, "list").rows[0];
    assert.equal(total(recipeRow, "run_count"), 1);
    assert.equal(total(recipeRow, "completed_count"), 1);
    assert.equal(total(recipeRow, "failed_count"), 0);
    assert.equal(total(recipeRow, "uncached_input_tokens"), 30);
    assert.equal(recipeRow.result_summary, "昨天成功");
    const pie = validateBoard({
      ...board,
      components: [
        { id: "pie", title: "成功", dataset: "work_runs", measure: "completed_count", presentation: "pie", split: "status" },
        board.components[2],
      ],
      layout: [
        { component_id: "pie", x: 0, y: 0, w: 4, h: 4 },
        { component_id: "list", x: 4, y: 0, w: 8, h: 4 },
      ],
    });
    assert.equal(pie.components[0].measure, "completed_count");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the store keeps one position per record and commits a page as a whole", () => {
  const { store, root } = tempStore();
  try {
    store.applyBatch([run("r1", "running", "2026-12-01T00:00:00.000Z", "5")], {}, { next: "5" });
    store.apply(run("r1", "failed", "2026-12-01T00:00:00.000Z", "4"));
    store.apply(run("r1", "running", "2026-12-01T00:00:00.000Z", "5"));
    assert.equal(store.database.prepare(`SELECT status FROM work_runs WHERE id = 'r1'`).get().status, "running");
    store.apply(run("r1", "completed", "2026-12-01T00:00:00.000Z", "6"));
    assert.equal(store.database.prepare(`SELECT status FROM work_runs WHERE id = 'r1'`).get().status, "completed");
    assert.equal(store.database.prepare(`SELECT COUNT(*) AS n FROM applied`).get().n, 1);
    assert.equal(store.meta("next"), "5");
    const revision = store.revision;
    assert.throws(() => store.applyBatch([
      run("r2", "running", "2026-12-01T00:00:00.000Z", "7"),
      { seq: "8", kind: "work_run", op: "upsert", record_id: "r3", at: "x", record: { status: { bad: true } } },
    ], {}, { next: "8" }));
    assert.equal(store.database.prepare(`SELECT COUNT(*) AS n FROM work_runs WHERE id = 'r2'`).get().n, 0);
    assert.equal(store.meta("next"), "5");
    assert.equal(store.revision, revision);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an older analysis file keeps its applied positions when it opens", () => {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  try {
    const path = join(root, "insights.sqlite");
    const first = openStore(path);
    first.apply(run("r1", "running", "2026-12-01T00:00:00.000Z", "3"));
    first.database.exec(`
      DROP TABLE applied;
      CREATE TABLE seen (kind TEXT NOT NULL, record_id TEXT NOT NULL, seq TEXT NOT NULL, PRIMARY KEY (kind, record_id, seq));
      INSERT INTO seen VALUES ('work_run', 'r1', '2'), ('work_run', 'r1', '3');
    `);
    first.database.close();
    const reopened = openStore(path);
    assert.equal(reopened.database.prepare(`SELECT seq FROM applied WHERE record_id = 'r1'`).get().seq, 3);
    assert.equal(reopened.database.prepare(`SELECT 1 FROM sqlite_master WHERE name = 'seen'`).get(), undefined);
    reopened.apply(run("r1", "failed", "2026-12-01T00:00:00.000Z", "3"));
    assert.equal(reopened.database.prepare(`SELECT status FROM work_runs WHERE id = 'r1'`).get().status, "running");
    reopened.database.close();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("source names stay after the catalog no longer returns them", () => {
  const { store, root } = tempStore();
  try {
    store.rememberSources([
      { source: "crm-project", label: "CRM 项目", conversation_fields: [{ key: "project_name", label: "项目名称" }] },
      { source: "", label: "忽略" },
    ]);
    store.rememberSources([
      { source: "crm-project", label: "CRM 项目", conversation_fields: [{ key: "project_status", label: "项目状态" }] },
    ]);
    assert.deepEqual(store.sourceCatalog(), [{
      source: "crm-project",
      label: "CRM 项目",
      conversation_fields: [{ key: "project_status", label: "项目状态" }],
    }]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("recipe filter options carry names, and a file from before recipe names reads the snapshot again", () => {
  const { store, root } = tempStore();
  try {
    const recipe = (id, seq, record, op = "upsert") => ({ seq, kind: "recipe", op, record_id: id, at: "2026-12-01T00:00:00.000Z", record });
    store.apply(recipe("recipe-1", "1", { name: "定时跟进", enabled: true, updated_at: "2026-12-01T00:00:00.000Z" }));
    store.apply(recipe("recipe-2", "2", { name: "回款提醒", enabled: false, updated_at: "2026-12-01T00:00:00.000Z" }));
    store.apply(recipe("recipe-3", "3", { name: "已经删掉", enabled: true }));
    store.apply(recipe("recipe-3", "4", null, "delete"));
    store.apply(run("r1", "completed", "2026-12-01T00:00:00.000Z", "5", "recipe-1"));
    store.apply(run("r2", "completed", "2026-12-01T01:00:00.000Z", "6", "recipe-3"));
    assert.deepEqual(recipeOptions(store.database), [
      { recipe_id: "recipe-2", name: "回款提醒", enabled: false, deleted: false, runs: 0 },
      { recipe_id: "recipe-1", name: "定时跟进", enabled: true, deleted: false, runs: 1 },
      { recipe_id: "recipe-3", name: "recipe-3", enabled: false, deleted: true, runs: 1 },
    ]);

    store.setMeta("epoch", "e1");
    store.database.exec("DROP TABLE recipes");
    store.database.close();
    const reopened = openStore(join(root, "insights.sqlite"));
    assert.equal(reopened.meta("epoch"), null);
    assert.deepEqual(recipeOptions(reopened.database).map((item) => item.recipe_id), ["recipe-1", "recipe-3"]);
    reopened.database.close();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function tempStore() {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  return { root, store: openStore(join(root, "insights.sqlite")) };
}

function component(result, id) {
  return result.components.find((item) => item.id === id).result;
}

function automationDraft() {
  const board = builtinBoards().automation;
  return {
    ...board,
    filter: {
      range: { kind: "relative", preset: "last_7_days" },
      timezone: "UTC",
      recipe_id: "recipe-1",
    },
  };
}

test("days start at midnight in the board time zone", () => {
  const today = (timezone, at) => {
    const range = resolveRange({ range: { kind: "relative", preset: "today" }, timezone }, new Date(at));
    return [range.from, range.to];
  };
  assert.deepEqual(today("Asia/Shanghai", "2026-12-03T12:00:00.000Z"), ["2026-12-02T16:00:00.000Z", "2026-12-03T16:00:00.000Z"]);
  // 01:00 in Shanghai is still the previous day in UTC.
  assert.deepEqual(today("Asia/Shanghai", "2026-12-02T17:00:00.000Z"), ["2026-12-02T16:00:00.000Z", "2026-12-03T16:00:00.000Z"]);
  assert.deepEqual(today("America/New_York", "2026-12-03T12:00:00.000Z"), ["2026-12-03T05:00:00.000Z", "2026-12-04T05:00:00.000Z"]);
  assert.deepEqual(today("Asia/Kolkata", "2026-12-03T12:00:00.000Z"), ["2026-12-02T18:30:00.000Z", "2026-12-03T18:30:00.000Z"]);
  // Daylight saving starts: this day has 23 hours.
  assert.deepEqual(today("America/New_York", "2026-03-08T12:00:00.000Z"), ["2026-03-08T05:00:00.000Z", "2026-03-09T04:00:00.000Z"]);
  // Clocks jump from 00:00 to 01:00 here, so the day starts at 01:00.
  assert.deepEqual(today("Africa/Cairo", "2026-04-24T12:00:00.000Z"), ["2026-04-23T22:00:00.000Z", "2026-04-24T21:00:00.000Z"]);
});

test("runs before 8 am in Shanghai count on their own day", () => {
  const { store, root } = tempStore();
  try {
    store.apply(run("late", "completed", "2026-12-02T15:59:59.000Z", "1"));
    store.apply(run("midnight", "completed", "2026-12-02T16:00:00.000Z", "2"));
    store.apply(run("morning", "failed", "2026-12-02T23:00:00.000Z", "3"));
    const board = {
      id: "zone",
      title: "时区",
      builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "Asia/Shanghai" },
      components: [{ id: "daily", title: "每日", dataset: "work_runs", measure: "run_count", presentation: "bar", grain: "day" }],
      layout: [{ component_id: "daily", x: 0, y: 0, w: 12, h: 4 }],
    };
    const buckets = component(queryBoard(store.database, board, now), "daily").buckets;
    assert.equal(buckets.length, 7);
    assert.deepEqual(buckets.slice(-2).map((bucket) => [bucket.key, bucket.value]), [["2026-12-02", 1], ["2026-12-03", 2]]);
    assert.equal(queryDetail(store.database, board, { component_id: "daily", key: "2026-12-03" }, now).total, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("percentiles round the nearest rank up", () => {
  const upTo = (count) => Array.from({ length: count }, (_, index) => index + 1);
  assert.equal(nearestRank([], 90), null);
  assert.equal(nearestRank(upTo(1), 90), 1);
  assert.equal(nearestRank(upTo(6), 90), 6);
  assert.equal(nearestRank(upTo(10), 90), 9);
  assert.equal(nearestRank(upTo(11), 90), 10);
  assert.equal(nearestRank(upTo(5), 50), 3);
  assert.equal(nearestRank(upTo(6), 50), 3);
});

test("summary tables compare measures that share one scale", () => {
  const { store, root } = tempStore();
  try {
    store.apply(run("r1", "failed", "2026-12-01T00:00:00.000Z", "1"));
    store.apply(run("r2", "completed", "2026-12-01T02:00:00.000Z", "2"));
    store.apply(run("r3", "completed", "2026-12-02T02:00:00.000Z", "3"));
    const board = {
      id: "compare",
      title: "对比",
      builtin: false,
      filter: {
        range: { kind: "absolute", from: "2026-12-01T00:00:00.000Z", to: "2026-12-03T00:00:00.000Z" },
        timezone: "UTC",
      },
      components: [{
        id: "table",
        title: "运行",
        dataset: "work_runs",
        measure: "run_count",
        measures: ["completed_count", "failed_count"],
        presentation: "table",
        split: "status",
      }],
      layout: [{ component_id: "table", x: 0, y: 0, w: 12, h: 4 }],
    };
    const rows = component(queryBoard(store.database, board, now), "table").rows;
    assert.deepEqual(rows.map((row) => row.key), ["completed", "failed"]);
    assert.equal(rows[0].value, 2);
    assert.deepEqual(rows[0].series.map((item) => [item.key, item.value]), [["run_count", 2], ["completed_count", 2], ["failed_count", 0]]);
    assert.deepEqual(rows[1].series.map((item) => [item.key, item.value]), [["run_count", 1], ["completed_count", 0], ["failed_count", 1]]);
    assert.equal(queryDetail(store.database, board, { component_id: "table", key: "failed", series_key: "failed_count" }, now).total, 1);
    assert.deepEqual(validateBoard(board).components[0].measures, ["completed_count", "failed_count"]);
    assert.throws(() => validateBoard({
      ...board,
      components: [{ ...board.components[0], measures: ["inbound_count"] }],
    }), BoardError);
    assert.throws(() => validateBoard({
      ...board,
      components: [{ ...board.components[0], list_records: true, split: undefined }],
    }), BoardError);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a summary table mixes counts and tokens", () => {
  const { store, root } = tempStore();
  try {
    const tokens = (record, values) => ({ ...record, record: { ...record.record, ...values } });
    store.apply(tokens(run("r1", "completed", "2026-12-02T01:00:00.000Z", "1"), { uncached_input_tokens: 1_000_000, cache_read_tokens: 2_000_000, output_tokens: 500_000 }));
    store.apply(run("r2", "cancelled", "2026-12-02T02:00:00.000Z", "2"));
    store.apply(tokens(run("r3", "failed", "2026-12-02T03:00:00.000Z", "3", "recipe-2"), { uncached_input_tokens: 1_000_000, output_tokens: 0 }));
    store.apply(tokens(run("r4", "completed", "2026-12-02T04:00:00.000Z", "4"), { uncached_input_tokens: 1_000_000, cache_write_tokens: 10, output_tokens: 0 }));
    const board = {
      id: "cost",
      title: "花费",
      builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [
        { id: "table", title: "链路", dataset: "work_runs", measure: "run_count", measures: ["failed_count", "uncached_input_tokens", "cache_read_tokens", "cache_write_tokens", "output_tokens"], presentation: "table", split: "recipe_id" },
      ],
      layout: [{ component_id: "table", x: 0, y: 0, w: 12, h: 4 }],
    };
    const result = queryBoard(store.database, board, now);
    assert.deepEqual(
      component(result, "table").rows.map((row) => [row.key, ...row.series.map((entry) => entry.value)]),
      [["recipe-1", 3, 0, 2_000_000, 2_000_000, 10, 500_000], ["recipe-2", 1, 1, 1_000_000, null, null, 0]],
    );
    const chart = (measures) => ({ ...board, components: [{ ...board.components[0], presentation: "bar", measures }] });
    assert.throws(() => validateBoard(chart(["output_tokens"])), BoardError);
    assert.throws(() => validateBoard(chart(["token_cost"])), BoardError);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("opening does not install default boards, and an untouched default is removed", () => {
  const { store, root } = tempStore();
  try {
    const path = join(root, "boards.json");
    assert.deepEqual(openBoards(path, store.database).list(), []);
    const { automation, conversations } = builtinBoards();
    const own = { ...automation, id: "board_own", title: "我的", builtin: false };
    const rules = { ...boardTemplates().rules, id: "rules", builtin: false, title: "规则执行观测" };
    writeFileSync(path, JSON.stringify({ boards: { board_own: own, automation: { ...automation, title: "改过名", revision: 2 }, conversations, rules } }));
    const boards = openBoards(path, store.database);
    assert.deepEqual(boards.list().map((board) => [board.id, board.title, board.builtin]), [
      ["board_own", "我的", false],
      ["automation", "改过名", false],
      ["rules", "规则执行观测", false],
    ]);
    assert.equal(boards.get("conversations"), null);
    assert.equal(boards.get("automation").components.some((item) => item.id === "orchestration"), true);
    boards.remove("automation");
    boards.remove("rules");
    assert.equal(boards.get("automation"), null);
    assert.equal(boards.get("rules"), null);
    assert.equal(boardTemplates().rules.title, "规则执行观测");
    for (const board of Object.values(builtinBoards())) {
      assert.deepEqual(validateBoard(board, store.database).components, board.components);
    }
    assert.equal(queryBoard(store.database, builtinBoards().automation, now).components.length, 10);
    const many = {
      id: "many",
      title: "多",
      builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: Array.from({ length: 13 }, (_, index) => ({ id: `n${index}`, title: `数${index}`, dataset: "work_runs", measure: "run_count", presentation: "number" })),
      layout: Array.from({ length: 13 }, (_, index) => ({ component_id: `n${index}`, x: (index % 4) * 3, y: Math.floor(index / 4) * 2, w: 3, h: 2 })),
    };
    assert.equal(validateBoard(many, store.database).components.length, 13);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a record list can page runs and work items", () => {
  const { store, root } = tempStore();
  try {
    store.apply(run("r1", "completed", "2026-12-01T00:00:00.000Z", "1"));
    store.apply({
      seq: "2",
      kind: "work_item",
      op: "upsert",
      record_id: "item-1",
      at: "2026-12-01T00:00:00.000Z",
      record: { thread_id: "crm:1", recipe_id: "recipe-1", status: "done", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" },
    });
    const board = (table, columns) => ({
      id: "records",
      title: "记录",
      builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [{ id: "list", title: "列表", presentation: "list", table, columns, time_field: "" }],
      layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 6 }],
    });
    const runs = component(queryBoard(store.database, board("work_runs", ["status", "recipe_id"]), now), "list");
    assert.equal(runs.total, 1);
    assert.equal(runs.rows[0].record_id, "r1");
    assert.equal(runs.rows[0].cells.status.text, "成功");
    const items = component(queryBoard(store.database, board("work_items", ["status"]), now), "list");
    assert.equal(items.rows[0].key, "item-1");
    assert.equal(items.rows[0].cells.status.text, "已完成");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("bar and line charts compare measures that share one scale", () => {
  const { store, root } = tempStore();
  try {
    store.apply(run("r1", "failed", "2026-12-01T00:00:00.000Z", "1"));
    const completed = run("r2", "completed", "2026-12-01T02:00:00.000Z", "2");
    completed.record.uncached_input_tokens = 10;
    completed.record.cache_read_tokens = 0;
    completed.record.cache_write_tokens = 1;
    completed.record.output_tokens = 4;
    store.apply(completed);
    const board = {
      id: "compare",
      title: "对比",
      builtin: false,
      filter: {
        range: { kind: "absolute", from: "2026-12-01T00:00:00.000Z", to: "2026-12-03T00:00:00.000Z" },
        timezone: "UTC",
      },
      components: [
        { id: "line", title: "运行", dataset: "work_runs", measure: "run_count", measures: ["failed_count"], presentation: "line", grain: "day" },
        { id: "tokens", title: "token", dataset: "work_runs", measure: "output_tokens", measures: ["uncached_input_tokens", "cache_read_tokens", "cache_write_tokens"], presentation: "bar", grain: "day" },
      ],
      layout: [
        { component_id: "line", x: 0, y: 0, w: 6, h: 4 },
        { component_id: "tokens", x: 6, y: 0, w: 6, h: 4 },
      ],
    };
    const result = queryBoard(store.database, board, now);
    const line = component(result, "line");
    assert.deepEqual(line.series.map((item) => item.key), ["run_count", "failed_count"]);
    assert.equal(line.series[0].points.find((point) => point.key === "2026-12-01").value, 2);
    assert.equal(line.series[1].points.find((point) => point.key === "2026-12-01").value, 1);
    assert.equal(line.series[0].points.find((point) => point.key === "2026-12-02").value, 0);
    const day = component(result, "tokens").buckets.find((bucket) => bucket.key === "2026-12-01");
    assert.equal(day.series.find((item) => item.key === "output_tokens").value, 4);
    assert.equal(day.series.find((item) => item.key === "cache_read_tokens").value, 0);
    assert.equal(day.series.find((item) => item.key === "cache_write_tokens").value, 1);
    assert.equal(queryDetail(store.database, board, { component_id: "line", key: "2026-12-01", series_key: "failed_count" }, now).total, 1);
    const saved = validateBoard(board);
    assert.deepEqual(saved.components[0].measures, ["failed_count"]);
    assert.throws(() => validateBoard({
      ...board,
      components: [{ ...board.components[0], measures: ["failure_rate"] }, board.components[1]],
    }), BoardError);
    assert.throws(() => validateBoard({
      ...board,
      components: [{ ...board.components[0], presentation: "number", measures: ["failed_count"], split: undefined, grain: undefined }, board.components[1]],
    }), BoardError);
    assert.throws(() => validateBoard({
      ...board,
      components: [{ ...board.components[0], split: "status" }, board.components[1]],
    }), BoardError);
    assert.doesNotThrow(() => validateBoard({
      ...board,
      components: [
        { id: "line", title: "响应", dataset: "conversations", measure: "first_response_median", measures: ["first_response_p90"], presentation: "line", grain: "day" },
        board.components[1],
      ],
    }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function message(id, threadId, occurredAt, direction, seq) {
  return {
    seq,
    kind: "message",
    op: "upsert",
    record_id: id,
    at: occurredAt,
    record: {
      thread_id: threadId,
      source: "feishu",
      occurred_at: occurredAt,
      direction,
      record_class: "utterance",
    },
  };
}

function run(id, status, createdAt, seq, recipeId = "recipe-1") {
  return {
    seq,
    kind: "work_run",
    op: "upsert",
    record_id: id,
    at: createdAt,
    record: {
      work_item_id: "item-1",
      recipe_id: recipeId,
      executor_type: "agent",
      trigger_kind: "push",
      status,
      created_at: createdAt,
      updated_at: createdAt,
    },
  };
}
