import { BoardError, enumerateBuckets } from "./shared.mjs";
import { groupKey } from "./table-query.mjs";

const GRAINS = ["day", "week", "month"];
const MAX_SLICERS = 12;
const MAX_VALUES = 50;
const text = (value, most = 200) => typeof value === "string" && value.length > 0 && value.length <= most;

/** Slicers are saved with the board: a field people can pick values of, and the values picked last. */
export function cleanSlicers(input) {
  if (input == null) return [];
  if (!Array.isArray(input) || input.length > MAX_SLICERS) throw new BoardError(`一个仪表盘最多放 ${MAX_SLICERS} 个切片器`);
  const seen = new Set();
  return input.map((item) => {
    if (!text(item?.dataset_id) || !text(item.field_id)) throw new BoardError("切片器要选数据表和字段");
    const id = `${item.dataset_id}/${item.field_id}`;
    if (seen.has(id)) throw new BoardError("同一个字段只能放一个切片器");
    seen.add(id);
    if (item.grain != null && !GRAINS.includes(item.grain)) throw new BoardError("切片器的粒度不合法");
    return { dataset_id: item.dataset_id, field_id: item.field_id, values: valuesOf(item.values), ...(item.grain ? { grain: item.grain } : {}) };
  });
}

/** Groups clicked on the page. They last as long as the page does and are never saved. */
export function cleanSelections(input) {
  if (input == null) return [];
  if (!Array.isArray(input) || input.length > MAX_SLICERS) throw new BoardError("联动筛选不合法");
  return input.map((item) => {
    if (!text(item?.dataset_id) || !text(item.field_id) || (item.grain != null && !GRAINS.includes(item.grain))) throw new BoardError("联动筛选不合法");
    return { dataset_id: item.dataset_id, field_id: item.field_id, values: valuesOf(item.values), ...(item.grain ? { grain: item.grain } : {}), ...(text(item.component_id) ? { component_id: item.component_id } : {}) };
  });
}

function valuesOf(input) {
  const values = input ?? [];
  if (!Array.isArray(values) || values.length > MAX_VALUES || values.some((value) => !text(value))) throw new BoardError(`一个切片器最多选 ${MAX_VALUES} 个值`);
  return [...new Set(values)];
}

/**
 * What the board's slicers and clicked groups mean for one component.
 * Returns row tests as `{ field_id, grain, values }`, the time range that is left, and what could not be applied.
 * The component someone clicked in keeps all its groups, so another one can be picked.
 */
export function selectionsFor(engine, filter, { id, dataset_id: datasetId, time_field: timeField }, range) {
  const tests = [];
  const ignored = [];
  let left = range;
  for (const item of [...(filter.slicers ?? []), ...(filter.selections ?? [])]) {
    if (!item.values.length || (item.component_id && item.component_id === id)) continue;
    const source = engine.schema.get(item.dataset_id);
    const field = source?.byId.get(item.field_id);
    if (!field) {
      ignored.push(engine.removed[`${item.dataset_id}/${item.field_id}`] ?? "已删除的字段");
      continue;
    }
    const target = sameField(engine, item, datasetId);
    // A day or month picked on one time axis is that stretch of time everywhere, whatever each table calls its time.
    if (item.grain && item.values.length === 1 && timeField && timed(field) && (!target || target === timeField)) {
      const narrowed = within(left, item.grain, item.values[0]);
      if (narrowed) left = narrowed;
      else tests.push({ field_id: timeField, values: [] });
    } else if (target) tests.push({ field_id: target, values: item.values, ...(item.grain ? { grain: item.grain } : {}) });
    else ignored.push(field.name);
  }
  return { tests, range: left, ignored };
}

const timed = (field) => field.type === "date" || field.type === "datetime";

/** The field of another dataset that means the same: the channel, or a link to the same records. Two candidates are a guess, so neither is used. */
function sameField(engine, { dataset_id: from, field_id: id }, to) {
  if (from === to) return id;
  const [source, target] = [engine.schema.get(from), engine.schema.get(to)];
  const field = source.byId.get(id);
  if (id === "channel" && source.system && target?.system && target.byId.has("channel")) return "channel";
  if (!field.link_table || !target) return null;
  const found = target.fields.filter((item) => item.link_table === field.link_table);
  return (found.find((item) => item.id === id) ?? (found.length === 1 ? found[0] : null))?.id ?? null;
}

function within(range, grain, key) {
  const found = enumerateBuckets(range, grain).find((bucket) => bucket.key === key);
  if (!found) return null;
  const later = found.start > range.from ? found.start : range.from;
  const sooner = found.end < range.to ? found.end : range.to;
  return { ...range, from: later, to: sooner };
}

/** Rows whose group is one of the picked ones. It compares the same keys the groups are drawn with, "(空)" included. */
export function testSelections(engine, tableId, tests) {
  const wanted = tests.map((item) => ({ ...item, field_id: engine.field(tableId, item.field_id).id, values: new Set(item.values) }));
  return (row) => wanted.every((item) => item.values.has(groupKey(engine, engine.value(tableId, row, item.field_id), item.grain).key));
}

/** The values a slicer can offer, most used first. */
export function slicerValues(engine, datasetId, fieldId, search = "", limit = 100) {
  const field = engine.field(datasetId, fieldId);
  const found = new Map();
  for (const row of engine.rows(datasetId)) {
    const { key, label } = groupKey(engine, engine.value(datasetId, row, field.id), timed(field) ? "month" : undefined);
    const current = found.get(key);
    if (current) current.count += 1;
    else found.set(key, { key, label, count: 1 });
  }
  const wanted = String(search).trim().toLowerCase();
  const all = [...found.values()].filter((item) => !wanted || item.label.toLowerCase().includes(wanted))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, "zh", { numeric: true }));
  return { field: { id: field.id, name: field.name }, values: all.slice(0, limit), total: all.length };
}
