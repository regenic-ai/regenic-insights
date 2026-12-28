import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

/** Everything here only carries the token prices and the cost measure of 0.1.4 to 0.1.6 over to data tables. */

const FIELDS = ["uncached_input_tokens", "cache_read_tokens", "cache_write_tokens", "output_tokens"];

function priceOf(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const price = {};
  for (const field of FIELDS) if (typeof value[field] === "number" && Number.isFinite(value[field]) && value[field] >= 0) price[field] = value[field];
  return Object.keys(price).length ? price : null;
}

/**
 * Prices saved by the settings panel of 0.1.5 and 0.1.6. They are read once, when the tables file is first created,
 * and the old file is left alone so going back to those versions still works.
 */
export function readPrices(path) {
  try {
    const saved = JSON.parse(readFileSync(path, "utf8"));
    const recipes = Object.entries(saved.recipes ?? {}).map(([id, value]) => [id, priceOf(value)]).filter(([id, price]) => id && price);
    const fallback = priceOf(saved.default);
    return { currency: saved.currency === "USD" ? "USD" : "CNY", ...(fallback ? { default: fallback } : {}), recipes: Object.fromEntries(recipes) };
  } catch {
    return { currency: "CNY", recipes: {} };
  }
}

const PRICE_TABLE = "t_recipe_prices";
const COST = "token_cost";
const TOKENS = [["uncached_input_tokens", "未缓存输入"], ["cache_read_tokens", "缓存读"], ["cache_write_tokens", "缓存写"], ["output_tokens", "输出"]];

/** Saved prices as an ordinary table, lookups and formula with the old rules, or null when nobody typed any. */
export function priceTables(prices) {
  if (!prices.default && !Object.keys(prices.recipes).length) return null;
  const cells = (recipeId, price) => ({
    ...(recipeId ? { recipe: recipeId } : {}),
    ...Object.fromEntries(TOKENS.filter(([token]) => price?.[token] != null).map(([token]) => [`price_${token}`, price[token]])),
  });
  const own = { field_id: "recipe", operator: "==", value: { type: "field_ref", field_id: "recipe_id" } };
  const fallback = { field_id: "recipe", operator: "empty" };
  const lookup = (id, name, select, where, aggregate) => ({ id, name, type: "lookup", from: PRICE_TABLE, select, conjunction: "and", where: [where], aggregate, helper: true });
  const part = ([token]) => `IF([$${token}] > 0, [$${token}] * IF([$own_price_rows] > 0, [$own_${token}], [$default_${token}]), 0)`;
  return {
    tables: [{
      id: PRICE_TABLE,
      name: "链路单价",
      note: "单价按每百万 token 填写。「链路」留空的那一行是默认单价，给没有单独填写的链路用。",
      fields: [
        { id: "recipe", name: "链路", type: "link", link_table: "recipes" },
        ...TOKENS.map(([token, name]) => ({ id: `price_${token}`, name: `${name}单价`, type: "number" })),
      ],
      rows: [
        { id: "default", cells: cells("", prices.default) },
        ...Object.entries(prices.recipes).map(([recipeId, price]) => ({ id: `r_${randomBytes(6).toString("hex")}`, cells: cells(recipeId, price) })),
      ],
    }],
    system: {
      work_runs: [
        lookup("own_price_rows", "链路单价行数", "recipe", own, "counta"),
        ...TOKENS.map(([token, name]) => lookup(`own_${token}`, `链路${name}单价`, `price_${token}`, own, "average")),
        ...TOKENS.map(([token, name]) => lookup(`default_${token}`, `默认${name}单价`, `price_${token}`, fallback, "average")),
        {
          id: COST,
          name: "估算金额",
          type: "formula",
          format: { formatter: prices.currency === "USD" ? "dollar_rounded" : "cyn_rounded", precision: 2 },
          expression: `IF(COUNTA(${TOKENS.map(([token]) => `[$${token}]`).join(", ")}) = 0, BLANK(), (\n  ${TOKENS.map(part).join("\n  + ")}\n) / 1000000)`,
        },
      ],
    },
  };
}

/** The unit prices looked up for the amounts were saved before a field could be marked as a helper. */
export function markPriceHelpers(data) {
  const ids = new Set(["own_price_rows", ...FIELDS.flatMap((token) => [`own_${token}`, `default_${token}`])]);
  for (const field of data.system.work_runs ?? []) if (ids.has(field.id)) field.helper = true;
}

/** Whether the old cost measure lives on as a field. */
export function hasCostField(definitions) {
  return Boolean(definitions.system.work_runs?.some((field) => field.id === COST));
}

/**
 * The cost used to be a built-in measure. Components that showed it read the field instead; a table that mixed it with other
 * measures hands it to a component of its own. Without the field there was nothing to show, so it is taken out.
 */
export function moveCostMeasure(board, kept) {
  const measuresOf = (component) => [component.measure, ...(component.measures ?? [])];
  const found = (board.components ?? []).filter((component) => !component.table && measuresOf(component).includes(COST));
  for (const component of found) {
    const cell = board.layout.find((item) => item.component_id === component.id);
    const others = measuresOf(component).filter((measure) => measure !== COST);
    const groups = [...(component.grain ? [{ field_id: "created_at", grain: component.grain }] : []), ...(component.split ? [{ field_id: component.split }] : [])];
    if (!groups.length && component.presentation !== "number") groups.push({ field_id: "recipe_id" });
    const moved = { id: component.id, title: component.title, table: "work_runs", presentation: component.presentation, series: [{ field_id: COST, rollup: "SUM" }], ...(groups.length ? { group_by: groups } : {}) };
    if (others.length) {
      component.measure = others[0];
      component.measures = others.slice(1);
      if (!component.measures.length) delete component.measures;
      const id = `${component.id}_cost`;
      if (!kept || !cell || board.components.length >= 12 || board.components.some((item) => item.id === id)) continue;
      board.components.push({ ...moved, id, title: `${component.title} · 估算金额` });
      board.layout.push({ ...cell, component_id: id, y: Math.max(...board.layout.map((item) => item.y + item.h)) });
    } else if (kept) {
      board.components[board.components.indexOf(component)] = moved;
    } else {
      board.components = board.components.filter((item) => item !== component);
      board.layout = board.layout.filter((item) => item !== cell);
      // The neighbour takes over the space, so the row has no hole.
      const beside = cell && board.layout.find((item) => item.y === cell.y && item.h === cell.h && (item.x === cell.x + cell.w || item.x + item.w === cell.x));
      if (beside) Object.assign(beside, { x: Math.min(beside.x, cell.x), w: beside.w + cell.w });
    }
  }
  return found.length > 0;
}
