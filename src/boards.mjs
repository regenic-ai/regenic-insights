import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { LIST_BASE_COLUMNS_REV, LIST_RUN_FIELDS } from "./catalog.mjs";
import { moveCostMeasure } from "./prices.mjs";
import { migrateListBaseColumns, migrateListFrozenColumns, validateBoard, BoardError } from "./query.mjs";

const RESERVED = new Set(["automation", "conversations", "rules"]);

/** In tab order. */
export function builtinBoards() {
  return {
    automation: board("automation", "自动化效果", true, [
      ["runs", "运行次数", "work_runs", "run_count", "number"],
      ["rate", "失败率", "work_runs", "failure_rate", "number"],
      ["daily_runs", "每日趋势", "work_runs", "run_count", "bar", { grain: "day" }],
      ["tokens", "未缓存输入 · 缓存读 · 缓存写 · 输出 token", "work_runs", "uncached_input_tokens", "bar", {
        grain: "day",
        measures: ["cache_read_tokens", "cache_write_tokens", "output_tokens"],
      }],
      ["by_trigger", "按触发方式", "work_runs", "run_count", "table", { split: "trigger_kind" }],
      ["by_executor", "按执行器", "work_runs", "run_count", "table", { split: "executor_type" }],
      ["by_recipe", "按链路", "work_runs", "run_count", "table", { split: "recipe_id" }],
    ], [
      ["runs", 0, 0, 6, 2],
      ["rate", 6, 0, 6, 2],
      ["daily_runs", 0, 2, 6, 5],
      ["tokens", 6, 2, 6, 5],
      ["by_trigger", 0, 7, 4, 4],
      ["by_executor", 4, 7, 4, 4],
      ["by_recipe", 8, 7, 4, 4],
    ]),
    conversations: board("conversations", "会话响应", true, [
      ["median", "中位数", "conversations", "first_response_median", "number"],
      ["p90", "P90", "conversations", "first_response_p90", "number"],
      ["unanswered", "没有回复", "conversations", "unanswered_count", "number"],
      ["unreplied", "当前未回复", "conversations", "unreplied_count", "number"],
      ["waiting", "等待最久", "conversations", "unreplied_count", "table", { list_records: true }],
      ["by_source", "按渠道", "conversations", "first_response_median", "table", { split: "source" }],
      ["orchestration", "会话编排列表", "conversations", "orchestration", "list", { sort: "last_activity", table_fields: [...LIST_RUN_FIELDS], base_columns_rev: LIST_BASE_COLUMNS_REV }],
    ], [
      ["median", 0, 0, 3, 2],
      ["p90", 3, 0, 3, 2],
      ["unanswered", 6, 0, 3, 2],
      ["unreplied", 9, 0, 3, 2],
      ["waiting", 0, 2, 6, 4],
      ["by_source", 6, 2, 6, 4],
      ["orchestration", 0, 6, 12, 8],
    ]),
    rules: board("rules", "规则执行观测", true, [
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
        sort: "field:failed_count",
        table_fields: LIST_RUN_FIELDS.filter((id) => id !== "cache_write_tokens"),
        base_columns_rev: LIST_BASE_COLUMNS_REV,
      }],
    ], [
      ["runs", 0, 0, 3, 2],
      ["completed", 3, 0, 3, 2],
      ["failed", 6, 0, 3, 2],
      ["rate", 9, 0, 3, 2],
      ["by_recipe", 0, 2, 12, 3],
      ["daily_runs", 0, 5, 12, 5],
      ["orchestration", 0, 10, 12, 8],
    ]),
  };
}

/**
 * `ready` is false while the analysis database is being rebuilt; call `databaseReady` once it is done.
 * `costKept` says whether components that showed the old cost measure can read a field instead.
 */
export function openBoards(path, database, ready = true, costKept = false) {
  const boards = load(path);
  const records = () => (ready ? database : false);
  const migrate = () => {
    let migrated = false;
    for (const board of Object.values(boards)) {
      if (moveCostMeasure(board, costKept)) migrated = true;
      for (const component of board.components || []) {
        if (migrateListBaseColumns(component)) migrated = true;
        if (migrateListFrozenColumns(component, board.filter, records())) migrated = true;
      }
    }
    return migrated;
  };
  const migrated = migrate();
  for (const [id, builtin] of Object.entries(builtinBoards())) {
    if (!boards[id]) boards[id] = builtin;
    boards[id].id = id;
    boards[id].builtin = true;
  }
  if (migrated) persist(path, boards);
  return {
    databaseReady() {
      ready = true;
      if (migrate()) persist(path, boards);
    },
    list() {
      const own = Object.values(boards).filter((board) => !RESERVED.has(board.id));
      return [...RESERVED].map((id) => boards[id]).concat(own);
    },
    get(id) {
      return boards[id] ? structuredClone(boards[id]) : null;
    },
    save(input) {
      const board = validateBoard(input, records());
      if (RESERVED.has(board.id)) {
        board.builtin = true;
      } else if (board.builtin) {
        throw new BoardError("自建仪表盘不能标记为内置");
      }
      boards[board.id] = board;
      persist(path, boards);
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
      if (changed) persist(path, boards);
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
      persist(path, boards);
      return structuredClone(next);
    },
    remove(id) {
      if (RESERVED.has(id)) throw new BoardError("内置仪表盘不能删除");
      if (!boards[id]) throw new BoardError("仪表盘不存在", 404);
      delete boards[id];
      persist(path, boards);
    },
    reset(id) {
      const builtin = builtinBoards()[id];
      if (!builtin) throw new BoardError("只有内置仪表盘可以重置");
      boards[id] = builtin;
      persist(path, boards);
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
      dataset,
      measure,
      presentation,
      ...extra,
    })),
    layout: layout.map(([componentId, x, y, w, h]) => ({ component_id: componentId, x, y, w, h })),
  };
}

function load(path) {
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    return parsed.boards && typeof parsed.boards === "object" ? parsed.boards : {};
  } catch {
    return {};
  }
}

function persist(path, boards) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({ boards }));
}
