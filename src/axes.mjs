import { BoardError, addGrain, enumerateBuckets, isoDate } from "./shared.mjs";
import { groupKey, measureRows } from "./table-query.mjs";

export const OTHER = "other";
const MAX_GROUPS = 400;

/**
 * Places the records of every measure on rows, and on columns when there are any.
 * Row fields nest: the second one splits each group of the first. Columns are chosen once for the whole answer,
 * so a colour or a pivot column means the same thing in every row.
 * `selected` holds the records per measure. Charts, tables, pivots and their details all go through here.
 */
export function arrangeAxes(engine, tableId, axes, selected, columns, range) {
  const [first, second] = axes.rows;
  let rows = [{ key: "all", label: "", parts: [], rows: selected }];
  let cut = 0;
  if (first) {
    const outer = splitAxis(engine, tableId, first, selected, columns, range);
    cut = outer.cut;
    rows = !second ? outer.items.map((item) => ({ ...item, parts: [item] })) : outer.items.flatMap((group) =>
      splitAxis(engine, tableId, second, group.rows, columns, range).items.map((item) => ({
        key: JSON.stringify([group.key, item.key]), label: `${group.label} / ${item.label}`, parts: [group, item], rows: item.rows,
      })));
  }
  const across = axes.columns?.[0] ? splitAxis(engine, tableId, axes.columns[0], selected, columns, range).items : null;
  const place = new Map((across ?? []).flatMap((item, index) => item.rows.flatMap((list) => list.map((row) => [row, index]))));
  const cells = new Map();
  return {
    rows,
    columns: across,
    /** Groups left out because of a "top" without "other". */
    cut,
    /** Records behind one cell. Without a column it is the whole row. */
    at(item, column, measure) {
      if (column == null) return item.rows[measure];
      if (!cells.has(item)) {
        const parts = across.map(() => selected.map(() => []));
        item.rows.forEach((list, at) => {
          for (const row of list) if (place.has(row)) parts[place.get(row)][at].push(row);
        });
        cells.set(item, parts);
      }
      return cells.get(item)[column][measure];
    },
  };
}

/**
 * Groups by one field. `axis` is `{ field_id, grain, sort, limit, fold, top, other, fill, newest }`:
 * - `fill` draws days without records: "range" for every day asked for, "seen" between the first and the last one found.
 * - `limit` is how many groups a chart has room for, counting "other". `fold: false` leaves the rest off instead.
 * - `top` keeps that many groups by value, and adds the rest as "other" when `other` is set.
 */
function splitAxis(engine, tableId, axis, selected, columns, range) {
  const field = engine.field(tableId, axis.field_id);
  const found = new Map();
  let dated = field.type === "datetime" || field.type === "date";
  selected.forEach((list, at) => {
    for (const row of list) {
      const value = engine.value(tableId, row, field.id);
      if (value instanceof Date) dated = true;
      const { key, label } = groupKey(engine, value, axis.grain);
      if (!found.has(key)) found.set(key, { key, label, rows: selected.map(() => []) });
      found.get(key).rows[at].push(row);
    }
  });
  if (dated && axis.fill) {
    const blank = (key, label) => found.has(key) || found.set(key, { key, label, rows: selected.map(() => []) });
    if (axis.fill === "range") for (const bucket of enumerateBuckets(range, axis.grain ?? "day")) blank(bucket.key, bucket.label);
    else fillBetween([...found.keys()], axis.grain ?? "day", blank);
    if (found.size > MAX_GROUPS) throw new BoardError(`按这个粒度会超过 ${MAX_GROUPS} 个分组，请换更粗的粒度或缩短时间`, 400, "too_many_buckets");
  }
  const sort = axis.sort ?? (dated ? { type: "group", order: axis.newest ? "desc" : "asc" } : { type: "value", order: "desc" });
  const sign = sort.order === "asc" ? 1 : -1;
  const by = sort.measure ?? 0;
  const valueOf = (item, at) => measureRows(engine, tableId, columns[at], item.rows[at]).value;
  // A group in which nothing can be worked out is not drawn. Days stay, so a time axis has no gaps.
  const items = [...found.values()].filter((item) => dated || columns.some((_, at) => item.rows[at].length && valueOf(item, at) != null));
  const scores = sort.type === "value" ? new Map(items.map((item) => [item, valueOf(item, by)])) : null;
  const byLabel = (left, right) => left.label.localeCompare(right.label, "zh", { numeric: true }) || left.key.localeCompare(right.key);
  items.sort((left, right) => {
    if (!scores) return sign * byLabel(left, right);
    const [a, b] = [scores.get(left), scores.get(right)];
    if (a == null || b == null) return (a == null) - (b == null) || byLabel(left, right);
    return sign * (a - b) || byLabel(left, right);
  });
  const rest = (from) => ({ key: OTHER, label: "其他", rows: selected.map((_, at) => items.slice(from).flatMap((item) => item.rows[at])) });
  if (axis.top) {
    if (items.length <= axis.top) return { items, cut: 0 };
    const kept = items.slice(0, axis.top);
    return axis.other ? { items: [...kept, rest(axis.top)], cut: 0 } : { items: kept, cut: items.length - axis.top };
  }
  if (dated || !axis.limit || items.length <= axis.limit) return { items, cut: 0 };
  // Rates, medians and percentiles do not add up for a reader, so their charts keep the first groups only.
  if (axis.fold === false) return { items: items.slice(0, axis.limit), cut: 0 };
  return { items: [...items.slice(0, axis.limit - 1), rest(axis.limit - 1)], cut: 0 };
}

function fillBetween(keys, grain, add) {
  const days = keys.filter((key) => /^\d{4}-\d{2}/.test(key)).sort();
  if (days.length < 2) return;
  const [year, month, day = 1] = days[0].split("-").map(Number);
  let cursor = { year, month, day };
  for (let step = 0; step <= MAX_GROUPS; step += 1) {
    const key = grain === "month" ? isoDate(cursor).slice(0, 7) : isoDate(cursor);
    if (key >= days.at(-1)) return;
    add(key, key);
    cursor = addGrain(cursor, grain);
  }
}
