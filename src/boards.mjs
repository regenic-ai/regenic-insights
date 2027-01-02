import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync } from "node:fs";
import { LIST_BASE_COLUMNS_REV, LIST_RUN_FIELDS } from "./catalog.mjs";
import { CHOICES_REV, choiceCode } from "./compute.mjs";
import { readJsonFile, writeJsonFile } from "./files.mjs";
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
  let boards = saved.boards;
  /** Where installed boards came from: the template as it was, the last upgrade and what was picked in it. */
  let origins = saved.origins;
  let choicesRev = saved.choices_rev;
  let rev = saved.rev;
  let defaultsRev = saved.defaults_rev;
  const records = () => (ready ? database : false);
  const before = saved.rev === 2 ? load(`${path}.before-rev-2`).boards : {};
  const write = (nextBoards = boards, nextOrigins = origins) => {
    writeJsonFile(path, { rev, boards: nextBoards, choices_rev: choicesRev, defaults_rev: defaultsRev, ...(Object.keys(nextOrigins).length ? { origins: nextOrigins } : {}) });
    boards = nextBoards;
    origins = nextOrigins;
  };
  /** Clicked groups belong to one look at a board, not to the board. */
  const settled = (input) => {
    const board = validateBoard(input, records());
    delete board.filter.selections;
    return board;
  };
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
  if (migrate()) write();
  const find = (id) => {
    if (!Object.hasOwn(boards, id)) throw new BoardError("仪表盘不存在", 404);
    return boards[id];
  };
  const checkRevision = (current, wanted) => {
    if (wanted !== current.revision) throw new BoardError("这个仪表盘刚刚在别处改过。请重新打开后再修改", 409, "revision_conflict", { current: structuredClone(current) });
  };
  return {
    databaseReady() {
      ready = true;
      if (migrate()) write();
    },
    list() {
      return Object.values(boards);
    },
    get(id) {
      return Object.hasOwn(boards, id) ? structuredClone(boards[id]) : null;
    },
    save(input, expectedRevision, requireRevision = false) {
      const current = Object.hasOwn(boards, input?.id) ? boards[input.id] : null;
      const wanted = expectedRevision ?? input?.revision;
      if (current && wanted == null && requireRevision) {
        throw new BoardError("保存仪表盘要带上打开时的版本号", 428, "revision_required");
      }
      if (current) checkRevision(current, wanted);
      // Which template a board came from is not for the page to say.
      const board = settled({ ...input, template: current?.template, revision: current ? current.revision + 1 : 1, builtin: false });
      write({ ...boards, [board.id]: board });
      return structuredClone(board);
    },
    /** Component filters and slicers store an option by its text, so they follow when it is renamed in its table. */
    renameOptions({ fields, names }) {
      let changed = false;
      const next = structuredClone(boards);
      for (const board of Object.values(next)) {
        for (const component of board.components ?? []) {
          for (const condition of component.filter?.conditions ?? []) {
            if (!fields.includes(`${component.table}/${condition.field_id}`) || !Object.hasOwn(names, condition.value)) continue;
            condition.value = names[condition.value];
            changed = true;
          }
        }
        for (const slicer of board.filter?.slicers ?? []) {
          if (!fields.includes(`${slicer.dataset_id}/${slicer.field_id}`) || !slicer.values.some((value) => Object.hasOwn(names, value))) continue;
          slicer.values = [...new Set(slicer.values.map((value) => (Object.hasOwn(names, value) ? names[value] : value)))];
          changed = true;
        }
      }
      if (changed) write(next);
    },
    /** Adds a board made from a template. The board is checked as a whole first, so a failure leaves nothing behind. */
    install(input, { locale } = {}) {
      const next = settled({ ...structuredClone(input), id: newBoardId(), builtin: false, revision: 1 });
      const baseline = { filter: next.filter, components: next.components, layout: next.layout };
      write({ ...boards, [next.id]: next }, next.template ? { ...origins, [next.id]: structuredClone({ baseline, ...(locale ? { locale } : {}) }) } : origins);
      return structuredClone(next);
    },
    /** A board as it would be stored, without storing it. */
    settle: (input) => settled({ title: "x", ...structuredClone(input), id: "x" }),
    origin: (id) => structuredClone(origins[id] ?? {}),
    /** Saves the board and what is known about its template together, or neither. */
    upgrade(input, expectedRevision, origin) {
      const current = find(input.id);
      if (expectedRevision == null) throw new BoardError("保存仪表盘要带上打开时的版本号", 428, "revision_required");
      checkRevision(current, expectedRevision);
      const board = settled({ ...input, revision: current.revision + 1, builtin: false });
      write({ ...boards, [board.id]: board }, { ...origins, [board.id]: structuredClone(origin) });
      return structuredClone(board);
    },
    copy(id) {
      const source = find(id);
      const next = settled({
        ...structuredClone(source),
        id: newBoardId(),
        title: `${source.title} 副本`,
        builtin: false,
        revision: 1,
      });
      // The copy can be upgraded on its own, but the upgrades of the original are not its history.
      const { baseline, locale } = origins[id] ?? {};
      write({ ...boards, [next.id]: next }, baseline ? { ...origins, [next.id]: structuredClone({ baseline, ...(locale ? { locale } : {}) }) } : origins);
      return structuredClone(next);
    },
    remove(id) {
      find(id);
      const { [id]: _board, ...rest } = boards;
      const { [id]: _origin, ...others } = origins;
      write(rest, others);
    },
    reset(id) {
      const builtin = builtinBoards()[id];
      if (!builtin) throw new BoardError("只有内置仪表盘可以重置");
      const { [id]: _origin, ...others } = origins;
      write({ ...boards, [id]: { ...builtin, builtin: false, revision: (boards[id]?.revision ?? 1) + 1 } }, others);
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

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

function load(path) {
  const parsed = readJsonFile(path, {}, isObject);
  const number = (value) => (Number.isInteger(value) ? value : 0);
  return {
    boards: isObject(parsed.boards) ? parsed.boards : {},
    origins: isObject(parsed.origins) ? parsed.origins : {},
    choices_rev: number(parsed.choices_rev),
    rev: number(parsed.rev),
    defaults_rev: number(parsed.defaults_rev),
  };
}
