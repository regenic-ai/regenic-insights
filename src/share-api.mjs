import { exportComponent } from "./export.mjs";
import { abilities, allow } from "./permissions.mjs";
import { contextOf, queryBoard, queryDetail, queryList } from "./query.mjs";
import { cleanSelections, slicerValues } from "./selections.mjs";
import { BoardError } from "./shared.mjs";

/**
 * Answers a read-only link. The board always comes from what the owner saved: components sent by the caller are ignored,
 * and filters the owner set can be narrowed but not lifted.
 */
export function handleShare({ method, path, url, body, share, board, database, definitions, engineFor, views, names, status }) {
  const access = { kind: "share", id: share.id, board_id: share.board_id, records: share.records };
  allow(access, "view", board.id);
  const now = new Date();
  const asked = () => ({ ...board, filter: narrowed(board, body.filter) });
  const engine = () => engineFor(database, definitions, now, body.timezone || board.filter.timezone || "UTC");
  if (method === "GET") {
    if (path === "status") return status;
    if (path === "boards") return [{ ...board, filter: { ...board.filter }, access: abilities(access) }];
    if (path === "sources") return names.sources.map(({ source, label }) => ({ source, label, fields: [] })).filter((item) => !board.filter.channel || item.source === board.filter.channel);
    if (path === "recipes") return names.recipes.filter((item) => !board.filter.recipe_id || item.recipe_id === board.filter.recipe_id).map(({ recipe_id, name, deleted }) => ({ recipe_id, name, deleted }));
    if (path === "tables") return { tables: usedTables(board, engine()) };
    if (path === "views") return { views: [] };
    if (path === "slicer") {
      const slicer = (board.filter.slicers ?? []).find((item) => item.dataset_id === url.searchParams.get("dataset_id") && item.field_id === url.searchParams.get("field_id"));
      if (!slicer) throw new BoardError("这个仪表盘没有这个切片器", 403, "forbidden");
      const found = slicerValues(engine(), slicer.dataset_id, slicer.field_id, url.searchParams.get("search") ?? "", slicer.values.length ? Infinity : undefined);
      const values = slicer.values.length ? found.values.filter((item) => slicer.values.includes(item.key)) : found.values;
      return { ...found, values, total: slicer.values.length ? values.length : found.total };
    }
    return undefined;
  }
  if (method !== "POST") return undefined;
  if (status.rebuilding && ["query", "detail", "list", "export"].includes(path)) return { rebuilding: true, components: [], items: [], rows: [], total: 0 };
  // Searching a list would tell more than the list shows, so it needs the same permission as opening its records.
  const pages = access.records ? body.list_views : Object.fromEntries(Object.entries(body.list_views ?? {}).map(([id, view]) => [id, { offset: view?.offset }]));
  const page = { component_id: body.component_id, offset: body.offset, ...(access.records ? { filters: body.filters } : {}) };
  if (path === "query") return queryBoard(database, { ...asked(), list_views: pages }, now, definitions, engineFor, views.find, access);
  if (path === "list") return queryList(database, asked(), page, now, definitions, engineFor, views.find, access);
  if (path === "detail") return queryDetail(database, asked(), { component_id: body.component_id, key: body.key, series_key: body.series_key, column_key: body.column_key, search: body.search, offset: body.offset, limit: body.limit }, now, definitions, engineFor, views.find, access);
  if (path === "export") return exportComponent(contextOf(database, asked(), now, definitions, engineFor, views.find, access), { component_id: body.component_id, filters: body.filters, locale: body.locale });
  return undefined;
}

/** The viewer's filters on top of the owner's. What the owner picked stays picked. */
export function narrowed(board, asked = {}) {
  const own = board.filter;
  const slicers = (own.slicers ?? []).map((slicer) => {
    const wanted = (Array.isArray(asked?.slicers) ? asked.slicers : []).find((item) => item?.dataset_id === slicer.dataset_id && item.field_id === slicer.field_id);
    if (!Array.isArray(wanted?.values)) return slicer;
    if (!slicer.values.length) return { ...slicer, values: wanted.values };
    const values = slicer.values.filter((value) => wanted.values.includes(value));
    return { ...slicer, values: values.length ? values : slicer.values };
  });
  // Only groups the board draws can be clicked. Any other field would let the caller test for values it was never shown.
  const drawn = new Set(board.components.flatMap(groupsOf));
  const selections = cleanSelections(asked?.selections).filter((item) => drawn.has(`${item.dataset_id}/${item.field_id}`));
  const channel = own.channel || asked?.channel;
  const recipe = own.recipe_id || asked?.recipe_id;
  return {
    range: asked?.range ?? own.range,
    timezone: asked?.timezone || own.timezone,
    ...(typeof channel === "string" && channel ? { channel } : {}),
    ...(typeof recipe === "string" && recipe ? { recipe_id: recipe } : {}),
    slicers,
    selections,
  };
}

const TIMES = { work_runs: "created_at", conversations: "first_inbound_at", messages: "occurred_at" };

function groupsOf(component) {
  const id = component.table ?? component.dataset;
  const fields = component.table ? [...(component.group_by ?? []), component.pivot_by].filter(Boolean).map((item) => item.field_id)
    : [component.split === "source" ? "channel" : component.split, component.grain && TIMES[id]].filter(Boolean);
  return fields.map((field) => `${id}/${field}`);
}

/** Names of the tables and fields the board shows. Formulas, conditions and other tables stay private. */
function usedTables(board, engine) {
  const used = new Map();
  const add = (table, ...fields) => {
    if (!engine.schema.has(table)) return;
    if (!used.has(table)) used.set(table, new Set());
    for (const field of fields.flat()) if (field) used.get(table).add(field);
  };
  for (const component of board.components) {
    for (const item of groupsOf(component)) add(item.slice(0, item.indexOf("/")), item.slice(item.indexOf("/") + 1));
    if (component.table) add(component.table, (component.series ?? []).map((item) => item.field_id), component.columns ?? [], component.time_field);
    if (component.target?.kind === "table") add(component.target.table, component.target.field_id);
  }
  for (const slicer of board.filter.slicers ?? []) add(slicer.dataset_id, slicer.field_id);
  return [...used].map(([id, fields]) => {
    const table = engine.schema.get(id);
    return {
      id, name: table.name, system: table.system, note: "", time: table.time ?? "", scope: table.scope,
      fields: table.fields.filter((field) => fields.has(field.id)).map((field) => ({ id: field.id, name: field.name, type: field.type === "formula" || field.type === "lookup" ? "text" : field.type, result: field.type, ...(field.options ? { options: field.options } : {}), ...(field.labels ? { labels: field.labels } : {}), ...(field.format ? { format: field.format } : {}) })),
    };
  });
}
