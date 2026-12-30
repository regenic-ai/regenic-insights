import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { openActivity } from "./activity.mjs";
import { openBoards } from "./boards.mjs";
import { handleCatalog, legacyCatalog } from "./catalog-api.mjs";
import { exportComponent } from "./export.mjs";
import { LOCAL } from "./permissions.mjs";
import { attributeFields, attributeValues, BoardError, contextOf, queryBoard, queryDetail, queryList, recipeOptions, recipeSummary } from "./query.mjs";
import { createEngine } from "./compute.mjs";
import { hasCostField } from "./prices.mjs";
import { handleShare } from "./share-api.mjs";
import { openShares } from "./shares.mjs";
import { openStore } from "./store.mjs";
import { openDataTables } from "./tables.mjs";
import { handleTables } from "./tables-api.mjs";
import { applyUpgrade, newerVersion, previewUpgrade, undoUpgrade } from "./template-upgrade.mjs";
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
const shares = openShares(join(dataDir, "shares.json"));
const activity = openActivity(join(dataDir, "activity.jsonl"));
const state = {
  rebuilding: !store.meta("epoch"),
  progress: "正在重建",
  caughtUpAt: store.meta("caught_up_at"),
  historyFrom: store.meta("history_from"),
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (!authorized(request)) {
      response.writeHead(401).end();
      return;
    }
    if (request.method === "GET" && url.pathname === "/health") {
      send(response, 200, { ok: true, rebuilding: state.rebuilding });
      return;
    }
    if (request.method === "GET" && url.pathname === "/") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(pageHtml());
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/status") {
      send(response, 200, statusNow());
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/catalog") {
      send(response, 200, legacyCatalog(engineFor(store.database, tables.data, new Date(), "UTC"), url.searchParams.get("locale") || "zh"));
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/boards") {
      send(response, 200, boards.list().map((board) => {
        const newer = newerVersion(board);
        return newer ? { ...board, template_update: newer } : board;
      }));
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
    const owned = url.pathname.match(/^\/api\/boards\/([^/]+)\/(shares|activity|upgrade|undo-upgrade)$/);
    const shared = url.pathname.match(/^\/api\/shares\/([^/]+)$/);
    if (owned || shared) {
      const body = request.method === "GET" ? {} : await readJson(request);
      const answer = owned ? await manageBoard(request.method, decodeURIComponent(owned[1]), owned[2], body, url.searchParams.get("locale") || body.locale || "zh") : manageShare(request.method, decodeURIComponent(shared[1]), body);
      if (answer === undefined) response.writeHead(404).end();
      else send(response, 200, answer);
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/export") {
      if (state.rebuilding) throw new BoardError("正在整理数据，完成后再试", 409, "rebuilding");
      const body = await readJson(request);
      const board = body.components ? body : boards.get(body.board_id);
      if (!board) throw new BoardError("仪表盘不存在", 404);
      const file = exportComponent(contextOf(store.database, board, new Date(), tables.data, engineFor, views.find, LOCAL), body);
      activity.add("export", board, { component_id: body.component_id, rows: file.rows });
      send(response, 200, file);
      return;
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
        shares.revokeBoard(id);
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
      send(response, 200, await sourceList(url.searchParams.get("locale") || "zh"));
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
    fail(response, error);
  }
});

/** Read-only links have a listener of their own: it knows no other route, and its port stays the same between starts. */
const linkServer = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const link = url.pathname.match(/^\/s\/([^/]+)(?:\/(?:api\/([a-z]+))?)?$/);
    if (link) await answerLink(request, response, url, link);
    else response.writeHead(404).end();
  } catch (error) {
    fail(response, error);
  }
});

let linksOpen = null;

/** Starts answering links, on the remembered port when it is free. Returns the address links start with. */
function openLinks() {
  linksOpen ??= (async () => {
    const listen = (wanted) => new Promise((resolve, reject) => {
      linkServer.once("error", reject);
      linkServer.listen(wanted, "127.0.0.1", () => {
        linkServer.off("error", reject);
        resolve(linkServer.address().port);
      });
    });
    const bound = await listen(shares.port).catch((error) => {
      if (!shares.port) throw error;
      return listen(0);
    });
    shares.keepPort(bound);
    return `http://127.0.0.1:${bound}`;
  })();
  linksOpen.catch(() => { linksOpen = null; });
  return linksOpen;
}

function fail(response, error) {
  if (error instanceof BoardError) send(response, error.status, { ...error.details, error: error.message, ...(error.code ? { code: error.code } : {}) });
  else if (error instanceof SyntaxError) send(response, 400, { error: "请求内容不是合法的 JSON", code: "invalid_json" });
  else send(response, 500, { error: "内部错误" });
}

server.listen(port, "127.0.0.1", () => {
  const address = server.address();
  const bound = typeof address === "object" && address ? address.port : port;
  process.stdout.write(`listening ${bound}\n`);
  if (shares.size) openLinks().catch(() => {});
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

const engines = new Map();

/** Computed cells stay usable while the records, the definitions, the minute and the board filter are the same. A comparison reads two periods, so a few are kept. */
function engineFor(database, definitions, now, timezone, board = null) {
  const key = `${store.revision}\n${tables.revision}\n${Math.floor(now.getTime() / 60_000)}\n${timezone}\n${JSON.stringify(board)}`;
  const engine = engines.get(key) ?? createEngine(database, definitions, { now, timezone, board });
  engines.delete(key);
  engines.set(key, engine);
  if (engines.size > 4) engines.delete(engines.keys().next().value);
  return engine;
}

function statusNow() {
  return { rebuilding: state.rebuilding, progress: state.progress, caught_up_at: state.caughtUpAt, history_from: state.historyFrom, following: !state.rebuilding };
}

async function sourceList(locale) {
  const live = new Map((await sourceNames(locale)).map((item) => [item.source, item]));
  const saved = new Map(store.sourceCatalog().map((item) => [item.source, item]));
  return store.database
    .prepare(`SELECT source, COUNT(*) AS conversations FROM conversations WHERE source IS NOT NULL AND source != '' GROUP BY source ORDER BY source`)
    .all()
    .map((row) => {
      const current = live.get(row.source) ?? saved.get(row.source);
      return { source: row.source, label: current?.label || row.source, fields: current?.conversation_fields ?? [], conversations: row.conversations };
    });
}

/** Links, history and template upgrades of one board. */
async function manageBoard(method, id, action, body, locale) {
  const board = boards.get(id);
  if (!board) throw new BoardError("仪表盘不存在", 404);
  const engine = () => {
    if (state.rebuilding) throw new BoardError("正在整理数据，完成后再试", 409, "rebuilding");
    return engineFor(store.database, tables.data, new Date(), board.filter.timezone || "UTC");
  };
  if (action === "shares" && method === "GET") return { shares: shares.list(id) };
  if (action === "shares" && method === "POST") {
    const origin = await openLinks();
    const { share, token: key } = shares.create(id, body);
    activity.add("share_created", board, { share_id: share.id, records: share.records });
    return { share, url: `${origin}/s/${key}` };
  }
  if (action === "activity" && method === "GET") return { items: activity.list(id) };
  if (action === "upgrade" && method === "GET") return previewUpgrade(id, { boards, engine: engine(), locale });
  if (action === "upgrade" && method === "POST") {
    const saved = applyUpgrade(id, body, { boards, engine: engine(), locale });
    activity.add("template_upgraded", saved, { from: board.template.version, to: saved.template.version, accepted: body.accepted });
    return saved;
  }
  if (action === "undo-upgrade" && method === "POST") {
    const saved = undoUpgrade(id, body, { boards });
    activity.add("template_upgrade_undone", saved, { from: board.template?.version, to: saved.template?.version });
    return saved;
  }
  return undefined;
}

function manageShare(method, id, body) {
  if (method !== "PUT" && method !== "DELETE") return undefined;
  const before = shares.get(id);
  const board = boards.get(before.board_id) ?? { id: before.board_id };
  const share = method === "PUT" ? shares.update(id, body) : shares.revoke(id);
  activity.add(method === "PUT" ? "share_changed" : "share_revoked", board, { share_id: id, ...(method === "PUT" ? { records: share.records } : {}) });
  return method === "PUT" ? { share } : {};
}

const LINK_HEADERS = { "cache-control": "no-store", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff", "x-frame-options": "DENY", "content-security-policy": "frame-ancestors 'none'" };

/** Everything behind a read-only link. The link is looked up on every request, so revoking it works at once. */
async function answerLink(request, response, url, [, token, path]) {
  for (const [name, value] of Object.entries(LINK_HEADERS)) response.setHeader(name, value);
  // Another website could point its own name at this machine; only the names in the link we gave are answered.
  if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(request.headers.host ?? "")) {
    response.writeHead(403).end();
    return;
  }
  const share = shares.find(token);
  const board = share && boards.get(share.board_id);
  if (!path) {
    if (request.method !== "GET") response.writeHead(405).end();
    else response.writeHead(board ? 200 : 404, { "content-type": "text/html; charset=utf-8" }).end(pageHtml({ shared: true, api: `/s/${token}`, gone: !board }));
    return;
  }
  if (!board) throw new BoardError("这个链接已经失效", 404, "share_not_found");
  const locale = url.searchParams.get("locale") || "zh";
  if (request.method === "GET" && path === "catalog") {
    send(response, 200, legacyCatalog(engineFor(store.database, tables.data, new Date(), "UTC"), locale));
    return;
  }
  const body = request.method === "GET" ? {} : await readJson(request);
  const answer = handleShare({
    method: request.method, path, url, share, board, body,
    database: store.database, definitions: tables.data, engineFor, views, status: statusNow(),
    names: { sources: path === "sources" ? await sourceList(locale) : [], recipes: path === "recipes" ? recipeOptions(store.database) : [] },
  });
  if (answer === undefined) {
    response.writeHead(404).end();
    return;
  }
  if (path === "export") activity.add("export", board, { share_id: share.id, component_id: body.component_id, rows: answer.rows });
  send(response, 200, answer);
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
