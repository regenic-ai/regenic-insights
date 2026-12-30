import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { openBoards } from "./boards.mjs";
import { handleCatalog, legacyCatalog } from "./catalog-api.mjs";
import { attributeFields, attributeValues, BoardError, queryBoard, queryDetail, queryList, recipeOptions, recipeSummary } from "./query.mjs";
import { createEngine } from "./compute.mjs";
import { hasCostField } from "./prices.mjs";
import { openStore } from "./store.mjs";
import { openDataTables } from "./tables.mjs";
import { handleTables } from "./tables-api.mjs";
import { openViews } from "./views.mjs";
import { pageHtml } from "./page.mjs";

const origin = process.env.REGENIC_API_ORIGIN ?? "";
const token = process.env.REGENIC_EXTENSION_TOKEN ?? "";
const pageSecret = process.env.REGENIC_EXTENSION_PAGE_SECRET ?? "";
const dataDir = process.env.REGENIC_EXTENSION_DATA_DIR ?? ".";
const port = Number(process.env.PORT ?? "0");
const store = openStore(join(dataDir, "insights.sqlite"));
const tables = openDataTables(dataDir);
const boards = openBoards(join(dataDir, "boards.json"), store.database, Boolean(store.meta("epoch")), hasCostField(tables.data));
const views = openViews(join(dataDir, "views.json"));
const state = {
  rebuilding: !store.meta("epoch"),
  progress: "正在重建",
  caughtUpAt: store.meta("caught_up_at"),
  historyFrom: store.meta("history_from"),
};

const server = createServer(async (request, response) => {
  try {
    if (!authorized(request)) {
      response.writeHead(401).end();
      return;
    }
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (request.method === "GET" && url.pathname === "/health") {
      send(response, 200, { ok: true, rebuilding: state.rebuilding });
      return;
    }
    if (request.method === "GET" && url.pathname === "/") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(pageHtml());
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/status") {
      send(response, 200, {
        rebuilding: state.rebuilding,
        progress: state.progress,
        caught_up_at: state.caughtUpAt,
        history_from: state.historyFrom,
        following: !state.rebuilding,
      });
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/catalog") {
      send(response, 200, legacyCatalog(engineFor(store.database, tables.data, new Date(), "UTC"), url.searchParams.get("locale") || "zh"));
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/boards") {
      send(response, 200, boards.list());
      return;
    }
    const query = request.method === "POST" && url.pathname === "/api/query" ? await readJson(request) : null;
    if (/^\/api\/(?:datasets|measures|views|templates|query)(?:\/|$)/.test(url.pathname)) {
      const body = query ?? (request.method === "GET" ? {} : await readJson(request));
      const answer = handleCatalog({
        method: request.method, url, body, ifMatch: request.headers["if-match"] ?? "", views, boards, freshness: freshness(),
        engine: (timezone) => engineFor(store.database, tables.data, new Date(), timezone),
        cached: (kind, compute) => cached(kind, [body, url.search, tables.revision, views.revision], compute),
      });
      if (answer !== undefined) {
        send(response, 200, answer);
        return;
      }
    }
    const matched = url.pathname.match(/^\/api\/boards\/([^/]+)(?:\/(copy|reset))?$/);
    if (matched) {
      const id = decodeURIComponent(matched[1]);
      const action = matched[2];
      if (request.method === "PUT" && !action) {
        const body = JSON.parse(await readBody(request));
        send(response, 200, boards.save({ ...body, id }, boardRevision(body, request.headers["if-match"]), true));
        return;
      }
      if (request.method === "POST" && action === "copy") {
        send(response, 200, boards.copy(id));
        return;
      }
      if (request.method === "POST" && action === "reset") {
        send(response, 200, boards.reset(id));
        return;
      }
      if (request.method === "DELETE" && !action) {
        boards.remove(id);
        send(response, 204, null);
        return;
      }
    }
    if (request.method === "POST" && url.pathname === "/api/query") {
      if (state.rebuilding) {
        send(response, 200, { rebuilding: true, components: [] });
        return;
      }
      const body = query;
      const board = body.board_id ? boards.get(body.board_id) : body;
      if (!board) {
        send(response, 404, { error: "仪表盘不存在" });
        return;
      }
      send(response, 200, cached("board", [board, tables.revision, views.revision], () => queryBoard(store.database, board, new Date(), tables.data, engineFor, views.find)));
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/detail") {
      if (state.rebuilding) {
        send(response, 200, { rebuilding: true, items: [], total: 0 });
        return;
      }
      const body = JSON.parse(await readBody(request));
      const board = body.components ? body : boards.get(body.board_id);
      if (!board) {
        send(response, 404, { error: "仪表盘不存在" });
        return;
      }
      send(response, 200, queryDetail(store.database, board, body, new Date(), tables.data, engineFor, views.find));
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/list") {
      if (state.rebuilding) {
        send(response, 200, { rebuilding: true, rows: [], total: 0, offset: 0, limit: 20 });
        return;
      }
      const body = JSON.parse(await readBody(request));
      const board = body.components ? body : boards.get(body.board_id);
      if (!board) {
        send(response, 404, { error: "仪表盘不存在" });
        return;
      }
      send(response, 200, cached("list", [board, body, tables.revision, views.revision], () => queryList(store.database, board, body, new Date(), tables.data, engineFor, views.find)));
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/attributes") {
      send(response, 200, attributeFields(store.database, url.searchParams.get("source") ?? ""));
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/attribute-values") {
      send(response, 200, attributeValues(
        store.database,
        url.searchParams.get("source") ?? "",
        url.searchParams.get("key") ?? "",
      ));
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/sources") {
      const live = new Map((await sourceNames(url.searchParams.get("locale") || "zh")).map((item) => [item.source, item]));
      const saved = new Map(store.sourceCatalog().map((item) => [item.source, item]));
      send(response, 200, store.database
        .prepare(`SELECT source, COUNT(*) AS conversations FROM conversations WHERE source IS NOT NULL AND source != '' GROUP BY source ORDER BY source`)
        .all()
        .map((row) => {
          const current = live.get(row.source) ?? saved.get(row.source);
          return {
            source: row.source,
            label: current?.label || row.source,
            fields: current?.conversation_fields ?? [],
            conversations: row.conversations,
          };
        }));
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/recipes") {
      send(response, 200, recipeOptions(store.database));
      return;
    }
    if (url.pathname === "/api/tables" || url.pathname.startsWith("/api/tables/")) {
      if (state.rebuilding) {
        send(response, 409, { error: "正在整理数据，完成后再打开数据表" });
        return;
      }
      const body = request.method === "GET" ? {} : JSON.parse(await readBody(request));
      const timezone = url.searchParams.get("timezone") || "UTC";
      const engine = () => engineFor(store.database, tables.data, new Date(), timezone);
      const answer = handleTables({ method: request.method, url, body, tables, engine, boards: boards.list(), views: views.list(), renameOptions });
      if (answer === undefined) response.writeHead(404).end();
      else send(response, 200, answer);
      return;
    }
    if (request.method === "GET" && url.pathname === "/summary/recipe") {
      if (state.rebuilding) {
        send(response, 200, { items: [] });
        return;
      }
      const summary = recipeSummary(
        store.database,
        url.searchParams.get("recipe_id") ?? "",
        url.searchParams.get("timezone") ?? "UTC",
      );
      send(response, 200, { items: summary.items, page: summary.page });
      return;
    }
    response.writeHead(404).end();
  } catch (error) {
    if (error instanceof BoardError) {
      send(response, error.status, { ...error.details, error: error.message, ...(error.code ? { code: error.code } : {}) });
      return;
    }
    if (error instanceof SyntaxError) {
      send(response, 400, { error: "请求内容不是合法的 JSON", code: "invalid_json" });
      return;
    }
    send(response, 500, { error: "内部错误" });
  }
});

server.listen(port, "127.0.0.1", () => {
  const address = server.address();
  const bound = typeof address === "object" && address ? address.port : port;
  process.stdout.write(`listening ${bound}\n`);
  void follow();
});

async function follow() {
  while (true) {
    try {
      if (!store.meta("epoch")) await rebuild();
      await readForward();
    } catch (error) {
      if (error?.status === 410 || error?.code === "rebuild_required") {
        state.rebuilding = true;
        state.progress = "正在重建";
        store.reset();
        continue;
      }
      state.progress = "正在重试";
      await delay(1000);
    }
  }
}

async function rebuild() {
  state.rebuilding = true;
  state.progress = "正在重建";
  state.caughtUpAt = null;
  state.historyFrom = null;
  store.reset();
  let cursor = "";
  let epoch = "";
  let next = "0";
  let pages = 0;
  while (true) {
    const page = await feed(`/v1/extension/feed/snapshot?limit=500${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    if (epoch && page.epoch !== epoch) {
      cursor = "";
      epoch = page.epoch;
      store.reset();
      continue;
    }
    epoch = page.epoch;
    store.applyBatch(page.changes, { fromSnapshot: true });
    next = page.next ?? next;
    pages += 1;
    state.progress = `正在重建 ${pages}`;
    if (!page.has_more) break;
    cursor = page.cursor ?? "";
    if (!cursor) break;
  }
  store.setMeta("epoch", epoch);
  store.setMeta("next", next);
  if (!store.meta("history_from")) store.setMeta("history_from", new Date().toISOString());
  state.historyFrom = store.meta("history_from");
  state.rebuilding = false;
  state.progress = "";
  boards.databaseReady();
}

async function readForward() {
  const savedEpoch = store.meta("epoch");
  let next = store.meta("next") ?? "0";
  while (true) {
    const page = await feed(`/v1/extension/feed?after=${encodeURIComponent(next)}&limit=500`);
    if (page.epoch !== savedEpoch) throw Object.assign(new Error("epoch"), { code: "rebuild_required" });
    next = page.next ?? next;
    store.applyBatch(page.changes, {}, { next });
    if (!page.has_more) {
      state.caughtUpAt = new Date().toISOString();
      store.setMeta("caught_up_at", state.caughtUpAt);
      const waited = await feed(`/v1/extension/feed/wait?after=${encodeURIComponent(next)}&timeout_ms=25000`);
      if (waited.epoch !== savedEpoch) throw Object.assign(new Error("epoch"), { code: "rebuild_required" });
      if ((waited.changes ?? []).length === 0 && !waited.has_more) {
        state.caughtUpAt = new Date().toISOString();
        store.setMeta("caught_up_at", state.caughtUpAt);
      }
      next = waited.next ?? next;
      store.applyBatch(waited.changes, {}, { next });
    }
  }
}

/** Following the feed reports in at least every 25 seconds, so a longer silence means the records are behind. */
function freshness() {
  const late = !state.caughtUpAt || Date.now() - Date.parse(state.caughtUpAt) > 120_000;
  return { state: state.rebuilding ? "rebuilding" : late ? "delayed" : "ready", updated_at: state.caughtUpAt, history_from: state.historyFrom, source: "regenic", ...(state.progress ? { progress: state.progress } : {}) };
}

/** Conditions in boards and views store an option by its text, so both follow a rename. */
function renameOptions(change) {
  boards.renameOptions(change);
  views.renameOptions(change);
}

const results = new Map();

/** Same request, same data and same minute give the same answer; relative ranges move with the clock. */
function cached(kind, input, compute) {
  const key = `${kind}\n${store.revision}\n${Math.floor(Date.now() / 60_000)}\n${JSON.stringify(input)}`;
  if (results.has(key)) {
    const value = results.get(key);
    results.delete(key);
    results.set(key, value);
    return value;
  }
  const value = compute();
  results.set(key, value);
  if (results.size > 64) results.delete(results.keys().next().value);
  return value;
}

let kept = { key: "", engine: null };

/** Computed cells stay usable while the records, the definitions, the minute and the board filter are the same. */
function engineFor(database, definitions, now, timezone, board = null) {
  const key = `${store.revision}\n${tables.revision}\n${Math.floor(now.getTime() / 60_000)}\n${timezone}\n${JSON.stringify(board)}`;
  if (kept.key !== key) kept = { key, engine: createEngine(database, definitions, { now, timezone, board }) };
  return kept.engine;
}

const names = { at: 0, locale: "", sources: [] };

/** Names come from the kernel's source catalog. The last copy is kept in the analysis database. */
async function sourceNames(locale = "zh") {
  const language = String(locale).toLowerCase().startsWith("en") ? "en" : "zh";
  if (names.locale === language && Date.now() - names.at < 60_000 && names.sources.length > 0) return names.sources;
  try {
    const body = await feed(`/v1/extension/sources?locale=${language}`);
    names.locale = language;
    names.sources = Array.isArray(body?.sources) ? body.sources : [];
    names.at = Date.now();
    store.rememberSources(names.sources);
  } catch {
    names.at = Date.now() - 50_000;
    if (names.sources.length === 0) names.sources = store.sourceCatalog();
  }
  return names.sources;
}

async function feed(path) {
  const response = await fetch(`${origin}${path}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (response.status === 410) {
    throw Object.assign(new Error("rebuild"), { status: 410, code: "rebuild_required" });
  }
  if (!response.ok) throw Object.assign(new Error(String(response.status)), { status: response.status });
  return response.json();
}

function authorized(request) {
  const given = request.headers["x-regenic-page-secret"];
  if (typeof given !== "string" || given.length !== pageSecret.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(pageSecret));
}

function send(response, status, body) {
  if (body == null) {
    response.writeHead(status).end();
    return;
  }
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8") || "{}"));
    request.on("error", reject);
  });
}

async function readJson(request) {
  const value = JSON.parse(await readBody(request));
  return value && typeof value === "object" ? value : {};
}

function boardRevision(body, ifMatch) {
  if (Number.isInteger(body?.revision)) return body.revision;
  const text = String(ifMatch ?? "").replace(/^W\//, "").replaceAll('"', "").trim();
  return /^\d+$/.test(text) ? Number(text) : undefined;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
