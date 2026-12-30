import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createEngine, matches } from "../src/compute.mjs";
import { CellError, parseFormula, rewriteRefs, runFormula } from "../src/formula.mjs";
import { builtinBoards, openBoards } from "../src/boards.mjs";
import { hasCostField, priceTables, readPrices } from "../src/prices.mjs";
import { presetTables } from "../src/preset-tables.mjs";
import { pageHtml } from "../src/page.mjs";
import { BoardError, queryBoard, queryDetail, queryList, validateBoard } from "../src/query.mjs";
import { openStore } from "../src/store.mjs";
import { handleTables } from "../src/tables-api.mjs";
import { openDataTables, openTables } from "../src/tables.mjs";

const now = new Date("2026-12-03T12:00:00.000Z");

const evaluate = (source, cells = {}, timezone = "UTC") => runFormula(parseFormula(source), { read: (name) => cells[name] ?? null, timezone, now });
const problem = (source, cells) => {
  try {
    const value = evaluate(source, cells);
    return value instanceof CellError ? value.message : `没有报错：${value}`;
  } catch (error) {
    return error.message;
  }
};

test("formulas follow the usual order of operations and read cells", () => {
  assert.equal(evaluate("1 + 2 * 3 - 4 / 2"), 5);
  assert.equal(evaluate("(1 + 2) * -3"), -9);
  assert.equal(evaluate("[a] * [b] / 1000000", { a: 2_000_000, b: 1.5 }), 3);
  assert.equal(evaluate('IF([状态] = "失败", 1, 0)', { 状态: "失败" }), 1);
  assert.equal(evaluate("IF（[a] > 1，“大”，“小”）", { a: 2 }), "大");
  assert.equal(evaluate('IFS([a] > 10, "高", [a] > 5, "中", TRUE, "低")', { a: 7 }), "中");
  assert.equal(evaluate('SWITCH([a], "x", 1, "y", 2, 9)', { a: "z" }), 9);
  assert.equal(evaluate('[a] & "-" & 3', { a: "n" }), "n-3");
  assert.equal(evaluate("1 < 2 && 2 < 1 || 3 != 4"), true);
  assert.equal(evaluate("ROUND(1.005, 2)"), 1.01);
  assert.equal(evaluate("ROUND(-2.5, 0)"), -3);
  assert.equal(evaluate("ROUNDUP(20000000, 0)"), 20_000_000);
  assert.equal(evaluate("ROUNDUP(200000, 2)"), 200_000);
  assert.equal(evaluate("ROUNDUP((0.1 + 0.2) * 10, 0)"), 3);
  assert.equal(evaluate("ROUNDUP(123456789.001, 2)"), 123_456_789.01);
  assert.equal(evaluate("ROUNDDOWN(1.999, 2)"), 1.99);
  assert.equal(evaluate("MEDIAN(3, 1, 2, 10)"), 2.5);
  assert.equal(evaluate("SUM([list], 1)", { list: [1, 2, 3] }), 7);
});

test("missing numbers stay missing and bad cells become errors", () => {
  assert.equal(evaluate("[a] * 2"), null);
  assert.equal(evaluate("IFBLANK([a], 0) * 2"), 0);
  assert.equal(evaluate("SUM([a], 2)"), 2);
  assert.equal(evaluate("[a] > 0"), false);
  assert.match(problem("1 / 0"), /除数是 0/);
  assert.equal(evaluate("IFERROR(1 / 0, 7)"), 7);
  assert.match(problem("[a] + 1", { a: "abc" }), /「abc」不是数字/);
  assert.match(problem("[a] + 1", { a: [1, 2] }), /多个值/);
});

test("dates count calendar days in the board time zone", async () => {
  const late = new Date("2026-12-02T17:00:00.000Z");
  assert.equal(evaluate("DAY([a])", { a: late }), 2);
  assert.equal(evaluate("DAY([a])", { a: late }, "Asia/Shanghai"), 3);
  assert.equal(evaluate('DAYS("2026-03-09", "2026-03-07")', {}, "America/New_York"), 2);
  assert.equal(evaluate("WEEKDAY(TODAY())"), 4);
  assert.equal(evaluate("[a] - [b]", { a: late, b: new Date("2026-12-01T05:00:00.000Z") }), 1.5);
  // Days the clocks change are still one day: 2026-11-01 has 25 hours in New York, 2026-03-08 has 23.
  const york = (source) => evaluate(source, {}, "America/New_York");
  assert.deepEqual(["DAY(DATE(2026,11,1)+1)", "DAY(DATE(2026,11,2)-1)", "DAY(DATE(2026,3,8)+1)", "DAYS(DATE(2026,11,1)+1, DATE(2026,11,1))"].map(york), [2, 1, 9, 1]);
  assert.equal(york("DAY(DATE(2026,3,8)+0.5)"), 8);
  // The time of day stays, also for a moment on the 25-hour day.
  const evening = { a: new Date("2026-11-02T01:30:00.000Z") };
  assert.deepEqual(["DAY([a]+1)", "HOUR([a]+1)", "DAY([a]-1)", "HOUR([a]-1)"].map((source) => evaluate(source, evening, "America/New_York")), [2, 20, 31, 20]);
  // A clock time the clocks skip over moves forward by the jump, even when the jump is at midnight.
  const clock = (iso, source, timezone) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: timezone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(evaluate(source, { a: new Date(iso) }, timezone)).map((part) => [part.type, part.value]));
    return `${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
  };
  assert.equal(clock("2026-03-07T07:30:00Z", "[a]+1", "America/New_York"), "03-08 03:30");
  assert.equal(clock("2026-03-09T06:30:00Z", "[a]-1", "America/New_York"), "03-08 03:30");
  assert.equal(clock("2026-09-05T04:30:00Z", "[a]+1", "America/Santiago"), "09-06 01:30");
  assert.equal(clock("2026-09-07T03:30:00Z", "[a]-1", "America/Santiago"), "09-06 01:30");
  assert.equal(clock("2026-03-07T07:30:00Z", "[a]+1", "Asia/Shanghai"), "03-08 15:30");
  // Every day of 2026 moves forward by exactly one calendar day, in zones that change their clocks.
  for (const timezone of ["America/New_York", "America/Santiago", "Australia/Lord_Howe"]) {
    for (let at = Date.UTC(2026, 0, 1, 3, 30); at < Date.UTC(2027, 0, 1); at += 6 * 3600_000) {
      const moved = evaluate("[a]+1", { a: new Date(at) }, timezone);
      assert.equal(evaluate("DAYS([b], [a])", { a: new Date(at), b: moved }, timezone), 1, `${timezone} ${new Date(at).toISOString()}`);
    }
  }
  const { stacksTokens, formatMeasure, formatClock } = await import("../src/display.mjs");
  assert.equal(stacksTokens([{ series: [{ key: "uncached_input_tokens" }, { key: "output_tokens" }] }], ["uncached_input_tokens", "cache_read_tokens", "cache_write_tokens", "output_tokens"]), true);
  assert.equal(stacksTokens([{ series: [{ key: "run_count" }, { key: "failed_count" }] }], ["uncached_input_tokens", "output_tokens"]), false);
  assert.equal(formatMeasure(0.5, "value", "ratio"), "50%");
  assert.equal(formatMeasure(45_000, "value", "duration"), "45 秒");
  assert.equal(formatMeasure(45_000, "value", "duration", "en-US"), "45 s");
  assert.equal(formatMeasure(null, "empty", "count"), "—");
  assert.equal(formatClock("2026-12-03T01:00:00.000Z", "Asia/Shanghai", new Date("2026-12-03T02:00:00.000Z")), "09:00");
  assert.match(formatClock("2026-12-02T16:30:00.000Z", "Asia/Shanghai", new Date("2026-12-04T02:00:00.000Z")), /12\/3/);
});

test("the catalog names every measure the page draws", async () => {
  const { catalog } = await import("../src/catalog.mjs");
  const found = catalog();
  assert.equal(found.measures.find((item) => item.measure === "failed_count").tone, "bad");
  const { catalog: catalogOf } = await import("../src/catalog.mjs");
  assert.equal(catalogOf("en").measures.find((item) => item.measure === "run_count").name, "Runs");
  assert.equal(catalogOf("en").datasets.find((item) => item.id === "work_runs").dimensions.find((item) => item.id === "recipe_id").name, "Recipe");
  assert.equal(catalogOf("en").datasets.find((item) => item.id === "work_runs").name, "Automation runs");
  assert.equal(found.measures.find((item) => item.measure === "failure_rate").unit, "ratio");
  assert.equal(found.measures.find((item) => item.measure === "first_response_p90").unit, "duration");
  assert.deepEqual(found.measures.filter((item) => item.stack === "tokens").map((item) => item.measure), ["uncached_input_tokens", "cache_read_tokens", "cache_write_tokens", "output_tokens"]);
  assert.equal(found.datasets.find((item) => item.id === "work_runs").dimensions.find((item) => item.id === "status").name, "状态");
});

test("a fifth token field can be summed without changing the catalog", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    const id = add(tables, engine, "work_runs", { name: "推理 token", type: "formula", expression: "IFBLANK([输出 token], 0)" });
    const board = {
      id: "b", title: "表", builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [{ id: "c", title: "推理", table: "work_runs", presentation: "number", series: [{ field_id: id, rollup: "SUM" }] }],
      layout: [{ component_id: "c", x: 0, y: 0, w: 6, h: 4 }],
    };
    assert.equal(queryBoard(store.database, board, now, tables.data).components[0].result.value, 60);
  });
});

test("chart axes shorten only real dates", async () => {
  const { axisLabel } = await import("../src/display.mjs");
  assert.equal(axisLabel("2026-12-30"), "12/30");
  assert.equal(axisLabel("2026-12"), "12月");
  assert.equal(axisLabel("2026-12", "en-US"), "12");
  for (const label of ["auto-reply", "auto-reply-bot", "grok-4", "gpt-4", "recipe-1"]) assert.equal(axisLabel(label), label);
});

test("mistakes are explained, and cross-table syntax points to lookups", () => {
  assert.match(problem("1 +"), /没有写完/);
  assert.match(problem("(1 + 2"), /少了「\)」/);
  assert.match(problem("[a"), /没有对应的/);
  assert.match(problem("NOPE(1)"), /没有「NOPE」/);
  assert.match(problem("ROUND()"), /参数个数不对/);
  assert.match(problem("状态 = 1"), /不认识的符号/);
  assert.match(problem("1 2"), /少了运算符/);
  for (const source of ["[表].[字段]", "[表].FILTER(1)", "SUMIF([a], 1)"]) assert.match(problem(source), /查找引用/);
  assert.equal(rewriteRefs('[a] & "[a]"', (name) => `$${name}1`), '[$a1] & "[a]"');
});

test("saved Chinese status names become codes, and both still match", () => {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  try {
    const path = join(root, "tables.json");
    writeFileSync(path, JSON.stringify({
      rev: 1,
      tables: [],
      system: {
        conversations: [{
          id: "done", name: "成功数", type: "lookup", from: "work_runs", select: "id", aggregate: "counta",
          where: [
            { field_id: "thread_id", operator: "==", value: { type: "field_ref", field_id: "id" } },
            { field_id: "status", operator: "==", value: { type: "constant", value: "成功" } },
          ],
        }],
      },
    }));
    const tables = openTables(path);
    assert.equal(tables.data.system.conversations.find((field) => field.id === "done").where[1].value.value, "completed");
    const store = openStore(join(root, "insights.sqlite"));
    seed(store);
    const engine = createEngine(store.database, tables.data, { now });
    const row = engine.rows("conversations").find((item) => item.id === "crm:1");
    assert.equal(engine.value("conversations", row, "done"), 1);
    const run = engine.rows("work_runs").find((item) => item.id === "r1");
    assert.equal(engine.text(engine.value("work_runs", run, "status")), "成功");
    assert.equal(matches(engine.value("work_runs", run, "status"), "==", "completed", "UTC"), true);
    assert.equal(matches(engine.value("work_runs", run, "status"), "==", "成功", "UTC"), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a lookup joins runs to conversations and formulas build on it", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    const status = add(tables, engine, "work_runs", {
      name: "交付状态", type: "lookup", from: "conversations", select: "attr:crm:status",
      where: [{ field_id: "id", operator: "==", value: { type: "field_ref", field_id: "thread_id" } }], aggregate: "raw_value",
    });
    const formula = add(tables, engine, "work_runs", { name: "发布标记", type: "formula", expression: 'IF([交付状态] = "已发布", 1, 0)' });
    const total = add(tables, engine, "conversations", {
      name: "输出合计", type: "lookup", from: "work_runs", select: "output_tokens",
      where: [
        { field_id: "thread_id", operator: "==", value: { type: "field_ref", field_id: "id" } },
        { field_id: "status", operator: "==", value: { type: "constant", value: "成功" } },
      ],
      aggregate: "sum",
    });
    const read = (tableId, fieldId) => Object.fromEntries(engine().rows(tableId).map((row) => [row.id, engine().text(engine().value(tableId, row, fieldId))]));
    assert.deepEqual(read("work_runs", status), { r1: "已发布", r2: "已发布", r3: "跟进中", r4: "" });
    assert.deepEqual(read("work_runs", formula), { r1: "1", r2: "1", r3: "0", r4: "0" });
    // r2 failed, so only r1 counts for the first conversation. A conversation without matches stays blank instead of 0.
    assert.deepEqual(read("conversations", total), { "crm:1": "10", "crm:2": "30", "crm:3": "" });
  });
});

test("renaming a field keeps formulas working, and deleting one leaves its users in place", () => {
  withTables(({ tables, engine }) => {
    const { id } = tables.createTable("人力");
    const [, amount] = engine().table(id).fields;
    const double = add(tables, engine, id, { name: "翻倍", type: "formula", expression: "[数值] * 2" });
    tables.addRow(id, { [amount.id]: 21 });
    tables.saveField(id, { ...amount, name: "工时" }, engine().schema);
    const shown = handleTables({ method: "GET", url: new URL("http://x/api/tables"), tables, engine, boards: [] }).tables.find((table) => table.id === id);
    assert.equal(shown.fields.find((field) => field.id === double).expression, "[工时] * 2");
    assert.equal(engine().value(id, engine().rows(id)[0], double), 42);
    const undo = tables.removeField(id, amount.id, engine().schema);
    const broken = engine().value(id, engine().rows(id)[0], double);
    assert.ok(broken instanceof CellError);
    assert.match(broken.message, /「工时」已删除/);
    const after = handleTables({ method: "GET", url: new URL("http://x/api/tables"), tables, engine, boards: [] }).tables.find((table) => table.id === id);
    assert.equal(after.fields.find((field) => field.id === double).expression, "[工时（已删除）] * 2");
    tables.undo(undo);
    assert.equal(engine().value(id, engine().rows(id)[0], double), 42);
    assert.throws(() => tables.undo(undo), /不能撤销/);
    assert.throws(() => tables.removeField(id, engine().table(id).fields[0].id, engine().schema), /第一个字段/);
    assert.throws(() => add(tables, engine, id, { name: "工时", type: "number" }), /已经有一个/);
    assert.throws(() => add(tables, engine, "work_runs", { name: "备注", type: "text" }), /系统表只能添加/);
    assert.throws(() => tables.saveField("work_runs", { id: "status", name: "x", type: "formula", expression: "1" }, engine().schema), /不能修改/);
    assert.throws(() => tables.removeField("work_runs", "status", engine().schema), /不能删除/);
    assert.throws(() => tables.addRow(id, { [amount.id]: "21" }), /要填数字/);
    assert.throws(() => tables.addRow("work_runs"), /不能修改/);
  });
});

test("fields cannot depend on themselves, directly or through another table", () => {
  withTables(({ tables, engine }) => {
    const { id } = tables.createTable("环");
    const one = add(tables, engine, id, { name: "甲", type: "formula", expression: "[数值] + 1" });
    add(tables, engine, id, { name: "乙", type: "formula", expression: "[甲] + 1" });
    assert.throws(() => tables.saveField(id, { id: one, name: "甲", type: "formula", expression: "[乙] + 1" }, engine().schema), /绕了一圈/);
    const name = engine().table(id).fields[0].id;
    const where = [{ field_id: name, operator: "non_empty" }];
    const back = add(tables, engine, "recipes", { name: "引用甲", type: "lookup", from: id, select: one, where, aggregate: "sum" });
    assert.throws(() => tables.saveField(id, { id: one, name: "甲", type: "lookup", from: "recipes", select: back, where: [{ field_id: "id", operator: "non_empty" }], aggregate: "sum" }, engine().schema), /绕了一圈/);
    tables.removeTable(id);
    assert.match(engine().value("recipes", { raw: {}, memo: new Map() }, back).message, /数据表「环」已删除/);
  });
});

test("old prices become an ordinary table once", () => {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  try {
    const old = join(root, "prices.json");
    const path = join(root, "tables.json");
    writeFileSync(old, JSON.stringify({ currency: "USD", default: { uncached_input_tokens: 1, cache_read_tokens: 0, output_tokens: 1 }, recipes: { "recipe-1": { uncached_input_tokens: 2, cache_read_tokens: 0, output_tokens: 8 } } }));
    const first = openTables(path, { initial: () => priceTables(readPrices(old)) });
    const [table] = first.data.tables;
    assert.equal(table.name, "链路单价");
    assert.deepEqual(table.rows.map((row) => row.cells.price_output_tokens), [1, 8]);
    assert.equal(first.data.system.work_runs.find((field) => field.id === "token_cost").format.formatter, "dollar_rounded");
    first.saveRow(table.id, "default", { price_output_tokens: 5 });
    const again = openTables(path, { initial: () => assert.fail("the old file is only read once") });
    assert.equal(again.data.tables[0].rows[0].cells.price_output_tokens, 5);
    assert.equal(priceTables(readPrices(join(root, "missing.json"))), null);
    const fresh = openTables(join(root, "fresh.json"));
    assert.deepEqual(fresh.data.system.conversations.map((field) => field.name), ["运行次数", "成功数", "失败数", "未缓存输入", "缓存读", "缓存写", "输出 token", "最近工单", "编排状态", "最近运行编号", "最近运行", "最近运行时间", "执行结果"]);
    // Added once: a field that was deleted stays deleted.
    withStore(root, (store) => fresh.removeField("conversations", "run_count", createEngine(store.database, fresh.data, { now }).schema));
    assert.equal(openTables(join(root, "fresh.json")).data.system.conversations.length, 12);
    writeFileSync(path, "{broken");
    openTables(path, { initial: () => priceTables(readPrices(old)) });
    assert.equal(readdirSync(root).filter((name) => name.includes("damaged")).length, 1);
    assert.doesNotThrow(() => JSON.parse(readFileSync(path, "utf8")));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a new install starts with an empty price table and amount fields", () => {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  try {
    const path = join(root, "tables.json");
    const tables = openTables(path, { initial: () => presetTables() });
    tables.ensurePreset();
    assert.equal(tables.data.tables[0].name, "链路单价");
    assert.deepEqual(tables.data.tables[0].rows, [{ id: "default", cells: { currency: "人民币" } }]);
    assert.deepEqual(tables.data.system.work_runs.filter((field) => !field.helper).map((field) => field.name), ["未缓存输入金额", "缓存读金额", "缓存写金额", "输出金额", "总金额"]);
    assert.deepEqual(tables.data.system.conversations.filter((field) => String(field.id).startsWith("conversation_amount_") && !field.helper).map((field) => field.name), ["未缓存输入金额", "缓存读金额", "缓存写金额", "输出金额", "总金额"]);
    tables.removeTable("t_recipe_prices");
    const again = openTables(path, { initial: () => presetTables() });
    again.ensurePreset();
    assert.equal(again.data.tables.length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an older tables file picks up the starter price table once", () => {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  try {
    const path = join(root, "tables.json");
    openTables(path);
    const tables = openTables(path);
    tables.ensurePreset();
    assert.equal(tables.data.tables[0].id, "t_recipe_prices");
    tables.saveRow("t_recipe_prices", "default", { price_output_tokens: 8 });
    const again = openTables(path);
    again.ensurePreset();
    assert.equal(again.data.tables[0].rows[0].cells.price_output_tokens, 8);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("leftover old prices still add the starter table after the migrated one was removed", () => {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  try {
    const old = join(root, "prices.json");
    writeFileSync(old, JSON.stringify({ currency: "CNY", default: { output_tokens: 4 }, recipes: {} }));
    // 0.2.0 wrote the migrated table and left prices.json in place, without a preset revision.
    const migrated = openTables(join(root, "tables.json"), { initial: () => priceTables(readPrices(old)) });
    migrated.removeTable("t_recipe_prices");
    withStore(root, (store) => migrated.removeField("work_runs", "token_cost", createEngine(store.database, migrated.data, { now }).schema));
    const again = openDataTables(root);
    assert.equal(again.data.tables[0].id, "t_recipe_prices");
    assert.equal(again.data.tables[0].rows[0].id, "default");
    assert.equal(again.data.system.work_runs.some((field) => field.id === "amount_total"), true);
    assert.equal(again.data.preset_rev, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("filled default prices turn token counts into amounts", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    tables.ensurePreset();
    tables.saveRow("t_recipe_prices", "default", {
      price_uncached_input_tokens: 1,
      price_cache_read_tokens: 2,
      price_cache_write_tokens: 3,
      price_output_tokens: 4,
    });
    store.apply({ seq: "90", kind: "conversation", op: "upsert", record_id: "crm:priced", at: "2026-12-01T03:00:00.000Z", record: { display_name: "计价", source: "crm", last_activity_at: "2026-12-01T03:00:00.000Z" } });
    store.apply({ seq: "91", kind: "work_item", op: "upsert", record_id: "i-priced", at: "2026-12-01T03:00:00.000Z", record: { thread_id: "crm:priced", recipe_id: "recipe-1", status: "done", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z" } });
    store.apply({ seq: "92", kind: "work_run", op: "upsert", record_id: "priced", at: "2026-12-01T03:00:00.000Z", record: { work_item_id: "i-priced", recipe_id: "recipe-1", status: "completed", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z", uncached_input_tokens: 1_000_000, cache_read_tokens: 1_000_000, cache_write_tokens: 1_000_000, output_tokens: 1_000_000 } });
    const row = engine().rows("work_runs").find((item) => item.id === "priced");
    assert.equal(engine().value("work_runs", row, "amount_total"), 10);
    const conversation = engine().rows("conversations").find((item) => item.id === "crm:priced");
    assert.equal(engine().value("conversations", conversation, "conversation_amount_total"), 10);
  });
});

test("a missing token amount counts as zero in the total", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    tables.ensurePreset();
    tables.saveRow("t_recipe_prices", "default", { price_output_tokens: 4 });
    store.apply({ seq: "90", kind: "conversation", op: "upsert", record_id: "crm:partial", at: "2026-12-01T03:00:00.000Z", record: { display_name: "部分", source: "crm", last_activity_at: "2026-12-01T03:00:00.000Z" } });
    store.apply({ seq: "91", kind: "work_item", op: "upsert", record_id: "i-partial", at: "2026-12-01T03:00:00.000Z", record: { thread_id: "crm:partial", recipe_id: "recipe-1", status: "done", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z" } });
    store.apply({ seq: "92", kind: "work_run", op: "upsert", record_id: "partial", at: "2026-12-01T03:00:00.000Z", record: { work_item_id: "i-partial", recipe_id: "recipe-1", status: "completed", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z", output_tokens: 1_000_000 } });
    const row = engine().rows("work_runs").find((item) => item.id === "partial");
    assert.equal(engine().value("work_runs", row, "amount_output_tokens"), 4);
    assert.equal(engine().value("work_runs", row, "amount_total"), 4);
    const conversation = engine().rows("conversations").find((item) => item.id === "crm:partial");
    assert.equal(engine().value("conversations", conversation, "conversation_amount_total"), 4);
  });
});

test("a recipe row with some prices still uses the default for the rest", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    tables.ensurePreset();
    tables.saveRow("t_recipe_prices", "default", {
      price_uncached_input_tokens: 1,
      price_cache_read_tokens: 2,
      price_cache_write_tokens: 3,
      price_output_tokens: 4,
    });
    tables.addRow("t_recipe_prices", { recipe: "recipe-1", price_output_tokens: 8 });
    store.apply({ seq: "90", kind: "conversation", op: "upsert", record_id: "crm:mixed", at: "2026-12-01T03:00:00.000Z", record: { display_name: "混填", source: "crm", last_activity_at: "2026-12-01T03:00:00.000Z" } });
    store.apply({ seq: "91", kind: "work_item", op: "upsert", record_id: "i-mixed", at: "2026-12-01T03:00:00.000Z", record: { thread_id: "crm:mixed", recipe_id: "recipe-1", status: "done", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z" } });
    store.apply({ seq: "92", kind: "work_run", op: "upsert", record_id: "mixed", at: "2026-12-01T03:00:00.000Z", record: { work_item_id: "i-mixed", recipe_id: "recipe-1", status: "completed", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z", uncached_input_tokens: 1_000_000, cache_read_tokens: 1_000_000, cache_write_tokens: 1_000_000, output_tokens: 1_000_000 } });
    const row = engine().rows("work_runs").find((item) => item.id === "mixed");
    assert.equal(engine().value("work_runs", row, "amount_uncached_input_tokens"), 1);
    assert.equal(engine().value("work_runs", row, "amount_output_tokens"), 8);
    assert.equal(engine().value("work_runs", row, "amount_total"), 14);
  });
});

test("tokens without a price keep the known amount and mark the total as partial", () => {
  withTables(({ store, tables, engine }) => {
    tables.ensurePreset();
    tables.saveRow("t_recipe_prices", "default", { price_output_tokens: 4 });
    store.apply({ seq: "90", kind: "conversation", op: "upsert", record_id: "crm:gap", at: "2026-12-01T03:00:00.000Z", record: { display_name: "缺价", source: "crm", last_activity_at: "2026-12-01T03:00:00.000Z" } });
    store.apply({ seq: "91", kind: "work_item", op: "upsert", record_id: "i-gap", at: "2026-12-01T03:00:00.000Z", record: { thread_id: "crm:gap", recipe_id: "recipe-1", status: "done", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z" } });
    store.apply({ seq: "92", kind: "work_run", op: "upsert", record_id: "gap", at: "2026-12-01T03:00:00.000Z", record: { work_item_id: "i-gap", recipe_id: "recipe-1", status: "completed", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z", uncached_input_tokens: 1_000_000, output_tokens: 1_000_000 } });
    const row = engine().rows("work_runs").find((item) => item.id === "gap");
    assert.equal(engine().value("work_runs", row, "amount_output_tokens"), 4);
    assert.equal(engine().value("work_runs", row, "amount_uncached_input_tokens"), null);
    assert.equal(engine().value("work_runs", row, "amount_total"), 4);
    assert.equal(engine().value("work_runs", row, "amount_unpriced"), 1);
    const conversation = engine().rows("conversations").find((item) => item.id === "crm:gap");
    assert.equal(engine().value("conversations", conversation, "conversation_amount_total"), 4);
    assert.equal(engine().value("conversations", conversation, "conversation_amount_unpriced"), 1);
    const board = {
      id: "b", title: "金额", builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [{ id: "c", title: "总金额", table: "work_runs", presentation: "number", series: [{ field_id: "amount_total", rollup: "SUM" }] }],
      layout: [{ component_id: "c", x: 0, y: 0, w: 6, h: 4 }],
    };
    const result = queryBoard(store.database, board, now, tables.data).components[0].result;
    assert.equal(result.value, 4);
    assert.match(result.note, /有未定价的 token/);
  });
});

test("a later price does not change runs created before it takes effect", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    tables.ensurePreset();
    tables.saveRow("t_recipe_prices", "default", { price_output_tokens: 4 });
    tables.addRow("t_recipe_prices", { recipe: "recipe-1", price_output_tokens: 8, effective_from: "2026-12-02" });
    store.apply({ seq: "90", kind: "conversation", op: "upsert", record_id: "crm:dated", at: "2026-12-01T03:00:00.000Z", record: { display_name: "改价", source: "crm", last_activity_at: "2026-12-02T03:00:00.000Z" } });
    store.apply({ seq: "91", kind: "work_item", op: "upsert", record_id: "i-dated", at: "2026-12-01T03:00:00.000Z", record: { thread_id: "crm:dated", recipe_id: "recipe-1", status: "done", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z" } });
    store.apply({ seq: "92", kind: "work_run", op: "upsert", record_id: "before", at: "2026-12-01T03:00:00.000Z", record: { work_item_id: "i-dated", recipe_id: "recipe-1", status: "completed", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z", output_tokens: 1_000_000 } });
    store.apply({ seq: "93", kind: "work_run", op: "upsert", record_id: "after", at: "2026-12-02T03:00:00.000Z", record: { work_item_id: "i-dated", recipe_id: "recipe-1", status: "completed", created_at: "2026-12-02T03:00:00.000Z", updated_at: "2026-12-02T03:00:00.000Z", output_tokens: 1_000_000 } });
    const before = engine().rows("work_runs").find((item) => item.id === "before");
    const after = engine().rows("work_runs").find((item) => item.id === "after");
    assert.equal(engine().value("work_runs", before, "amount_output_tokens"), 4);
    assert.equal(engine().value("work_runs", after, "amount_output_tokens"), 8);
  });
});

test("the default price row chooses the currency of the preset amounts", () => {
  withTables(({ tables }) => {
    tables.ensurePreset();
    tables.saveRow("t_recipe_prices", "default", { currency: "美元" });
    assert.equal(tables.data.system.work_runs.find((field) => field.id === "amount_total").format.formatter, "dollar_rounded");
    assert.equal(tables.data.system.conversations.find((field) => field.id === "conversation_amount_total").format.formatter, "dollar_rounded");
    tables.saveRow("t_recipe_prices", "default", { currency: "人民币" });
    assert.equal(tables.data.system.work_runs.find((field) => field.id === "amount_total").format.formatter, "cyn_rounded");
  });
});

test("an existing amount field keeps the preset total working", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    const existing = add(tables, engine, "work_runs", { name: "输出金额", type: "formula", expression: "[输出 token] * 4 / 1000000" });
    tables.ensurePreset();
    assert.equal(tables.data.system.work_runs.some((field) => field.id === "amount_output_tokens"), false);
    const total = tables.data.system.work_runs.find((field) => field.id === "amount_total");
    assert.match(total.expression, new RegExp(`\\[\\$${existing}\\]`));
    const conversation = tables.data.system.conversations.find((field) => field.id === "conversation_amount_output_tokens");
    assert.equal(conversation.select, existing);
    store.apply({ seq: "90", kind: "conversation", op: "upsert", record_id: "crm:named", at: "2026-12-01T03:00:00.000Z", record: { display_name: "同名", source: "crm", last_activity_at: "2026-12-01T03:00:00.000Z" } });
    store.apply({ seq: "91", kind: "work_item", op: "upsert", record_id: "i-named", at: "2026-12-01T03:00:00.000Z", record: { thread_id: "crm:named", recipe_id: "recipe-1", status: "done", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z" } });
    store.apply({ seq: "92", kind: "work_run", op: "upsert", record_id: "named", at: "2026-12-01T03:00:00.000Z", record: { work_item_id: "i-named", recipe_id: "recipe-1", status: "completed", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z", output_tokens: 1_000_000 } });
    const row = engine().rows("work_runs").find((item) => item.id === "named");
    assert.equal(engine().value("work_runs", row, "amount_total"), 4);
    const listed = engine().rows("conversations").find((item) => item.id === "crm:named");
    assert.equal(engine().value("conversations", listed, "conversation_amount_output_tokens"), 4);
  });
});

test("table components count, sum, group, filter and drill down", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    const board = (component) => ({
      id: "b", title: "表", builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC", ...component.board },
      components: [{ id: "c", title: "组件", table: "work_runs", ...component, board: undefined }],
      layout: [{ component_id: "c", x: 0, y: 0, w: 6, h: 4 }],
    });
    const ask = (component) => queryBoard(store.database, board(component), now, tables.data).components[0].result;
    const count = { presentation: "number", count_all: true };
    assert.equal(ask(count).value, 4);
    assert.equal(ask({ ...count, filter: { conditions: [{ field_id: "status", operator: "is", value: "failed" }] } }).value, 1);
    assert.equal(ask({ ...count, filter: { conditions: [{ field_id: "status", operator: "is", value: "失败" }] } }).value, 1);
    assert.equal(ask({ ...count, filter: { conjunction: "or", conditions: [{ field_id: "status", operator: "is", value: "failed" }, { field_id: "output_tokens", operator: "isGreater", value: 20 }] } }).value, 2);
    assert.equal(ask({ ...count, board: { channel: "crm" } }).value, 3);
    const on = (operator) => ask({ ...count, filter: { conditions: [{ field_id: "created_at", operator, value: "2026-12-01" }] } }).value;
    assert.deepEqual([on("is"), on("isLessEqual"), on("isGreater")], [2, 2, 2]);
    assert.equal(ask({ presentation: "number", series: [{ field_id: "output_tokens", rollup: "AVERAGE" }] }).value, 20);

    const byStatus = { presentation: "table", series: [{ field_id: "output_tokens", rollup: "SUM" }, { field_id: "output_tokens", rollup: "MAX" }], group_by: [{ field_id: "status" }] };
    assert.deepEqual(ask(byStatus).rows.map((row) => [row.key, row.label, ...row.series.map((item) => item.value)]), [["completed", "成功", 40, 30], ["failed", "失败", 20, 20]]);
    assert.equal(queryDetail(store.database, board(byStatus), { component_id: "c", key: "completed", series_key: "c:0" }, now, tables.data).total, 2);

    const daily = { presentation: "bar", count_all: true, group_by: [{ field_id: "created_at", grain: "day" }, { field_id: "status" }] };
    const drawn = ask(daily);
    assert.equal(drawn.buckets.length, 7);
    assert.equal(drawn.stacked, true);
    assert.deepEqual(drawn.columns.map((column) => [column.key, column.label]), [["c:g0", "成功"], ["c:g1", "失败"], ["c:g2", "已取消"]]);
    assert.deepEqual(drawn.buckets.find((bucket) => bucket.key === "2026-12-01").series.map((item) => item.value), [1, 1, 0]);
    assert.equal(queryDetail(store.database, board(daily), { component_id: "c", key: "2026-12-01", series_key: "c:g1" }, now, tables.data).total, 1);

    assert.match(ask({ ...count, table: "gone" }).error, /不存在/);
    assert.match(ask({ presentation: "number", series: [{ field_id: "gone", rollup: "SUM" }] }).error, /不存在/);
    assert.match(ask({ presentation: "number", series: [{ field_id: "status", rollup: "SUM" }] }).note, /有 4 行算不出数字/);
    for (const wrong of [
      { presentation: "number" },
      { ...count, group_by: [{ field_id: "status" }] },
      { ...count, presentation: "pie" },
      { ...daily, count_all: undefined, series: byStatus.series },
      { ...count, filter: { conditions: [{ field_id: "status", operator: "is" }] } },
      { ...count, presentation: "list" },
    ]) assert.throws(() => validateBoard(board(wrong)), BoardError);
    const saved = validateBoard(board(daily)).components[0];
    assert.deepEqual(validateBoard({ ...board(daily), components: [saved] }).components[0], saved);
    assert.throws(() => validateBoard(board({ ...daily, group_by: [{ field_id: "status" }, { field_id: "status" }] })), BoardError);
  });
});

test("an unknown status stays its own group under the stored code", () => {
  withTables(({ store, tables }) => {
    seed(store);
    store.apply({ seq: "90", kind: "work_run", op: "upsert", record_id: "odd", at: "2026-12-01T03:00:00.000Z", record: { work_item_id: "i1", recipe_id: "recipe-1", status: "paused", created_at: "2026-12-01T03:00:00.000Z", updated_at: "2026-12-01T03:00:00.000Z", output_tokens: 5 } });
    const board = {
      id: "b", title: "表", builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [{ id: "c", title: "组件", table: "work_runs", presentation: "table", count_all: true, group_by: [{ field_id: "status" }] }],
      layout: [{ component_id: "c", x: 0, y: 0, w: 6, h: 4 }],
    };
    const rows = queryBoard(store.database, board, now, tables.data).components[0].result.rows;
    assert.deepEqual(rows.find((row) => row.key === "paused"), { key: "paused", label: "paused", value: 1, style: "value" });
  });
});

test("tables show every group, a page at a time, newest day first", () => {
  withTables(({ store, tables }) => {
    let seq = 0;
    for (let day = 1; day <= 30; day += 1) {
      for (let recipe = 0; recipe < 5; recipe += 1) {
        for (let n = 0; n < day; n += 1) {
          const at = `2026-11-${String(day).padStart(2, "0")}T01:00:00.000Z`;
          store.apply({ seq: String(++seq), kind: "work_run", op: "upsert", record_id: `r${seq}`, at, record: { recipe_id: `recipe-${recipe}`, status: "completed", created_at: at, updated_at: at, result_summary: `第 ${seq} 次` } });
        }
      }
    }
    const later = new Date("2026-12-01T00:00:00.000Z");
    const board = (group_by) => ({
      id: "b", title: "表", builtin: false,
      filter: { range: { kind: "absolute", from: "2026-11-01", to: "2026-12-01" }, timezone: "UTC" },
      components: [{ id: "c", title: "组件", table: "work_runs", presentation: "table", count_all: true, group_by }],
      layout: [{ component_id: "c", x: 0, y: 0, w: 6, h: 4 }],
    });
    const turn = (group_by, offset) => queryList(store.database, board(group_by), { component_id: "c", offset }, later, tables.data);
    const day = { field_id: "created_at", grain: "day" };
    const recipe = { field_id: "recipe_id" };
    for (const groups of [[day, recipe], [recipe, day], [{ ...day, sort: { type: "value", order: "asc" } }, recipe]]) {
      const pages = [0, 50, 100].map((offset) => turn(groups, offset));
      assert.deepEqual(pages.map((page) => [page.offset, page.rows.length, page.total, page.note]), [[0, 50, 150, undefined], [50, 50, 150, undefined], [100, 50, 150, undefined]]);
      const rows = pages.flatMap((page) => page.rows);
      assert.equal(new Set(rows.map((row) => row.key)).size, 150);
      assert.equal(rows.reduce((sum, row) => sum + row.value, 0), 2325);
      assert.deepEqual(pages.map((page) => page.most), [30, 30, 30]);
    }
    assert.equal(turn([day, recipe], 0).rows[0].label, "2026-11-30 / recipe-0");
    assert.equal(turn([day, recipe], 9999).rows.at(-1).label, "2026-11-01 / recipe-4");
    assert.equal(turn([recipe, day], 0).rows[0].label, "recipe-0 / 2026-11-30");
    assert.equal(turn([{ ...day, sort: { type: "group", order: "asc" } }, recipe], 0).rows[0].label, "2026-11-01 / recipe-0");
    // One level pages as well instead of folding the rest into "other", and a row on a later page can be opened.
    const single = turn([{ field_id: "result_summary" }], 2300);
    assert.deepEqual([single.total, single.rows.length], [2325, 25]);
    assert.equal(queryDetail(store.database, board([{ field_id: "result_summary" }]), { component_id: "c", key: single.rows.at(-1).key }, later, tables.data).total, 1);
    const views = { ...board([day, recipe]), list_views: { c: { offset: 50 } } };
    assert.equal(queryBoard(store.database, views, later, tables.data).components[0].result.offset, 50);
  });
});

test("deleting says first what stops working, and unsaved fields can be tried first", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    const call = (method, path, body) => handleTables({ method, url: new URL(`http://x${path}`), body, tables, engine, boards: [{ title: "板", components: [{ title: "组件", table: "work_runs", series: [{ field_id: tried, rollup: "SUM" }] }] }] });
    let tried = "";
    const draft = { name: "千 token", type: "formula", expression: "[输出 token] / 1000" };
    const preview = call("POST", "/api/tables/work_runs/preview", draft);
    assert.equal(preview.result, "number");
    assert.ok(preview.samples.some((sample) => sample.cell.number === 0.01));
    assert.throws(() => call("POST", "/api/tables/work_runs/preview", { ...draft, expression: "[没有] + 1" }), /没有「没有」这个字段/);
    assert.equal(engine().table("work_runs").byId.has("$preview"), false);
    tried = call("POST", "/api/tables/work_runs/fields", draft).id;
    assert.deepEqual(call("GET", `/api/tables/work_runs/usage/${tried}`), { fields: [], views: [], components: ["仪表盘「板」的「组件」"] });
    call("DELETE", `/api/tables/work_runs/fields/${tried}`, {});
    const lost = { id: "b", title: "板", filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" }, components: [{ id: "c", title: "组件", table: "work_runs", presentation: "number", series: [{ field_id: tried, rollup: "SUM" }] }, { id: "d", title: "次数", dataset: "work_runs", measure: "run_count", presentation: "number" }], layout: [{ component_id: "c", x: 0, y: 0, w: 6, h: 4 }, { component_id: "d", x: 6, y: 0, w: 6, h: 4 }] };
    const drawn = queryBoard(store.database, lost, now, tables.data).components;
    assert.match(drawn[0].result.error, /「千 token」已删除/);
    assert.equal(drawn[1].result.value, 4);
    const page = call("GET", "/api/tables/work_runs/rows?limit=2");
    assert.equal(page.total, 4);
    assert.equal(page.rows.length, 2);
    assert.equal(call("GET", "/api/tables/recipes/options?search=规则").options[0].text, "规则一");
  });
});

test("renaming an option keeps its cells, and removing one can be undone", () => {
  withTables(({ tables, engine }) => {
    const { id } = tables.createTable("状态");
    const call = (method, path, body) => handleTables({ method, url: new URL(`http://x${path}`), body, tables, engine, boards: [] });
    const field = { name: "选", type: "select", options: ["进行中", "完成"] };
    const select = call("POST", `/api/tables/${id}/fields`, field).id;
    for (const option of ["进行中", "完成", null]) tables.addRow(id, { [select]: option });
    const cells = () => tables.data.tables[0].rows.map((row) => row.cells[select]);
    const save = (options) => call("PUT", `/api/tables/${id}/fields/${select}`, { ...field, options });
    assert.equal(save(["处理中", "完成"]).undo, undefined);
    assert.deepEqual(cells(), ["处理中", "完成", undefined]);
    save(["完成", "处理中", "新的"]);
    assert.deepEqual(cells(), ["处理中", "完成", undefined]);
    const removed = save(["完成", "新的"]);
    assert.deepEqual([removed.lost, cells()], [1, [undefined, "完成", undefined]]);
    call("POST", "/api/tables/undo", { token: removed.undo });
    assert.deepEqual(cells(), ["处理中", "完成", undefined]);
  });
});

test("a chart keeps every row past eight groups, and a checkbox matches the word it shows", () => {
  withTables(({ store, tables }) => {
    const { id, fields: [name, amount] } = tables.createTable("成绩");
    const room = add(tables, () => createEngine(store.database, tables.data, { now }), id, { name: "班", type: "text" });
    for (let n = 1; n <= 10; n += 1) tables.addRow(id, { [name.id]: `第${n}`, [amount.id]: n, [room]: "甲" });
    const board = (group_by, rollup = "AVERAGE") => ({
      id: "b", title: "表", builtin: false, filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [{ id: "c", title: "组件", table: id, presentation: "bar", time_field: "", series: [{ field_id: amount.id, rollup }], group_by }],
      layout: [{ component_id: "c", x: 0, y: 0, w: 6, h: 4 }],
    });
    const ask = (group_by, rollup) => queryBoard(store.database, board(group_by, rollup), now, tables.data).components[0].result;
    const buckets = ask([{ field_id: name.id }]).buckets;
    assert.deepEqual(buckets.map((bucket) => bucket.label), ["第10", "第9", "第8", "第7", "第6", "第5", "第4", "其他"]);
    assert.equal(buckets.at(-1).value, 2);
    assert.equal(queryDetail(store.database, board([{ field_id: name.id }], "MAX"), { component_id: "c", key: "other" }, now, tables.data).total, 3);
    const split = ask([{ field_id: room }, { field_id: name.id }]);
    assert.equal(split.columns.at(-1).label, "其他");
    assert.equal(split.buckets[0].series.at(-1).value, 2);
    assert.equal(queryDetail(store.database, board([{ field_id: room }, { field_id: name.id }]), { component_id: "c", key: "甲", series_key: split.columns.at(-1).key }, now, tables.data).total, 3);
  });
  assert.deepEqual(["是", "否", "true", "false", "也许"].map((word) => evaluate(`[a] = "${word}"`, { a: true })), [true, false, true, false, false]);
  assert.equal(evaluate('[a] = "否"', { a: false }), true);
  assert.equal(evaluate("[a] = [b]", { a: true, b: false }), false);
  assert.deepEqual(["是", "true", "否", "false"].map((word) => evaluate(`CONTAIN([a], "${word}")`, { a: true })), [true, true, false, false]);
  assert.equal(evaluate('CONTAIN("true", "true")'), true);
  assert.equal(evaluate('CONTAIN("是", "true")'), false);
  assert.equal(matches(true, "contains", "true", "UTC"), true);
  assert.equal(matches(true, "not_contains", "false", "UTC"), true);
  assert.equal(matches("是", "contains", "true", "UTC"), false);
});

test("a table grouped by dates lists only the days that have rows", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    const ask = (component, definitions = tables.data) => {
      const board = { id: "b", title: "表", builtin: false, filter: { range: { kind: "relative", preset: "last_30_days" }, timezone: "UTC" }, components: [{ id: "c", title: "组件", table: "work_runs", count_all: true, ...component }], layout: [{ component_id: "c", x: 0, y: 0, w: 6, h: 4 }] };
      return queryBoard(store.database, board, new Date("2026-12-28T12:00:00.000Z"), definitions).components[0].result;
    };
    const day = { field_id: "created_at", grain: "day" };
    const recipe = { field_id: "recipe_id" };
    // Runs on 12-01 and 12-02 only: one row per day and recipe, whichever comes first.
    assert.equal(ask({ presentation: "table", group_by: [recipe, day] }).total, 2);
    assert.equal(ask({ presentation: "table", group_by: [day, recipe] }).total, 2);
    assert.equal(ask({ presentation: "table", group_by: [day] }).total, 2);
    // A chart keeps its axis continuous.
    assert.equal(ask({ presentation: "bar", group_by: [day] }).buckets.length, 30);
    // A table of a custom table is not held to the 400 groups that keep a chart readable.
    const { id } = tables.createTable("远期");
    const date = add(tables, engine, id, { name: "日期", type: "date" });
    for (const value of ["2024-01-01", "2026-12-01"]) tables.addRow(id, { [date]: value });
    assert.equal(ask({ table: id, presentation: "table", time_field: "", group_by: [{ field_id: date, grain: "day" }] }).total, 2);
    assert.match(ask({ table: id, presentation: "line", time_field: "", group_by: [{ field_id: date, grain: "day" }] }).error, /超过 400 个分组/);
  });
});

test("a component without a title is named after what it shows now", () => {
  withTables(({ tables, engine }) => {
    const { id, fields: [name, amount] } = tables.createTable("开销");
    const board = validateBoard({
      id: "b", title: "板", builtin: false, filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [{ id: "a", title: " ", table: id, presentation: "table", series: [{ field_id: amount.id, rollup: "SUM" }], group_by: [{ field_id: name.id }] }, { id: "b", title: "自己写的", table: id, presentation: "number", count_all: true }],
      layout: [{ component_id: "a", x: 0, y: 0, w: 6, h: 4 }, { component_id: "b", x: 6, y: 0, w: 3, h: 2 }],
    });
    assert.deepEqual(board.components.map((component) => component.title), ["", "自己写的"]);
    const used = () => handleTables({ method: "GET", url: new URL(`http://x/api/tables/${id}/usage`), tables, engine, boards: [board] }).components;
    assert.deepEqual(used(), ["仪表盘「板」的「按名称 · 数值」", "仪表盘「板」的「自己写的」"]);
    tables.saveField(id, { ...amount, name: "金额" }, engine().schema, engine());
    assert.equal(used()[0], "仪表盘「板」的「按名称 · 金额」");
  });
});

test("renaming an option carries over to conditions, filters and undo", () => {
  withTables(({ tables, engine }) => {
    const root = mkdtempSync(join(tmpdir(), "insights-rename-"));
    try {
      const boards = openBoards(join(root, "boards.json"), null, false);
      const call = (method, path, body) => handleTables({ method, url: new URL(`http://x${path}`), body, tables, engine, boards: boards.list(), renameOptions: boards.renameOptions });
      const { id, fields: [name] } = tables.createTable("任务");
      const other = tables.createTable("汇总");
      const field = { name: "状态", type: "select", options: ["进行中", "完成", "取消"] };
      const status = call("POST", `/api/tables/${id}/fields`, field).id;
      const twin = call("POST", `/api/tables/${id}/fields`, { ...field, name: "另一个状态" }).id;
      for (const option of ["进行中", "进行中", "完成"]) tables.addRow(id, { [name.id]: option === "完成" ? "乙" : "甲", [status]: option });
      tables.addRow(other.id, { [other.fields[0].id]: "甲" });
      const count = (from, fieldId, value) => ({ name: `数${from}${fieldId}`.slice(0, 40), type: "lookup", from, select: fieldId, where: [{ field_id: fieldId, operator: "==", value: { type: "constant", value } }], aggregate: "counta" });
      const running = add(tables, engine, other.id, count(id, status, "进行中"));
      const untouched = add(tables, engine, other.id, count(id, twin, "进行中"));
      // The same text handed on by a lookup, and a condition on that.
      const shown = add(tables, engine, other.id, { name: "状态们", type: "lookup", from: id, select: status, where: [{ field_id: name.id, operator: "==", value: { type: "field_ref", field_id: other.fields[0].id } }], aggregate: "unique" });
      const through = add(tables, engine, id, count(other.id, shown, "进行中"));
      add(tables, engine, id, { name: "是否进行", type: "formula", expression: '[状态] = "进行中"' });
      add(tables, engine, id, { name: "别的公式", type: "formula", expression: '[名称] = "进行中"' });
      const filter = (fieldId) => ({ conjunction: "and", conditions: [{ field_id: fieldId, operator: "is", value: "进行中" }] });
      boards.save({
        id: "b", title: "板", builtin: false, filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
        components: [[id, status], [id, twin], [other.id, shown]].map(([table, fieldId], at) => ({ id: `c${at}`, title: "数", table, presentation: "number", count_all: true, filter: filter(fieldId) })),
        layout: [0, 1, 2].map((at) => ({ component_id: `c${at}`, x: at * 4, y: 0, w: 4, h: 2 })),
      });
      const values = () => {
        const saved = JSON.parse(readFileSync(join(root, "boards.json"), "utf8")).boards.b;
        assert.deepEqual(saved, boards.get("b"));
        return saved.components.map((component) => component.filter.conditions[0].value);
      };
      const read = (table, fieldId) => { const now_ = engine(); return now_.value(table, now_.rows(table)[0], fieldId); };
      const save = (options) => call("PUT", `/api/tables/${id}/fields/${status}`, { ...field, options });
      const constant = (fieldId) => tables.data.tables.flatMap((table) => table.fields).find((item) => item.id === fieldId).where[0].value.value;

      const renamed = save(["处理中", "完成", "取消"]);
      assert.deepEqual([renamed.undo, renamed.check], [undefined, ["「任务」表的「是否进行」"]]);
      assert.deepEqual(values(), ["处理中", "进行中", "处理中"]);
      assert.deepEqual([read(other.id, running), constant(untouched), constant(through), read(id, through)], [2, "进行中", "处理中", 1]);

      // One option renamed and another removed at once: taking it back restores the filters as well.
      const both = save(["在办", "取消", "新的"]);
      assert.deepEqual([both.lost, values(), constant(running)], [1, ["在办", "进行中", "在办"], "在办"]);
      call("POST", "/api/tables/undo", { token: both.undo });
      assert.deepEqual([values(), constant(running), read(other.id, running)], [["处理中", "进行中", "处理中"], "处理中", 2]);
      assert.equal(save(["处理中", "完成", "取消", "再加"]).renamed, undefined);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

test("a day written as text matches like a date field, with or without the index", () => {
  withTables(({ store, tables }) => {
    seed(store);
    const engine = () => createEngine(store.database, tables.data, { now, timezone: "Asia/Shanghai" });
    const at = "2026-12-02T23:00:00.000Z";
    store.apply({ seq: "99", kind: "work_run", op: "upsert", record_id: "late", at, record: { recipe_id: "recipe-1", status: "completed", created_at: at, updated_at: at } });
    const { id, fields: [text] } = tables.createTable("每日");
    const day = add(tables, engine, id, { name: "日期", type: "date" });
    for (const value of ["2026-12-01", "2026-12-02", "2026-12-03", "随便写的", at]) tables.addRow(id, { [text.id]: value, ...(value.length === 10 ? { [day]: value } : {}) });
    const count = (tableId, name, from, fieldId, mine, conjunction) => add(tables, engine, tableId, { name, type: "lookup", from, select: from === "work_runs" ? "id" : fieldId, conjunction, where: [{ field_id: fieldId, operator: "==", value: { type: "field_ref", field_id: mine } }], aggregate: "counta" });
    const column = (tableId, fieldId) => { const read = engine(); return read.rows(tableId).map((row) => read.value(tableId, row, fieldId)); };
    const byDate = column(id, count(id, "按日期", "work_runs", "created_at", day, "and"));
    const byText = column(id, count(id, "按文本", "work_runs", "created_at", text.id, "and"));
    assert.ok(byDate[2] >= 1);
    assert.deepEqual(byText.slice(0, 3), byDate.slice(0, 3));
    assert.deepEqual(byText.slice(3), [0, 1]);
    assert.deepEqual(column(id, count(id, "按文本或", "work_runs", "created_at", text.id, "or")), byText);
    // The other way round: each run finds the rows for its day. The moment itself is written once as text.
    const back = column("work_runs", count("work_runs", "当天的行", id, text.id, "created_at", "and"));
    assert.deepEqual(column("work_runs", count("work_runs", "当天的行或", id, text.id, "created_at", "or")), back);
    assert.equal(back[engine().rows("work_runs").findIndex((row) => row.id === "late")], 2);
  });
});

test("a date matches every moment of that day, from either side of a lookup", () => {
  withTables(({ store, tables }) => {
    seed(store);
    const engine = () => createEngine(store.database, tables.data, { now, timezone: "Asia/Shanghai" });
    store.apply({ seq: "99", kind: "work_run", op: "upsert", record_id: "late", at: "2026-12-01T00:00:00.000Z", record: { recipe_id: "recipe-1", status: "completed", created_at: "2026-12-02T23:00:00.000Z", updated_at: "2026-12-02T23:00:00.000Z" } });
    const { id, fields: [, rate] } = tables.createTable("每日");
    const day = add(tables, engine, id, { name: "日期", type: "date" });
    for (const [date, value] of [["2026-12-01", 5], ["2026-12-03", 7]]) tables.addRow(id, { [day]: date, [rate.id]: value });
    const count = (operator) => add(tables, engine, id, { name: `次数${operator}`, type: "lookup", from: "work_runs", select: "id", where: [{ field_id: "created_at", operator, value: { type: "field_ref", field_id: day } }], aggregate: "counta" });
    const [same, until] = [count("=="), count("<=")];
    const own = add(tables, engine, "work_runs", { name: "当日", type: "lookup", from: id, select: rate.id, where: [{ field_id: day, operator: "==", value: { type: "field_ref", field_id: "created_at" } }], aggregate: "sum" });
    const read = engine();
    // 23:00 UTC on the 2nd is already the 3rd in Shanghai.
    assert.deepEqual(read.rows(id).map((row) => [read.value(id, row, same), read.value(id, row, until)]), [[2, 2], [1, 5]]);
    assert.deepEqual(Object.fromEntries(read.rows("work_runs").map((row) => [row.id, read.value("work_runs", row, own)])), { r1: 5, r2: 5, r3: null, r4: null, late: 7 });
  });
});

test("a blank reference matches no record, whatever the comparison", () => {
  withTables(({ store, tables }) => {
    const engine = () => createEngine(store.database, tables.data, { now });
    const source = tables.createTable("来源");
    const [name, amount] = source.fields;
    for (const [text, value] of [["甲", 1], ["乙", 2], [null, 3]]) tables.addRow(source.id, { [name.id]: text, [amount.id]: value });
    const { id, fields: [mine] } = tables.createTable("本表");
    for (const text of ["甲", null]) tables.addRow(id, { [mine.id]: text });
    const ref = (operator) => ({ field_id: name.id, operator, value: { type: "field_ref", field_id: mine.id } });
    const count = (label, where, conjunction) => add(tables, engine, id, { name: label, type: "lookup", from: source.id, select: amount.id, where, conjunction, aggregate: "counta" });
    const large = { field_id: amount.id, operator: ">", value: { type: "constant", value: 2 } };
    const fields = [
      count("等于", [ref("==")]),
      count("不等于", [ref("!=")]),
      count("不相交", [ref("disjoint")]),
      count("都满足", [ref("!="), large]),
      count("任意一个", [ref("!="), large], "or"),
      count("固定值", [{ field_id: name.id, operator: "!=", value: { type: "constant", value: "甲" } }]),
    ];
    const read = engine();
    assert.deepEqual(read.rows(id).map((row) => fields.map((field) => read.value(id, row, field))), [[1, 2, 2, 1, 2, 2], [0, 0, 0, 0, 1, 2]]);
  });
});

test("a line chart fills towards zero and keeps the colour of its legend", () => {
  const source = pageHtml();
  const part = (name) => source.slice(source.indexOf(`function ${name}(`), source.indexOf("\n}\n", source.indexOf(`function ${name}(`)) + 2);
  const draw = new Function("series", `const COLORS = ["blue", "green"]; const esc = String, fmt = (measure, value) => String(value), seriesName = (line) => line.key, seriesMeasure = () => "", xaxis = () => "";
    ${part("gridlines")}\n${part("lineHtml")}\nreturn lineHtml({}, series);`);
  const line = (key, values) => ({ key, points: values.map((value, index) => ({ key: String(index), label: String(index), value })) });
  const area = (html) => /<polygon[^>]* points="([^"]*)"/.exec(html)[1].split(" ").map((pair) => pair.split(",").map(Number));
  // Zero is the bottom without negatives, 56 in the middle of -10 to 10, and 12 (the top of the scale) when all are below.
  for (const [values, zero] of [[[5, 10], 100], [[10, -10], 56], [[-5, -10], 12]]) {
    const html = draw([line("a", values)]);
    assert.deepEqual([area(html)[0], area(html).at(-1)], [[25, zero], [75, zero]]);
    assert.ok(html.includes(zero === 100 ? '<i class="gridline base" style="bottom:0">' : `<i class="gridline base" style="top:${zero}%">`));
  }
  assert.match(draw([line("a", [-5, -10])]), /<polyline fill="none" stroke="var\(--bad\)"/);
  const two = draw([line("a", [5, 10]), line("b", [-5, -10])]);
  assert.deepEqual([...two.matchAll(/<polyline fill="none" stroke="([^"]*)"/g)].map((found) => found[1]), ["blue", "green"]);
  assert.equal(two.match(/class="pt bad"/g).length, 2);
  // Each point is in the middle of the area that opens it, and the dots of a single line let the click through.
  assert.deepEqual([...draw([line("a", [1, 2, 3, 4])]).matchAll(/<i class="pt" style="left:([\d.]+)%/g)].map((found) => Number(found[1])), [12.5, 37.5, 62.5, 87.5]);
  assert.match(source, /\n  i\.pt \{ pointer-events: none; \}/);
});

test("a checkbox and a text find each other the same way with and without the index", () => {
  withTables(({ store, tables }) => {
    const engine = () => createEngine(store.database, tables.data, { now });
    const words = tables.createTable("文字");
    const word = words.fields[0].id;
    for (const text of ["true", "是", "false", "否", "也许"]) tables.addRow(words.id, { [word]: text });
    const boxes = tables.createTable("勾选");
    const flag = add(tables, engine, boxes.id, { name: "勾", type: "checkbox" });
    for (const checked of [true, false]) tables.addRow(boxes.id, { [flag]: checked });
    const pair = (from, theirs, to, mine, label) => {
      const where = [{ field_id: theirs, operator: "==", value: { type: "field_ref", field_id: mine } }];
      const never = { field_id: theirs, operator: "==", value: { type: "constant", value: "没有" } };
      const count = (name, conditions, conjunction) => add(tables, engine, to, { name: label + name, type: "lookup", from, select: theirs, where: conditions, conjunction, aggregate: "counta" });
      return [count("索引", where), count("逐行", [...where, never], "or")];
    };
    const asked = [[boxes.id, pair(words.id, word, boxes.id, flag, "勾找字")], [words.id, pair(boxes.id, flag, words.id, word, "字找勾")], [words.id, pair(words.id, word, words.id, word, "字找字")]];
    const read = engine();
    const counts = asked.map(([id, fields]) => fields.map((field) => read.rows(id).map((row) => read.value(id, row, field))));
    // Two plain texts stay apart: only a checkbox stands for both spellings.
    assert.deepEqual(counts, [[[2, 2], [2, 2]], [[1, 1, 1, 1, 0], [1, 1, 1, 1, 0]], [[1, 1, 1, 1, 1], [1, 1, 1, 1, 1]]]);
  });
});

test("converting a computed time uses the time zone of the page", () => {
  withTables(({ store, tables }) => {
    seed(store);
    const { id } = tables.createTable("时间");
    const call = (method, path, body) => {
      const url = new URL(`http://x${path}`);
      return handleTables({ method, url, body, tables, engine: () => createEngine(store.database, tables.data, { now, timezone: url.searchParams.get("timezone") || "UTC" }), boards: [] });
    };
    const field = { name: "最近", type: "formula", expression: 'TODAY()' };
    const made = call("POST", `/api/tables/${id}/fields`, field).id;
    tables.addRow(id, {});
    call("PUT", `/api/tables/${id}/fields/${made}?timezone=Asia%2FShanghai`, { ...field, type: "date" });
    assert.equal(tables.data.tables[0].rows[0].cells[made], "2026-12-03");
    assert.equal(call("GET", `/api/tables/${id}/rows?timezone=America%2FNew_York`).rows[0].cells[made].text, "2026-12-03");
  });
});

test("boards that showed the old cost measure keep the amount as a field", () => {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  try {
    const store = openStore(join(root, "insights.sqlite"));
    seed(store);
    const path = join(root, "boards.json");
    const work = (id, measure, presentation, extra) => ({ id, title: id, dataset: "work_runs", measure, presentation, ...extra });
    const saved = JSON.stringify({ boards: { rules: { id: "rules", title: "规则", builtin: true, filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" }, components: [
      work("mixed", "run_count", "table", { split: "recipe_id", measures: ["output_tokens", "token_cost"] }),
      work("daily", "token_cost", "bar", { grain: "day" }),
      work("runs", "run_count", "bar", { grain: "day" }),
      work("lines", "token_cost", "line", { grain: "day", split: "recipe_id" }),
      work("total", "token_cost", "number"),
    ], layout: [["mixed", 0, 0, 12, 3], ["daily", 0, 3, 6, 5], ["runs", 6, 3, 6, 5], ["lines", 0, 8, 6, 4], ["total", 0, 12, 3, 2]].map(([component_id, x, y, w, h]) => ({ component_id, x, y, w, h })) } } });
    const definitions = priceTables({ currency: "CNY", default: { output_tokens: 1_000_000 }, recipes: {} });
    assert.equal(hasCostField(definitions), true);
    writeFileSync(path, saved);
    const kept = openBoards(path, store.database, true, true).get("rules");
    assert.deepEqual(kept.components.map((component) => component.id), ["mixed", "daily", "runs", "lines", "total", "mixed_cost"]);
    assert.deepEqual(kept.components[0].measures, ["output_tokens"]);
    const drawn = Object.fromEntries(queryBoard(store.database, validateBoard(kept), now, definitions).components.map((item) => [item.id, item.result]));
    assert.equal(drawn.total.value, 60);
    assert.deepEqual(drawn.mixed_cost.rows.map((row) => [row.label, row.value]), [["规则一", 60]]);
    assert.deepEqual(drawn.daily.buckets.map((bucket) => bucket.value).filter(Boolean), [30, 30]);
    assert.equal(drawn.lines.series[0].points.length, 7);
    assert.deepEqual(openBoards(path, store.database, true, true).get("rules"), kept);
    // With no room for another component, the table keeps every column, the amount among them.
    const full = JSON.parse(saved);
    for (let n = full.boards.rules.components.length; n < 12; n += 1) {
      full.boards.rules.components.push(work(`more${n}`, "run_count", "number"));
      full.boards.rules.layout.push({ component_id: `more${n}`, x: 0, y: 20 + 2 * n, w: 3, h: 2 });
    }
    full.boards.rules.components[0].measures.push("failure_rate");
    writeFileSync(path, JSON.stringify(full));
    const roomless = openBoards(path, store.database, true, true).get("rules");
    assert.equal(roomless.components.length, 12);
    const table = queryBoard(store.database, validateBoard(roomless), now, definitions).components[0].result;
    assert.deepEqual(table.columns.map((column) => column.label), ["运行次数", "输出 token", "估算金额", "失败率（平均）"]);
    // Four runs, one of them failed, as the old failure rate counted.
    assert.deepEqual(table.rows.map((row) => [row.label, ...row.series.map((item) => item.value)]), [["规则一", 4, 60, 60, 0.25]]);
    assert.deepEqual(openBoards(path, store.database, true, true).get("rules"), roomless);
    writeFileSync(path, saved);
    const bare = validateBoard(openBoards(path, store.database).get("rules"));
    assert.deepEqual(bare.components.map((component) => component.id), ["mixed", "runs"]);
    assert.deepEqual(bare.layout[1], { component_id: "runs", x: 0, y: 3, w: 12, h: 5 });
    assert.equal(hasCostField({ tables: [], system: {} }), false);
    assert.doesNotMatch(JSON.stringify(builtinBoards()), /token_cost/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("token amounts per recipe can be built from an empty start, as the README describes", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    const { id, fields: [first, second] } = tables.createTable("链路单价");
    tables.saveField(id, { ...first, name: "链路", type: "link", link_table: "recipes" }, engine().schema, engine());
    tables.saveField(id, { ...second, name: "输出单价" }, engine().schema, engine());
    tables.addRow(id, { [first.id]: "recipe-1", [second.id]: 2_000_000 });
    add(tables, engine, "work_runs", { name: "输出单价", type: "lookup", from: id, select: second.id, conjunction: "and", where: [{ field_id: first.id, operator: "==", value: { type: "field_ref", field_id: "recipe_id" } }], aggregate: "sum" });
    const amount = add(tables, engine, "work_runs", { name: "输出金额", type: "formula", expression: "[输出 token] * [输出单价] / 1000000" });
    const board = { id: "b", title: "板", filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" }, components: [{ id: "c", title: "金额", table: "work_runs", presentation: "table", series: [{ field_id: amount, rollup: "SUM" }], group_by: [{ field_id: "recipe_id" }] }], layout: [{ component_id: "c", x: 0, y: 0, w: 6, h: 4 }] };
    assert.deepEqual(queryBoard(store.database, board, now, tables.data).components[0].result.rows.map((row) => [row.label, row.value]), [["规则一", 120]]);
  });
});

test("a conversation list shows, sorts by and keeps fields of the conversations table", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    const run = (id, at, recipe, output) => store.apply({ seq: id.slice(1), kind: "work_run", op: "upsert", record_id: id, at, record: { work_item_id: "i1", recipe_id: recipe, status: "completed", created_at: at, updated_at: at, output_tokens: output } });
    run("x101", "2026-10-01T00:00:00.000Z", "recipe-1", 1000);
    run("x102", "2026-12-01T00:00:00.000Z", "recipe-2", 5);
    const mine = [{ field_id: "thread_id", operator: "==", value: { type: "field_ref", field_id: "id" } }];
    const lookup = { type: "lookup", from: "work_runs", select: "output_tokens", where: mine, aggregate: "sum" };
    const all = add(tables, engine, "conversations", { ...lookup, name: "全部输出" });
    const now7 = add(tables, engine, "conversations", { ...lookup, name: "范围内输出", follow_board: true });
    const twice = add(tables, engine, "conversations", { name: "两倍", type: "formula", expression: "[范围内输出] * 2" });
    const board = {
      id: "b", title: "板", builtin: false,
      filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [{ id: "list", dataset: "conversations", measure: "orchestration", presentation: "list", table_fields: [all, now7, twice, "first_response_minutes"], sort: `field:${now7}`, sort_dir: "asc", base_columns_rev: 3, column_widths: { [`field:${all}`]: 90, "field:gone": 90 } }],
      layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 6 }],
    };
    const ask = (change = {}, filter = {}, offset = 0) => queryList(store.database, { ...board, filter: { ...board.filter, ...filter }, components: [{ ...board.components[0], ...change }] }, { component_id: "list", offset }, now, tables.data);
    const read = (page, field) => page.rows.map((row) => [row.record_id, row.cells[field]?.number ?? null]);
    const page = ask();
    assert.deepEqual(page.table_fields.map((field) => [field.name, field.numeric]), [["全部输出", true], ["范围内输出", true], ["两倍", true], ["首次响应分钟数", true]]);
    // Conversations without a value stay last in both directions.
    assert.deepEqual(read(page, now7), [["crm:2", 30], ["crm:1", 35], ["crm:3", null]]);
    assert.deepEqual(read(ask({ sort_dir: "desc" }), now7), [["crm:1", 35], ["crm:2", 30], ["crm:3", null]]);
    assert.deepEqual(read(page, all), [["crm:2", 30], ["crm:1", 1035], ["crm:3", null]]);
    assert.deepEqual(read(page, twice), [["crm:2", 60], ["crm:1", 70], ["crm:3", null]]);
    // The field that comes with every conversations table counts the same runs, whichever filter the board has.
    for (const filter of [{}, { recipe_id: "recipe-1" }, { channel: "crm" }, { range: { kind: "absolute", from: "2026-09-30T00:00:00.000Z", to: "2026-10-02T00:00:00.000Z" } }]) {
      for (const row of ask({ table_fields: [now7, "output_tokens"] }, filter).rows) assert.deepEqual(row.cells[now7], row.cells.output_tokens);
    }
    const saved = validateBoard(board).components[0];
    assert.deepEqual(saved.column_widths, { [`field:${all}`]: 90 });
    assert.deepEqual(validateBoard({ ...board, components: [saved] }).components[0], saved);
    assert.equal(validateBoard({ ...board, components: [{ ...board.components[0], table_fields: [all] }] }).components[0].sort, "last_activity");
    assert.throws(() => ask({ table_fields: Array.from({ length: 21 }, (_, index) => `f${index}`) }), BoardError);

    // Deleting a field names the list, also when the list only reads it through another field.
    const call = (method, path) => handleTables({ method, url: new URL(`http://x${path}`), tables, engine, boards: [{ title: "板", components: [{ title: "列表", presentation: "list", table_fields: [twice] }] }] });
    assert.deepEqual(call("GET", `/api/tables/conversations/usage/${now7}`).components, ["仪表盘「板」的分页列表"]);
    assert.deepEqual(call("GET", `/api/tables/conversations/usage/${all}`).components, []);
    call("DELETE", `/api/tables/conversations/fields/${now7}`);
    const after = ask();
    assert.equal(after.table_fields[1].name, "范围内输出（已删除）");
    assert.match(after.rows[0].cells[twice].error, /「范围内输出」已删除/);
    assert.equal(after.total, 3);
  });
});

test("sorting a list by a field reaches rows beyond the first page", () => {
  withTables(({ store, tables, engine }) => {
    let seq = 0;
    const put = (kind, id, record) => store.apply({ seq: String(++seq), kind, op: "upsert", record_id: id, at: "2026-12-01T00:00:00.000Z", record });
    for (let index = 0; index < 25; index += 1) {
      const at = `2026-12-01T00:00:${String(index).padStart(2, "0")}.000Z`;
      put("conversation", `c${index}`, { display_name: `会话${index}`, source: "crm", last_activity_at: at });
      put("work_item", `i${index}`, { thread_id: `c${index}`, status: "done", created_at: at, updated_at: at });
      put("work_run", `r${index}`, { work_item_id: `i${index}`, status: "completed", created_at: at, updated_at: at, output_tokens: 100 - index });
    }
    const field = add(tables, engine, "conversations", { name: "输出", type: "lookup", from: "work_runs", select: "output_tokens", where: [{ field_id: "thread_id", operator: "==", value: { type: "field_ref", field_id: "id" } }], aggregate: "sum" });
    const board = {
      id: "b", title: "板", builtin: false, filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [{ id: "list", dataset: "conversations", measure: "orchestration", presentation: "list", table_fields: [field], sort: `field:${field}`, page_size: 10 }],
      layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 6 }],
    };
    const ids = [0, 10, 20].flatMap((offset) => queryList(store.database, board, { component_id: "list", offset }, now, tables.data).rows.map((row) => row.record_id));
    assert.deepEqual(ids, Array.from({ length: 25 }, (_, index) => `c${index}`));
  });
});

test("a field can change its type or linked table, keeping what converts", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    const { id, fields: [first, second] } = tables.createTable("参数");
    const call = (method, path, body) => handleTables({ method, url: new URL(`http://x${path}`), body, tables, engine, boards: [] });
    const cells = (fieldId) => tables.data.tables.find((table) => table.id === id).rows.map((row) => row.cells[fieldId]);
    const change = (field) => call("PUT", `/api/tables/${id}/fields/${field.id}`, field);
    const recipe = engine().options("recipes")[0];
    for (const text of ["1,200", "2026/1/5", recipe.text, "是"]) tables.addRow(id, { [first.id]: text, [second.id]: 3 });
    const original = cells(first.id);
    const number = change({ ...first, type: "number" });
    assert.deepEqual([number.lost, cells(first.id)], [3, [1200, undefined, undefined, undefined]]);
    call("POST", "/api/tables/undo", { token: number.undo });
    assert.deepEqual(cells(first.id), original);
    for (const [type, expected] of [["date", [undefined, "2026-01-05", undefined, undefined]], ["checkbox", [undefined, undefined, undefined, true]], ["select", original]]) {
      const done = change({ ...first, type });
      assert.deepEqual(cells(first.id), expected);
      call("POST", "/api/tables/undo", { token: done.undo });
    }
    const linked = change({ ...first, type: "link", link_table: "recipes" });
    assert.deepEqual([linked.lost, cells(first.id)], [3, [undefined, undefined, recipe.id, undefined]]);
    const moved = change({ ...first, type: "link", link_table: "work_items" });
    assert.deepEqual([moved.lost, cells(first.id).filter(Boolean)], [1, []]);
    call("POST", "/api/tables/undo", { token: moved.undo });
    change({ ...first, type: "text" });
    assert.deepEqual(cells(first.id), [undefined, undefined, recipe.text, undefined]);
    assert.throws(() => change({ ...first, type: "formula", expression: "1" }), /第一个字段/);
    change({ ...second, type: "formula", expression: "1 + 1" });
    assert.deepEqual(cells(second.id), [undefined, undefined, undefined, undefined]);
    change({ ...second, type: "number" });
    assert.deepEqual(cells(second.id), [2, 2, 2, 2]);
    assert.equal(change({ ...second, name: "数量", type: "number" }).undo, undefined);
  });
});

test("a link that leads nowhere is cleared and counted, not replaced by its explanation", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    const { id, fields: [name] } = tables.createTable("甲");
    const other = tables.createTable("乙");
    tables.addRow(other.id, { [other.fields[0].id]: "目标" });
    const target = tables.data.tables[1].rows[0].id;
    const gone = add(tables, engine, id, { name: "指向乙", type: "link", link_table: other.id });
    const mixed = add(tables, engine, id, { name: "会话", type: "link", link_table: "conversations" });
    tables.addRow(id, { [name.id]: "一", [gone]: target, [mixed]: "crm:1" });
    tables.addRow(id, { [name.id]: "二", [mixed]: "another-kernel" });
    tables.removeTable(other.id);
    const cells = (fieldId) => tables.data.tables[0].rows.map((row) => row.cells[fieldId]);
    const change = (field) => tables.saveField(id, field, engine().schema, engine());
    const text = change({ id: gone, name: "指向乙", type: "text" });
    assert.deepEqual([text.lost, cells(gone)], [1, [undefined, undefined]]);
    tables.undo(text.undo);
    assert.deepEqual(cells(gone), [target, undefined]);
    const select = change({ id: mixed, name: "会话", type: "select", options: [] });
    assert.deepEqual([select.lost, cells(mixed)], [1, ["订单1", undefined]]);
    assert.deepEqual(engine().table(id).byId.get(mixed).options, ["订单1"]);
  });
});

test("a link needs a table, unless its table was deleted after it was made", () => {
  withTables(({ tables, engine }) => {
    const { id, fields: [, amount] } = tables.createTable("甲");
    const other = tables.createTable("乙");
    assert.throws(() => add(tables, engine, id, { name: "关联", type: "link" }), /请选择要关联的表/);
    assert.throws(() => tables.saveField(id, { ...amount, type: "link" }, engine().schema, engine()), /请选择要关联的表/);
    const link = add(tables, engine, id, { name: "关联", type: "link", link_table: other.id });
    tables.removeTable(other.id);
    tables.saveField(id, { id: link, name: "改名", type: "link", link_table: other.id }, engine().schema, engine());
    assert.equal(engine().table(id).byId.get(link).name, "改名");
  });
});

test("a list field that asks for too much leaves the rest of the board alone", () => {
  withTables(({ store, tables, engine }) => {
    seed(store);
    const heavy = add(tables, engine, "conversations", { name: "慢", type: "lookup", from: "work_runs", select: "output_tokens", where: [{ field_id: "output_tokens", operator: "non_empty" }], aggregate: "sum" });
    // Stands in for a run table too large to compare row by row.
    const large = () => {
      const real = engine();
      const rows = real.rows;
      const many = new Proxy(rows("work_runs"), { get: (list, key) => (key === "length" ? 50_000_000 : list[key]) });
      // Lookups read the whole run table. A board measure reads the rows in range, which stay the real ones.
      real.rows = (tableId, range) => (tableId === "work_runs" && !range ? many : rows(tableId, range));
      return real;
    };
    const board = {
      id: "b", title: "板", filter: { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" },
      components: [{ id: "list", dataset: "conversations", measure: "orchestration", presentation: "list", base_columns_rev: 3, table_fields: [heavy] }, { id: "runs", title: "次数", dataset: "work_runs", measure: "run_count", presentation: "number" }],
      layout: [{ component_id: "list", x: 0, y: 0, w: 12, h: 4 }, { component_id: "runs", x: 0, y: 4, w: 4, h: 2 }],
    };
    const [list, runs] = queryBoard(store.database, board, now, tables.data, large).components;
    assert.match(list.result.error, /「慢」要比对的数据太多/);
    assert.equal(runs.result.value, 4);
    // Reading it again says the same thing instead of blaming a loop.
    const again = large();
    const row = again.rows("conversations")[0];
    for (let time = 0; time < 2; time += 1) assert.throws(() => again.value("conversations", row, heavy), /要比对的数据太多/);
  });
});

test("helper fields are marked for the pickers", () => {
  withTables(({ tables, engine }) => {
    const call = (method, path, body) => handleTables({ method, url: new URL(`http://x${path}`), body, tables, engine, boards: [] });
    const { id } = call("POST", "/api/tables/work_runs/fields", { name: "单价", type: "formula", expression: "2", helper: true });
    const shown = () => call("GET", "/api/tables").tables.find((table) => table.id === "work_runs").fields.find((field) => field.id === id);
    assert.equal(shown().helper, true);
    call("PUT", `/api/tables/work_runs/fields/${id}`, { name: "单价", type: "formula", expression: "2" });
    assert.equal(shown().helper, undefined);
    const data = priceTables({ currency: "CNY", default: { output_tokens: 1 }, recipes: {} });
    assert.deepEqual(data.system.work_runs.filter((field) => !field.helper).map((field) => field.name), ["估算金额"]);
  });
});

function withStore(root, run) {
  run(openStore(join(root, "extra.sqlite")));
}

function withTables(run) {
  const root = mkdtempSync(join(tmpdir(), "insights-"));
  try {
    const store = openStore(join(root, "insights.sqlite"));
    const tables = openTables(join(root, "tables.json"));
    run({ store, tables, engine: () => createEngine(store.database, tables.data, { now }) });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function add(tables, engine, tableId, field) {
  return tables.saveField(tableId, field, engine().schema).id;
}

function seed(store) {
  let seq = 0;
  const put = (kind, id, record) => store.apply({ seq: String(++seq), kind, op: "upsert", record_id: id, at: "2026-12-01T00:00:00.000Z", record });
  store.rememberSources([{ source: "crm", label: "CRM", conversation_fields: [{ key: "status", label: "状态", type: "enum", options: [{ value: "PUBLISHED", label: "已发布" }, { value: "FOLLOWING", label: "跟进中" }] }] }]);
  put("recipe", "recipe-1", { name: "规则一", enabled: true });
  for (const [id, status] of [["1", "PUBLISHED"], ["2", "FOLLOWING"], ["3", "FOLLOWING"]]) {
    put("conversation", `crm:${id}`, { display_name: `订单${id}`, source: "crm", last_activity_at: "2026-12-01T00:00:00.000Z", attributes: { status } });
    put("work_item", `i${id}`, { thread_id: `crm:${id}`, recipe_id: "recipe-1", status: "done", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" });
  }
  const run = (id, item, status, at, output) => put("work_run", id, { work_item_id: item, recipe_id: "recipe-1", executor_type: "agent", trigger_kind: "push", status, created_at: at, updated_at: at, output_tokens: output });
  run("r1", "i1", "completed", "2026-12-01T01:00:00.000Z", 10);
  run("r2", "i1", "failed", "2026-12-01T02:00:00.000Z", 20);
  run("r3", "i2", "completed", "2026-12-02T01:00:00.000Z", 30);
  run("r4", "gone", "cancelled", "2026-12-02T02:00:00.000Z", null);
}
