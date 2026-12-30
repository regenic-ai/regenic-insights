export class BoardError extends Error {
  /** `code` is for programs, `message` for people. `details` is sent along with the answer. */
  constructor(message, status = 400, code = "", details = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function nearestRank(values, percentile) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const rank = Math.max(1, Math.ceil((percentile * sorted.length) / 100));
  return sorted[Math.min(sorted.length, rank) - 1];
}

export function resolveRange(filter, now = new Date()) {
  const timezone = filter.timezone || "UTC";
  if (filter.range.kind === "absolute") {
    return { from: filter.range.from, to: filter.range.to, timezone };
  }
  const today = zonedParts(now, timezone);
  const days = filter.range.preset === "today" ? 0 : filter.range.preset === "last_30_days" ? 29 : 6;
  const start = addDays(Number(today.year), Number(today.month), Number(today.day), -days);
  const end = addDays(Number(today.year), Number(today.month), Number(today.day), 1);
  return {
    from: utcFromZoned(start.year, start.month, start.day, timezone),
    to: utcFromZoned(end.year, end.month, end.day, timezone),
    timezone,
  };
}

const MAX_BUCKETS = 400;

export function enumerateBuckets(range, grain) {
  let cursor = bucketStart(zonedParts(new Date(range.from), range.timezone), grain);
  const buckets = [];
  for (;;) {
    const start = utcFromZoned(cursor.year, cursor.month, cursor.day, range.timezone);
    if (start >= range.to) break;
    if (buckets.length >= MAX_BUCKETS) {
      throw new BoardError(`时间范围太长，按这个粒度会超过 ${MAX_BUCKETS} 个分组，请缩短范围或换更粗的粒度`, 400, "too_many_buckets");
    }
    const next = addGrain(cursor, grain);
    const end = utcFromZoned(next.year, next.month, next.day, range.timezone);
    if (end > range.from) {
      buckets.push({
        key: grain === "month" ? `${cursor.year}-${pad(cursor.month)}` : isoDate(cursor),
        label: grain === "month" ? `${cursor.year}-${pad(cursor.month)}` : isoDate(cursor),
        start,
        end,
      });
    }
    cursor = next;
  }
  return buckets;
}

export function bucketStart(parts, grain) {
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  if (grain === "month") return { year, month, day: 1 };
  if (grain === "day") return { year, month, day };
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const back = weekday === 0 ? 6 : weekday - 1;
  return addDays(year, month, day, -back);
}

export function addGrain(cursor, grain) {
  if (grain === "month") {
    const date = new Date(Date.UTC(cursor.year, cursor.month - 1 + 1, 1));
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: 1 };
  }
  if (grain === "week") return addDays(cursor.year, cursor.month, cursor.day, 7);
  return addDays(cursor.year, cursor.month, cursor.day, 1);
}

const formatters = new Map();

/** Building a formatter costs far more than using one, and grouping calls this once per record. */
function formatterFor(timeZone) {
  if (!formatters.has(timeZone)) {
    formatters.set(timeZone, new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }));
  }
  return formatters.get(timeZone);
}

export function zonedParts(date, timeZone) {
  const parts = formatterFor(timeZone).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

/** The UTC instant at which this calendar day starts in the time zone. */
export function utcFromZoned(year, month, day, timeZone) {
  const midnight = Date.UTC(year, month - 1, day);
  let utc = midnight;
  let previous = midnight;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = zonedParts(new Date(utc), timeZone);
    const wall = Date.UTC(
      Number(parts.year), Number(parts.month) - 1, Number(parts.day),
      Number(parts.hour), Number(parts.minute), Number(parts.second),
    );
    if (wall === midnight) return new Date(utc).toISOString();
    previous = utc;
    utc += midnight - wall;
  }
  // Clocks jumped over midnight: the day starts at the later of the two candidates.
  return new Date(Math.max(utc, previous)).toISOString();
}

export function addDays(year, month, day, delta) {
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** Calendar days a relative window covers, as `[first, day after the last]`. Weeks start on Monday; "this" windows cover the whole week or month. */
export function relativeDays(within, timezone, now) {
  const parts = zonedParts(now, timezone);
  const today = { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
  const shift = (delta) => addDays(today.year, today.month, today.day, delta);
  const monthStart = { year: today.year, month: today.month, day: 1 };
  if (within === "today") return [today, shift(1)];
  if (within === "yesterday") return [shift(-1), today];
  if (within === "this_week") {
    const start = bucketStart(parts, "week");
    return [start, addDays(start.year, start.month, start.day, 7)];
  }
  if (within === "last_7_days") return [shift(-6), shift(1)];
  if (within === "last_30_days") return [shift(-29), shift(1)];
  if (within === "this_month") return [monthStart, addGrain(monthStart, "month")];
  const lastMonthEnd = addDays(today.year, today.month, 1, -1);
  return [{ year: lastMonthEnd.year, month: lastMonthEnd.month, day: 1 }, monthStart];
}

export function isoDate(cursor) {
  return `${cursor.year}-${pad(cursor.month)}-${pad(cursor.day)}`;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

/** Start of the page that holds `offset`, or of the last page when the rows run out before it. */
export function pageStart(offset, total, size) {
  const page = (at) => Math.max(0, Math.floor(at / size) * size);
  return Math.min(page(total - 1), page(Number(offset) || 0));
}

/** The same clock time some days or years earlier, on the calendar of the time zone. 29 February becomes the 28th. */
function shift(instant, { days = 0, years = 0 }, timezone) {
  const parts = zonedParts(new Date(instant), timezone);
  const [year, month, day] = [Number(parts.year) - years, Number(parts.month), Number(parts.day)];
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const moved = addDays(year, month, Math.min(day, last), -days);
  const sinceMidnight = Date.parse(instant) - Date.parse(utcFromZoned(Number(parts.year), month, day, timezone));
  return new Date(Date.parse(utcFromZoned(moved.year, moved.month, moved.day, timezone)) + sinceMidnight).toISOString();
}

/**
 * What a period is compared with: the one right before it, or the same dates a year ago.
 * A period still going on is compared up to the same moment, because half a day against a whole one always looks like a drop.
 */
export function comparedRange(range, kind, now = new Date()) {
  const running = now.getTime() > Date.parse(range.from) && now.getTime() < Date.parse(range.to);
  const end = running ? now.toISOString() : range.to;
  const days = Math.max(1, Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000));
  const by = kind === "year" ? { years: 1 } : { days };
  return { from: shift(range.from, by, range.timezone), to: shift(end, by, range.timezone), timezone: range.timezone, partial: running };
}
