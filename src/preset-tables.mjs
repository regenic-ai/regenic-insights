import { hasCostField } from "./prices.mjs";

export const PRESET_REV = 1;
export const PRICE_TABLE = "t_recipe_prices";

const TOKENS = [
  ["uncached_input_tokens", "未缓存输入"],
  ["cache_read_tokens", "缓存读"],
  ["cache_write_tokens", "缓存写"],
  ["output_tokens", "输出"],
];
const MONEY = { formatter: "cyn_rounded", precision: 2 };
const own = { field_id: "recipe", operator: "==", value: { type: "field_ref", field_id: "recipe_id" } };
const fallback = { field_id: "recipe", operator: "empty" };
const mine = { field_id: "thread_id", operator: "==", value: { type: "field_ref", field_id: "id" } };

/**
 * Starter tables for a new install. Prices stay empty until someone fills them in.
 * Field ids stay fixed so the run and conversation formulas keep pointing at the same columns.
 */
export function presetTables() {
  const lookup = (id, name, select, where, aggregate) => ({
    id, name, type: "lookup", from: PRICE_TABLE, select, conjunction: "and", where: [where], aggregate, helper: true,
  });
  const amount = ([token, name]) => ({
    id: `amount_${token}`,
    name: `${name}金额`,
    type: "formula",
    format: MONEY,
    expression: `[$${token}] * IF([$own_price_rows] > 0, [$own_${token}], [$default_${token}]) / 1000000`,
  });
  const conversationAmount = ([token, name]) => ({
    id: `conversation_amount_${token}`,
    name: `${name}金额`,
    type: "lookup",
    from: "work_runs",
    select: `amount_${token}`,
    conjunction: "and",
    where: [mine],
    aggregate: "sum",
    follow_board: true,
    format: MONEY,
  });
  return {
    preset_rev: PRESET_REV,
    tables: [{
      id: PRICE_TABLE,
      name: "链路单价",
      note: "单价按每百万 token 填写。「链路」留空的那一行是默认单价，给没有单独填写的链路用。",
      fields: [
        { id: "recipe", name: "链路", type: "link", link_table: "recipes" },
        ...TOKENS.map(([token, name]) => ({ id: `price_${token}`, name: `${name}单价`, type: "number" })),
      ],
      rows: [{ id: "default", cells: {} }],
    }],
    system: {
      work_runs: [
        lookup("own_price_rows", "链路单价行数", "recipe", own, "counta"),
        ...TOKENS.map(([token, name]) => lookup(`own_${token}`, `链路${name}单价`, `price_${token}`, own, "average")),
        ...TOKENS.map(([token, name]) => lookup(`default_${token}`, `默认${name}单价`, `price_${token}`, fallback, "average")),
        ...TOKENS.map(amount),
        {
          id: "amount_total",
          name: "总金额",
          type: "formula",
          format: MONEY,
          expression: `IF(COUNTA(${TOKENS.map(([token]) => `[$amount_${token}]`).join(", ")}) = 0, BLANK(), ${TOKENS.map(([token]) => `IFBLANK([$amount_${token}], 0)`).join(" + ")})`,
        },
      ],
      conversations: [
        ...TOKENS.map(conversationAmount),
        {
          id: "conversation_amount_total",
          name: "总金额",
          type: "lookup",
          from: "work_runs",
          select: "amount_total",
          conjunction: "and",
          where: [mine],
          aggregate: "sum",
          follow_board: true,
          format: MONEY,
        },
      ],
    },
  };
}

/** Adds the starter tables once. A table or field the user already removed stays gone. */
export function mergePreset(data, preset = presetTables()) {
  if ((data.preset_rev ?? 0) >= PRESET_REV) return false;
  const takenName = data.tables.some((table) => table.id === PRICE_TABLE || table.name === "链路单价");
  if (!takenName && !hasCostField(data)) {
    data.tables.push(structuredClone(preset.tables[0]));
    const ids = new Map();
    for (const [tableId, fields] of Object.entries(preset.system)) {
      const list = (data.system[tableId] ??= []);
      for (const field of fields) {
        const sameId = list.find((item) => item.id === field.id);
        const sameName = list.find((item) => item.name === field.name);
        if (sameId || sameName) {
          ids.set(field.id, (sameId ?? sameName).id);
          continue;
        }
        list.push(remapField(field, ids));
        ids.set(field.id, field.id);
      }
    }
  }
  data.preset_rev = PRESET_REV;
  return true;
}

/** Point formulas and lookups at a field the user already created under the same name. */
function remapField(field, ids) {
  const next = structuredClone(field);
  if (next.expression) next.expression = next.expression.replace(/\[\$([^\]]+)\]/g, (_, id) => `[$${ids.get(id) ?? id}]`);
  if (next.select) next.select = ids.get(next.select) ?? next.select;
  if (next.where) {
    next.where = next.where.map((condition) => ({
      ...condition,
      ...(condition.field_id ? { field_id: ids.get(condition.field_id) ?? condition.field_id } : {}),
      ...(condition.value?.type === "field_ref" ? { value: { ...condition.value, field_id: ids.get(condition.value.field_id) ?? condition.value.field_id } } : {}),
    }));
  }
  return next;
}
