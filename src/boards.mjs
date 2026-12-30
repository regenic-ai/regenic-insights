import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { LIST_BASE_COLUMNS_REV, LIST_RUN_FIELDS } from "./catalog.mjs";
import { CHOICES_REV, choiceCode } from "./compute.mjs";
import { moveCostMeasure } from "./prices.mjs";
import { connectorColumns, insertConnectorColumns, migrateRecordList } from "./record-list.mjs";
import { migrateListBaseColumns, migrateListFrozenColumns, validateBoard, BoardError } from "./query.mjs";

const reservedIds = () => Object.keys(builtinBoards());
/** 1 moved list migrations out of every query and onto open. 2 turned conversation lists into record lists. 3 brings back connector columns that 2 dropped. */
export const BOARDS_REV = 3;
/** 1 stops installing the old built-in dashboards, and removes the ones nobody changed. */
export const DEFAULTS_REV = 1;

/** In tab order. */
export function builtinBoards() {
  return {
    automation: board("automation", "自动化效果", true, [
      ["runs", "运行次数", "work_runs", "run_count", "number"],
      ["completed", "成功次数", "work_runs", "completed_count", "number"],
      ["failed", "失败次数", "work_runs", "failed_count", "number"],
      ["rate", "失败率", "work_runs", "failure_rate", "number"],
      ["daily_runs", "每日运行", "work_runs", "run_count", "bar", { grain: "day", measures: ["completed_count", "failed_count"] }],
      ["tokens", "未缓存输入 · 缓存读 · 缓存写 · 输出 token", "work_runs", "uncached_input_tokens", "bar", {
        grain: "day",
        measures: ["cache_read_tokens", "cache_write_tokens", "output_tokens"],
      }],
      ["by_trigger", "按触发方式", "work_runs", "run_count", "table", { split: "trigger_kind" }],
      ["by_executor", "按执行器", "work_runs", "run_count", "table", { split: "executor_type" }],
      ["by_recipe", "按链路", "work_runs", "run_count", "table", {
        split: "recipe_id",
        measures: ["completed_count", "failed_count", "uncached_input_tokens", "cache_read_tokens", "output_tokens"],
      }],
      ["orchestration", "会话编排列表", "conversations", "orchestration", "list", {
        table: "conversations",
        columns: ["channel", "item_status", "latest_run_status", "latest_run_at", ...LIST_RUN_FIELDS, "last_activity_at", "latest_run_result"],
        sort: "last_activity_at",
        time_field: "",
      }],
    ], [
      ["runs", 0, 0, 3, 2],
      ["completed", 3, 0, 3, 2],
      ["failed", 6, 0, 3, 2],
      ["rate", 9, 0, 3, 2],
      ["daily_runs", 0, 2, 6, 5],
      ["tokens", 6, 2, 6, 5],
      ["by_trigger", 0, 7, 4, 4],
      ["by_executor", 4, 7, 4, 4],
      ["by_recipe", 8, 7, 4, 4],
      ["orchestration", 0, 11, 12, 8],
    ]),
    conversations: board("conversations", "会话响应", true, [
      ["median", "中位数", "conversations", "first_response_median", "number"],
      ["p90", "P90", "conversations", "first_response_p90", "number"],
      ["unanswered", "没有回复", "conversations", "unanswered_count", "number"],
      ["unreplied", "当前未回复", "conversations", "unreplied_count", "number"],
      ["waiting", "等待最久", "conversations", "unreplied_count", "table", { list_records: true }],
      ["by_source", "按渠道", "conversations", "first_response_median", "table", { split: "source" }],
      ["orchestration", "会话编排列表", "conversations", "orchestration", "list", { table: "conversations", columns: ["channel", "item_status", "latest_run_status", "latest_run_at", ...LIST_RUN_FIELDS, "last_activity_at", "latest_run_result"], sort: "last_activity_at", time_field: "" }],
    ], [
      ["median", 0, 0, 3, 2],
      ["p90", 3, 0, 3, 2],
      ["unanswered", 6, 0, 3, 2],
      ["unreplied", 9, 0, 3, 2],
      ["waiting", 0, 2, 6, 4],
      ["by_source", 6, 2, 6, 4],
      ["orchestration", 0, 6, 12, 8],
    ]),
  };
}

/** Boards a person can start from. They are not installed unless chosen. */
export function boardTemplates() {
  return {
    rules: { ...board("rules", "规则执行观测", false, [
      ["runs", "运行次数", "work_runs", "run_count", "number"],
      ["completed", "成功次数", "work_runs", "completed_count", "number"],
      ["failed", "失败次数", "work_runs", "failed_count", "number"],
      ["rate", "失败率", "work_runs", "failure_rate", "number"],
      ["by_recipe", "按链路", "work_runs", "run_count", "table", {
        split: "recipe_id",
        measures: ["completed_count", "failed_count", "uncached_input_tokens", "cache_read_tokens", "output_tokens"],
      }],
      ["daily_runs", "每日运行", "work_runs", "run_count", "bar", { grain: "day", measures: ["completed_count", "failed_count"] }],
      ["orchestration", "会话编排列表", "conversations", "orchestration", "list", {
        table: "conversations",
        columns: ["channel", "item_status", "latest_run_status", "latest_run_at", ...LIST_RUN_FIELDS.filter((id) => id !== "cache_write_tokens"), "last_activity_at", "latest_run_result"],
        sort: "field:failed_count",
        time_field: "",
      }],
    ], [
      ["runs", 0, 0, 3, 2],
      ["completed", 3, 0, 3, 2],
      ["failed", 6, 0, 3, 2],
      ["rate", 9, 0, 3, 2],
      ["by_recipe", 0, 2, 12, 3],
      ["daily_runs", 0, 5, 12, 5],
      ["orchestration", 0, 10, 12, 8],
    ]), builtin: false },
  };
}

/**
 * `ready` is false while the analysis database is being rebuilt; call `databaseReady` once it is done.
 * `costKept` says whether components that showed the old cost measure can read a field instead.
 */
export function openBoards(path, database, ready = true, costKept = false) {
  const saved = load(path);
  const boards = saved.boards;
  let choicesRev = saved.choices_rev;
  let rev = saved.rev;
  let defaultsRev = saved.defaults_rev;
  const records = () => (ready ? database : false);
  const before = saved.rev === 2 ? load(`${path}.before-rev-2`).boards : {};
  const migrate = () => {
    let migrated = false;
    for (const board of Object.values(boards)) {
      if (!Number.isInteger(board.revision) || board.revision < 1) {
        board.revision = 1;
        migrated = true;
      }
      if (moveCostMeasure(board, costKept)) migrated = true;
      // The rules board used to be built in. It is an ordinary board now, so it can be edited and deleted.
      if (board.builtin && !reservedIds().includes(board.id)) {
        board.builtin = false;
        migrated = true;
      }
      for (const component of board.components || []) {
        if (migrateListBaseColumns(component)) migrated = true;
        if (migrateListFrozenColumns(component, board.filter, records())) migrated = true;
        if (ready && (rev ?? 0) < BOARDS_REV && migrateRecordList(component, board.filter)) migrated = true;
        if (ready && (rev ?? 0) < BOARDS_REV && restoreConnectorColumns(component, board, before[board.id])) migrated = true;
        if ((choicesRev ?? 0) < CHOICES_REV && migrateChoiceFilters(component)) migrated = true;
      }
    }
    if ((choicesRev ?? 0) < CHOICES_REV) {
      choicesRev = CHOICES_REV;
      migrated = true;
    }
    // Lists wait for the records, so the revision only moves once they were really converted.
    if (ready && (rev ?? 0) < BOARDS_REV) {
      rev = BOARDS_REV;
      migrated = true;
    }
    if ((defaultsRev ?? 0) < DEFAULTS_REV) {
      for (const id of reservedIds()) {
        const board = boards[id];
        if (!board) continue;
        // Revision 1 means nobody saved a change. A board that was edited stays, and can be deleted.
        if (board.builtin !== false && (!Number.isInteger(board.revision) || board.revision <= 1)) delete boards[id];
        else if (board.builtin) {
          board.builtin = false;
        }
      }
      defaultsRev = DEFAULTS_REV;
      migrated = true;
    }
    return migrated;
  };
  const backup = existsSync(path) && (saved.rev ?? 0) < BOARDS_REV;
  if (backup) copyFileSync(path, `${path}.before-rev-${BOARDS_REV}`);
  let migrated = migrate();
  if (migrated) persist(path, boards, choicesRev, rev, defaultsRev);
  return {
    databaseReady() {
      ready = true;
      if (migrate()) persist(path, boards, choicesRev, rev, defaultsRev);
    },
    list() {
      return Object.values(boards);
    },
    get(id) {
      return boards[id] ? structuredClone(boards[id]) : null;
    },
    save(input, expectedRevision, requireRevision = false) {
      const current = boards[input?.id];
      const wanted = expectedRevision ?? input?.revision;
      if (current && wanted == null && requireRevision) {
        throw new BoardError("保存仪表盘要带上打开时的版本号", 428, "revision_required");
      }
      if (current && wanted !== current.revision) {
        throw new BoardError("这个仪表盘刚刚在别处改过。请重新打开后再修改", 409, "revision_conflict", { current: structuredClone(current) });
      }
      const board = validateBoard({ ...input, revision: current ? current.revision + 1 : 1, builtin: false }, records());
      boards[board.id] = board;
      persist(path, boards, choicesRev, rev, defaultsRev);
      return structuredClone(board);
    },
    /** Component filters store an option by its text, so they follow when it is renamed in its table. */
    renameOptions({ fields, names }) {
      let changed = false;
      for (const board of Object.values(boards)) {
        for (const component of board.components ?? []) {
          for (const condition of component.filter?.conditions ?? []) {
            if (!fields.includes(`${component.table}/${condition.field_id}`) || !Object.hasOwn(names, condition.value)) continue;
            condition.value = names[condition.value];
            changed = true;
          }
        }
      }
      if (changed) persist(path, boards, choicesRev, rev, defaultsRev);
    },
    /** Adds a board made from a template. The board is checked as a whole first, so a failure leaves nothing behind. */
    install(input) {
      const next = validateBoard({ ...structuredClone(input), id: newBoardId(), builtin: false, revision: 1 }, records());
      persist(path, { ...boards, [next.id]: next }, choicesRev, rev, defaultsRev);
      boards[next.id] = next;
      return structuredClone(next);
    },
    copy(id) {
      const source = boards[id];
      if (!source) throw new BoardError("仪表盘不存在", 404);
      const next = validateBoard({
        ...structuredClone(source),
        id: newBoardId(),
        title: `${source.title} 副本`,
        builtin: false,
        revision: 1,
      }, records());
      boards[next.id] = next;
      persist(path, boards, choicesRev, rev, defaultsRev);
      return structuredClone(next);
    },
    remove(id) {
      if (!boards[id]) throw new BoardError("仪表盘不存在", 404);
      delete boards[id];
      persist(path, boards, choicesRev, rev, defaultsRev);
    },
    reset(id) {
      const builtin = builtinBoards()[id];
      if (!builtin) throw new BoardError("只有内置仪表盘可以重置");
      boards[id] = { ...builtin, builtin: false, revision: (boards[id]?.revision ?? 1) + 1 };
      persist(path, boards, choicesRev, rev, defaultsRev);
      return structuredClone(boards[id]);
    },
  };
}

export { BoardError };

function board(id, title, builtin, components, layout) {
  return {
    id,
    title,
    builtin,
    revision: 1,
    filter: {
      range: { kind: "relative", preset: "last_7_days" },
      timezone: "",
    },
    components: components.map(([componentId, componentTitle, dataset, measure, presentation, extra]) => ({
      id: componentId,
      title: componentTitle,
      ...(extra?.table ? {} : { dataset, measure }),
      presentation,
      ...extra,
    })),
    layout: layout.map(([componentId, x, y, w, h]) => ({ component_id: componentId, x, y, w, h })),
  };
}

const newBoardId = () => `board_${randomBytes(8).toString("hex")}`;

/** Revision 2 forgot which connector fields a list showed. The copy made before it still knows. */
function restoreConnectorColumns(component, board, old) {
  if (component?.presentation !== "list" || component.table !== "conversations" || !Array.isArray(component.columns)) return false;
  if (component.columns.some((id) => String(id).startsWith("attr:"))) return false;
  const past = (old?.components ?? []).find((item) => item.id === component.id && item.presentation === "list" && !item.table);
  const added = past ? connectorColumns(past, old.filter ?? board.filter) : [];
  if (!added.length) return false;
  component.columns = insertConnectorColumns(component.columns, added);
  return true;
}

function migrateChoiceFilters(component) {
  if (!component?.table || !Array.isArray(component.filter?.conditions)) return false;
  let changed = false;
  for (const condition of component.filter.conditions) {
    if (typeof condition.value !== "string") continue;
    const next = choiceCode(component.table, condition.field_id, condition.value);
    if (next !== condition.value) {
      condition.value = next;
      changed = true;
    }
  }
  return changed;
}

function load(path) {
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    return {
      boards: parsed.boards && typeof parsed.boards === "object" ? parsed.boards : {},
      choices_rev: Number.isInteger(parsed.choices_rev) ? parsed.choices_rev : 0,
      rev: Number.isInteger(parsed.rev) ? parsed.rev : 0,
      defaults_rev: Number.isInteger(parsed.defaults_rev) ? parsed.defaults_rev : 0,
    };
  } catch {
    // A damaged file is set aside instead of being overwritten, so its boards can still be recovered.
    if (existsSync(path)) renameSync(path, `${path}.damaged-${Date.now()}`);
    return { boards: {}, choices_rev: 0, rev: 0, defaults_rev: 0 };
  }
}

function persist(path, boards, choicesRev = CHOICES_REV, rev = BOARDS_REV, defaultsRev = DEFAULTS_REV) {
  mkdirSync(dirname(path), { recursive: true });
  const draft = `${path}.tmp`;
  writeFileSync(draft, JSON.stringify({ rev, boards, choices_rev: choicesRev, defaults_rev: defaultsRev }));
  renameSync(draft, path);
}
