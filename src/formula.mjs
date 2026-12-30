import { addDays, utcFromZoned, zonedParts } from "./shared.mjs";

/** A cell that could not be computed. It travels as a value, so one bad row does not fail the whole table. */
export class CellError extends Error {}

/** Points at one record of a table. `text` is what people see; matching uses the id. */
export class LinkValue {
  constructor(table, id, text) {
    this.table = table;
    this.id = id;
    this.text = text;
  }
}

/** A system select. `code` is stored and compared; `text` is the name shown now. */
export class SelectValue {
  constructor(code, text) {
    this.code = String(code);
    this.text = text == null || text === "" ? this.code : String(text);
  }
}

const MAX_LENGTH = 4000;
const MAX_DEPTH = 60;
const CROSS_TABLE = "公式里还不能直接写跨表计算，请先加一个「查找引用」字段，再在公式里引用它";
const CROSS_FUNCTIONS = new Set(["FILTER", "MAP", "SUMIF", "COUNTIF", "SORT", "SORTBY", "LOOKUP"]);
const DAY = 86_400_000;

/* ---------- reading ---------- */

function tokenize(source) {
  if (typeof source !== "string" || !source.trim()) throw new CellError("公式是空的");
  if (source.length > MAX_LENGTH) throw new CellError(`公式最长 ${MAX_LENGTH} 个字符`);
  const tokens = [];
  let at = 0;
  const push = (type, value, start) => tokens.push({ type, value, start, end: at });
  while (at < source.length) {
    const char = source[at];
    const start = at;
    if (/\s/.test(char)) {
      at += 1;
    } else if (char === "[") {
      const close = source.indexOf("]", at);
      if (close < 0) throw new CellError("有一个 [ 没有对应的 ]");
      const name = source.slice(at + 1, close).trim();
      if (!name) throw new CellError("[ ] 里要写字段名");
      at = close + 1;
      push("ref", name, start);
    } else if (char === '"' || char === "“" || char === "”") {
      let text = "";
      at += 1;
      const closes = (value) => (char === '"' ? value === '"' : value === "”" || value === "“");
      for (;;) {
        if (at >= source.length) throw new CellError("有一段文字没有结束的引号");
        if (source[at] === "\\" && at + 1 < source.length) {
          text += source[at + 1];
          at += 2;
        } else if (closes(source[at])) {
          at += 1;
          break;
        } else {
          text += source[at];
          at += 1;
        }
      }
      push("text", text, start);
    } else if (/[0-9]/.test(char) || (char === "." && /[0-9]/.test(source[at + 1] ?? ""))) {
      const found = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(source.slice(at))[0];
      at += found.length;
      push("number", Number(found), start);
    } else if (/[A-Za-z_]/.test(char)) {
      const found = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(at))[0];
      at += found.length;
      push("name", found.toUpperCase(), start);
    } else {
      const two = source.slice(at, at + 2);
      const plain = { "，": ",", "（": "(", "）": ")" }[char] ?? char;
      if (["&&", "||", "!=", ">=", "<=", "=="].includes(two)) {
        at += 2;
        push("op", two === "==" ? "=" : two, start);
      } else if ("+-*/%&=<>(),.".includes(plain)) {
        at += 1;
        push("op", plain, start);
      } else {
        throw new CellError(`不认识的符号「${char}」`);
      }
    }
  }
  return tokens;
}

const LEVELS = [["||"], ["&&"], ["=", "!=", ">", ">=", "<", "<="], ["&"], ["+", "-"], ["*", "/", "%"]];

export function parseFormula(source) {
  const tokens = tokenize(source);
  let at = 0;
  let depth = 0;
  const isOp = (value) => tokens[at]?.type === "op" && tokens[at].value === value;
  const expect = (value) => {
    if (!isOp(value)) throw new CellError(tokens[at] ? `「${source.slice(tokens[at].start, tokens[at].end)}」前面少了「${value}」` : `少了「${value}」`);
    at += 1;
  };
  const binary = (level) => {
    if (level === LEVELS.length) return unary();
    let left = binary(level + 1);
    while (tokens[at]?.type === "op" && LEVELS[level].includes(tokens[at].value)) {
      const op = tokens[at].value;
      at += 1;
      left = { type: "binary", op, left, right: binary(level + 1) };
    }
    return left;
  };
  const unary = () => {
    if (isOp("-")) {
      at += 1;
      return { type: "negate", value: unary() };
    }
    return primary();
  };
  const primary = () => {
    const token = tokens[at];
    if (!token) throw new CellError("公式没有写完");
    if (token.type === "number" || token.type === "text") {
      at += 1;
      return { type: "literal", value: token.value };
    }
    if (token.type === "ref") {
      at += 1;
      if (isOp(".")) throw new CellError(CROSS_TABLE);
      return { type: "ref", name: token.value };
    }
    if (token.type === "name") {
      at += 1;
      if (CROSS_FUNCTIONS.has(token.value)) throw new CellError(CROSS_TABLE);
      if (!isOp("(")) {
        if (token.value === "TRUE" || token.value === "FALSE") return { type: "literal", value: token.value === "TRUE" };
        throw new CellError(`「${token.value}」要写成函数 ${token.value}( )，字段名要放在 [ ] 里`);
      }
      const spec = FUNCTIONS[token.value];
      if (!spec) throw new CellError(`没有「${token.value}」这个函数`);
      at += 1;
      const args = [];
      if (!isOp(")")) {
        for (;;) {
          args.push(nested());
          if (!isOp(",")) break;
          at += 1;
        }
      }
      expect(")");
      const [min, max] = spec.args;
      if (args.length < min || args.length > max) throw new CellError(`${token.value} 的参数个数不对，写法是 ${spec.usage}`);
      return { type: "call", name: token.value, args };
    }
    if (isOp("(")) {
      at += 1;
      const inner = nested();
      expect(")");
      return inner;
    }
    throw new CellError(`「${source.slice(token.start, token.end)}」放的位置不对`);
  };
  const nested = () => {
    depth += 1;
    if (depth > MAX_DEPTH) throw new CellError("公式嵌套太深");
    const node = binary(0);
    depth -= 1;
    return node;
  };
  const tree = nested();
  if (at < tokens.length) throw new CellError(`「${source.slice(tokens[at].start, tokens[at].end)}」前面少了运算符`);
  return tree;
}

/** Rewrites every [reference]. Formulas are stored with field ids and shown with field names, so renames never break them. */
export function rewriteRefs(source, rename) {
  let result = "";
  let last = 0;
  for (const token of tokenize(source)) {
    if (token.type !== "ref") continue;
    result += `${source.slice(last, token.start)}[${rename(token.value)}]`;
    last = token.end;
  }
  return result + source.slice(last);
}

/** Whether a formula spells out this exact text, as in [状态] = "进行中". */
export function mentionsText(source, texts) {
  return tokenize(source).some((token) => token.type === "text" && texts.includes(token.value));
}

export function formulaRefs(tree, found = new Set()) {
  if (tree.type === "ref") found.add(tree.name);
  if (tree.type === "binary") {
    formulaRefs(tree.left, found);
    formulaRefs(tree.right, found);
  }
  if (tree.type === "negate") formulaRefs(tree.value, found);
  if (tree.type === "call") tree.args.forEach((arg) => formulaRefs(arg, found));
  return found;
}

/* ---------- values ---------- */

export function scalar(value) {
  if (!Array.isArray(value)) return value;
  if (value.length === 0) return null;
  if (value.length === 1) return value[0];
  throw new CellError("这里有多个值，请先用 SUM、FIRST、ARRAYJOIN 等函数合成一个");
}

export function isBlank(value) {
  return value == null || value === "" || (Array.isArray(value) && value.every(isBlank));
}

export function toText(value, timezone = "UTC") {
  if (value == null) return "";
  if (value instanceof LinkValue || value instanceof SelectValue) return value.text;
  if (value instanceof Date) return dateText(value, timezone);
  if (typeof value === "boolean") return value ? "是" : "否";
  if (Array.isArray(value)) return value.map((item) => toText(item, timezone)).join("、");
  return String(value);
}

export function dateText(date, timezone) {
  const parts = zonedParts(date, timezone);
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  return parts.hour === "00" && parts.minute === "00" && parts.second === "00" ? day : `${day} ${parts.hour}:${parts.minute}`;
}

/** Text that is not a plain decimal number is an error, so it can never slip into a sum as 0. */
function toNumber(raw) {
  const value = scalar(raw);
  if (isBlank(value)) return null;
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value instanceof Date) throw new CellError("日期不能直接当数字算，请用 DAYS、YEAR 等函数");
  const text = value instanceof LinkValue || value instanceof SelectValue ? value.text : String(value).trim();
  if (!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) throw new CellError(`「${text.slice(0, 20)}」不是数字`);
  return Number(text);
}

/** `YYYY-MM-DD` means that calendar day in the board's time zone. */
export function toDate(raw, timezone) {
  const value = scalar(raw);
  if (isBlank(value)) return null;
  if (value instanceof Date) return value;
  const text = toText(value);
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (day) return new Date(utcFromZoned(Number(day[1]), Number(day[2]), Number(day[3]), timezone));
  const at = /^\d{4}-\d{2}-\d{2}T/.test(text) ? Date.parse(text) : NaN;
  if (Number.isNaN(at)) throw new CellError(`「${text.slice(0, 20)}」不是日期`);
  return new Date(at);
}

function truthy(raw) {
  const value = scalar(raw);
  if (isBlank(value)) return false;
  return typeof value === "boolean" ? value : typeof value === "number" ? value !== 0 : true;
}

function sameText(value, timezone) {
  return value instanceof Date ? String(value.getTime()) : toText(value, timezone).trim();
}

/** A checkbox is shown as 是 or 否. Comparisons written before that, with true or false, still match. */
export function shownCheckbox(text) {
  if (text === "true" || text === "是") return "是";
  if (text === "false" || text === "否") return "否";
  return text;
}

function holdsBoolean(value) {
  if (typeof value === "boolean") return true;
  return Array.isArray(value) && value.some(holdsBoolean);
}

/** Whether the shown text contains the needle. A checkbox also matches true/false, the same way equality does. */
export function containsText(haystack, needle, timezone, ignoreCase = false) {
  if (isBlank(needle)) return false;
  let text = toText(haystack, timezone);
  let want = toText(needle, timezone);
  if (holdsBoolean(haystack) || holdsBoolean(needle)) {
    text = shownCheckbox(text.trim());
    want = shownCheckbox(want.trim());
  }
  if (ignoreCase) {
    text = text.toLowerCase();
    want = want.toLowerCase();
  }
  return want !== "" && text.includes(want);
}

/** Text used to decide whether two cells are equal. Links to the same table compare by record, anything else by what is shown. */
export function matchKeys(left, right, timezone) {
  if (left instanceof LinkValue && right instanceof LinkValue && left.table === right.table) return [left.id, right.id];
  if (left instanceof SelectValue || right instanceof SelectValue) {
    const code = (value) => (value instanceof SelectValue ? value.code : sameText(value, timezone));
    return [code(left), code(right)];
  }
  if (left instanceof Date || right instanceof Date) {
    try {
      return [toDate(left, timezone).getTime(), toDate(right, timezone).getTime()];
    } catch {
      return [sameText(left, timezone), sameText(right, timezone)];
    }
  }
  const keys = [sameText(left, timezone), sameText(right, timezone)];
  return typeof scalar(left) === "boolean" || typeof scalar(right) === "boolean" ? keys.map(shownCheckbox) : keys;
}

export function equals(left, right, timezone) {
  if (isBlank(left) || isBlank(right)) return isBlank(left) && isBlank(right);
  if (left instanceof SelectValue || right instanceof SelectValue) {
    const tokens = (value) => (value instanceof SelectValue ? [value.code, value.text] : [sameText(value, timezone)]);
    const against = tokens(right);
    return tokens(left).some((item) => against.includes(item));
  }
  const [one, two] = matchKeys(left, right, timezone);
  return one === two;
}

/** Negative, zero or positive; null when the two cannot be ordered. */
export function order(left, right, timezone) {
  if (isBlank(left) || isBlank(right)) return null;
  if (left instanceof Date || right instanceof Date) {
    try {
      return toDate(left, timezone) - toDate(right, timezone);
    } catch {
      return null;
    }
  }
  try {
    return toNumber(left) - toNumber(right);
  } catch {
    return toText(left).localeCompare(toText(right), "zh");
  }
}

/* ---------- functions ---------- */

const MANY = 100;
const flat = (args) => args.flatMap((value) => (Array.isArray(value) ? value : [value]));
const numbers = (args) => flat(args).filter((value) => !isBlank(value)).map(toNumber);
const overNumbers = (compute) => (args) => {
  const values = numbers(args);
  return values.length ? compute(values) : null;
};
const onNumber = (compute) => (args) => {
  const values = args.map(toNumber);
  return values.some((value) => value == null) ? null : finite(compute(...values));
};
const rounded = (how) => onNumber((value, digits = 0) => {
  const scale = 10 ** Math.max(-9, Math.min(9, Math.trunc(digits)));
  const scaled = Math.abs(value) * scale;
  // Fifteen digits drop the noise of binary fractions, so 1.005 rounds as written and a whole number stays itself.
  return (Math.sign(value) * how(scaled < 1e15 ? Number(scaled.toPrecision(15)) : scaled)) / scale;
});
const datePart = (name) => (args, context) => {
  const date = toDate(args[0], context.timezone);
  return date ? Number(zonedParts(date, context.timezone)[name]) : null;
};
export const midnight = (date, timezone) => {
  const parts = zonedParts(date, timezone);
  return new Date(utcFromZoned(Number(parts.year), Number(parts.month), Number(parts.day), timezone));
};
const dayNumber = (date, timezone) => {
  const parts = zonedParts(date, timezone);
  return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / DAY;
};
const extreme = (sign) => (args, context) => {
  const values = flat(args).filter((value) => !isBlank(value));
  if (!values.length) return null;
  if (values.every((value) => value instanceof Date)) return values.reduce((best, value) => (sign * (value - best) > 0 ? value : best));
  return values.map(toNumber).reduce((best, value) => (sign * (value - best) > 0 ? value : best));
};

function finite(value) {
  if (!Number.isFinite(value)) throw new CellError("算出来的数字没有意义");
  return value;
}

/** `lazy` functions receive unevaluated arguments, because only the chosen branch may run. */
const FUNCTIONS = {
  IF: { args: [2, 3], usage: "IF(条件, 成立时, 不成立时)", note: "按条件取值", type: "branch", lazy: (args, run) => (truthy(run(args[0])) ? run(args[1]) : args[2] ? run(args[2]) : null) },
  IFS: {
    args: [2, MANY], usage: "IFS(条件1, 值1, 条件2, 值2, …)", note: "取第一个成立的条件对应的值", type: "branch",
    lazy: (args, run) => {
      for (let index = 0; index + 1 < args.length; index += 2) if (truthy(run(args[index]))) return run(args[index + 1]);
      return null;
    },
  },
  SWITCH: {
    args: [3, MANY], usage: "SWITCH([字段], 等于1, 值1, 等于2, 值2, …, 其他)", note: "按取值换成别的值", type: "branch",
    lazy: (args, run, context) => {
      const value = scalar(run(args[0]));
      let index = 1;
      for (; index + 1 < args.length; index += 2) if (equals(value, scalar(run(args[index])), context.timezone)) return run(args[index + 1]);
      return index < args.length ? run(args[index]) : null;
    },
  },
  IFBLANK: {
    args: [2, 2], usage: "IFBLANK([字段], 为空时)", note: "为空时换成另一个值", type: "branch",
    lazy: (args, run) => {
      const value = run(args[0]);
      return isBlank(value) ? run(args[1]) : value;
    },
  },
  IFERROR: {
    args: [2, 2], usage: "IFERROR(计算, 算不出时)", note: "算不出时换成另一个值", type: "branch",
    lazy: (args, run) => {
      try {
        return run(args[0]);
      } catch (error) {
        if (error instanceof CellError) return run(args[1]);
        throw error;
      }
    },
  },
  ISERROR: {
    args: [1, 1], usage: "ISERROR(计算)", note: "是否算不出", type: "checkbox",
    lazy: (args, run) => {
      try {
        run(args[0]);
        return false;
      } catch (error) {
        if (error instanceof CellError) return true;
        throw error;
      }
    },
  },
  ISBLANK: { args: [1, 1], usage: "ISBLANK([字段])", note: "是否为空", type: "checkbox", run: (args) => isBlank(args[0]) },
  BLANK: { args: [0, 0], usage: "BLANK()", note: "空值", type: "any", run: () => null },
  AND: { args: [1, MANY], usage: "AND(条件1, 条件2, …)", note: "全部成立", type: "checkbox", run: (args) => args.every(truthy) },
  OR: { args: [1, MANY], usage: "OR(条件1, 条件2, …)", note: "任意一个成立", type: "checkbox", run: (args) => args.some(truthy) },
  NOT: { args: [1, 1], usage: "NOT(条件)", note: "取反", type: "checkbox", run: (args) => !truthy(args[0]) },

  SUM: { args: [1, MANY], usage: "SUM(数字1, 数字2, …)", note: "求和，空值跳过", type: "number", run: overNumbers((values) => values.reduce((sum, value) => sum + value, 0)) },
  AVERAGE: { args: [1, MANY], usage: "AVERAGE(数字1, 数字2, …)", note: "平均值，空值跳过", type: "number", run: overNumbers((values) => values.reduce((sum, value) => sum + value, 0) / values.length) },
  MAX: { args: [1, MANY], usage: "MAX(数字1, 数字2, …)", note: "最大值，也可以比较日期", type: "branch", run: extreme(1) },
  MIN: { args: [1, MANY], usage: "MIN(数字1, 数字2, …)", note: "最小值，也可以比较日期", type: "branch", run: extreme(-1) },
  MEDIAN: {
    args: [1, MANY], usage: "MEDIAN(数字1, 数字2, …)", note: "中位数", type: "number",
    run: overNumbers((values) => {
      const sorted = [...values].sort((left, right) => left - right);
      const half = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
    }),
  },
  COUNTA: { args: [1, MANY], usage: "COUNTA([字段1], [字段2], …)", note: "不为空的个数", type: "number", run: (args) => flat(args).filter((value) => !isBlank(value)).length },
  ROUND: { args: [1, 2], usage: "ROUND(数字, 小数位)", note: "四舍五入", type: "number", run: rounded(Math.round) },
  ROUNDUP: { args: [1, 2], usage: "ROUNDUP(数字, 小数位)", note: "向上取", type: "number", run: rounded(Math.ceil) },
  ROUNDDOWN: { args: [1, 2], usage: "ROUNDDOWN(数字, 小数位)", note: "向下取", type: "number", run: rounded(Math.floor) },
  INT: { args: [1, 1], usage: "INT(数字)", note: "取整", type: "number", run: onNumber(Math.floor) },
  ABS: { args: [1, 1], usage: "ABS(数字)", note: "绝对值", type: "number", run: onNumber(Math.abs) },
  MOD: { args: [2, 2], usage: "MOD(数字, 除数)", note: "余数", type: "number", run: onNumber((value, by) => value - by * Math.floor(value / by)) },
  POWER: { args: [2, 2], usage: "POWER(数字, 次方)", note: "乘方", type: "number", run: onNumber((value, by) => value ** by) },
  SQRT: { args: [1, 1], usage: "SQRT(数字)", note: "平方根", type: "number", run: onNumber(Math.sqrt) },
  VALUE: { args: [1, 1], usage: "VALUE(文字)", note: "把文字换成数字", type: "number", run: (args) => toNumber(args[0]) },

  CONCATENATE: { args: [1, MANY], usage: "CONCATENATE(文字1, 文字2, …)", note: "拼接文字，也可以用 &", type: "text", run: (args, context) => args.map((value) => toText(value, context.timezone)).join("") },
  LEN: { args: [1, 1], usage: "LEN(文字)", note: "字数", type: "number", run: (args, context) => Array.from(toText(args[0], context.timezone)).length },
  LEFT: { args: [1, 2], usage: "LEFT(文字, 个数)", note: "取开头几个字", type: "text", run: (args, context) => Array.from(toText(args[0], context.timezone)).slice(0, Math.max(0, toNumber(args[1] ?? 1) ?? 0)).join("") },
  RIGHT: {
    args: [1, 2], usage: "RIGHT(文字, 个数)", note: "取结尾几个字", type: "text",
    run: (args, context) => {
      const count = Math.max(0, toNumber(args[1] ?? 1) ?? 0);
      return count ? Array.from(toText(args[0], context.timezone)).slice(-count).join("") : "";
    },
  },
  MID: {
    args: [3, 3], usage: "MID(文字, 第几个字开始, 个数)", note: "取中间几个字", type: "text",
    run: (args, context) => {
      const start = Math.max(1, toNumber(args[1]) ?? 1) - 1;
      return Array.from(toText(args[0], context.timezone)).slice(start, start + Math.max(0, toNumber(args[2]) ?? 0)).join("");
    },
  },
  CONTAIN: {
    args: [2, MANY], usage: "CONTAIN([字段], 文字)", note: "是否含有这段文字", type: "checkbox",
    run: (args, context) => {
      return flat(args.slice(1)).some((value) => containsText(args[0], value, context.timezone));
    },
  },
  SUBSTITUTE: {
    args: [3, 3], usage: "SUBSTITUTE(文字, 旧文字, 新文字)", note: "替换文字", type: "text",
    run: (args, context) => {
      const [text, from, to] = args.map((value) => toText(value, context.timezone));
      return from ? text.split(from).join(to) : text;
    },
  },
  TRIM: { args: [1, 1], usage: "TRIM(文字)", note: "去掉首尾空格", type: "text", run: (args, context) => toText(args[0], context.timezone).trim() },
  UPPER: { args: [1, 1], usage: "UPPER(文字)", note: "转大写", type: "text", run: (args, context) => toText(args[0], context.timezone).toUpperCase() },
  LOWER: { args: [1, 1], usage: "LOWER(文字)", note: "转小写", type: "text", run: (args, context) => toText(args[0], context.timezone).toLowerCase() },

  TODAY: { args: [0, 0], usage: "TODAY()", note: "今天", type: "datetime", run: (_args, context) => midnight(context.now, context.timezone) },
  NOW: { args: [0, 0], usage: "NOW()", note: "现在", type: "datetime", run: (_args, context) => context.now },
  DATE: {
    args: [3, 3], usage: "DATE(年, 月, 日)", note: "拼成日期", type: "datetime",
    run: (args, context) => {
      const [year, month, day] = args.map(toNumber);
      if (year == null || month == null || day == null) return null;
      const real = addDays(year, month, day, 0);
      return new Date(utcFromZoned(real.year, real.month, real.day, context.timezone));
    },
  },
  YEAR: { args: [1, 1], usage: "YEAR(日期)", note: "年", type: "number", run: datePart("year") },
  MONTH: { args: [1, 1], usage: "MONTH(日期)", note: "月", type: "number", run: datePart("month") },
  DAY: { args: [1, 1], usage: "DAY(日期)", note: "日", type: "number", run: datePart("day") },
  HOUR: { args: [1, 1], usage: "HOUR(日期)", note: "小时", type: "number", run: datePart("hour") },
  WEEKDAY: {
    args: [1, 1], usage: "WEEKDAY(日期)", note: "星期几，周一是 1", type: "number",
    run: (args, context) => {
      const date = toDate(args[0], context.timezone);
      return date ? ((dayNumber(date, context.timezone) + 3) % 7) + 1 : null;
    },
  },
  DAYS: {
    args: [2, 2], usage: "DAYS(结束日期, 开始日期)", note: "相差几个日历日", type: "number",
    run: (args, context) => {
      const [end, start] = args.map((value) => toDate(value, context.timezone));
      return end && start ? dayNumber(end, context.timezone) - dayNumber(start, context.timezone) : null;
    },
  },

  FIRST: { args: [1, 1], usage: "FIRST([查找引用])", note: "多个值里的第一个", type: "branch", run: (args) => flat(args)[0] ?? null },
  LAST: { args: [1, 1], usage: "LAST([查找引用])", note: "多个值里的最后一个", type: "branch", run: (args) => flat(args).at(-1) ?? null },
  ARRAYJOIN: { args: [1, 2], usage: 'ARRAYJOIN([查找引用], "、")', note: "把多个值拼成文字", type: "text", run: (args, context) => flat([args[0]]).filter((value) => !isBlank(value)).map((value) => toText(value, context.timezone)).join(args[1] == null ? "、" : toText(args[1])) },
};

export function functionList() {
  return Object.entries(FUNCTIONS).map(([name, spec]) => ({ name, usage: spec.usage, note: spec.note }));
}

/* ---------- running ---------- */

function arithmetic(op, left, right, timezone) {
  const one = scalar(left);
  const two = scalar(right);
  if (one instanceof Date || two instanceof Date) {
    if (isBlank(one) || isBlank(two)) return null;
    if (op === "-" && one instanceof Date && two instanceof Date) return (one - two) / DAY;
    if (one instanceof Date && !(two instanceof Date) && (op === "+" || op === "-")) {
      const days = toNumber(two);
      return days == null ? null : shiftDays(one, (op === "+" ? 1 : -1) * days, timezone);
    }
    throw new CellError("日期只能相减，或加减天数");
  }
  const a = toNumber(one);
  const b = toNumber(two);
  // A missing number stays missing, so an absent price can never pass for a price of zero.
  if (a == null || b == null) return null;
  if (op === "+") return a + b;
  if (op === "-") return a - b;
  if (op === "*") return a * b;
  if (b === 0) throw new CellError("除数是 0");
  return op === "/" ? a / b : a % b;
}

/** How far the clocks of the time zone are ahead of UTC at this instant. */
function offsetAt(utc, timezone) {
  const parts = zonedParts(new Date(utc), timezone);
  return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second)) - utc;
}

/**
 * The instant a clock in the time zone shows this wall time, given as if it were UTC. A wall time the clocks show twice is
 * the first of the two; one they skip over moves forward by the jump.
 */
function instantOf(wall, timezone) {
  const first = wall - offsetAt(wall, timezone);
  if (offsetAt(first, timezone) === offsetAt(wall, timezone)) return first;
  const second = wall - offsetAt(first, timezone);
  if (offsetAt(second, timezone) === offsetAt(first, timezone)) return second;
  return Math.max(first, second);
}

/**
 * Moves a date by calendar days in the time zone, keeping its time of day, so a day with 23 or 25 hours still counts as one.
 * A fraction of a day moves by that many hours.
 */
function shiftDays(date, days, timezone) {
  const whole = Math.trunc(days);
  const parts = zonedParts(date, timezone);
  const target = addDays(Number(parts.year), Number(parts.month), Number(parts.day), whole);
  const millis = date.getUTCMilliseconds();
  const wall = Date.UTC(target.year, target.month - 1, target.day, Number(parts.hour), Number(parts.minute), Number(parts.second));
  return new Date(instantOf(wall, timezone) + millis + (days - whole) * DAY);
}

export function runFormula(tree, context) {
  const run = (node) => {
    if (node.type === "literal") return node.value;
    if (node.type === "ref") {
      const value = context.read(node.name);
      if (value instanceof CellError) throw value;
      return value;
    }
    if (node.type === "negate") {
      const value = toNumber(run(node.value));
      return value == null ? null : -value;
    }
    if (node.type === "call") {
      const spec = FUNCTIONS[node.name];
      return spec.lazy ? spec.lazy(node.args, run, context) : spec.run(node.args.map(run), context);
    }
    if (node.op === "&&") return truthy(run(node.left)) && truthy(run(node.right));
    if (node.op === "||") return truthy(run(node.left)) || truthy(run(node.right));
    const left = run(node.left);
    const right = run(node.right);
    if (node.op === "&") return toText(left, context.timezone) + toText(right, context.timezone);
    if (node.op === "=") return equals(scalar(left), scalar(right), context.timezone);
    if (node.op === "!=") return !equals(scalar(left), scalar(right), context.timezone);
    if ([">", ">=", "<", "<="].includes(node.op)) {
      const compared = order(scalar(left), scalar(right), context.timezone);
      if (compared == null) return false;
      return node.op === ">" ? compared > 0 : node.op === ">=" ? compared >= 0 : node.op === "<" ? compared < 0 : compared <= 0;
    }
    const value = arithmetic(node.op, left, right, context.timezone);
    return typeof value === "number" ? finite(value) : value;
  };
  try {
    return run(tree);
  } catch (error) {
    if (error instanceof CellError) return error;
    throw error;
  }
}

/** What a formula gives back: number, text, datetime, checkbox, or any when branches differ. */
export function formulaType(tree, typeOfRef) {
  const of = (node) => {
    if (node.type === "literal") return typeof node.value === "number" ? "number" : typeof node.value === "boolean" ? "checkbox" : "text";
    if (node.type === "ref") return typeOfRef(node.name);
    if (node.type === "negate") return "number";
    if (node.type === "binary") {
      if (node.op === "&") return "text";
      if (!["+", "-", "*", "/", "%"].includes(node.op)) return "checkbox";
      const dates = [node.left, node.right].filter((side) => of(side) === "datetime").length;
      return dates === 1 ? "datetime" : "number";
    }
    const { type } = FUNCTIONS[node.name];
    if (type !== "branch") return type;
    return merge(branches(node).map(of));
  };
  const branches = ({ name, args }) => {
    if (name === "IF") return args.slice(1);
    if (name === "IFS") return args.filter((_, index) => index % 2 === 1);
    if (name === "SWITCH") return args.slice(1).filter((_, index, rest) => index % 2 === 1 || (index === rest.length - 1 && rest.length % 2 === 1));
    return args;
  };
  const merge = (types) => {
    const known = [...new Set(types.filter((type) => type !== "any"))];
    return known.length === 1 ? known[0] : "any";
  };
  return of(tree);
}
