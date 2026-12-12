import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

const SCHEMA_VERSION = "2";
const TERMINAL = new Set(["completed", "failed", "cancelled"]);

const SCHEMA = `
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
  CREATE TABLE applied (
    kind TEXT NOT NULL,
    record_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    PRIMARY KEY (kind, record_id)
  );
  CREATE TABLE messages (
    record_id TEXT PRIMARY KEY,
    thread_id TEXT,
    source TEXT,
    actor_id TEXT,
    occurred_at TEXT,
    direction TEXT,
    record_class TEXT
  );
  CREATE TABLE conversations (
    thread_id TEXT PRIMARY KEY,
    display_name TEXT,
    source TEXT,
    last_activity_at TEXT,
    attributes_json TEXT,
    first_inbound_at TEXT,
    first_response_at TEXT,
    first_response_ms INTEGER,
    last_direction TEXT,
    is_unreplied INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE work_items (
    id TEXT PRIMARY KEY,
    thread_id TEXT,
    recipe_id TEXT,
    unit_kind TEXT,
    status TEXT,
    created_at TEXT,
    updated_at TEXT
  );
  CREATE TABLE work_runs (
    id TEXT PRIMARY KEY,
    work_item_id TEXT,
    recipe_id TEXT,
    executor_type TEXT,
    trigger_kind TEXT,
    status TEXT,
    created_at TEXT,
    updated_at TEXT,
    result_summary TEXT,
    input_tokens INTEGER,
    uncached_input_tokens INTEGER,
    cache_read_tokens INTEGER,
    cache_write_tokens INTEGER,
    output_tokens INTEGER,
    cost_amount TEXT,
    cost_currency TEXT,
    model TEXT,
    ended_at TEXT,
    ended_at_approximate INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE work_run_states (
    run_id TEXT NOT NULL,
    status TEXT NOT NULL,
    at TEXT NOT NULL,
    seq TEXT NOT NULL,
    PRIMARY KEY (run_id, seq)
  );
  CREATE TABLE deliveries (
    id TEXT PRIMARY KEY,
    work_item_id TEXT,
    recipe_id TEXT,
    kind TEXT,
    status TEXT,
    attempts INTEGER,
    created_at TEXT,
    updated_at TEXT
  );
  CREATE TABLE source_names (
    source TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    fields_json TEXT NOT NULL
  );
  CREATE TABLE recipes (
    id TEXT PRIMARY KEY,
    name TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT
  );
`;

export function openStore(path) {
  mkdirSync(dirname(path), { recursive: true });
  const database = new DatabaseSync(path);
  database.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;`);
  // A rebuild can be killed after it drops the tables and before it records the version.
  // Creating the schema again then crashes on "table meta already exists", and the app never listens.
  if (readMeta(database, "schema_version") !== SCHEMA_VERSION) {
    reset(database);
  }
  ensureRunTokenColumns(database);
  ensureSourceNames(database);
  ensureRecipes(database);
  ensureApplied(database);
  database.exec(INDEXES);
  let revision = 0;
  return {
    database,
    /** Bumps whenever stored rows change, so callers can cache query results. */
    get revision() {
      return revision;
    },
    apply(change, options = {}) {
      applyChange(database, change, options);
      revision += 1;
    },
    /** One transaction per page: the rows and the saved feed position commit together. */
    applyBatch(changes, options = {}, meta = {}) {
      database.exec("BEGIN IMMEDIATE");
      try {
        for (const change of changes ?? []) applyChange(database, change, options);
        for (const [key, value] of Object.entries(meta)) writeMeta(database, key, value);
        database.exec("COMMIT");
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
      if ((changes ?? []).length > 0) revision += 1;
    },
    reset() {
      reset(database);
      revision += 1;
    },
    meta(key) {
      return readMeta(database, key);
    },
    setMeta(key, value) {
      writeMeta(database, key, value);
    },
    rememberSources(sources) {
      const write = database.prepare(`
        INSERT INTO source_names (source, label, fields_json) VALUES (?, ?, ?)
        ON CONFLICT(source) DO UPDATE SET label = excluded.label, fields_json = excluded.fields_json
      `);
      for (const item of sources ?? []) {
        if (!item || typeof item.source !== "string" || !item.source.trim()) continue;
        const fields = Array.isArray(item.conversation_fields) ? item.conversation_fields
          : Array.isArray(item.fields) ? item.fields : [];
        write.run(
          item.source,
          typeof item.label === "string" && item.label.trim() ? item.label.trim() : item.source,
          JSON.stringify(fields.filter((field) => field && typeof field.key === "string")),
        );
      }
    },
    sourceCatalog() {
      return database.prepare(`SELECT source, label, fields_json FROM source_names ORDER BY source`).all()
        .map((row) => ({
          source: row.source,
          label: row.label || row.source,
          conversation_fields: parseFields(row.fields_json),
        }));
    },
  };
}

const INDEXES = `
  CREATE INDEX IF NOT EXISTS messages_thread_idx ON messages (thread_id, occurred_at);
  CREATE INDEX IF NOT EXISTS messages_occurred_idx ON messages (occurred_at);
  CREATE INDEX IF NOT EXISTS conversations_activity_idx ON conversations (last_activity_at DESC, thread_id);
  CREATE INDEX IF NOT EXISTS conversations_source_idx ON conversations (source, last_activity_at DESC, thread_id);
  CREATE INDEX IF NOT EXISTS conversations_inbound_idx ON conversations (first_inbound_at);
  CREATE INDEX IF NOT EXISTS work_items_thread_idx ON work_items (thread_id, updated_at);
  CREATE INDEX IF NOT EXISTS work_runs_item_idx ON work_runs (work_item_id, created_at);
  CREATE INDEX IF NOT EXISTS work_runs_created_idx ON work_runs (created_at);
`;

/** Older files kept one row per change. Keep only the last applied position per record. */
function ensureApplied(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS applied (
      kind TEXT NOT NULL,
      record_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      PRIMARY KEY (kind, record_id)
    )
  `);
  const old = database.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'seen'`).get();
  if (!old) return;
  database.exec(`
    BEGIN;
    INSERT OR REPLACE INTO applied (kind, record_id, seq)
      SELECT kind, record_id, MAX(CAST(seq AS INTEGER)) FROM seen GROUP BY kind, record_id;
    DROP TABLE seen;
    COMMIT;
  `);
}

function ensureSourceNames(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS source_names (
      source TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      fields_json TEXT NOT NULL
    )
  `);
}

/**
 * Recipe names arrived after the first files were built. A file without the table
 * never received recipe changes, so it reads the snapshot again.
 */
function ensureRecipes(database) {
  const present = database.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'recipes'`).get();
  if (present) return;
  database.exec(`
    CREATE TABLE recipes (
      id TEXT PRIMARY KEY,
      name TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT
    )
  `);
  database.prepare(`DELETE FROM meta WHERE key = 'epoch'`).run();
}

function parseFields(raw) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((field) => field && typeof field.key === "string") : [];
  } catch {
    return [];
  }
}

function ensureRunTokenColumns(database) {
  const names = new Set(database.prepare("PRAGMA table_info(work_runs)").all().map((row) => row.name));
  for (const name of ["uncached_input_tokens", "cache_read_tokens", "cache_write_tokens"]) {
    if (!names.has(name)) database.exec(`ALTER TABLE work_runs ADD COLUMN ${name} INTEGER`);
  }
}

function reset(database) {
  database.exec(`
    DROP TABLE IF EXISTS seen;
    DROP TABLE IF EXISTS applied;
    DROP TABLE IF EXISTS messages;
    DROP TABLE IF EXISTS conversations;
    DROP TABLE IF EXISTS work_items;
    DROP TABLE IF EXISTS work_runs;
    DROP TABLE IF EXISTS work_run_states;
    DROP TABLE IF EXISTS deliveries;
    DROP TABLE IF EXISTS source_names;
    DROP TABLE IF EXISTS recipes;
    DROP TABLE IF EXISTS meta;
  `);
  database.exec(SCHEMA);
  database.exec(INDEXES);
  writeMeta(database, "schema_version", SCHEMA_VERSION);
}

function applyChange(database, change, options) {
  const seq = Number(change.seq) || 0;
  const known = database
    .prepare(`SELECT seq FROM applied WHERE kind = ? AND record_id = ?`)
    .get(change.kind, change.record_id);
  if (known && seq <= known.seq) return;
  database.prepare(`
    INSERT INTO applied (kind, record_id, seq) VALUES (?, ?, ?)
    ON CONFLICT(kind, record_id) DO UPDATE SET seq = excluded.seq
  `).run(change.kind, change.record_id, seq);
  const record = change.record ?? {};
  if (change.kind === "message") applyMessage(database, change, record);
  else if (change.kind === "conversation") applyConversation(database, change, record);
  else if (change.kind === "work_item") applyRow(database, "work_items", change, record, [
    "thread_id", "recipe_id", "unit_kind", "status", "created_at", "updated_at",
  ]);
  else if (change.kind === "work_run") applyRun(database, change, record, options.fromSnapshot === true);
  else if (change.kind === "delivery") applyRow(database, "deliveries", change, record, [
    "work_item_id", "recipe_id", "kind", "status", "attempts", "created_at", "updated_at",
  ]);
  else if (change.kind === "recipe") applyRecipe(database, change, record);
}

function applyRecipe(database, change, record) {
  if (change.op === "delete") {
    database.prepare(`DELETE FROM recipes WHERE id = ?`).run(change.record_id);
    return;
  }
  database.prepare(`
    INSERT INTO recipes (id, name, enabled, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, enabled = excluded.enabled, updated_at = excluded.updated_at
  `).run(
    change.record_id,
    typeof record.name === "string" && record.name.trim() ? record.name.trim() : null,
    record.enabled === false ? 0 : 1,
    typeof record.updated_at === "string" ? record.updated_at : null,
  );
}

function applyMessage(database, change, record) {
  const previous = database
    .prepare(`SELECT thread_id FROM messages WHERE record_id = ?`)
    .get(change.record_id);
  const threads = new Set();
  if (previous?.thread_id) threads.add(previous.thread_id);
  const keep = change.op === "upsert" && record.record_class === "utterance";
  if (!keep) {
    database.prepare(`DELETE FROM messages WHERE record_id = ?`).run(change.record_id);
  } else {
    if (record.thread_id) threads.add(record.thread_id);
    database.prepare(`
      INSERT INTO messages (record_id, thread_id, source, actor_id, occurred_at, direction, record_class)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(record_id) DO UPDATE SET
        thread_id = excluded.thread_id,
        source = excluded.source,
        actor_id = excluded.actor_id,
        occurred_at = excluded.occurred_at,
        direction = excluded.direction,
        record_class = excluded.record_class
    `).run(
      change.record_id,
      record.thread_id ?? null,
      record.source ?? null,
      record.actor_id ?? null,
      record.occurred_at ?? null,
      record.direction ?? null,
      record.record_class ?? null,
    );
  }
  for (const threadId of threads) recomputeConversation(database, threadId);
}

function applyConversation(database, change, record) {
  if (change.op === "delete") {
    database.prepare(`DELETE FROM messages WHERE thread_id = ?`).run(change.record_id);
    database.prepare(`DELETE FROM conversations WHERE thread_id = ?`).run(change.record_id);
    return;
  }
  database.prepare(`
    INSERT INTO conversations (thread_id, display_name, source, last_activity_at, attributes_json)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(thread_id) DO UPDATE SET
      display_name = excluded.display_name,
      source = excluded.source,
      last_activity_at = excluded.last_activity_at,
      attributes_json = excluded.attributes_json
  `).run(
    change.record_id,
    record.display_name ?? null,
    record.source ?? null,
    record.last_activity_at ?? null,
    attributesJson(record.attributes),
  );
}

function attributesJson(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const attributes = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string" && item.trim()) attributes[key] = item.trim();
  }
  return Object.keys(attributes).length ? JSON.stringify(attributes) : null;
}

function tokenCount(value) {
  return Number.isInteger(value) && value >= 0 ? value : null;
}

function textOrNull(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function applyRun(database, change, record, fromSnapshot) {
  if (change.op === "delete") {
    database.prepare(`DELETE FROM work_runs WHERE id = ?`).run(change.record_id);
    database.prepare(`DELETE FROM work_run_states WHERE run_id = ?`).run(change.record_id);
    return;
  }
  const previous = database
    .prepare(`SELECT status, ended_at, ended_at_approximate FROM work_runs WHERE id = ?`)
    .get(change.record_id);
  const status = record.status ?? null;
  const terminal = TERMINAL.has(status);
  let endedAt = previous?.ended_at ?? null;
  let approximate = previous?.ended_at_approximate ?? 0;
  if (terminal && (endedAt == null || approximate === 1)) {
    if (fromSnapshot) {
      endedAt = record.updated_at ?? change.at;
      approximate = 1;
    } else if (previous && previous.status !== status) {
      endedAt = change.at;
      approximate = 0;
    } else if (!previous) {
      endedAt = fromSnapshot ? record.updated_at ?? change.at : change.at;
      approximate = fromSnapshot ? 1 : 0;
    }
  }
  database.prepare(`
    INSERT INTO work_runs (
      id, work_item_id, recipe_id, executor_type, trigger_kind, status,
      created_at, updated_at, result_summary, uncached_input_tokens, cache_read_tokens,
      cache_write_tokens, output_tokens, ended_at, ended_at_approximate
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      work_item_id = excluded.work_item_id,
      recipe_id = excluded.recipe_id,
      executor_type = excluded.executor_type,
      trigger_kind = excluded.trigger_kind,
      status = excluded.status,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      result_summary = excluded.result_summary,
      uncached_input_tokens = excluded.uncached_input_tokens,
      cache_read_tokens = excluded.cache_read_tokens,
      cache_write_tokens = excluded.cache_write_tokens,
      output_tokens = excluded.output_tokens,
      ended_at = excluded.ended_at,
      ended_at_approximate = excluded.ended_at_approximate
  `).run(
    change.record_id,
    record.work_item_id ?? null,
    record.recipe_id ?? null,
    record.executor_type ?? null,
    record.trigger_kind ?? null,
    status,
    record.created_at ?? null,
    record.updated_at ?? null,
    textOrNull(record.result_summary),
    tokenCount(record.uncached_input_tokens),
    tokenCount(record.cache_read_tokens),
    tokenCount(record.cache_write_tokens),
    tokenCount(record.output_tokens),
    endedAt,
    approximate,
  );
  if (!previous || previous.status !== status) {
    database.prepare(`
      INSERT OR IGNORE INTO work_run_states (run_id, status, at, seq) VALUES (?, ?, ?, ?)
    `).run(change.record_id, status ?? "", endedAt ?? change.at, String(change.seq));
  }
}

function applyRow(database, table, change, record, fields) {
  const idColumn = "id";
  if (change.op === "delete") {
    database.prepare(`DELETE FROM ${table} WHERE ${idColumn} = ?`).run(change.record_id);
    return;
  }
  const columns = [idColumn, ...fields];
  const values = [change.record_id, ...fields.map((field) => record[field] ?? null)];
  database.prepare(`
    INSERT INTO ${table} (${columns.join(", ")})
    VALUES (${columns.map(() => "?").join(", ")})
    ON CONFLICT(${idColumn}) DO UPDATE SET
      ${fields.map((field) => `${field} = excluded.${field}`).join(", ")}
  `).run(...values);
}

function recomputeConversation(database, threadId) {
  if (!threadId) return;
  database.prepare(`
    INSERT INTO conversations (thread_id) VALUES (?)
    ON CONFLICT(thread_id) DO NOTHING
  `).run(threadId);
  const rows = database.prepare(`
    SELECT occurred_at, direction
    FROM messages
    WHERE thread_id = ? AND record_class = 'utterance'
    ORDER BY occurred_at, record_id
  `).all(threadId);
  const firstInbound = rows.find((row) => row.direction === "inbound");
  const firstResponse = firstInbound
    ? rows.find((row) => row.direction === "outbound" && row.occurred_at >= firstInbound.occurred_at)
    : undefined;
  const last = rows.at(-1);
  const firstResponseMs = firstInbound?.occurred_at && firstResponse?.occurred_at
    ? Date.parse(firstResponse.occurred_at) - Date.parse(firstInbound.occurred_at)
    : null;
  database.prepare(`
    UPDATE conversations
    SET first_inbound_at = ?,
        first_response_at = ?,
        first_response_ms = ?,
        last_direction = ?,
        is_unreplied = ?
    WHERE thread_id = ?
  `).run(
    firstInbound?.occurred_at ?? null,
    firstResponse?.occurred_at ?? null,
    Number.isFinite(firstResponseMs) ? firstResponseMs : null,
    last?.direction ?? null,
    last?.direction === "inbound" ? 1 : 0,
    threadId,
  );
}

function readMeta(database, key) {
  try {
    return database.prepare(`SELECT value FROM meta WHERE key = ?`).get(key)?.value ?? null;
  } catch {
    return null;
  }
}

function writeMeta(database, key, value) {
  database.prepare(`
    INSERT INTO meta (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}

export function isTerminal(status) {
  return TERMINAL.has(status);
}
