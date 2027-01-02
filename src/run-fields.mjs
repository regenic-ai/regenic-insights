import { LIST_RUN_FIELDS, LIST_TABLE } from "./catalog.mjs";
const mine = { field_id: "thread_id", operator: "==", value: { type: "field_ref", field_id: "id" } };
const withStatus = (status) => ({ field_id: "status", operator: "==", value: { type: "constant", value: status } });
const latestItem = { field_id: "work_item_id", operator: "==", value: { type: "field_ref", field_id: "latest_item_id" } };

/** Latest work item and that item's latest run, so a conversation list can show orchestration without a private join. */
export const LIST_STATE_FIELDS = [
  { id: "latest_item_id", name: "最近工单", type: "lookup", from: "work_items", select: "id", conjunction: "and", where: [mine], aggregate: "latest", order_by: "updated_at", helper: true, follow_board: "filters" },
  { id: "item_status", name: "编排状态", type: "lookup", from: "work_items", select: "status", conjunction: "and", where: [mine], aggregate: "latest", order_by: "updated_at", follow_board: "filters" },
  { id: "latest_run_id", name: "最近运行编号", type: "lookup", from: "work_runs", select: "id", conjunction: "and", where: [latestItem], aggregate: "latest", order_by: "created_at", helper: true },
  { id: "latest_run_status", name: "最近运行", type: "lookup", from: "work_runs", select: "status", conjunction: "and", where: [latestItem], aggregate: "latest", order_by: "created_at" },
  { id: "latest_run_at", name: "最近运行时间", type: "lookup", from: "work_runs", select: "created_at", conjunction: "and", where: [latestItem], aggregate: "latest", order_by: "created_at" },
  { id: "latest_run_result", name: "执行结果", type: "lookup", from: "work_runs", select: "result_summary", conjunction: "and", where: [latestItem], aggregate: "latest", order_by: "created_at" },
];

const SHAPES = {
  run_count: ["运行次数", "id", "counta", [mine]],
  completed_count: ["成功数", "id", "counta", [mine, withStatus("completed")]],
  failed_count: ["失败数", "id", "counta", [mine, withStatus("failed")]],
  uncached_input_tokens: ["未缓存输入", "uncached_input_tokens", "sum", [mine]],
  cache_read_tokens: ["缓存读", "cache_read_tokens", "sum", [mine]],
  cache_write_tokens: ["缓存写", "cache_write_tokens", "sum", [mine]],
  output_tokens: ["输出 token", "output_tokens", "sum", [mine]],
};

/**
 * What a conversation list shows about its runs, as ordinary lookups on the conversations table.
 * They are added once; from then on people rename, change or delete them like any field of their own.
 */
export function addRunFields(data) {
  const fields = (data.system[LIST_TABLE] ??= []);
  const names = new Set(fields.map((field) => field.name));
  const missing = LIST_RUN_FIELDS.filter((id) => !fields.some((field) => field.id === id));
  fields.unshift(...missing.map((id) => {
    const [name, select, aggregate, where] = SHAPES[id];
    return { id, name: names.has(name) ? `${name}（运行）` : name, type: "lookup", from: "work_runs", select, conjunction: "and", where: structuredClone(where), aggregate, follow_board: true };
  }));
  const known = new Set(fields.map((field) => field.id));
  fields.push(...LIST_STATE_FIELDS.filter((field) => !known.has(field.id)).map((field) => structuredClone(field)));
}

/** Lists used to look up the latest work item themselves, inside the board's recipe. The fields do that now, unless someone changed them. */
export function scopeStateFields(data) {
  for (const field of data.system?.[LIST_TABLE] ?? []) {
    const shipped = LIST_STATE_FIELDS.find((item) => item.id === field.id && item.follow_board);
    if (!shipped || field.follow_board || field.from !== shipped.from || field.select !== shipped.select || field.aggregate !== shipped.aggregate) continue;
    if (JSON.stringify(field.where) === JSON.stringify(shipped.where)) field.follow_board = shipped.follow_board;
  }
}
