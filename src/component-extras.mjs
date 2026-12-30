import { BoardError } from "./shared.mjs";

export const COMPARISONS = ["previous", "year"];
const ROLLUPS = ["SUM", "AVERAGE", "MAX", "MIN", "MEDIAN", "P90"];
const MAX_TOP = 50;
const GROUPED = ["bar", "line", "pie", "table", "pivot"];

/**
 * Settings any chart may carry, whatever it reads: how many groups to keep, what to compare with, a target, and what a click does.
 * Returns only what should be stored. `measures` is how many numbers the chart shows.
 */
export function cleanExtras(input, { measures = 1, grouped = false } = {}) {
  const shape = input.presentation;
  const extras = {};
  if (input.top != null) {
    const { count, by = 0, order = "desc", other = false } = input.top;
    if (!GROUPED.includes(shape) || !grouped) throw new BoardError("只有分组的图表可以只看前几名");
    if (!Number.isInteger(count) || count < 1 || count > MAX_TOP) throw new BoardError(`前几名只能是 1 到 ${MAX_TOP}`);
    if (!Number.isInteger(by) || by < 0 || by >= measures) throw new BoardError("排名用的指标不在这张图里");
    if (!["asc", "desc"].includes(order) || typeof other !== "boolean") throw new BoardError("排名的设置不合法");
    extras.top = { count, by, order, other };
  }
  if (input.compare != null) {
    if (shape !== "number") throw new BoardError("只有指标卡可以和其他时段比较");
    if (!COMPARISONS.includes(input.compare)) throw new BoardError("只能和上一时段或去年同期比较");
    extras.compare = input.compare;
  }
  if (input.target != null) {
    if (!["number", "progress", "bar", "line"].includes(shape)) throw new BoardError("这种图表不能设目标");
    extras.target = cleanTarget(input.target);
  }
  if (input.on_click != null) {
    if (!["detail", "filter"].includes(input.on_click)) throw new BoardError("点击后的动作不合法");
    if (input.on_click === "filter" && GROUPED.includes(shape)) extras.on_click = "filter";
  }
  return extras;
}

/** A target is a number someone typed in, or one read from a table. Either way it says where it came from. */
function cleanTarget(target) {
  const id = (value) => typeof value === "string" && value.length > 0 && value.length <= 200;
  if (target.kind === "value") {
    if (typeof target.value !== "number" || !Number.isFinite(target.value)) throw new BoardError("目标要填数字");
    const note = typeof target.note === "string" ? target.note.trim() : "";
    if (note.length > 60) throw new BoardError("目标的说明最长 60 个字");
    return { kind: "value", value: target.value, ...(note ? { note } : {}) };
  }
  if (target.kind !== "table" || !id(target.table) || !id(target.field_id) || !ROLLUPS.includes(target.rollup)) throw new BoardError("目标要选数据表和字段");
  if (target.view_id != null && !id(target.view_id)) throw new BoardError("目标用的视图不合法");
  return { kind: "table", table: target.table, field_id: target.field_id, rollup: target.rollup, ...(target.view_id ? { view_id: target.view_id } : {}) };
}
