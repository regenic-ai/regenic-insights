import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { cleanFilters, conditionsOf, emptyFilters } from "./filters.mjs";
import { BoardError } from "./shared.mjs";

const VIEWS_REV = 1;
const KINDS = ["table", "list"];
const PAGE_SIZES = [10, 20, 50, 100];
const GRAINS = ["day", "week", "month"];
const MAX_VIEWS = 200;
const MAX_COLUMNS = 40;
const MAX_SORTS = 3;

/** Checks a view against its dataset. A field that no longer exists is refused by name, so a stale view cannot be saved back unnoticed. */
export function cleanView(input, engine) {
  if (!input || typeof input !== "object") throw invalid("视图不合法");
  const table = engine.table(input.dataset_id);
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) throw invalid("视图要有名称");
  if (name.length > 60) throw invalid("视图名称最长 60 个字");
  const kind = input.kind ?? "table";
  if (kind === "pivot") throw new BoardError("透视视图还没有实现，请先用表格或记录列表", 400, "view_kind_unavailable");
  if (!KINDS.includes(kind)) throw invalid("视图类型只能是表格或记录列表");
  if ((input.visibility ?? "private") !== "private") throw new BoardError("还没有接入团队身份，视图只能保存在本机", 403, "sharing_unavailable");
  const ids = (value, label, limit) => {
    const list = value ?? [];
    if (!Array.isArray(list) || list.length > limit || list.some((id) => typeof id !== "string")) throw invalid(`${label}不合法，最多 ${limit} 个`);
    return [...new Set(list)].map((id) => engine.field(table.id, id).id);
  };
  const columns = ids(input.columns, "显示的列", MAX_COLUMNS);
  if (!columns.length) throw invalid("至少要显示一列");
  const sorts = input.sorts ?? [];
  if (!Array.isArray(sorts) || sorts.length > MAX_SORTS) throw invalid(`最多按 ${MAX_SORTS} 个字段排序`);
  const cleanSorts = sorts.map((sort) => {
    if (!["asc", "desc"].includes(sort?.direction)) throw invalid("排序方向只能是升序或降序");
    return { field_id: engine.field(table.id, sort.field_id).id, direction: sort.direction };
  });
  if (new Set(cleanSorts.map((sort) => sort.field_id)).size !== cleanSorts.length) throw invalid("同一个字段不能排序两次");
  const groupBy = ids(input.group_by, "分组字段", 2);
  if (input.page_size != null && !PAGE_SIZES.includes(input.page_size)) throw invalid("每页条数只能是 10、20、50 或 100");
  if (input.grain != null && !GRAINS.includes(input.grain)) throw invalid("时间粒度只能是日、周或月");
  if (input.time_field) {
    const field = engine.field(table.id, input.time_field);
    if (!["date", "datetime"].includes(field.type)) throw invalid(`「${field.name}」不是时间字段`);
  }
  return {
    dataset_id: table.id,
    name,
    kind,
    columns,
    filters: cleanFilters(input.filters, engine, table.id),
    sorts: cleanSorts,
    ...(groupBy.length ? { group_by: groupBy } : {}),
    ...(input.time_field ? { time_field: input.time_field } : {}),
    ...(input.grain ? { grain: input.grain } : {}),
    ...(input.page_size ? { page_size: input.page_size } : {}),
    visibility: "private",
  };
}

/** Every field a view reads, for "what stops working" lists and deleted-field hints. */
export function viewFields(view) {
  return [...new Set([...(view.columns ?? []), ...(view.sorts ?? []).map((sort) => sort.field_id), ...conditionsOf(view.filters).map((item) => item.field_id), ...(view.group_by ?? []), ...(view.time_field ? [view.time_field] : [])])];
}

/** Fields the view still names but its dataset no longer has. */
export function missingFields(view, engine) {
  const table = engine.schema.get(view.dataset_id);
  return viewFields(view).filter((id) => !table?.byId.has(id)).map((id) => ({ id, name: engine.removed[`${view.dataset_id}/${id}`] ?? "" }));
}

/**
 * Keeps a saved view readable after fields are deleted. Display columns remain as empty columns,
 * while sort, grouping, time and filter clauses that cannot be evaluated are removed.
 */
export function degradeView(view, engine) {
  const table = engine.schema.get(view.dataset_id);
  const exists = (id) => Boolean(table?.byId.has(id));
  const missing = missingFields(view, engine);
  const keepFilters = (group) => ({
    logic: group?.logic === "or" ? "or" : "and",
    items: (group?.items ?? []).flatMap((item) => {
      if (Array.isArray(item?.items)) {
        const nested = keepFilters(item);
        return nested.items.length ? [nested] : [];
      }
      return exists(item?.field_id) ? [item] : [];
    }),
  });
  return {
    ...view,
    sorts: (view.sorts ?? []).filter((item) => exists(item.field_id)),
    group_by: (view.group_by ?? []).filter(exists),
    ...(view.time_field && exists(view.time_field) ? { time_field: view.time_field } : { time_field: undefined }),
    filters: keepFilters(view.filters),
    missing_fields: missing,
  };
}

/**
 * A component that names a view takes its records from it: conditions, columns and order. The view itself never changes here.
 * What the component sets for itself, such as a sort picked in the header, only affects that component.
 */
export function withView(component, viewOf, engine = null) {
  if (!component.view_id) return component;
  const raw = viewOf(component.view_id);
  if (!raw) return { ...component, view_error: "引用的视图已经删除，请编辑组件重新选择" };
  if (raw.dataset_id !== component.table) return { ...component, view_error: "引用的视图不属于这个数据集，请编辑组件重新选择" };
  const view = engine ? degradeView(raw, engine) : raw;
  if (component.presentation !== "list") return { ...component, filters: view.filters, ...(component.time_field == null && view.time_field ? { time_field: view.time_field } : {}) };
  return {
    ...component,
    columns: view.columns,
    filters: view.filters,
    sorts: view.sorts,
    ...(component.page_size || !view.page_size ? {} : { page_size: view.page_size }),
    time_field: component.time_field ?? view.time_field ?? "",
  };
}

/** Views saved next to the boards. Every write names the revision it started from, so two windows cannot overwrite each other unnoticed. */
export function openViews(path) {
  let data = read(path);
  let revision = 0;
  const commit = (change) => {
    const next = structuredClone(data);
    const result = change(next);
    mkdirSync(dirname(path), { recursive: true });
    const draft = `${path}.tmp`;
    writeFileSync(draft, JSON.stringify(next));
    renameSync(draft, path);
    data = next;
    revision += 1;
    return structuredClone(result);
  };
  const find = (id) => {
    const view = data.views.find((item) => item.id === id);
    if (!view) throw new BoardError("这个视图已经不存在", 404, "view_not_found");
    return view;
  };
  const checkRevision = (view, wanted) => {
    if (!Number.isInteger(wanted)) throw new BoardError("保存视图要带上打开时的版本号", 428, "revision_required");
    if (wanted !== view.revision) throw new BoardError("这个视图刚刚在别处改过。请重新打开后再修改", 409, "revision_conflict", { current: structuredClone(view) });
  };
  const checkName = (view, except) => {
    if (data.views.some((item) => item.id !== except && item.dataset_id === view.dataset_id && item.name === view.name)) throw invalid(`这个数据集已经有一个叫「${view.name}」的视图`);
  };
  return {
    get revision() {
      return revision;
    },
    list(datasetId) {
      return structuredClone(datasetId ? data.views.filter((view) => view.dataset_id === datasetId) : data.views);
    },
    /** Null when the view does not exist, for components that still name it. */
    find: (id) => data.views.find((item) => item.id === id) ?? null,
    get: (id) => structuredClone(find(id)),
    create(input, engine) {
      const view = cleanView(input, engine);
      if (data.views.length >= MAX_VIEWS) throw invalid(`最多保存 ${MAX_VIEWS} 个视图`);
      checkName(view);
      return commit((next) => {
        const made = { id: `view_${randomBytes(6).toString("hex")}`, ...view, revision: 1 };
        next.views.push(made);
        return made;
      });
    },
    update(id, input, wanted, engine) {
      const old = find(id);
      checkRevision(old, wanted);
      if (input.dataset_id != null && input.dataset_id !== old.dataset_id) throw invalid("视图不能换到另一个数据集");
      const view = cleanView({ ...input, dataset_id: old.dataset_id }, engine);
      checkName(view, id);
      return commit((next) => {
        const at = next.views.findIndex((item) => item.id === id);
        next.views[at] = { id, ...view, revision: old.revision + 1 };
        return next.views[at];
      });
    },
    remove(id, wanted) {
      checkRevision(find(id), wanted);
      commit((next) => {
        next.views = next.views.filter((item) => item.id !== id);
      });
    },
    /** Conditions store an option by its text, so they follow when it is renamed in its table. */
    renameOptions({ fields, names }) {
      const renamed = (value) => (typeof value === "string" && Object.hasOwn(names, value) ? names[value] : value);
      const hit = (view) => conditionsOf(view.filters).filter((item) => fields.includes(`${view.dataset_id}/${item.field_id}`) && [item.value].flat().some((value) => renamed(value) !== value));
      if (!data.views.some((view) => hit(view).length)) return;
      commit((next) => {
        for (const view of next.views) {
          const found = hit(view);
          for (const item of found) item.value = Array.isArray(item.value) ? item.value.map(renamed) : renamed(item.value);
          if (found.length) view.revision += 1;
        }
      });
    },
  };
}

/** A damaged file is set aside instead of being overwritten. */
function read(path) {
  if (!existsSync(path)) return { rev: VIEWS_REV, views: [] };
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    if (!Array.isArray(parsed.views)) throw new Error("views");
    return { rev: VIEWS_REV, views: parsed.views.filter((view) => view?.id && view.dataset_id).map((view) => ({ ...view, filters: view.filters ?? emptyFilters(), revision: Number.isInteger(view.revision) ? view.revision : 1 })) };
  } catch {
    try {
      renameSync(path, `${path}.damaged-${Date.now()}`);
    } catch {
      // The original stays where it is; the next save replaces it.
    }
    return { rev: VIEWS_REV, views: [] };
  }
}

function invalid(message) {
  return new BoardError(message, 400, "invalid_view");
}
