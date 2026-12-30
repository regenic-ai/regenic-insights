/** Chart axis text. Only a full day or month is shortened; any other label is shown as it is. */
export function axisLabel(label, locale = "zh-CN") {
  const text = String(label ?? "");
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (day) return `${Number(day[2])}/${Number(day[3])}`;
  const month = /^(\d{4})-(\d{2})$/.exec(text);
  if (month) return String(locale).toLowerCase().startsWith("en") ? String(Number(month[2])) : `${Number(month[2])}月`;
  return text;
}

/** Token series stack when every line is one of the token measures. */
export function stacksTokens(buckets, tokenKeys) {
  const names = (buckets[0] && buckets[0].series) || [];
  return names.length > 1 && names.every((item) => tokenKeys.includes(item.key));
}

/** A moment in the given time zone. Same calendar day shows the clock; otherwise the date as well. */
export function formatClock(iso, timezone = "UTC", now = new Date(), locale = "zh-CN") {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const day = (value) => value.toLocaleDateString("en-CA", { timeZone: timezone });
  const sameDay = day(now) === day(date);
  return sameDay
    ? date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone: timezone })
    : date.toLocaleString(locale, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: timezone });
}

/** Measure numbers: empty stays a dash, rates are percents, durations switch units, the rest use the locale. */
export function formatMeasure(value, style, unit, locale = "zh-CN") {
  if (style === "empty" || value == null) return "—";
  if (unit === "ratio") return `${Math.round(value * 1000) / 10}%`;
  if (unit === "duration") {
    const english = String(locale).toLowerCase().startsWith("en");
    const seconds = Math.round(value / 1000);
    if (seconds < 90) return english ? `${seconds} s` : `${seconds} 秒`;
    const minutes = Math.round(seconds / 60);
    if (minutes < 90) return english ? `${minutes} min` : `${minutes} 分钟`;
    return english ? `${Math.round(minutes / 6) / 10} h` : `${Math.round(minutes / 6) / 10} 小时`;
  }
  return Number(value).toLocaleString(locale);
}
