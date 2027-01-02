import { answerOf, resolved } from "./query.mjs";
import { allow } from "./permissions.mjs";
import { openList } from "./record-list.mjs";
import { BoardError, isoDate, zonedParts } from "./shared.mjs";
import { languageOf, words } from "./words.mjs";

const MAX_ROWS = 50_000;
const HEADS = {
  zh: { group: "分组", value: "数值", total: "合计", other: "其他", target: "目标", source: "目标来源", compare: "对比值", from: "对比开始", to: "对比结束", record: "记录", time: "时间", id: "编号", ms: "毫秒", minutes: "分钟" },
  en: { group: "Group", value: "Value", total: "Total", other: "Other", target: "Target", source: "Target source", compare: "Compared with", from: "Compared from", to: "Compared to", record: "Record", time: "Time", id: "ID", ms: "ms", minutes: "minutes" },
};

/**
 * One component as CSV: the same filters, the same order and the same permission as on the page, but every row instead of one screen.
 * Numbers are written as they are, without currency signs or thousands separators, so a spreadsheet can add them up.
 */
export function exportComponent(context, { component_id: id, filters, locale = "zh" }) {
  allow(context.access, "export", context.board.id);
  const component = resolved(context, id);
  if (component.view_error) throw new BoardError(component.view_error);
  const heads = HEADS[languageOf(locale)];
  const { rows, total } = component.presentation === "list" ? listRows(component, context, filters) : chartRows(component, answerOf(component, context, { all: true }), heads, words(locale));
  const kept = rows.slice(0, MAX_ROWS + 1);
  const day = (at) => isoDate(dayParts(at, context.range.timezone));
  const last = new Date(Date.parse(context.range.to) - 1);
  const title = (component.title || context.board.title).replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").trim().slice(0, 60) || "data";
  return {
    filename: `${title}_${day(new Date(context.range.from))}_${day(last)}.csv`,
    // Excel reads UTF-8 only when the file says so.
    csv: `\ufeff${kept.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`,
    rows: kept.length - 1,
    total,
    ...(rows.length > kept.length ? { truncated: true } : {}),
  };
}

function dayParts(at, timezone) {
  const parts = zonedParts(at, timezone);
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

/** Text that a spreadsheet would run as a formula gets a quote in front. Numbers are safe as they are. */
function cell(value) {
  if (value == null) return "";
  if (typeof value === "number") return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function listRows(component, context, filters) {
  const { engine, table, rows, columns } = openList(component, context, filters);
  const shown = columns.filter((id) => table.byId.has(id));
  const lead = shown.includes(table.primary.id) ? shown : [table.primary.id, ...shown];
  const read = (row, id) => {
    const found = engine.cell(table.id, row, id);
    return found?.number ?? (found?.error ? "" : found?.text ?? null);
  };
  return { rows: [lead.map((id) => table.byId.get(id).name), ...rows.slice(0, MAX_ROWS + 1).map((row) => lead.map((id) => read(row, id)))], total: rows.length };
}

function chartRows(component, result, heads, text) {
  if (result.error) throw new BoardError(result.error);
  const unit = (column) => (column?.unit ? `（${heads[column.unit] ?? column.unit}）` : "");
  const measured = (id) => `${text[id] ?? id}${id.startsWith("first_response") ? `（${heads.ms}）` : ""}`;
  const named = (item, at = 0) => (component.table ? `${item?.label ?? result.columns?.[at]?.label ?? heads.value}${unit(result.columns?.[at])}` : text[item?.key] ? measured(item.key) : item?.label ?? measured(component.measure));
  const group = result.group_label || heads.group;
  if (component.list_records) return counted([[heads.record, heads.time, heads.id, measured(component.measure)], ...result.rows.map((row) => [row.label, row.at, row.record_id, row.value])]);
  if (["number", "progress"].includes(component.presentation)) {
    const { target, compare } = result;
    return counted([
      [named(null), ...(target ? [heads.target, heads.source] : []), ...(compare && !compare.error ? [heads.compare, heads.from, heads.to] : [])],
      [result.value, ...(target ? [target.value, target.source ?? target.error] : []), ...(compare && !compare.error ? [compare.value, compare.from, compare.to] : [])],
    ]);
  }
  if (component.presentation === "pivot") {
    const names = group.split(" / ");
    const numbers = result.columns.map((column) => `${column.label}${unit(column)}`);
    const across = (label) => numbers.map((name) => (numbers.length > 1 ? `${label} · ${name}` : label));
    return counted([
      [...names, ...result.across.flatMap((item) => across(item.label)), ...across(heads.total)],
      ...result.rows.map((row) => [...row.parts, ...row.cells.flat(), ...row.total]),
      [heads.total, ...names.slice(1).map(() => ""), ...result.totals.cells.flat(), ...result.totals.total],
    ], result.total);
  }
  if (component.presentation === "line") {
    const [first] = result.series;
    return counted([[group, ...result.series.map((line, at) => (line.key === "all" ? measured(component.measure) : named(line, component.group_by?.length > 1 ? 0 : at)))], ...(first?.points ?? []).map((point, at) => [point.label, ...result.series.map((line) => line.points[at].value)])]);
  }
  const rows = result.buckets ?? result.rows;
  const lines = rows.find((row) => row.series)?.series;
  const split = result.columns && lines && result.columns.length === lines.length && (component.group_by?.length > 1 && component.presentation !== "table" || component.split && component.grain);
  return counted([
    [group, ...(lines ? [...lines.map((line, at) => named(line, at)), ...(split ? [heads.total] : [])] : [named(null)])],
    ...rows.map((row) => [row.label, ...(row.series ? [...row.series.map((item) => item.value), ...(split ? [row.value] : [])] : [row.value])]),
  ]);
}

const counted = (rows, total = rows.length - 1) => ({ rows, total });
