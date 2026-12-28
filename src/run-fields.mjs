import { LIST_RUN_FIELDS, LIST_TABLE } from "./catalog.mjs";
import { RUN_STATUS } from "./compute.mjs";

const mine = { field_id: "thread_id", operator: "==", value: { type: "field_ref", field_id: "id" } };
const withStatus = (status) => ({ field_id: "status", operator: "==", value: { type: "constant", value: RUN_STATUS[status] } });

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
}
