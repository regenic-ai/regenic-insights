import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { LIST_BASE_COLUMNS_REV, LIST_RUN_FIELDS } from "./catalog.mjs";
import { CHOICES_REV, choiceCode } from "./compute.mjs";
import { moveCostMeasure } from "./prices.mjs";
import { migrateRecordList } from "./record-list.mjs";
import { migrateListBaseColumns, migrateListFrozenColumns, validateBoard, BoardError } from "./query.mjs";

const reservedIds = () => Object.keys(builtinBoards());
/** 1 moved list migrations out of every query and onto open. 2 turned conversation lists into record lists. */
export const BOARDS_REV = 2;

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
  const records = () => (ready ? database : false);
  const migrate = () => {
    let migrated = false;
    for (const board of Object.values(boards)) {
      if (moveCostMeasure(board, costKept)) migrated = true;
      for (const component of board.components || []) {
        if (migrateListBaseColumns(component)) migrated = true;
        if (migrateListFrozenColumns(component, board.filter, records())) migrated = true;
        if (ready && (rev ?? 0) < BOARDS_REV && migrateRecordList(component)) migrated = true;
        if ((choicesRev ?? 0) < CHOICES_REV && migrateChoiceFilters(component)) migrated = true;
      }
    }
    if ((choicesRev ?? 0) < CHOICES_REV) {
      choicesRev = CHOICES_REV;
      migrated = true;
    }
    if ((rev ?? 0) < BOARDS_REV) {
      rev = BOARDS_REV;
      migrated = true;
    }
    return migrated;
  };
  if (existsSync(path) && (saved.rev ?? 0) < BOARDS_REV) copyFileSync(path, `${path}.before-rev-${BOARDS_REV}`);
  const migrated = migrate();
  for (const [id, builtin] of Object.entries(builtinBoards())) {
    if (!boards[id]) boards[id] = builtin;
    boards[id].id = id;
    boards[id].builtin = true;
  }
  if (migrated) persist(path, boards, choicesRev, rev);
  return {
    databaseReady() {
      ready = true;
      if (migrate()) persist(path, boards, choicesRev, rev);
    },
    list() {
      const reserved = reservedIds();
      const own = Object.values(boards).filter((board) => !reserved.includes(board.id));
      return reserved.map((id) => boards[id]).concat(own);
    },
    get(id) {
      return boards[id] ? structuredClone(boards[id]) : null;
    },
    save(input) {
      const board = validateBoard(input, records());
      if (reservedIds().includes(board.id)) {
        board.builtin = true;
      } else if (board.builtin) {
        throw new BoardError("自建仪表盘不能标记为内置");
      }
      boards[board.id] = board;
      persist(path, boards, choicesRev, rev);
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
      if (changed) persist(path, boards, choicesRev, rev);
    },
    copy(id) {
      const source = boards[id];
      if (!source) throw new BoardError("仪表盘不存在", 404);
      const next = validateBoard({
        ...structuredClone(source),
        id: `board_${randomBytes(8).toString("hex")}`,
        title: `${source.title} 副本`,
        builtin: false,
      }, records());
      boards[next.id] = next;
      persist(path, boards, choicesRev, rev);
      return structuredClone(next);
    },
    remove(id) {
      if (reservedIds().includes(id)) throw new BoardError("内置仪表盘不能删除");
      if (!boards[id]) throw new BoardError("仪表盘不存在", 404);
      delete boards[id];
      persist(path, boards, choicesRev, rev);
    },
    reset(id) {
      const builtin = builtinBoards()[id];
      if (!builtin) throw new BoardError("只有内置仪表盘可以重置");
      boards[id] = builtin;
      persist(path, boards, choicesRev, rev);
      return structuredClone(builtin);
    },
  };
}

export { BoardError };

function board(id, title, builtin, components, layout) {
  return {
    id,
    title,
    builtin,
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
    };
  } catch {
    return { boards: {}, choices_rev: 0, rev: 0 };
  }
}

function persist(path, boards, choicesRev = CHOICES_REV, rev = BOARDS_REV) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({ rev, boards, choices_rev: choicesRev }));
}
