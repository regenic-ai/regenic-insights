import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { BoardError } from "./query.mjs";

export const CURRENCIES = ["CNY", "USD"];
/** Unit prices are per million tokens. Cache writes are optional because some executors never report them. */
const REQUIRED = ["uncached_input_tokens", "cache_read_tokens", "output_tokens"];
const OPTIONAL = ["cache_write_tokens"];
const PRICE_MAX = 1_000_000;

/** Returns null when nothing is filled in. */
function validatePrice(price) {
  if (!price || typeof price !== "object" || Array.isArray(price)) throw new BoardError("单价不合法");
  const saved = {};
  for (const field of [...REQUIRED, ...OPTIONAL]) {
    const value = price[field];
    if (value == null) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > PRICE_MAX) {
      throw new BoardError("单价必须是 0 到 1000000 之间的数字");
    }
    saved[field] = value;
  }
  if (Object.keys(saved).length === 0) return null;
  if (REQUIRED.some((field) => saved[field] == null)) throw new BoardError("未缓存输入、缓存读、输出的单价都要填");
  return saved;
}

export function validatePrices(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new BoardError("单价不合法");
  if (!CURRENCIES.includes(input.currency)) throw new BoardError("币种只能是人民币或美元");
  const given = input.recipes ?? {};
  if (typeof given !== "object" || Array.isArray(given)) throw new BoardError("单价不合法");
  const recipes = {};
  for (const [id, price] of Object.entries(given)) {
    if (!id) throw new BoardError("单价不合法");
    const saved = validatePrice(price);
    if (saved) recipes[id] = saved;
  }
  const fallback = input.default == null ? null : validatePrice(input.default);
  return { currency: input.currency, ...(fallback ? { default: fallback } : {}), recipes };
}

/**
 * Prices live next to the boards, so rebuilding the analysis database keeps them.
 * The file is shared by every kernel this desktop connects to, so it can hold recipes the current one does not have.
 */
export function openPrices(path) {
  let prices = { currency: "CNY", recipes: {} };
  try {
    prices = validatePrices(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    // Missing or damaged file: start without prices.
  }
  return {
    get() {
      return structuredClone(prices);
    },
    save(input) {
      const next = validatePrices(input);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify(next));
      prices = next;
      return structuredClone(prices);
    },
  };
}
