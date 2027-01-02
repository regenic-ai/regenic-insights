import { hasCostField } from "./prices.mjs";

export const PRESET_REV = 2;
export const PRICE_TABLE = "t_recipe_prices";

const TOKENS = [
  ["uncached_input_tokens", "未缓存输入"],
  ["cache_read_tokens", "缓存读"],
  ["cache_write_tokens", "缓存写"],
  ["output_tokens", "输出"],
];
const MONEY = { formatter: "cyn_rounded", precision: 2 };
const own = { field_id: "recipe", operator: "==", value: { type: "field_ref", field_id: "recipe_id" } };
const started = { field_id: "starts_on", operator: "<=", value: { type: "field_ref", field_id: "created_at" } };
const fallback = { field_id: "recipe", operator: "empty" };
const mine = { field_id: "thread_id", operator: "==", value: { type: "field_ref", field_id: "id" } };

/** The preset total as revision 1 wrote it. Revision 2 replaces only this text. */
export const TOTAL_V1 = `IF(COUNTA(${TOKENS.map(([token]) => `[$amount_${token}]`).join(", ")}) = 0, BLANK(), ${TOKENS.map(([token]) => `IFBLANK([$amount_${token}], 0)`).join(" + ")})`;

/**
 * Starter tables for a new install. Prices stay empty until someone fills them in.
 * Field ids stay fixed so the run and conversation formulas keep pointing at the same columns.
 */
export function presetTables() {
  const lookup = (id, name, select, where) => ({
    id, name, type: "lookup", from: PRICE_TABLE, select, conjunction: "and", where, aggregate: "latest", order_by: "starts_on", helper: true,
  });
  const amount = ([token, name]) => ({
    id: `amount_${token}`,
    name: `${name}金额`,
    type: "formula",
    format: MONEY,
    expression: `[$${token}] * IFBLANK([$own_${token}], [$default_${token}]) / 1000000`,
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
  const unpriced = TOKENS.map(([token]) => `AND(NOT(ISBLANK([$${token}])), [$${token}] > 0, ISBLANK([$amount_${token}]))`).join(", ");
  return {
    preset_rev: PRESET_REV,
    tables: [{
      id: PRICE_TABLE,
      name: "链路单价",
      note: "单价按每百万 token 填写。「链路」留空的那一行是默认单价，给没有单独填写的链路用。「生效日期」留空表示一直有效；同一条链路可以有多行，运行按创建当天已经生效的最近一行计价。改单价时新增一行并填上生效日期，以前的运行仍按原来的单价。",
      fields: [
        { id: "recipe", name: "链路", type: "link", link_table: "recipes" },
        ...TOKENS.map(([token, name]) => ({ id: `price_${token}`, name: `${name}单价`, type: "number" })),
        { id: "effective_from", name: "生效日期", type: "date" },
        { id: "currency", name: "币种", type: "select", options: ["人民币", "美元"] },
        { id: "starts_on", name: "开始生效", type: "formula", expression: "IFBLANK([$effective_from], DATE(1970, 1, 1))", helper: true },
      ],
      rows: [{ id: "default", cells: { currency: "人民币" } }],
    }],
    system: {
      work_runs: [
        ...TOKENS.map(([token, name]) => lookup(`own_${token}`, `链路${name}单价`, `price_${token}`, [own, started])),
        ...TOKENS.map(([token, name]) => lookup(`default_${token}`, `默认${name}单价`, `price_${token}`, [fallback, started])),
        ...TOKENS.map(amount),
        {
          id: "amount_total",
          name: "总金额",
          type: "formula",
          format: MONEY,
          expression: TOTAL_V1,
        },
        {
          id: "amount_unpriced",
          name: "有未定价的 token",
          type: "formula",
          expression: `IF(OR(${unpriced}), 1, 0)`,
          helper: true,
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
        {
          id: "conversation_amount_unpriced",
          name: "有未定价的 token",
          type: "lookup",
          from: "work_runs",
          select: "amount_unpriced",
          conjunction: "and",
          where: [mine],
          aggregate: "sum",
          follow_board: true,
          helper: true,
        },
      ],
    },
  };
}

/** Adds the starter tables once. A table or field the user already removed stays gone. */
export function mergePreset(data, preset = presetTables()) {
  if ((data.preset_rev ?? 0) >= PRESET_REV) return false;
  if ((data.preset_rev ?? 0) < 1) addStarter(data, preset);
  upgradePrices(data);
  data.preset_rev = PRESET_REV;
  return true;
}

function addStarter(data, preset) {
  const takenName = data.tables.some((table) => table.id === PRICE_TABLE || table.name === "链路单价");
  if (takenName || hasCostField(data)) return;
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

/**
 * Revision 1 priced every run with the current row and counted a missing price as zero.
 * Only fields that still have that shape are changed. A deleted price table stays deleted.
 */
function upgradePrices(data) {
  const table = data.tables.find((item) => item.id === PRICE_TABLE);
  if (table) {
    const names = new Set(table.fields.map((field) => field.name));
    const add = (field) => {
      if (table.fields.some((item) => item.id === field.id) || names.has(field.name)) return;
      table.fields.push(field);
      names.add(field.name);
    };
    add({ id: "effective_from", name: "生效日期", type: "date" });
    add({ id: "currency", name: "币种", type: "select", options: ["人民币", "美元"] });
    add({ id: "starts_on", name: "开始生效", type: "formula", expression: "IFBLANK([$effective_from], DATE(1970, 1, 1))", helper: true });
    const fallbackRow = table.rows.find((row) => row.id === "default");
    if (fallbackRow && fallbackRow.cells.currency == null) fallbackRow.cells.currency = "人民币";
    if (table.note && !table.note.includes("生效日期")) {
      table.note += "「生效日期」留空表示一直有效；同一条链路可以有多行，运行按创建当天已经生效的最近一行计价。";
    }
  }
  const runs = data.system.work_runs ?? [];
  for (const field of runs) {
    if (field.type !== "lookup" || field.from !== PRICE_TABLE || field.aggregate !== "average") continue;
    if (!/^own_|^default_/.test(field.id) || field.where?.length !== 1) continue;
    field.aggregate = "latest";
    field.order_by = "starts_on";
    field.where = [...field.where, structuredClone(started)];
  }
  const total = runs.find((field) => field.id === "amount_total");
  if (total && !runs.some((field) => field.id === "amount_unpriced") && !runs.some((field) => field.name === "有未定价的 token")) {
    const unpriced = TOKENS.map(([token]) => `AND(NOT(ISBLANK([$${token}])), [$${token}] > 0, ISBLANK([$amount_${token}]))`).join(", ");
    runs.push({ id: "amount_unpriced", name: "有未定价的 token", type: "formula", expression: `IF(OR(${unpriced}), 1, 0)`, helper: true });
  }
  const conversations = data.system.conversations ?? [];
  if (conversations.some((field) => field.id === "conversation_amount_total") && !conversations.some((field) => field.id === "conversation_amount_unpriced")) {
    conversations.push({
      id: "conversation_amount_unpriced",
      name: "有未定价的 token",
      type: "lookup",
      from: "work_runs",
      select: "amount_unpriced",
      conjunction: "and",
      where: [structuredClone(mine)],
      aggregate: "sum",
      follow_board: true,
      helper: true,
    });
  }
  syncCurrency(data);
}

/** Preset amount formats follow the currency on the default price row, unless someone already chose another format. */
export function syncCurrency(data) {
  const table = data.tables.find((item) => item.id === PRICE_TABLE);
  const currency = table?.rows.find((row) => row.id === "default")?.cells.currency;
  const formatter = currency === "美元" || currency === "USD" ? "dollar_rounded" : "cyn_rounded";
  const touch = (field) => {
    if (!field?.format || (field.format.formatter !== "cyn_rounded" && field.format.formatter !== "dollar_rounded")) return;
    field.format = { ...field.format, formatter };
  };
  for (const field of data.system.work_runs ?? []) if (String(field.id).startsWith("amount_")) touch(field);
  for (const field of data.system.conversations ?? []) if (String(field.id).startsWith("conversation_amount_")) touch(field);
}

/** Point formulas and lookups at a field the user already created under the same name. */
function remapField(field, ids) {
  const next = structuredClone(field);
  if (next.expression) next.expression = next.expression.replace(/\[\$([^\]]+)\]/g, (_, id) => `[$${ids.get(id) ?? id}]`);
  if (next.select) next.select = ids.get(next.select) ?? next.select;
  if (next.order_by) next.order_by = ids.get(next.order_by) ?? next.order_by;
  if (next.where) {
    next.where = next.where.map((condition) => ({
      ...condition,
      ...(condition.field_id ? { field_id: ids.get(condition.field_id) ?? condition.field_id } : {}),
      ...(condition.value?.type === "field_ref" ? { value: { ...condition.value, field_id: ids.get(condition.value.field_id) ?? condition.value.field_id } } : {}),
    }));
  }
  return next;
}
