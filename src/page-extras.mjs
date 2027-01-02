/**
 * What a dashboard offers around its charts: pivot tables, progress, comparisons and targets, slicers and linked groups,
 * exports, read-only links, template upgrades, and everything keyboards and screen readers need. `page.mjs` places these strings inside the page.
 * They are raw strings: write patterns as in plain JavaScript, and avoid backticks.
 */
export const extrasCss = String.raw`
  .sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
  .metric-btn .caption { display: flex; flex-wrap: wrap; gap: 0 10px; text-align: left; }
  .metric-btn.more .metric { font-size: 26px; }
  .metric-btn .caption b { color: var(--ink-2); font-weight: 600; font-variant-numeric: tabular-nums; }
  .prog { display: flex; flex-direction: column; gap: 7px; width: 100%; margin-top: auto; }
  .prog .top { display: flex; align-items: baseline; gap: 10px; }
  .prog .metric { font-size: 26px; }
  .prog .share { margin-left: auto; color: var(--ink-2); font-weight: 600; font-variant-numeric: tabular-nums; }
  .prog .track { display: block; height: 8px; border-radius: 99px; background: var(--hover); overflow: hidden; }
  .prog .track i { display: block; height: 100%; border-radius: 99px; background: var(--accent); }
  .prog .caption { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .goal { position: absolute; left: 0; right: 0; z-index: 1; height: 0; border-top: 2px dashed var(--ink-2); pointer-events: none; }
  .goal span { position: absolute; right: 0; bottom: 2px; padding: 0 5px; border-radius: 4px; background: var(--card); color: var(--ink-2); font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .series-legend .dash { width: 22px; height: 8px; margin-right: 6px; stroke-width: 2; stroke-linecap: butt; }
  .goal-note { margin: 0 0 6px; color: var(--ink-2); font-size: 12px; }
  .goal-note i { display: inline-block; width: 16px; margin-right: 6px; border-top: 2px dashed var(--ink-2); vertical-align: middle; }
  .pscroll { flex: 1; min-height: 0; overflow: auto; }
  .ptable { border-collapse: separate; border-spacing: 0; min-width: 100%; font-variant-numeric: tabular-nums; }
  .ptable th, .ptable td { height: 32px; padding: 0 10px; border-bottom: 1px solid var(--line); text-align: right; white-space: nowrap; font-weight: 400; background: var(--card); }
  .ptable thead th { position: sticky; top: 0; z-index: 2; height: 28px; color: var(--muted); font-size: 12px; }
  .ptable thead tr + tr th { top: 28px; }
  .ptable .rh { text-align: left; max-width: 200px; overflow: hidden; text-overflow: ellipsis; }
  .ptable .rh:first-child { position: sticky; left: 0; z-index: 1; }
  .ptable thead .rh:first-child { z-index: 3; }
  .ptable .sum { font-weight: 600; }
  .ptable tfoot td, .ptable tfoot th { position: sticky; bottom: 0; z-index: 2; border-top: 1px solid var(--line-2); border-bottom: 0; font-weight: 600; }
  .ptable button { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
  .ptable button:hover { color: var(--accent); }
  .body .picked { outline: 2px solid var(--accent); outline-offset: -1px; border-radius: 5px; }
  .slicers { display: contents; }
  .gfilter.add { border-style: dashed; color: var(--ink-2); }
  .gfilter.linked { border-color: var(--accent); background: var(--card); color: var(--ink); }
  .dpop .opts { max-height: 260px; overflow: auto; }
  .sheet-tools { display: flex; gap: 8px; margin-bottom: 10px; }
  .sheet-tools .text { flex: 1; min-width: 0; }
  .sheet-tools:empty { display: none; }
  .task > div.roomy { display: flex; flex-direction: column; width: 620px; max-height: calc(100vh - 40px); padding: 0; }
  .roomy > header { display: flex; align-items: center; gap: 8px; padding: 16px 16px 12px 22px; border-bottom: 1px solid var(--line); }
  .roomy > header h2 { flex: 1; margin: 0; }
  .roomy > .inside { flex: 1; min-height: 0; padding: 16px 22px; overflow: auto; }
  .roomy > footer { margin: 0; padding: 12px 22px; border-top: 1px solid var(--line); }
  .roomy h3 { margin: 18px 0 8px; color: var(--ink-2); font-size: 12px; font-weight: 600; }
  .roomy h3:first-child { margin-top: 0; }
  .roomy small { display: block; color: var(--muted); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
  .roomy .line { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line); }
  .roomy .line > span { flex: 1; min-width: 0; }
  .roomy .line .toggle { margin: 0; white-space: nowrap; font-size: 12px; }
  .roomy label.line { align-items: flex-start; cursor: pointer; }
  .roomy label.line input { width: 16px; height: 16px; margin: 1px 0 0; flex: none; accent-color: var(--accent); }
  .roomy .fresh { padding: 12px 14px; border-radius: 10px; background: var(--accent-soft); }
  .roomy .fresh .crow { display: flex; gap: 8px; margin-bottom: 6px; }
  .roomy .fresh .crow .text { flex: 1; min-width: 0; }
  .roomy .fresh .crow .btn { flex: none; width: auto; }
  .roomy .log { margin: 0; padding: 0; list-style: none; color: var(--ink-2); line-height: 1.9; font-size: 12px; }
  .roomy .log time { margin-right: 8px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .menu .dotted::after { content: ""; width: 7px; height: 7px; margin-left: auto; border-radius: 99px; background: var(--accent); }
  .tools button.moving { background: var(--accent-soft); color: var(--accent); }
  .shared-title { margin: 0; padding: 10px 0 12px; font-size: 15px; font-weight: 600; }
  .shared .bar1 .add-board, .shared .bar1 .vsep, .shared #data-tab, .shared #add, .shared #more, .shared .resize, .shared .hmenu, .shared .grip, .shared .psize, .shared .vstate { display: none !important; }
  .shared .head { cursor: default; }
  .shared:not(.records) .lsearch, .shared .lfilters { display: none; }
  @media (max-width: 760px) {
    .toolbar .seg { flex: 1 0 100%; }
    .toolbar .seg button { flex: 1; text-align: center; }
    .tools button { width: 32px; height: 32px; }
    .tools [data-act=move] { display: none; }
    .menu { top: auto; }
    .roomy .line { flex-wrap: wrap; }
    .toast { width: max-content; max-width: calc(100vw - 32px); }
  }
  @media (hover: none) { .tools { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }
`;

export const extrasScript = String.raw`
/** Notes come from the server in Chinese. */
const NOTES_EN = [
  [/渠道筛选不作用在这个组件上/g, "The channel filter does not apply here."],
  [/链路筛选不作用在这个组件上/g, "The recipe filter does not apply here."],
  [/「([^」]*)」的筛选不作用在这个组件上/g, "The filter on “$1” does not apply here."],
  [/未回复数看的是现在，不按时间筛选/g, "Unreplied shows the present and is not filtered by time."],
  [/只显示前 (\d+) 组，另有 (\d+) 组没有显示。/g, "Showing $1 groups. $2 more are left out."],
  [/有 ([\d,]+) 行算不出数字，没有计入：(.*?)。/g, "$1 rows have no usable number and are left out: $2."]
];
/** The last answer of every card, by component. */
const RESULTS = {};
/** Groups clicked on each board. They last until the page closes and are never saved. */
const PICKED = {};
/** What the values of a slicer are called, by "dataset/field". */
const SLICER_NAMES = {};
let sheetTicket = 0;

function able(what) { return !SHARE || Boolean(current && current.access && current.access[what]); }

/* ---------- comparisons, targets, progress, pivots ---------- */

function isShare(measure) {
  const column = COLUMNS[measure];
  return column ? /percentage/.test((column.format || {}).formatter || "") : MEASURE_UNITS[measure] === "ratio";
}
function signed(value, text) { return (value > 0 ? "+" : "") + text; }
function compareText(component, data) {
  const compare = data.compare;
  if (!compare) return "";
  const label = TEXT["compare_" + compare.kind];
  if (compare.error) return label + TEXT.colon + compare.error;
  if (compare.difference == null) return label + TEXT.colon + TEXT.nothingToCompare;
  const arrow = compare.difference > 0 ? "↑ " : compare.difference < 0 ? "↓ " : "";
  const points = isShare(component.measure);
  const amount = points ? signed(compare.difference, say("points", { n: (Math.round(compare.difference * 1000) / 10).toLocaleString(locale) }))
    : signed(compare.difference, fmt(component.measure, compare.difference, "value", data.unit));
  const share = points || compare.ratio == null ? "" : signed(compare.ratio, (Math.round(compare.ratio * 1000) / 10).toLocaleString(locale) + "%");
  return label + " " + arrow + (compare.difference === 0 ? TEXT.unchanged : share ? share + TEXT.bracketOpen + amount + TEXT.bracketClose : amount);
}
function compareTip(component, data) {
  const compare = data.compare;
  if (!compare || compare.error) return "";
  const day = function (iso, back) { return new Date(Date.parse(iso) - (back || 0)).toLocaleDateString(locale, { timeZone: boardZone(), month: "short", day: "numeric", year: "numeric" }); };
  return say(compare.partial ? "comparedWithPart" : "comparedWith", { from: day(compare.from), to: day(compare.to, 1), value: fmt(component.measure, compare.value, compare.value == null ? "empty" : "value", data.unit) });
}
function targetText(component, data) {
  const target = data.target;
  if (!target) return "";
  if (target.value == null) return TEXT.targetWord + TEXT.colon + (target.error || TEXT.noTargetValue);
  return TEXT.targetWord + " " + fmt(component.measure, target.value, "value", data.unit);
}
/** Whole share of the target, or null when there is nothing sensible to divide. */
function doneShare(data) {
  const target = data.target && data.target.value;
  return data.value == null || !(target > 0) ? null : data.value / target;
}
function shareText(share) { return (Math.round(share * 1000) / 10).toLocaleString(locale) + "%"; }
function targetSource(data) { return data.target && data.target.source ? say("targetFrom", { name: data.target.source === WORDS.zh.byHand ? TEXT.byHand : data.target.source }) : ""; }
function progressHtml(component, data) {
  const share = doneShare(data);
  const value = data.value == null ? TEXT.noValue : fmt(component.measure, data.value, "value", data.unit);
  const why = !data.target ? TEXT.setTarget : data.target.value == null ? targetText(component, data) : data.value == null ? TEXT.noValue : share == null ? TEXT.targetNotPositive : "";
  const text = [targetText(component, data), targetSource(data)].filter(Boolean).join(" · ");
  return '<button type="button" class="prog" data-key="all"><span class="top"><span class="metric' + (data.value == null ? " muted" : "") + '">' + esc(value) + "</span>" + (share == null ? "" : '<span class="share">' + shareText(share) + "</span>") + "</span>" +
    '<span class="track" role="progressbar" aria-label="' + esc(TEXT.progress) + '" aria-valuemin="0" aria-valuemax="100"' + (share == null ? "" : ' aria-valuenow="' + Math.round(share * 100) + '"') + ' aria-valuetext="' + esc(share == null ? why : shareText(share)) + '"><i style="width:' + Math.max(0, Math.min(100, (share || 0) * 100)) + '%"></i></span>' +
    '<span class="caption" title="' + esc(text) + '">' + esc(share == null ? why : text) + "</span></button>";
}
/** The line a chart is measured against, with where the number comes from. "top" places it from the top, otherwise from the bottom. */
function goalLine(component, target, place) { return target && target.value != null ? '<i class="goal" style="' + place + '"><span>' + esc(fmt(component.measure, target.value, "value", target.unit)) + "</span></i>" : ""; }
function goalNote(component, data) {
  if (!data.target || !(data.buckets || data.series)) return "";
  return '<p class="goal-note">' + (data.target.value == null ? "" : "<i></i>") + esc([targetText(component, data), targetSource(data)].filter(Boolean).join(" · ")) + "</p>";
}
function pivotHtml(component, data) {
  const rows = data.rows || [];
  if (!rows.length) return blank(TEXT.emptyData);
  const columns = data.columns;
  const across = data.across.concat({ key: "all", label: TEXT.sumWord, sum: true });
  const names = String(data.group_label || "").split(" / ");
  const several = columns.length > 1;
  const cell = function (key, column, values, sum) {
    return columns.map(function (measure, at) {
      const text = fmt(measure.key, values[at], values[at] == null ? "empty" : "value", measure.unit);
      return "<td" + (sum ? ' class="sum"' : "") + ">" + (values[at] == null ? '<span class="soft">—</span>' : '<button type="button" data-key="' + esc(key) + '" data-column="' + esc(column) + '" data-series="' + esc(measure.key) + '">' + esc(text) + "</button>") + "</td>";
    }).join("");
  };
  const line = function (key, row) { return data.across.map(function (item, at) { return cell(key, item.key, row.cells[at]); }).join("") + cell(key, "all", row.total, true); };
  const head = "<tr>" + names.map(function (name) { return '<th class="rh" scope="col"' + (several ? ' rowspan="2"' : "") + ">" + esc(name) + "</th>"; }).join("") + across.map(function (item) { return '<th scope="col"' + (several ? ' colspan="' + columns.length + '"' : "") + (item.sum ? ' class="sum"' : "") + ">" + esc(item.label) + "</th>"; }).join("") + "</tr>" +
    (several ? "<tr>" + across.map(function () { return columns.map(function (measure) { return '<th scope="col">' + esc(measure.label) + "</th>"; }).join(""); }).join("") + "</tr>" : "");
  return '<div class="pscroll" tabindex="0" role="region" aria-label="' + esc(say("pivotOf", { rows: data.group_label, columns: data.across_label })) + '"><table class="ptable"><thead>' + head + "</thead><tbody>" + rows.map(function (row) {
    return "<tr>" + row.parts.map(function (part, at) { return '<th class="rh" scope="row">' + (at ? esc(part) : '<button type="button" data-key="' + esc(row.key) + '" title="' + esc(row.label) + '">' + esc(part) + "</button>") + "</th>"; }).join("") + line(row.key, row) + "</tr>";
  }).join("") + '</tbody><tfoot><tr><th class="rh" scope="row" colspan="' + names.length + '">' + esc(TEXT.sumWord) + "</th>" + line("all", data.totals) + "</tr></tfoot></table></div>" + (data.total > data.limit ? pagerHtml(data, TEXT.rows, "") : "");
}

/** What a chart says, in one or two sentences, for people who cannot see it. */
function summaryOf(component, data) {
  if (data.loading || data.error) return "";
  const shown = function (item, measure) { return fmt(measure || component.measure, item.value, item.value == null ? "empty" : "value", item.unit); };
  // These already are text.
  if (component.presentation === "number" || component.presentation === "progress") return "";
  if (component.presentation === "pivot") return data.rows ? say("summaryPivot", { rows: data.total, columns: data.across.length, by: data.group_label, across: data.across_label, total: data.columns.map(function (column, at) { return column.label + " " + fmt(column.key, data.totals.total[at], data.totals.total[at] == null ? "empty" : "value", column.unit); }).join(TEXT.listJoin) }) : "";
  if (data.series) return data.series.map(function (line) {
    const points = line.points.filter(function (point) { return point.value != null; });
    if (!points.length) return seriesName(line) + TEXT.colon + TEXT.emptyData;
    const most = points.reduce(function (best, point) { return point.value > best.value ? point : best; });
    const measure = seriesMeasure(component, line);
    return say("summaryLine", { name: line.key === "all" ? component.title || labelOf(measure) : seriesName(line), first: points[0].label, from: shown(points[0], measure), last: points[points.length - 1].label, to: shown(points[points.length - 1], measure), peak: most.label, most: shown(most, measure) });
  }).join(TEXT.stop);
  const groups = data.buckets;
  if (!groups || !groups.length) return "";
  const some = groups.slice(0, 12).map(function (group) {
    return group.label + " " + (group.series ? group.series.map(function (item) { return labelOf(item.key) + " " + shown(item, item.key); }).join(TEXT.listJoin) : shown(group));
  });
  return say("summaryGroups", { n: groups.length }) + some.join(TEXT.semicolon) + (groups.length > some.length ? "…" : "");
}

function toolButton(name, icon, title, tone) { return '<button type="button" class="' + (tone || "") + '" data-act="' + name + '" title="' + esc(title) + '" aria-label="' + esc(title) + '">' + icon + "</button>"; }
/** Keeps the last answer of a card and what its groups are called. Previews draw other data and must not come here. */
function remember(component, data) {
  RESULTS[component.id] = data;
  const named = namedSplit(component, data);
  const names = (GROUPS[component.id] = {});
  (named.buckets || named.rows || ((named.series || [])[0] || {}).points || []).forEach(function (group) { names[group.key] = group.label; });
}
/** What the clicked part of a chart is called. */
function partName(component, key, column) {
  const across = ((RESULTS[component.id] || {}).across || []).filter(function (item) { return item.key === column; })[0];
  const row = key === "all" ? "" : (GROUPS[component.id] || {})[key] || (key === "other" ? TEXT.otherFields : key);
  return [row && axisLabel(row, locale), across && across.label].filter(Boolean).join(" · ");
}
/** Cards are drawn again after every query, so the keyboard goes back to where it was. */
function focusedPart() {
  const node = document.activeElement;
  const card = node && node.closest ? node.closest(".widget") : null;
  if (!card) return null;
  const data = node.dataset;
  const name = ["act", "key", "sort", "page"].filter(function (item) { return data[item] != null; })[0];
  return name ? { id: card.dataset.id, name: name, data: Object.assign({}, data) } : null;
}
function focusAgain(part) {
  if (!part) return;
  const card = Array.prototype.filter.call(document.querySelectorAll(".widget"), function (node) { return node.dataset.id === part.id; })[0];
  if (!card) return;
  const same = Array.prototype.filter.call(card.querySelectorAll("[data-" + part.name + "]"), function (node) { return node.dataset[part.name] === part.data[part.name] && node.dataset.series === part.data.series && node.dataset.column === part.data.column; })[0] || (part.name === "page" ? card.querySelector("[data-page]:not(:disabled)") : null);
  if (same) same.focus({ preventScroll: true });
}

/* ---------- groups that filter the whole board ---------- */

function pickedHere() { return (current && PICKED[current.id]) || []; }
/** The fields and values a group stands for. Null for "other" and totals, which are not one value. */
function groupOf(component, key) {
  const fields = (RESULTS[component.id] || {}).group_fields || [];
  if (!fields.length || !key || key === "all" || key === "other") return null;
  const keys = fields.length > 1 ? JSON.parse(key) : [key];
  if (keys.indexOf("other") >= 0) return null;
  const label = (GROUPS[component.id] || {})[key] || key;
  return fields.map(function (field, at) { return Object.assign({ component_id: component.id, values: [keys[at]], key: key, label: label }, field); });
}
/** Picks a group, or lets go of it when it was picked already. A component has one picked group at a time. */
function pickGroup(component, key) {
  const next = groupOf(component, key);
  if (!next) return false;
  const others = pickedHere().filter(function (item) { return item.component_id !== component.id; });
  const again = pickedHere().some(function (item) { return item.component_id === component.id && item.key === key; });
  PICKED[current.id] = again ? others : others.concat(next);
  picksChanged(again ? "" : say("filteredBy", { name: next[0].label }));
  return true;
}
function dropPick(id) {
  PICKED[current.id] = pickedHere().filter(function (item) { return id && item.component_id !== id; });
  picksChanged(TEXT.filterCleared);
}
function picksChanged(message) {
  resetListPages();
  paintSlicers();
  query();
  if (message) announce(message);
}
function markPicked(card, component) {
  const mine = pickedHere().filter(function (item) { return item.component_id === component.id; })[0];
  card.querySelectorAll(".body [data-key]").forEach(function (node) {
    const on = Boolean(mine) && node.dataset.key === mine.key && !node.dataset.column;
    node.classList.toggle("picked", on);
    if (on) node.setAttribute("aria-pressed", "true");
  });
}

/* ---------- slicers ---------- */

function slicersHere() { return (current && current.filter.slicers) || []; }
function slicerId(item) { return item.dataset_id + "/" + item.field_id; }
function slicerField(item) { return (fieldOf(item.dataset_id, item.field_id) || { name: lostName(slicerId(item), TEXT.fieldWord) }).name; }
async function slicerRead(item, search) {
  const query = "field_id=" + encodeURIComponent(item.field_id) + "&search=" + encodeURIComponent(search || "");
  const result = await api(zoned(SHARE ? "/api/slicer?dataset_id=" + encodeURIComponent(item.dataset_id) + "&" + query : "/api/datasets/" + encodeURIComponent(item.dataset_id) + "/values?" + query));
  const names = SLICER_NAMES[slicerId(item)] || (SLICER_NAMES[slicerId(item)] = {});
  (result.values || []).forEach(function (value) { names[value.key] = item.field_id === "channel" ? sourceLabel(value.key) : value.label; });
  return result;
}
function paintSlicers() {
  const box = $("#slicers");
  if (!current) { box.innerHTML = ""; return; }
  const picks = pickedHere().filter(function (item, index, all) { return all.findIndex(function (other) { return other.component_id === item.component_id; }) === index; });
  box.innerHTML = slicersHere().map(function (item, index) {
    const names = SLICER_NAMES[slicerId(item)];
    const label = function (value) { return (names && names[value]) || value; };
    const text = !item.values.length ? TEXT.allRecords : item.values.length === 1 ? label(item.values[0]) : say("andMore", { name: label(item.values[0]), n: item.values.length });
    return '<button type="button" class="gfilter' + (item.values.length ? " on" : "") + '" data-pop data-slicer="' + index + '" aria-haspopup="dialog"><span class="k">' + esc(slicerField(item)) + '</span><span class="v">' + esc(text) + "</span>" + ICON.down + "</button>";
  }).join("") + picks.map(function (item) {
    return '<button type="button" class="gfilter linked" data-unpick="' + esc(item.component_id) + '" title="' + esc(TEXT.clearPick) + '"><span class="k">' + esc(TEXT.pickedWord) + '</span><span class="v">' + esc(item.label) + '</span><span class="x" aria-hidden="true">' + ICON.close + "</span></button>";
  }).join("") + (SHARE || slicersHere().length >= 12 ? "" : '<button type="button" class="gfilter add" data-pop id="slicer-add">' + ICON.filter + "<span>" + esc(TEXT.addSlicer) + "</span></button>");
  box.querySelectorAll("[data-slicer]").forEach(function (button) { button.onclick = function () { openSlicer(button, Number(button.dataset.slicer)); }; });
  box.querySelectorAll("[data-unpick]").forEach(function (button) { button.onclick = function () { dropPick(button.dataset.unpick); }; });
  if ($("#slicer-add")) $("#slicer-add").onclick = function () { chooseSlicer($("#slicer-add")); };
  // Values picked in an earlier visit are stored by key, so their names are read once.
  slicersHere().forEach(function (item) {
    if (!item.values.length || SLICER_NAMES[slicerId(item)]) return;
    const board = current;
    slicerRead(item).then(function () { if (current === board) paintSlicers(); });
  });
}
function slicerChanged() {
  resetListPages();
  persist();
  paintSlicers();
  query();
}
async function openSlicer(button, index) {
  const item = slicersHere()[index];
  const pop = dataPop(button, "slicer:" + index, "");
  if (!pop) return;
  const name = slicerField(item);
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", name);
  pop.innerHTML = '<div class="ptitle">' + esc(name) + '</div><input class="pfield" type="search" placeholder="' + esc(TEXT.searchRows) + '" aria-label="' + esc(TEXT.searchRows) + '"><div class="opts"></div><p class="phint" role="status"></p><hr>' + menuItem("clear", ICON.reset, TEXT.showAll) + (SHARE ? "" : menuItem("remove", ICON.trash, TEXT.removeSlicer, "danger"));
  let timer = null;
  let ticket = 0;
  const draw = async function () {
    const mine = (ticket += 1);
    const result = await slicerRead(item, pop.querySelector(".pfield").value);
    if (mine !== ticket || !pop.isConnected) return;
    const box = pop.querySelector(".opts");
    if (result.error) { box.innerHTML = '<p class="pnote">' + esc(result.error) + "</p>"; return; }
    const names = SLICER_NAMES[slicerId(item)];
    // Picked values stay in sight even when no record has them now.
    const lost = pop.querySelector(".pfield").value ? [] : item.values.filter(function (value) { return !result.values.some(function (row) { return row.key === value; }); }).map(function (value) { return { key: value, count: 0 }; });
    box.innerHTML = lost.concat(result.values).map(function (row) {
      return '<label class="opt"><input type="checkbox" value="' + esc(row.key) + '"' + (item.values.indexOf(row.key) >= 0 ? " checked" : "") + "><span>" + esc(names[row.key] || row.key) + "</span><em>" + row.count.toLocaleString(locale) + "</em></label>";
    }).join("") || '<span class="empty">' + esc(TEXT.nothingFound) + "</span>";
    pop.querySelector(".phint").textContent = result.total > result.values.length ? say("firstValues", { n: result.values.length, total: result.total }) : "";
    box.querySelectorAll("input").forEach(function (input) {
      input.onchange = function () {
        const next = item.values.filter(function (value) { return value !== input.value; }).concat(input.checked ? input.value : []);
        if (next.length > 50) { input.checked = false; return toast(TEXT.tooManyValues); }
        item.values = next;
        slicerChanged();
      };
    });
  };
  pop.querySelector(".pfield").oninput = function () { clearTimeout(timer); timer = setTimeout(draw, 200); };
  bindMenu(pop, {
    clear: function () { if (item.values.length) { item.values = []; slicerChanged(); } },
    remove: function () { current.filter.slicers = slicersHere().filter(function (other) { return other !== item; }); slicerChanged(); }
  });
  await draw();
  if (pop.isConnected) pop.querySelector(".pfield").focus();
}
/** Offers the fields of the data this board already shows first, because those slicers have something to act on. */
async function chooseSlicer(button) {
  const pop = dataPop(button, "slicer-add", "");
  if (!pop) return;
  const used = current.components.map(function (component) { return component.table || component.dataset; });
  let dataset = used.filter(tableOf)[0] || (DATASETS[0] || {}).id;
  const draw = async function () {
    pop.innerHTML = '<div class="ptitle">' + esc(TEXT.addSlicer) + "<small>" + esc(TEXT.slicerHint) + '</small></div><select class="select" aria-label="' + esc(TEXT.whichData) + '">' + tablePicks(dataset) + '</select><div class="opts"><p class="pnote">' + esc(TEXT.loading) + "</p></div>";
    pop.querySelector("select").onchange = function (event) { dataset = event.target.value; draw(); };
    const info = DETAILS[dataset] || (await loadDetail(dataset));
    if (!info || !pop.isConnected || info.id !== dataset) return;
    const fields = splitFields(info, true);
    const free = fields.kinds.concat(fields.times, fields.rest).filter(function (field) { return !field.helper && !slicersHere().some(function (item) { return item.dataset_id === dataset && item.field_id === field.id; }); });
    pop.querySelector(".opts").innerHTML = free.map(function (field) { return '<button type="button" class="mi" data-field="' + esc(field.id) + '"><span>' + esc(field.name) + "</span></button>"; }).join("") || '<span class="empty">' + esc(TEXT.nothingToGroup) + "</span>";
    pop.querySelectorAll("[data-field]").forEach(function (row) {
      row.onclick = function () {
        const field = free.filter(function (item) { return item.id === row.dataset.field; })[0];
        current.filter.slicers = slicersHere().concat(Object.assign({ dataset_id: dataset, field_id: field.id, values: [] }, field.value_type === "datetime" ? { grain: "month" } : {}));
        closeFilterPopovers();
        persist();
        paintSlicers();
        const made = document.querySelector('[data-slicer="' + (slicersHere().length - 1) + '"]');
        if (made) made.click();
      };
    });
  };
  draw();
}

/* ---------- records behind a number ---------- */

async function openDetail(component, pick, label) {
  if (!able("records")) return toast(TEXT.noRecords);
  const ticket = (sheetTicket += 1);
  const view = { offset: 0, search: "" };
  const board = current;
  $("#sheet-title").textContent = (component.title || autoTitle(component)) + (label ? " · " + label : "");
  const group = groupOf(component, pick.key);
  $("#sheet-tools").innerHTML = '<input class="text" type="search" id="sheet-search" placeholder="' + esc(TEXT.searchRecords) + '" aria-label="' + esc(TEXT.searchRecords) + '">' + (group ? '<button type="button" class="btn plain" id="sheet-pick">' + ICON.filter + "<span>" + esc(TEXT.filterBoard) + "</span></button>" : "");
  $("#sheet-body").innerHTML = blank(TEXT.loading);
  if (group) $("#sheet-pick").onclick = function () { closePanels(); if (current === board) pickGroup(component, pick.key); };
  let timer = null;
  let reading = 0;
  const draw = async function () {
    const mine = (reading += 1);
    const body = await api("/api/detail", "POST", Object.assign({ component_id: component.id, offset: view.offset, limit: 50, search: view.search }, pick, draft()));
    if (ticket !== sheetTicket || mine !== reading) return;
    const items = body.items || [];
    $("#sheet-body").innerHTML = (items.length ? items.map(function (item) {
      return '<button type="button" class="ditem" data-target="' + esc(item.target) + '" data-id="' + esc(item.record_id) + '" data-thread="' + esc(item.thread_id || "") + '"><span class="lbl">' + esc(item.label) + "</span>" + (item.format !== undefined && item.value != null ? '<b class="num">' + esc(formatNumber(item.value, item.format)) + "</b>" : "") + "<time>" + esc(clock(item.at)) + "</time></button>";
    }).join("") : blank(body.error || (view.search ? TEXT.nothingFound : TEXT.noDetail))) + (body.total > 50 ? pagerHtml({ offset: view.offset, limit: 50, total: body.total }, TEXT.items, "") : body.total ? '<p class="caption">' + esc(say("recordCount", { n: body.total.toLocaleString(locale) })) + "</p>" : "");
    $("#sheet-body").querySelectorAll(".ditem").forEach(function (button) {
      button.onclick = function () { if (window.regenic) window.regenic.openRecord({ target: button.dataset.target, record_id: button.dataset.id, thread_id: button.dataset.thread || undefined }); };
      if (!window.regenic) button.disabled = true;
    });
    $("#sheet-body").querySelectorAll("[data-page]").forEach(function (button) { button.onclick = function () { view.offset = Number(button.dataset.page); draw(); }; });
  };
  $("#sheet-search").oninput = function () { clearTimeout(timer); timer = setTimeout(function () { view.search = $("#sheet-search").value.trim(); view.offset = 0; draw(); }, 250); };
  openPanel("#sheet");
  await draw();
}

/* ---------- exports ---------- */

async function exportCard(button, component) {
  const pop = dataPop(button, "export:" + component.id, "");
  if (!pop) return;
  pop.innerHTML = '<p class="pnote" role="status">' + esc(TEXT.exporting) + "</p>";
  const keyword = listKeywords[listKey(component.id)] || "";
  const file = await api("/api/export", "POST", Object.assign({ component_id: component.id, filters: keyword ? { title: keyword } : {}, locale: locale }, draft()));
  if (!pop.isConnected) return;
  if (file.error || file.csv == null) { pop.innerHTML = '<p class="pnote" role="alert">' + esc(file.error || TEXT.rebuilding) + "</p>"; return; }
  pop.innerHTML = '<div class="ptitle">' + esc(TEXT.exportWord) + "<small>" + esc(say("rowsCount", { n: file.rows.toLocaleString(locale) })) + "</small></div>" + (file.truncated ? '<p class="phint">' + esc(say("exportCut", { n: file.rows.toLocaleString(locale), total: file.total.toLocaleString(locale) })) + "</p>" : "") + menuItem("save", ICON.save, TEXT.downloadCsv, "main") + menuItem("copy", ICON.copy, TEXT.copyCsv);
  bindMenu(pop, {
    save: function () {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([file.csv], { type: "text/csv;charset=utf-8" }));
      link.download = file.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 60000);
      toast(say("exported", { name: file.filename }));
    },
    copy: async function () { toast((await copyText(file.csv.slice(1))) ? TEXT.copied : TEXT.copyFailed); }
  });
  pop.querySelector("[data-do]").focus();
}
/** The clipboard is not open to every window, so the older way is tried as well. */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    const area = document.createElement("textarea");
    area.value = text;
    area.className = "sr";
    document.body.appendChild(area);
    area.select();
    let done = false;
    try { done = document.execCommand("copy"); } catch (problem) { done = false; }
    area.remove();
    return done;
  }
}

/* ---------- windows ---------- */

function openTask(title) {
  const back = document.activeElement;
  const box = document.createElement("div");
  box.className = "task";
  box.innerHTML = '<div class="roomy" role="dialog" aria-modal="true"><header><h2></h2><button type="button" class="close" aria-label="' + esc(TEXT.closeWord) + '" title="' + esc(TEXT.closeWord) + '">' + ICON.close + '</button></header><div class="inside"></div><footer hidden></footer></div>';
  box.querySelector("h2").textContent = title;
  box.firstChild.setAttribute("aria-label", title);
  box.close = function () { box.remove(); if (back && back.isConnected) back.focus(); };
  box.onclick = function (event) { if (event.target === box) box.close(); };
  box.querySelector(".close").onclick = box.close;
  document.body.appendChild(box);
  box.querySelector(".close").focus();
  return box;
}
function logHtml(items) {
  return items.length ? '<ul class="log">' + items.map(function (item) {
    return "<li><time>" + esc(clock(item.at)) + "</time>" + esc(say("did_" + item.action, item)) + (item.action === "share_created" || item.action === "share_changed" ? TEXT.bracketOpen + esc(item.records ? TEXT.withRecords : TEXT.numbersOnly) + TEXT.bracketClose : "") + (item.action === "export" && item.share_id ? TEXT.bracketOpen + esc(TEXT.byLink) + TEXT.bracketClose : "") + "</li>";
  }).join("") + "</ul>" : "<small>" + esc(TEXT.noActivity) + "</small>";
}
async function openShares() {
  const board = current;
  const base = "/api/boards/" + encodeURIComponent(board.id);
  const box = openTask(say("shareName", { name: board.title }));
  const inside = box.querySelector(".inside");
  inside.innerHTML = blank(TEXT.loading);
  let made = null;
  const draw = async function () {
    const [found, past] = await Promise.all([api(base + "/shares"), api(base + "/activity")]);
    if (!box.isConnected) return;
    if (found.error) { inside.innerHTML = blank(found.error); return; }
    inside.innerHTML = "<h3>" + esc(TEXT.newLink) + "</h3><small>" + esc(TEXT.linkHint) + '</small><div class="line"><span><input class="text" id="s-note" maxlength="40" placeholder="' + esc(TEXT.linkNote) + '" aria-label="' + esc(TEXT.linkNote) + '"></span><label class="toggle"><input type="checkbox" id="s-records">' + esc(TEXT.allowRecords) + '</label><button type="button" class="btn primary" id="s-make">' + esc(TEXT.makeLink) + "</button></div>" +
      (made ? '<div class="fresh" role="status"><div class="crow"><input class="text" id="s-url" readonly aria-label="' + esc(TEXT.linkWord) + '" value="' + esc(made) + '"><button type="button" class="btn primary" id="s-copy">' + esc(TEXT.copyLink) + "</button></div><small>" + esc(TEXT.linkOnce) + "</small></div>" : "") +
      "<h3>" + esc(TEXT.activeLinks) + "</h3>" + (found.shares.length ? found.shares.map(function (share) {
        return '<div class="line"><span>' + esc(share.note || TEXT.linkWord) + "<small>" + esc(say("madeAt", { time: clock(share.created_at) })) + '</small></span><label class="toggle"><input type="checkbox" data-records="' + esc(share.id) + '"' + (share.records ? " checked" : "") + ">" + esc(TEXT.allowRecords) + '</label><button type="button" class="btn danger" data-revoke="' + esc(share.id) + '">' + esc(TEXT.revoke) + "</button></div>";
      }).join("") : "<small>" + esc(TEXT.noLinks) + "</small>") +
      "<h3>" + esc(TEXT.teamWord) + "</h3><small>" + esc(TEXT.teamHint) + "</small><h3>" + esc(TEXT.recentActivity) + "</h3>" + logHtml(past.items || []);
    $("#s-make").onclick = async function () {
      $("#s-make").disabled = true;
      const result = await api(base + "/shares", "POST", { note: $("#s-note").value, records: $("#s-records").checked });
      if (result.error) { $("#s-make").disabled = false; return toast(result.error); }
      made = result.url;
      await draw();
      if ($("#s-copy")) $("#s-copy").focus();
    };
    if (made) $("#s-copy").onclick = async function () { const done = await copyText(made); if (!done) $("#s-url").select(); toast(done ? TEXT.copied : TEXT.copyFailed); };
    inside.querySelectorAll("[data-records]").forEach(function (input) {
      input.onchange = async function () {
        const result = await api("/api/shares/" + input.dataset.records, "PUT", { records: input.checked });
        if (result.error) toast(result.error);
        draw();
      };
    });
    inside.querySelectorAll("[data-revoke]").forEach(function (button) {
      button.onclick = async function () {
        // A second click confirms, because a revoked link cannot be brought back.
        if (!button.dataset.armed) { button.dataset.armed = "1"; button.textContent = TEXT.confirmRevoke; return; }
        const result = await api("/api/shares/" + button.dataset.revoke, "DELETE", {});
        if (result.error) toast(result.error);
        else toast(TEXT.revoked);
        made = null;
        draw();
      };
    });
  };
  await draw();
}

/* ---------- template upgrades ---------- */

function partText(item, side) {
  const value = item[side];
  if (!value) return "";
  if (item.key === "board/filter") return [TEXT[(value.range || {}).preset] || TEXT.chosenTime, value.channel ? sourceLabel(value.channel) : "", value.recipe_id ? recipeLabel(value.recipe_id) : ""].filter(Boolean).join(" · ");
  if (item.part === "component") return [TEXT[value.presentation], autoTitle(value)].filter(Boolean).join(" · ");
  if (item.part === "measure") return [TEXT[value.presentation], autoTitle(value), value.split ? dimLabel(value.dataset, value.split) : "", value.grain ? TEXT["per_" + value.grain] : ""].filter(Boolean).join(" · ");
  if (item.part === "look") return value.title || "";
  return ((value.filter || {}).conditions || []).map(function (condition) { return [condition.field_id, condition.value].filter(function (part) { return part != null; }).join(" "); }).join(TEXT.joinAnd);
}
async function openUpgrade() {
  const board = current;
  const base = "/api/boards/" + encodeURIComponent(board.id);
  const box = openTask(TEXT.templateVersion);
  const inside = box.querySelector(".inside");
  const foot = box.querySelector("footer");
  inside.innerHTML = blank(TEXT.loading);
  const found = await api(localized(base + "/upgrade"));
  if (!box.isConnected) return;
  if (found.error) { inside.innerHTML = blank(found.error); return; }
  const adopt = function (saved, text) {
    boards = boards.map(function (item) { return item.id === saved.id ? saved : item; });
    current = saved;
    box.close();
    paintChrome();
    query();
    toast(text);
  };
  const failed = function (problem) {
    if (problem.code === "revision_conflict" || problem.code === "upgrade_changed") { box.close(); openUpgrade(); }
    toast(problem.error);
  };
  const template = found.template || {};
  const missing = (found.missing || []).map(function (need) { return "<li>" + esc(need.name) + "<small>" + esc(need.suggestion) + "</small></li>"; }).join("");
  inside.innerHTML = "<p>" + esc(found.up_to_date ? say("upToDate", { name: template.name || template.id || "", version: template.from || template.version || "" }) : say("upgradeLead", { name: template.name, from: template.from, to: template.to })) + "</p>" + (found.unavailable ? "<p>" + esc(found.unavailable) + "</p>" : "") + (missing ? "<ul>" + missing + "</ul>" : "") +
    found.items.map(function (item, index) {
      const before = partText(item, "before");
      const after = partText(item, "after");
      const change = item.part === "definition" ? item.title : item.change === "changed" ? (before === after || item.part === "layout" ? TEXT.adjusted : (before || "—") + " → " + (after || "—")) : after || before;
      return '<label class="line"><input type="checkbox" data-item="' + index + '"' + (item.mine ? "" : " checked") + "><span>" + esc((item.part !== "definition" && item.title ? "「" + item.title + "」" : "") + TEXT["change_" + (item.part === "component" ? item.change : item.part)]) + "<small>" + esc(change) + "</small>" + (item.mine ? "<small>" + esc(TEXT.yoursKept) + "</small>" : "") + "</span></label>";
    }).join("") + "<h3>" + esc(TEXT.historyWord) + "</h3>" + logHtml(found.history.slice().reverse().map(function (item) { return { at: item.at, action: item.action === "undo" ? "template_upgrade_undone" : "template_upgraded", from: item.from, to: item.to }; }));
  const can = found.items.length && !missing;
  foot.hidden = !can && !found.can_undo;
  foot.innerHTML = (found.can_undo ? '<button type="button" class="btn plain" id="u-undo">' + esc(TEXT.undoUpgrade) + "</button>" : "") + (can ? '<button type="button" class="btn primary" id="u-go">' + esc(TEXT.applyUpgrade) + "</button>" : "");
  if ($("#u-go")) $("#u-go").onclick = async function () {
    const accepted = found.items.filter(function (_, index) { return inside.querySelector('[data-item="' + index + '"]').checked; }).map(function (item) { return item.key; });
    $("#u-go").disabled = true;
    const saved = await api(localized(base + "/upgrade"), "POST", { revision: found.revision, to: template.to, accepted: accepted });
    if (saved.error) { $("#u-go").disabled = false; return failed(saved); }
    adopt(saved, say("upgraded", { version: template.to }));
  };
  if ($("#u-undo")) $("#u-undo").onclick = async function () {
    const button = $("#u-undo");
    if (found.edited_since && !button.dataset.armed) { button.dataset.armed = "1"; button.textContent = TEXT.undoLosesEdits; return; }
    const saved = await api(base + "/undo-upgrade", "POST", { revision: found.revision, discard_edits: Boolean(button.dataset.armed) });
    if (saved.error) return failed(saved);
    adopt(saved, TEXT.upgradeUndone);
  };
}

/* ---------- keyboard and screen readers ---------- */

function announce(text) { $("#live").textContent = ""; setTimeout(function () { $("#live").textContent = text; }, 30); }
/** Arrow keys move a card, Shift with an arrow key resizes it. */
function bindArrange(card, cell, component) {
  const button = card.querySelector("[data-act=move]");
  if (!button) return;
  const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  button.onclick = function () { announce(TEXT.moveHint); };
  button.onfocus = function () { button.classList.add("moving"); };
  button.onblur = function () { button.classList.remove("moving"); };
  button.onkeydown = function (event) {
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const next = event.shiftKey ? { x: cell.x, y: cell.y, w: cell.w + step[0], h: cell.h + step[1] } : { x: cell.x + step[0], y: cell.y + step[1], w: cell.w, h: cell.h };
    if (!fits(cell.component_id, next.x, next.y, next.w, next.h)) return announce(TEXT.noRoom);
    Object.assign(cell, next);
    place(card, cell);
    persist();
    announce(say("placedAt", { x: cell.x + 1, y: cell.y + 1, w: cell.w, h: cell.h }));
  };
}
/** Things that are clicked but are not buttons answer Enter and Space as well. */
document.addEventListener("keydown", function (event) {
  if (event.key !== "Enter" && event.key !== " ") return;
  const node = event.target;
  if (!node.matches || !node.matches("[role=button]:not(button)")) return;
  event.preventDefault();
  node.click();
});
/** Tab stays inside the window on top. */
document.addEventListener("keydown", function (event) {
  if (event.key !== "Tab" || document.querySelector("#wizard.on")) return;
  const tops = document.querySelectorAll(".task > div");
  const top = tops[tops.length - 1] || document.querySelector(".panel.on");
  if (!top || document.querySelector(".apop")) return;
  const stops = Array.prototype.filter.call(top.querySelectorAll("button, input, select, summary, [tabindex='0']"), function (node) { return !node.disabled && node.offsetParent; });
  if (!stops.length) return;
  const inside = top.contains(document.activeElement);
  const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
  if (inside && document.activeElement !== edge) return;
  event.preventDefault();
  (event.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
});
`;
