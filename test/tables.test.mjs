import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createEngine } from "../src/compute.mjs";
import { CellError, parseFormula, rewriteRefs, runFormula } from "../src/formula.mjs";
import { builtinBoards, openBoards } from "../src/boards.mjs";
import { hasCostField, priceTables, readPrices } from "../src/prices.mjs";
import { pageHtml } from "../src/page.mjs";
import { BoardError, queryBoard, queryDetail, queryList, validateBoard } from "../src/query.mjs";
import { openStore } from "../src/store.mjs";
import { handleTables } from "../src/tables-api.mjs";
import { openTables } from "../src/tables.mjs";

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

test("dates count calendar days in the board time zone", () => {
  const late = new Date("2026-12-02T17:00:00.000Z");
  assert.equal(evaluate("DAY([a])", { a: late }), 2);
  assert.equal(evaluate("DAY([a])", { a: late }, "Asia/Shanghai"), 3);
  assert.equal(evaluate('DAYS("2026-03-09", "2026-03-07")', {}, "America/New_York"), 2);
  assert.equal(evaluate("WEEKDAY(TODAY())"), 4);
  assert.equal(evaluate("[a] - [b]", { a: late, b: new Date("2026-12-01T05:00:00.000Z") }), 1.5);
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
    assert.equal(first.data.system.work_runs.at(-1).format.formatter, "dollar_rounded");
    first.saveRow(table.id, "default", { price_output_tokens: 5 });
    const again = openTables(path, { initial: () => assert.fail("the old file is only read once") });
    assert.equal(again.data.tables[0].rows[0].cells.price_output_tokens, 5);
    assert.equal(priceTables(readPrices(join(root, "missing.json"))), null);
    assert.deepEqual(openTables(join(root, "fresh.json")).data, { tables: [], system: {} });
    writeFileSync(path, "{broken");
    openTables(path, { initial: () => priceTables(readPrices(old)) });
    assert.equal(readdirSync(root).filter((name) => name.includes("damaged")).length, 1);
    assert.doesNotThrow(() => JSON.parse(readFileSync(path, "utf8")));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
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
    assert.equal(ask({ ...count, filter: { conditions: [{ field_id: "status", operator: "is", value: "失败" }] } }).value, 1);
    assert.equal(ask({ ...count, filter: { conjunction: "or", conditions: [{ field_id: "status", operator: "is", value: "失败" }, { field_id: "output_tokens", operator: "isGreater", value: 20 }] } }).value, 2);
    assert.equal(ask({ ...count, board: { channel: "crm" } }).value, 3);
    const on = (operator) => ask({ ...count, filter: { conditions: [{ field_id: "created_at", operator, value: "2026-12-01" }] } }).value;
    assert.deepEqual([on("is"), on("isLessEqual"), on("isGreater")], [2, 2, 2]);
    assert.equal(ask({ presentation: "number", series: [{ field_id: "output_tokens", rollup: "AVERAGE" }] }).value, 20);

    const byStatus = { presentation: "table", series: [{ field_id: "output_tokens", rollup: "SUM" }, { field_id: "output_tokens", rollup: "MAX" }], group_by: [{ field_id: "status" }] };
    assert.deepEqual(ask(byStatus).rows.map((row) => [row.label, ...row.series.map((item) => item.value)]), [["成功", 40, 30], ["失败", 20, 20]]);
    assert.equal(queryDetail(store.database, board(byStatus), { component_id: "c", key: "成功", series_key: "c:0" }, now, tables.data).total, 2);

    const daily = { presentation: "bar", count_all: true, group_by: [{ field_id: "created_at", grain: "day" }, { field_id: "status" }] };
    const drawn = ask(daily);
    assert.equal(drawn.buckets.length, 7);
    assert.equal(drawn.stacked, true);
    assert.deepEqual(drawn.columns.map((column) => column.label), ["成功", "失败", "已取消"]);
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
    assert.match(pageHtml(), /groups\.length === 2 && groups\[0\]\.field_id === groups\[1\]\.field_id\) groups\.pop\(\)/);
    assert.match(pageHtml(), /other\.field_id === field\.id/);
  });
});

test("a table grouped twice says when it leaves rows out, and keeps the latest days", () => {
  withTables(({ store, tables }) => {
    let seq = 0;
    for (let day = 1; day <= 30; day += 1) {
      for (let recipe = 0; recipe < 5; recipe += 1) {
        const at = `2026-11-${String(day).padStart(2, "0")}T01:00:00.000Z`;
        store.apply({ seq: String(++seq), kind: "work_run", op: "upsert", record_id: `r${seq}`, at, record: { recipe_id: `recipe-${recipe}`, status: "completed", created_at: at, updated_at: at } });
      }
    }
    const ask = (group_by) => queryBoard(store.database, {
      id: "b", title: "表", builtin: false,
      filter: { range: { kind: "absolute", from: "2026-11-01", to: "2026-12-01" }, timezone: "UTC" },
      components: [{ id: "c", title: "组件", table: "work_runs", presentation: "table", count_all: true, group_by }],
      layout: [{ component_id: "c", x: 0, y: 0, w: 6, h: 4 }],
    }, new Date("2026-12-01T00:00:00.000Z"), tables.data).components[0].result;
    const byDay = ask([{ field_id: "created_at", grain: "day" }, { field_id: "recipe_id" }]);
    assert.equal(byDay.rows.length, 100);
    assert.equal(byDay.rows[0].label, "2026-11-11 / recipe-0");
    assert.equal(byDay.rows.at(-1).label, "2026-11-30 / recipe-4");
    assert.equal(byDay.rows.reduce((sum, row) => sum + row.value, 0), 100);
    assert.match(byDay.note, /共 150 行，只显示最近 100 行/);
    const newestFirst = ask([{ field_id: "created_at", grain: "day", sort: { type: "group", order: "desc" } }, { field_id: "recipe_id" }]);
    assert.equal(newestFirst.rows[0].label, "2026-11-30 / recipe-0");
    assert.match(newestFirst.note, /只显示前 100 行/);
    const byRecipe = ask([{ field_id: "recipe_id" }, { field_id: "created_at", grain: "day" }]);
    assert.equal(byRecipe.rows.length, 100);
    assert.equal(byRecipe.rows.some((row) => row.label.includes("2026-11-01")), false);
    assert.equal(byRecipe.rows.some((row) => row.label.endsWith("2026-11-30")), true);
    assert.match(byRecipe.note, /共 150 行，只显示最近 100 行/);
  });
});

test("a date table sorted by value keeps the rows that sort puts first", () => {
  withTables(({ store, tables }) => {
    let seq = 0;
    for (let day = 1; day <= 30; day += 1) {
      for (let recipe = 0; recipe < 5; recipe += 1) {
        for (let n = 0; n < day; n += 1) {
          const at = `2026-11-${String(day).padStart(2, "0")}T01:00:00.000Z`;
          store.apply({ seq: String(++seq), kind: "work_run", op: "upsert", record_id: `r${seq}`, at, record: { recipe_id: `recipe-${recipe}`, status: "completed", created_at: at, updated_at: at } });
        }
      }
    }
    const result = queryBoard(store.database, {
      id: "b", title: "表", builtin: false,
      filter: { range: { kind: "absolute", from: "2026-11-01", to: "2026-12-01" }, timezone: "UTC" },
      components: [{ id: "c", title: "组件", table: "work_runs", presentation: "table", count_all: true, group_by: [{ field_id: "created_at", grain: "day", sort: { type: "value", order: "asc" } }, { field_id: "recipe_id" }] }],
      layout: [{ component_id: "c", x: 0, y: 0, w: 6, h: 4 }],
    }, new Date("2026-12-01T00:00:00.000Z"), tables.data).components[0].result;
    assert.equal(result.rows.length, 100);
    assert.equal(result.rows[0].label, "2026-11-01 / recipe-0");
    assert.equal(result.rows.at(-1).label, "2026-11-20 / recipe-4");
    assert.equal(result.rows.some((row) => row.label.startsWith("2026-11-30")), false);
    assert.match(result.note, /共 150 行，只显示前 100 行/);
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
    assert.deepEqual(call("GET", `/api/tables/work_runs/usage/${tried}`), { fields: [], components: ["仪表盘「板」的「组件」"] });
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
    assert.match(pageHtml(), /api\(zoned\("\/api\/tables\/" \+ table\.id \+ "\/fields"/);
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
      components: [{ id: "list", dataset: "conversations", measure: "orchestration", presentation: "list", table_fields: [all, now7, twice, "first_response_minutes"], sort: `field:${now7}`, sort_dir: "asc", column_widths: { [`field:${all}`]: 90, "field:gone": 90 } }],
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
    // The same runs as the token column beside it, whichever filter the board has.
    for (const filter of [{}, { recipe_id: "recipe-1" }, { channel: "crm" }, { range: { kind: "absolute", from: "2026-09-30T00:00:00.000Z", to: "2026-10-02T00:00:00.000Z" } }]) {
      for (const row of ask({}, filter).rows) assert.equal(row.cells[now7]?.number ?? null, row.output_tokens);
    }
    const saved = validateBoard(board).components[0];
    assert.deepEqual(saved.column_widths, { [`field:${all}`]: 90 });
    assert.deepEqual(validateBoard({ ...board, components: [saved] }).components[0], saved);
    assert.equal(validateBoard({ ...board, components: [{ ...board.components[0], table_fields: [all] }] }).components[0].sort, "last_activity");
    assert.throws(() => ask({ table_fields: Array.from({ length: 9 }, (_, index) => `f${index}`) }), BoardError);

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
