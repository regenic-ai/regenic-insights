import { LIST_TABLE } from "./catalog.mjs";
import { fieldType, idsToNames } from "./compute.mjs";
import { functionList } from "./formula.mjs";
import { BoardError } from "./shared.mjs";
import { checkCycle, cleanField, dependents } from "./tables.mjs";
import { viewFields } from "./views.mjs";

const PAGE_LIMIT = 100;

/** Answers `/api/tables…`. Returns undefined when no route matches. `renameOptions` passes renamed options on to the saved boards. */
export function handleTables({ method, url, body, tables, engine, boards, views = [], renameOptions = () => {} }) {
  const [tableId, kind, itemId] = url.pathname.slice("/api/tables".length).split("/").filter(Boolean).map(decodeURIComponent);
  if (!tableId) {
    if (method === "GET") return { tables: [...engine().schema.values()].map((table) => describe(engine(), table, tables.data.removed)), functions: functionList(), removed: tables.data.removed ?? {} };
    if (method === "POST") return { id: tables.createTable(body.name).id };
    return undefined;
  }
  if (method === "POST" && kind === undefined && tableId === "undo") {
    const renamed = tables.undo(body.token);
    if (renamed) renameOptions(renamed);
    return renamed ? { renamed } : {};
  }
  if (kind === "usage" && method === "GET") return usage(tables.data, boards, views, engine().schema, tableId, itemId);
  if (!kind) {
    if (method === "PUT") {
      tables.renameTable(tableId, body.name);
      return {};
    }
    if (method === "DELETE") return { undo: tables.removeTable(tableId) };
    return undefined;
  }
  if (kind === "fields") {
    const { schema } = engine();
    if (method === "POST" && !itemId) return { id: tables.saveField(tableId, { ...body, id: undefined }, schema).id };
    if (method === "PUT" && itemId) {
      const { id, undo, lost, renamed, check } = tables.saveField(tableId, { ...body, id: itemId }, schema, engine());
      if (renamed) renameOptions(renamed);
      return { id, ...(undo ? { undo, lost } : {}), ...(renamed ? { renamed } : {}), ...(check ? { check } : {}) };
    }
    if (method === "DELETE" && itemId) return { undo: tables.removeField(tableId, itemId, schema) };
    return undefined;
  }
  if (kind === "preview" && method === "POST") return preview(engine(), tables, tableId, body);
  if (kind === "options" && method === "GET") return { options: engine().options(engine().table(tableId).id, url.searchParams.get("search") ?? "") };
  if (kind === "rows") {
    if (method === "GET") {
      const offset = Math.max(0, Math.floor(Number(url.searchParams.get("offset")) || 0));
      const limit = Math.min(PAGE_LIMIT, Math.max(1, Math.floor(Number(url.searchParams.get("limit")) || 50)));
      const { rows, total } = engine().page(tableId, offset, limit);
      const { fields } = engine().table(tableId);
      return { rows: rows.map((row) => ({ id: row.id, cells: Object.fromEntries(fields.map((field) => [field.id, cellOf(engine(), tableId, row, field)])) })), total, offset, limit };
    }
    if (method === "POST" && !itemId) return { id: tables.addRow(tableId, body.cells).id };
    if (method === "PUT" && itemId) {
      tables.saveRow(tableId, itemId, body.cells);
      return {};
    }
    if (method === "DELETE" && itemId) return { undo: tables.removeRow(tableId, itemId) };
  }
  return undefined;
}

function describe(engine, table, removed) {
  return {
    id: table.id,
    name: table.name,
    system: table.system,
    note: table.note ?? "",
    time: table.time ?? "",
    scope: table.scope,
    fields: table.fields.map((field) => ({
      id: field.id,
      name: field.name,
      type: field.type,
      result: fieldType(engine.schema, table.id, field.id),
      ...(field.system ? { system: true } : {}),
      ...(field.helper ? { helper: true } : {}),
      ...(field.options ? { options: field.options } : {}),
      ...(field.labels ? { labels: field.labels } : {}),
      ...(field.link_table ? { link_table: field.link_table } : {}),
      ...(field.format ? { format: field.format } : {}),
      ...(field.type === "formula" ? { expression: idsToNames(field.expression, table, removed) } : {}),
      ...(field.type === "lookup" ? { from: field.from, select: field.select, conjunction: field.conjunction, where: field.where, aggregate: field.aggregate, ...(field.order_by ? { order_by: field.order_by } : {}), ...(field.follow_board ? { follow_board: field.follow_board } : {}) } : {}),
    })),
  };
}

/** `value` is what an editor starts from: the stored content, before it is turned into display text. */
function cellOf(engine, tableId, row, field) {
  const cell = engine.cell(tableId, row, field.id);
  return cell?.text != null && row.raw[field.id] != null && !field.read ? { ...cell, value: row.raw[field.id] } : cell;
}

/** Checks an unsaved field and computes it on the first rows, so mistakes show up while typing. */
function preview(engine, tables, tableId, input) {
  const table = engine.table(tableId);
  const field = cleanField({ ...input, name: input.name?.trim() || "新字段预览", id: input.id || undefined }, table, engine.schema);
  if (field.type === "lookup" || field.type === "formula") checkCycle(tables.data, tableId, field);
  const draft = { ...field, id: "$preview" };
  const known = table.byId.get(draft.id);
  table.byId.set(draft.id, draft);
  try {
    const rows = engine.page(tableId, 0, 20).rows;
    const result = fieldType(engine.schema, tableId, draft.id);
    const samples = rows.map((row) => ({ label: engine.text(engine.value(tableId, row, table.primary.id)), cell: cellOf(engine, tableId, row, draft) }));
    // Rows that show something say more about a formula than blank ones.
    const useful = samples.filter((sample) => sample.cell);
    return { result, samples: (useful.length ? useful : samples).slice(0, 5) };
  } finally {
    engine.forget(tableId, draft.id);
    if (known) table.byId.set(draft.id, known);
    else table.byId.delete(draft.id);
  }
}

function usesField(component, fieldId) {
  return [
    component.time_field,
    ...(component.table_fields ?? []),
    ...(component.presentation === "list" ? component.columns ?? [] : []),
    ...(component.series ?? []).map((item) => item.field_id),
    ...(component.group_by ?? []).map((item) => item.field_id),
    component.pivot_by?.field_id,
    ...(component.filter?.conditions ?? []).map((item) => item.field_id),
  ].includes(fieldId);
}

/** The name the page gives a component without a title. */
export function autoTitle(schema, component) {
  const table = schema.get(component.table);
  const name = (item) => table?.byId.get(item.field_id)?.name ?? "字段";
  const groups = component.group_by ?? [];
  const time = groups.find((group) => group.grain);
  const rest = groups.filter((group) => group !== time).map(name);
  const by = (time ? { day: "每天", week: "每周", month: "每月" }[time.grain] : "") + (rest.length ? `各${rest.join("、")}` : "");
  return (by ? `${by}的` : "") + (component.count_all ? `${table?.name ?? "数据表"}${table?.system === false ? "记录" : ""}数` : (component.series ?? []).map(name).join("、"));
}

/** "仪表盘「会话」的「按渠道」", for every component the test accepts. */
export function componentPlaces(boards, schema, test) {
  return boards.flatMap((board) => board.components.filter(test).map((component) => `仪表盘「${board.title}」的${component.presentation === "list" ? "明细列表" : `「${component.title || autoTitle(schema, component)}」`}`));
}

/** What stops working when this table or field is deleted. Nothing else is deleted with it. */
function usage(data, boards, views, schema, tableId, fieldId) {
  const fields = dependents(data, tableId, fieldId);
  const lost = [...(fieldId ? [`${tableId}/${fieldId}`] : []), ...fields.map((item) => item.key)];
  const viewReads = (view) => (!fieldId && view.dataset_id === tableId) || viewFields(view).some((id) => lost.includes(`${view.dataset_id}/${id}`));
  const lostViews = views.filter(viewReads);
  const reads = (component) => {
    if (component.view_id && lostViews.some((view) => view.id === component.view_id)) return true;
    const table = component.table ?? (component.presentation === "list" ? LIST_TABLE : undefined);
    if (!table) return false;
    if (!fieldId && table === tableId) return true;
    return lost.some((key) => key.startsWith(`${table}/`) && usesField(component, key.slice(table.length + 1)));
  };
  return {
    fields: fields.map((item) => item.place),
    views: lostViews.map((view) => `视图「${view.name}」`),
    components: componentPlaces(boards, schema, reads),
  };
}
