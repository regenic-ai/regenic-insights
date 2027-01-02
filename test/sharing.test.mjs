import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request as rawRequest } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { openBoards } from "../src/boards.mjs";
import { createEngine } from "../src/compute.mjs";
import { exportComponent } from "../src/export.mjs";
import { LOCAL } from "../src/permissions.mjs";
import { contextOf } from "../src/query.mjs";
import { narrowed } from "../src/share-api.mjs";
import { openShares } from "../src/shares.mjs";
import { openStore } from "../src/store.mjs";
import { openTables } from "../src/tables.mjs";
import { applyUpgrade, newerVersion, previewUpgrade, undoUpgrade } from "../src/template-upgrade.mjs";
import { change, startKernel } from "./fake-kernel.mjs";

const now = new Date("2026-12-03T12:00:00.000Z");
const WEEK = { range: { kind: "relative", preset: "last_7_days" }, timezone: "UTC" };

function lab(run) {
  const root = mkdtempSync(join(tmpdir(), "sharing-"));
  const store = openStore(join(root, "insights.sqlite"));
  try {
    const tables = openTables(join(root, "tables.json"));
    const engine = () => createEngine(store.database, tables.data, { now, timezone: "UTC" });
    const { id } = tables.createTable("销售");
    const add = (name, type, extra) => tables.saveField(id, { name, type, ...extra }, engine().schema).id;
    const f = { area: add("地区", "text"), kind: add("品类", "text"), amount: add("金额", "number") };
    const row = (area, kind, amount) => tables.addRow(id, { [f.area]: area, [f.kind]: kind, [f.amount]: amount });
    const board = (component) => ({ id: "b", title: "板", filter: WEEK, components: [component], layout: [{ component_id: component.id, x: 0, y: 0, w: 6, h: 4 }] });
    const chart = (extra) => ({ id: "c", title: "图", table: id, time_field: "", presentation: "bar", series: [{ field_id: f.amount, rollup: "SUM" }], group_by: [{ field_id: f.area }], ...extra });
    const csv = (component, access = LOCAL, body = {}) => {
      const file = exportComponent(contextOf(store.database, board(component), now, tables.data, undefined, undefined, access), { component_id: component.id, ...body });
      return { ...file, lines: file.csv.slice(1).trimEnd().split("\r\n") };
    };
    run({ root, store, tables, engine, id, f, row, chart, csv });
  } finally {
    store.database.close();
    rmSync(root, { recursive: true, force: true });
  }
}

test("an export holds every row as plain numbers, and text cannot run as a formula", () => lab(({ id, f, row, chart, csv }) => {
  for (let at = 1; at <= 60; at += 1) row(`区${at}`, "甲", at * 1000.5);
  row('=HYPERLINK("x")', "a,b", -5);
  const table = csv(chart({ presentation: "table" }));
  assert.equal(table.csv.charCodeAt(0), 0xfeff);
  assert.equal(table.rows, 61);
  assert.equal(table.lines[1], "区60,60030");
  assert.equal(table.lines.at(-1), `"'=HYPERLINK(""x"")",-5`);
  assert.match(table.filename, /^图_2026-11-2\d_2026-12-03\.csv$/);
  const list = csv({ id: "l", title: "明细/表", table: id, time_field: "", presentation: "list", columns: [f.area, f.kind, f.amount] });
  assert.equal(list.rows, 61);
  assert.equal(list.filename.startsWith("明细 表_"), true);
  assert.equal(list.lines.some((line) => line.includes('"a,b"') && line.endsWith(",-5")), true);
}));

test("each kind of chart exports what it shows", () => lab(({ f, row, chart, csv }) => {
  assert.deepEqual(csv(chart()).rows, 0);
  row("东", "甲", 3);
  row("东", "乙", 5);
  row("西", "甲", 4);
  assert.deepEqual(csv(chart({ group_by: [{ field_id: f.area }, { field_id: f.kind }] })).lines, ["地区 / 品类,甲,乙,合计", "东,3,5,8", "西,4,,4"]);
  assert.deepEqual(csv(chart({ presentation: "pivot", group_by: [{ field_id: f.area }], pivot_by: { field_id: f.kind } })).lines, ["地区,甲,乙,合计", "东,3,5,8", "西,4,,4", "合计,7,5,12"]);
  const card = csv(chart({ presentation: "number", group_by: [], target: { kind: "value", value: 20, note: "年度计划" } })).lines;
  assert.equal(card[1], "12,20,年度计划");
  assert.throws(() => csv(chart({ group_by: [{ field_id: "gone" }] })), /./);
}));

test("exporting and opening records need the same permission", () => lab(({ row, chart, csv }) => {
  row("东", "甲", 3);
  assert.throws(() => csv(chart(), { kind: "share", board_id: "b", records: false }), { status: 403 });
  assert.throws(() => csv(chart(), { kind: "share", board_id: "other", records: true }), { status: 403 });
  assert.throws(() => csv(chart(), { kind: "someone" }), { status: 403, code: "permission_unavailable" });
}));

test("a link is stored as a hash, can be revoked, and is told apart by board", () => lab(({ root }) => {
  const path = join(root, "shares.json");
  const shares = openShares(path);
  const { share, token } = shares.create("b1", { note: " 周会 " });
  assert.deepEqual([share.records, share.note, share.hash], [false, "周会", undefined]);
  assert.equal(readFileSync(path, "utf8").includes(token), false);
  assert.equal(openShares(path).find(token).id, share.id);
  assert.equal(shares.find("x"), null);
  assert.equal(shares.update(share.id, { records: true }).records, true);
  assert.throws(() => shares.create("b1", { records: "yes" }), { status: 400 });
  shares.revoke(share.id);
  assert.equal(shares.find(token), null);
  assert.throws(() => shares.revoke(share.id), { status: 404 });
  const other = shares.create("b2");
  shares.revokeBoard("b2");
  assert.equal(shares.find(other.token), null);
}));

test("a visitor narrows the saved filters and cannot lift them", () => {
  const board = {
    filter: { ...WEEK, channel: "feishu", slicers: [{ dataset_id: "t", field_id: "area", values: ["东", "西"] }, { dataset_id: "t", field_id: "kind", values: [] }] },
    components: [{ id: "c", table: "t", group_by: [{ field_id: "area" }] }],
  };
  const range = { kind: "relative", preset: "today" };
  const picked = narrowed(board, {
    range, channel: "mail", recipe_id: "r",
    slicers: [{ dataset_id: "t", field_id: "area", values: ["东", "北"] }, { dataset_id: "t", field_id: "kind", values: ["甲"] }, { dataset_id: "t", field_id: "secret", values: ["x"] }],
    selections: [{ component_id: "c", dataset_id: "t", field_id: "area", values: ["东"] }, { component_id: "c", dataset_id: "t", field_id: "secret", values: ["x"] }],
  });
  assert.deepEqual([picked.channel, picked.recipe_id, picked.range], ["feishu", "r", range]);
  assert.deepEqual(picked.slicers.map((item) => item.values), [["东"], ["甲"]]);
  assert.deepEqual(picked.selections.map((item) => item.field_id), ["area"]);
  assert.deepEqual(narrowed(board, { slicers: [{ dataset_id: "t", field_id: "area", values: [] }] }).slicers[0].values, ["东", "西"]);
});

const card = (id, title, measure, extra) => ({ id, title, dataset: "work_runs", measure, presentation: "number", ...extra });
const cell = (component_id, x, y = 0, w = 3, h = 2) => ({ component_id, x, y, w, h });
const v1 = { filter: WEEK, components: [card("runs", "运行次数", "run_count"), card("failed", "失败次数", "failed_count"), card("old", "成功次数", "completed_count")], layout: [cell("runs", 0), cell("failed", 3), cell("old", 6)] };
const v2 = {
  filter: { ...WEEK, range: { kind: "relative", preset: "last_30_days" } },
  components: [card("runs", "全部运行", "run_count"), card("failed", "失败次数", "failure_rate"), card("done", "成功", "completed_count")],
  layout: [cell("runs", 0, 0, 6), cell("failed", 6, 0, 6), cell("done", 0, 2, 12)],
};
const entry = (version, extra) => ({ id: "watch", category: "automation", version, copy: { zh: ["观测", ""], en: ["Watch", ""] }, ...extra });
const shipped = (version, board, extra) => ({ entries: [entry(version, extra)], definitions: () => ({ watch: board }), past: { watch: { 1: v1 } } });
const upgraded = shipped(2, v2, { definition_changes: { 2: { zh: "失败次数改为失败率", en: "Failures are now a rate" } } });

function installed(root, store, extra) {
  const boards = openBoards(join(root, "boards.json"), store.database);
  const board = boards.install({ title: "我的", ...structuredClone(v1), template: { id: "watch", version: 1 } }, extra);
  return { boards, board };
}

test("an upgrade lists what changes, keeps the person's own edits and applies only what was picked", () => lab(({ root, store, engine }) => {
  const { boards, board } = installed(root, store, { locale: "zh" });
  const context = { boards, engine: engine(), catalog: upgraded, locale: "zh" };
  assert.equal(newerVersion(board, shipped(1, v1)), null);
  assert.equal(previewUpgrade(board.id, { ...context, catalog: shipped(1, v1) }).up_to_date, true);
  const mine = boards.save({ ...board, components: board.components.map((item) => (item.id === "runs" ? { ...item, title: "我改的名字" } : item)) }, 1);
  const preview = previewUpgrade(board.id, context);
  assert.deepEqual(preview.items.map((item) => [item.key, item.mine]), [
    ["component/runs/look", true], ["component/failed/measure", false], ["component/done/add", false], ["component/old/remove", false],
    ["board/filter", false], ["board/layout", false], ["definition/2", false],
  ]);
  const keys = preview.items.filter((item) => !item.mine && item.key !== "component/old/remove").map((item) => item.key);
  assert.throws(() => applyUpgrade(board.id, { revision: mine.revision, to: 2, accepted: keys.filter((key) => !key.startsWith("definition")) }, context), { code: "definition_unconfirmed" });
  assert.throws(() => applyUpgrade(board.id, { revision: 1, to: 2, accepted: keys }, context), { code: "revision_conflict" });
  assert.throws(() => applyUpgrade(board.id, { revision: mine.revision, to: 3, accepted: keys }, context), { code: "upgrade_changed" });
  assert.deepEqual(boards.get(board.id), mine);
  const saved = applyUpgrade(board.id, { revision: mine.revision, to: 2, accepted: keys }, context);
  assert.deepEqual(saved.components.map((item) => [item.id, item.title, item.measure]), [["runs", "我改的名字", "run_count"], ["failed", "失败次数", "failure_rate"], ["old", "成功次数", "completed_count"], ["done", "成功", "completed_count"]]);
  assert.deepEqual([saved.template.version, saved.filter.range.preset, saved.layout.find((item) => item.component_id === "runs").w], [2, "last_30_days", 6]);
  const [record] = previewUpgrade(board.id, context).history;
  assert.deepEqual([record.from, record.to, record.kept], [1, 2, ["component/runs/look", "component/old/remove"]]);

  // Taking it back survives a restart, and asks first when the board was edited since.
  const again = openBoards(join(root, "boards.json"), store.database);
  const edited = again.save({ ...saved, title: "又改了" }, saved.revision);
  assert.throws(() => undoUpgrade(board.id, { revision: edited.revision }, { boards: again }), { code: "edited_since_upgrade" });
  const back = undoUpgrade(board.id, { revision: edited.revision, discard_edits: true }, { boards: again });
  assert.deepEqual([back.template.version, back.title, back.components], [1, "我的", mine.components]);
  assert.throws(() => undoUpgrade(board.id, { revision: back.revision }, { boards: again }), { code: "no_upgrade" });
}));

test("an upgrade that cannot be saved changes nothing, and a board without a kept template is still compared", () => lab(({ root, store, engine }) => {
  const { boards, board } = installed(root, store);
  const path = join(root, "boards.json");
  const before = readFileSync(path, "utf8");
  const broken = shipped(2, { ...v2, components: [...v2.components.slice(0, 2), card("done", "坏", "run_count", { presentation: "pie" })] });
  assert.throws(() => previewUpgrade(board.id, { boards, engine: engine(), catalog: broken, locale: "zh" }));
  assert.equal(readFileSync(path, "utf8"), before);
  const needs = shipped(2, { ...v2, components: [...v2.components.slice(0, 2), { id: "done", title: "表", table: "gone", presentation: "table", time_field: "", count_all: true, group_by: [{ field_id: "x" }] }] });
  assert.throws(() => applyUpgrade(board.id, { revision: 1, to: 2, accepted: [] }, { boards, engine: engine(), catalog: needs, locale: "zh" }), { code: "template_requirements_missing" });
  assert.equal(readFileSync(path, "utf8"), before);
  // Older installs only know the version.
  const { origins: _origins, ...old } = JSON.parse(before);
  writeFileSync(path, JSON.stringify(old));
  const plain = openBoards(path, store.database);
  const twin = plain.copy(board.id);
  assert.equal(previewUpgrade(twin.id, { boards: plain, engine: engine(), catalog: upgraded, locale: "en" }).items.length, 7);
  const deleted = plain.save({ ...board, components: board.components.slice(1), layout: board.layout.slice(1) }, 1);
  const [restored] = previewUpgrade(deleted.id, { boards: plain, engine: engine(), catalog: upgraded, locale: "zh" }).items;
  assert.deepEqual([restored.key, restored.mine], ["component/runs/restore", true]);
}));

test("clicked groups are not saved, and slicers follow a renamed option", () => lab(({ root, store }) => {
  const { boards, board } = installed(root, store);
  const saved = boards.save({ ...board, filter: { ...board.filter, slicers: [{ dataset_id: "t", field_id: "k", values: ["旧", "别的"] }], selections: [{ component_id: "runs", dataset_id: "t", field_id: "k", values: ["旧"] }] } }, 1);
  assert.equal(saved.filter.selections, undefined);
  boards.renameOptions({ fields: ["t/k"], names: { 旧: "新" } });
  assert.deepEqual(boards.get(board.id).filter.slicers[0].values, ["新", "别的"]);
}));

test("a link opens one board, read-only, until it is revoked", async () => {
  const root = mkdtempSync(join(tmpdir(), "sharing-"));
  const at = new Date().toISOString();
  const kernel = await startKernel({ changes: [
    change("work_run", "r1", { status: "failed", recipe_id: "a", created_at: at, updated_at: at }, at),
    change("work_run", "r2", { status: "completed", recipe_id: "b", created_at: at, updated_at: at }, at),
  ] });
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
    const call = async (method, path, body, headers = { "x-regenic-page-secret": "secret" }) => {
      const response = await fetch(path.startsWith("http") ? path : `http://127.0.0.1:${port}${path}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      const text = await response.text();
      return { status: response.status, headers: response.headers, body: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text };
    };
    for (let tries = 0; tries < 100 && (await call("GET", "/api/status")).body.rebuilding; tries += 1) await new Promise((resolve) => setTimeout(resolve, 50));
    const board = (await call("POST", "/api/templates/automation/install", {})).body;
    const made = (await call("POST", `/api/boards/${board.id}/shares`, { records: false })).body;
    assert.equal((await call("GET", `/api/boards/${board.id}/shares`)).body.shares.length, 1);
    const visit = (method, path, body) => call(method, `${made.url}${path}`, body, {});
    const page = await visit("GET", "");
    assert.deepEqual([page.status, page.headers.get("cache-control"), page.headers.get("x-frame-options")], [200, "no-store", "DENY"]);
    assert.deepEqual((await visit("GET", "/api/boards")).body.map((item) => [item.id, item.access.edit, item.access.records]), [[board.id, false, false]]);
    // Components sent along are ignored: the saved ones are answered.
    const asked = await visit("POST", "/api/query", { filter: board.filter, components: [{ id: "x", title: "x", dataset: "messages", measure: "inbound_count", presentation: "number" }], layout: [] });
    assert.equal(asked.body.components.length, board.components.length);
    assert.equal(asked.body.components.find((item) => item.id === "runs").result.value, 2);
    for (const path of ["/api/detail", "/api/export"]) assert.equal((await visit("POST", path, { component_id: "runs", key: "all" })).status, 403);
    for (const [method, path] of [["POST", "/api/save"], ["PUT", "/api/boards"], ["GET", "/api/views/x"], ["GET", "/api/datasets"]]) assert.equal((await visit(method, path, method === "GET" ? undefined : {})).status >= 400, true, path);
    assert.equal((await call("GET", "/api/boards", undefined, {})).status, 401);
    // The listener for links knows nothing else, not even with the owner's secret.
    assert.equal((await call("GET", `${new URL(made.url).origin}/api/boards`)).status, 404);
    // Another site that points its own name here gets nothing.
    const foreign = await new Promise((resolve) => rawRequest(`${made.url}/api/boards`, { headers: { host: "evil.example" } }, (response) => { response.resume(); resolve(response.statusCode); }).end());
    assert.equal(foreign, 403);

    assert.equal((await call("PUT", `/api/shares/${made.share.id}`, { records: true })).body.share.records, true);
    assert.equal((await visit("POST", "/api/detail", { component_id: "failed", key: "all" })).body.total, 1);
    assert.equal((await visit("POST", "/api/export", { component_id: "by_recipe" })).body.rows, 2);
    assert.equal((await call("POST", "/api/export", { board_id: board.id, component_id: "by_recipe" })).body.rows, 2);
    assert.equal((await call("GET", `/api/boards/${board.id}/upgrade`)).body.up_to_date, true);
    await call("DELETE", `/api/shares/${made.share.id}`);
    assert.equal((await visit("GET", "/api/boards")).status, 404);
    assert.equal((await visit("GET", "")).status, 404);
    assert.deepEqual((await call("GET", `/api/boards/${board.id}/activity`)).body.items.map((item) => item.action), ["share_revoked", "export", "export", "share_changed", "share_created"]);
    const next = (await call("POST", `/api/boards/${board.id}/shares`, {})).body;
    await call("DELETE", `/api/boards/${board.id}`);
    assert.equal((await call("GET", `${next.url}/api/boards`, undefined, {})).status, 404);
  } finally {
    child.kill();
    kernel.close();
    rmSync(root, { recursive: true, force: true });
  }
});
