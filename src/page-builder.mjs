/**
 * The page a chart is made on: a large preview on the left, what it shows on the right. `page.mjs` places these strings inside the page.
 * Charts are edited as one plain description, a "spec". How it is stored, as built-in measures or as a table component, is worked out from it.
 * They are raw strings: write patterns as in plain JavaScript, and avoid backticks.
 */
export const builderCss = String.raw`
  .panel.builder { left: 0; width: auto; background: var(--bg); box-shadow: none; transform: translateY(12px); opacity: 0; transition: opacity .15s, transform .18s, visibility 0s .18s; }
  .panel.builder.on { transform: none; opacity: 1; transition: opacity .15s, transform .18s; }
  .builder .panel-head { padding: 12px 24px; background: var(--card); }
  .builder .panel-head h2 { flex: none; }
  .crumb { max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
  .crumb:hover { color: var(--ink); }
  .builder .panel-head i { color: var(--line-2); font-style: normal; }
  .btarget { display: flex; align-items: center; gap: 8px; color: var(--ink-2); white-space: nowrap; }
  .btarget .select { width: auto; max-width: 200px; height: 30px; }
  .bmain { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 380px; }
  .bleft { display: flex; flex-direction: column; gap: 18px; min-height: 0; padding: 24px; overflow: auto; }
  .builder .preview { flex: 1; min-height: 320px; height: auto; padding: 20px 22px; box-shadow: var(--shadow-sm); }
  .builder .preview .head h3 { color: var(--ink); font-size: 15px; }
  .builder .preview .metric { font-size: 56px; }
  .builder .preview .metric-btn { margin: auto; align-items: center; }
  .btry h3 { margin: 0 0 8px; color: var(--ink-2); font-size: 12px; font-weight: 600; }
  .btry div { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px; }
  .btry button { display: flex; align-items: center; gap: 9px; min-width: 0; padding: 10px 12px; border: 1px solid var(--line-2); border-radius: 10px; background: var(--card); }
  .btry button:hover { border-color: var(--accent); color: var(--accent); }
  .btry span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .btry svg, .btry .n { flex: none; width: 16px; color: var(--muted); font-size: 11px; font-weight: 700; }
  .bside { min-height: 0; padding: 22px 24px; border-left: 1px solid var(--line); background: var(--card); overflow: auto; }
  .bside .section > .label { color: var(--ink); font-size: 13px; }
  .bside .select, .bside .text { padding-left: 12px; background: var(--card); }
  .bside .second { margin-top: 8px; }
  .bside .crow .seg { flex: none; }
  .bside details > summary { padding: 6px 0 14px; color: var(--ink-2); font-weight: 600; cursor: pointer; }
  .types button:disabled { opacity: .4; cursor: default; background: none; }
  @media (max-width: 760px) {
    .builder .panel-head { flex-wrap: wrap; padding: 10px 16px; }
    .btarget { order: 3; flex: 1 0 100%; }
    .btarget .select { flex: 1; max-width: none; }
    .bmain { display: block; overflow: auto; }
    .bleft { padding: 14px 16px; overflow: visible; }
    .builder .preview { flex: none; height: 300px; min-height: 0; }
    .btry div { display: flex; overflow-x: auto; }
    .btry button { flex: none; max-width: 210px; }
    .bside { padding: 16px; border-left: 0; border-top: 1px solid var(--line); overflow: visible; }
  }
`;

export const builderHtml = String.raw`
<aside class="panel builder" id="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
  <div class="panel-head">
    <button class="crumb" id="b-back" type="button"></button><i>/</i><h2 id="drawer-title"></h2>
    <div class="grow"></div>
    <label class="btarget" id="b-target"><span data-t="putOn"></span><select class="select" id="b-boards"></select></label>
    <button class="btn danger" id="d-delete" type="button" data-t="removeComponent"></button>
    <button class="btn plain" id="b-cancel" type="button" data-t="cancel"></button>
    <button class="btn primary" id="d-apply" type="button"></button>
  </div>
  <div class="bmain">
    <div class="bleft"><div class="preview" id="preview"></div><div class="btry" id="b-try"></div></div>
    <div class="bside">
      <div id="b-form"></div>
      <div id="f-table" hidden></div>
      <div class="section" id="f-lsource"><label class="label" for="d-lsource" data-t="channel"></label><select class="select" id="d-lsource"></select></div>
      <div class="section" id="f-lfields"><div class="label"><span data-t="shownColumns"></span><span class="hint" data-t="nameAlwaysShown"></span></div><div class="checks" id="d-lfields"></div></div>
      <div class="section" id="f-lsort"><div class="label"><span data-t="sort"></span></div>
        <div style="display:flex; gap:8px"><select class="select" id="d-lsort" style="flex:1"></select><div class="seg" id="d-ldir"><button type="button" data-v="asc" data-t="ascending"></button><button type="button" data-v="desc" data-t="descending"></button></div></div>
      </div>
      <div class="section" id="f-litem"><div class="label"><span data-t="col_item_status"></span><span class="hint" data-t="noneMeansAll"></span></div><div class="pills" id="d-litem"></div></div>
      <div class="section" id="f-lrun"><div class="label"><span data-t="col_run"></span><span class="hint" data-t="noneMeansAll"></span></div><div class="pills" id="d-lrun"></div></div>
      <div class="section" id="f-lrange">
        <label class="toggle"><input id="d-lunreplied" type="checkbox"><span data-t="onlyUnreplied"></span></label>
        <label class="toggle"><input id="d-lrange" type="checkbox"><span data-t="onlyActive"></span></label>
      </div>
      <div class="section"><div class="label" data-t="chartStyle"></div><div class="types" id="types"></div></div>
      <details id="b-more"><summary data-t="moreSettings"></summary>
        <div class="section" id="f-title"><label class="label" for="d-title" data-t="boardTitle"></label><input class="text" id="d-title" maxlength="80"></div>
        <div id="b-extra"></div>
      </details>
    </div>
  </div>
</aside>
`;

export const builderScript = String.raw`
const FILTER_OPS = Object.keys(CHART_OPS).reduce(function (found, key) { found[CHART_OPS[key]] = key; return found; }, {});
/** What the chart on the page shows. Null while a list is edited. */
let draftSpec = null;
let targetBoard = null;
let previewTicket = 0;
let drawerTicket = 0;

/* ---------- specs ---------- */

/** Settings that do not depend on how the numbers are stored. */
const EXTRA_KEYS = ["top", "compare", "target", "on_click"];
const TARGETED = ["number", "progress", "bar", "line"];
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function infoOf(spec) { return DETAILS[spec.dataset]; }
function infoField(info, id) { return info.fields.filter(function (field) { return field.id === id; })[0]; }
function metricOf(info, id) { return info.metrics.filter(function (metric) { return metric.id === id; })[0]; }
function isTime(info, id) { return (infoField(info, id) || {}).value_type === "datetime"; }
/** Fields worth splitting a chart by: times, choices, links and flags. Free text and numbers come with "all". */
function splitFields(info, all) {
  const usable = info.fields.filter(function (field) { return field.groupable && field.role !== "identifier"; });
  const kinds = usable.filter(function (field) { return !field.helper && (field.type === "select" || field.link || field.value_type === "boolean"); });
  const times = usable.filter(function (field) { return field.value_type === "datetime"; }).sort(function (left, right) { return (right.id === info.time_field) - (left.id === info.time_field); });
  return all ? { times: times, kinds: kinds, rest: usable.filter(function (field) { return times.indexOf(field) < 0 && kinds.indexOf(field) < 0; }) } : { times: times, kinds: kinds, rest: [] };
}
function blankSpec(dataset, type) { return { id: "c" + Date.now().toString(16), title: "", dataset: dataset, type: type, metrics: [], by: [], filters: { logic: "and", items: [] }, keep: {} }; }
/** A chart that already says something: records over time, or by the first kind, or how many there are. */
function startSpec(dataset) {
  const info = DETAILS[dataset];
  const spec = blankSpec(dataset, "bar");
  spec.metrics = [{ metric: info.metrics.filter(function (metric) { return metric.records; })[0].id }];
  const fields = splitFields(info);
  const by = fields.times.filter(function (field) { return field.id === info.time_field; })[0] || fields.kinds[0];
  if (by) spec.by = [{ field_id: by.id }];
  return settleSpec(spec);
}
function sameJson(left, right) { return stableJson(left) === stableJson(right); }
/** Reads a stored component. The caller has loaded the details of its dataset. */
function specOf(component) {
  const dataset = component.table || component.dataset;
  const info = DETAILS[dataset];
  const spec = Object.assign(blankSpec(dataset, component.presentation), { id: component.id, title: component.title || "" });
  const known = ["id", "title", "presentation", "dataset", "measure", "measures", "split", "grain", "table", "count_all", "series", "group_by", "filter", "view_id", "time_field", "number_format", "list_records", "pivot_by", "top", "compare", "target", "on_click"];
  EXTRA_KEYS.forEach(function (key) { if (component[key] != null) spec[key] = clone(component[key]); });
  Object.keys(component).forEach(function (key) { if (known.indexOf(key) < 0) spec.keep[key] = clone(component[key]); });
  if (component.list_records) spec.list_records = true;
  if (!component.table) {
    spec.metrics = [component.measure].concat(component.measures || []).map(function (id) { return { metric: id }; });
    if (component.grain) spec.by.push({ field_id: info.time_field, grain: component.grain });
    if (component.split) spec.by.push({ field_id: Object.keys(info.splits).filter(function (id) { return info.splits[id] === component.split; })[0] });
    if (spec.title === titleOf(spec)) spec.title = "";
    return spec;
  }
  spec.stored = "table";
  let conditions = clone((component.filter || {}).conditions || []);
  const both = (component.filter || {}).conjunction !== "or" || conditions.length < 2;
  // A built-in measure that was written out as a table component is recognised again.
  const written = info.metrics.filter(function (metric) {
    const query = metric.query;
    const asked = component.count_all ? Boolean(query.count_all) : Boolean(query.series) && sameJson(query.series, component.series);
    return asked && (both || !query.conditions.length) && sameJson(query.conditions, conditions.slice(0, query.conditions.length)) && (!metric.now || component.time_field === "");
  }).sort(function (left, right) { return right.query.conditions.length - left.query.conditions.length; })[0];
  if (written) {
    spec.metrics = [{ metric: written.id }];
    conditions = conditions.slice(written.query.conditions.length);
  } else spec.metrics = component.count_all ? [{ metric: info.metrics.filter(function (metric) { return metric.records; })[0].id }] : clone(component.series || []);
  if (component.number_format && !(written && sameJson(written.query.number_format || null, component.number_format))) spec.number_format = clone(component.number_format);
  spec.by = clone(component.group_by || []);
  if (component.pivot_by) spec.across = clone(component.pivot_by);
  spec.filters = { logic: both ? "and" : "or", items: conditions.map(function (item) { return Object.assign({ field_id: item.field_id, operator: FILTER_OPS[item.operator] }, item.value === undefined ? {} : { value: item.value }); }) };
  if (component.view_id) spec.view_id = component.view_id;
  if (component.time_field != null && !(written && written.now)) spec.time_field = component.time_field;
  if (spec.title === titleOf(spec)) spec.title = "";
  return spec;
}
function metricName(info, item) {
  if (item.metric) return (metricOf(info, item.metric) || { name: item.metric }).name;
  const field = infoField(info, item.field_id);
  return (field ? field.name : lostName(info.id + "/" + item.field_id, TEXT.fieldWord)) + (item.rollup === "SUM" ? "" : TEXT.bracketOpen + TEXT["rollup_" + item.rollup] + TEXT.bracketClose);
}
function titleOf(spec) {
  const info = infoOf(spec);
  return phrase(spec.metrics.map(function (item) { return metricName(info, item); }), spec.by.concat(spec.across || []).map(function (group) {
    return { name: (infoField(info, group.field_id) || { name: TEXT.fieldWord }).name, grain: isTime(info, group.field_id) ? group.grain || "day" : "" };
  }));
}
/** Whether a measure only adds up one field that is offered under the same name anyway. */
function plainSum(info, metric) {
  const series = metric.query.series || [];
  const field = series.length === 1 && series[0].rollup === "SUM" && !metric.query.conditions.length && infoField(info, series[0].field_id);
  return Boolean(field && !field.helper && field.name === metric.name);
}
function single(spec) { return spec.type === "number" || spec.type === "progress"; }
function wide(spec) { return spec.type === "table" || spec.type === "pivot"; }
/** Which measures can stand next to the first one. */
function comparable(spec) {
  const info = infoOf(spec);
  const first = spec.metrics[0];
  if (single(spec) || spec.type === "pie" || (!wide(spec) && spec.by.length > 1)) return [];
  // A pivot reads the records of a dataset, so its numbers have to count the same ones.
  if (spec.type === "pivot" && first && first.metric) {
    const plain = function (metric) { return Boolean(metric.query.series) && !metric.query.conditions.length && !metric.query.number_format; };
    return plain(metricOf(info, first.metric)) ? info.metrics.filter(plain).map(function (metric) { return { metric: metric.id }; }) : [];
  }
  if (first && first.metric) {
    if (metricOf(info, first.metric).measure) {
      const allowed = comparableWith({ presentation: spec.type, measure: first.metric });
      return info.metrics.filter(function (metric) { return metric.measure && allowed.indexOf(metric.id) >= 0; }).map(function (metric) { return { metric: metric.id }; });
    }
    return [];
  }
  return info.fields.filter(function (field) { return field.aggregatable && field.value_type !== "unknown"; }).map(function (field) { return { field_id: field.id, rollup: "SUM" }; });
}
/** A pivot needs a field on both sides. Without two of them it becomes a table. */
function settlePivot(spec, info, now) {
  if (spec.across && now && isTime(info, spec.across.field_id)) delete spec.across;
  if (!spec.across && spec.by.length > 1) spec.across = spec.by.pop();
  const fields = splitFields(info, true);
  const free = function () {
    const used = spec.by.concat(spec.across || []).map(function (group) { return group.field_id; });
    return fields.kinds.concat(now ? [] : fields.times, fields.rest).filter(function (field) { return !field.helper && used.indexOf(field.id) < 0; })[0];
  };
  if (!spec.by.length && free()) spec.by = [{ field_id: free().id }];
  if (!spec.across && free()) spec.across = { field_id: free().id };
  if (!spec.across || !spec.by.length) { spec.type = "table"; return; }
  delete spec.across.sort;
}
/** Brings a spec back to something that can be drawn after one part of it changed. */
function settleSpec(spec) {
  const info = infoOf(spec);
  const fields = splitFields(info);
  const metric = spec.metrics[0].metric && metricOf(info, spec.metrics[0].metric);
  const now = Boolean(metric && metric.now);
  if (now) spec.by = spec.by.filter(function (group) { return !isTime(info, group.field_id); });
  if (spec.type === "pivot") settlePivot(spec, info, now);
  if (spec.type !== "pivot" && spec.across) {
    if (!(now && isTime(info, spec.across.field_id))) spec.by.push(spec.across);
    delete spec.across;
  }
  if (spec.type === "pie") {
    if (metric && !metric.additive && !metric.stack) spec.metrics = [{ metric: info.metrics.filter(function (item) { return item.records; })[0].id }];
    if (spec.metrics[0].field_id) spec.metrics[0].rollup = "SUM";
    spec.by = spec.by.filter(function (group) { return !isTime(info, group.field_id); }).slice(0, 1);
    if (!spec.by.length && fields.kinds[0]) spec.by = [{ field_id: fields.kinds[0].id }];
  } else if (spec.type === "line") {
    const time = spec.by.filter(function (group) { return isTime(info, group.field_id); })[0] || (now || !fields.times[0] ? null : { field_id: fields.times[0].id });
    if (time) spec.by = [time].concat(spec.by.filter(function (group) { return group !== time && !isTime(info, group.field_id); }));
  }
  if (single(spec)) spec.by = [];
  else if (!spec.by.length && !spec.list_records) {
    const next = spec.type === "table" ? fields.kinds[0] || (!now && fields.times[0]) : (!now && fields.times[0]) || fields.kinds[0];
    if (next) spec.by = [{ field_id: next.id }];
    else spec.type = "number";
  }
  if (spec.type !== "table") delete spec.list_records;
  if (spec.list_records) spec.by = [];
  spec.by = spec.by.slice(0, spec.type === "pie" ? 1 : 2);
  spec.by.concat(spec.across || []).forEach(function (group) {
    if (!isTime(info, group.field_id)) delete group.grain;
    else if (!group.grain) group.grain = "day";
  });
  const beside = comparable(spec).map(function (item) { return item.metric || item.field_id; });
  spec.metrics = spec.metrics.filter(function (item, index) { return index === 0 || beside.indexOf(item.metric || item.field_id) >= 0; }).slice(0, spec.type === "table" ? 8 : 4);
  if (spec.type !== "number" || now) delete spec.compare;
  if (TARGETED.indexOf(spec.type) < 0) delete spec.target;
  if (!spec.by.length) delete spec.on_click;
  if (!spec.by.length || spec.type === "line") delete spec.top;
  if (spec.top) {
    if ((spec.top.by || 0) >= (wide(spec) || spec.by.length < 2 ? spec.metrics.length : 1)) spec.top.by = 0;
    spec.by.forEach(function (group) { delete group.sort; });
  }
  return spec;
}
/** Built-in measures are kept in their own form as long as nothing about the chart goes beyond it. */
function fitsMeasures(spec, info) {
  const metrics = spec.metrics.map(function (item) { return item.metric && metricOf(info, item.metric); });
  if (spec.type === "pivot" || spec.stored === "table" || metrics.some(function (metric) { return !metric || !metric.measure; })) return false;
  if (finished(spec.filters).items.length || spec.view_id || spec.number_format || spec.time_field != null) return false;
  if (spec.by.some(function (group) { return group.sort || (group.field_id !== info.time_field && !info.splits[group.field_id]); })) return false;
  const times = spec.by.filter(function (group) { return group.field_id === info.time_field; }).length;
  if (single(spec) || spec.list_records) return true;
  if (spec.type === "pie" && !metrics[0].additive) return false;
  if (spec.type === "line") return times === 1 && spec.by[0].field_id === info.time_field && (spec.by.length === 1 || metrics.length === 1);
  return spec.by.length === 1 && (spec.type === "bar" || !times);
}
function goalReady(target) { return target.kind === "value" ? typeof target.value === "number" : Boolean(target.field_id); }
/** The component to store, or what stands in the way. */
function chartOf(spec) {
  const info = infoOf(spec);
  const out = Object.assign({ id: spec.id, title: spec.title, presentation: spec.type }, clone(spec.keep));
  EXTRA_KEYS.forEach(function (key) { if (spec[key] != null && (key !== "target" || goalReady(spec.target))) out[key] = clone(spec[key]); });
  const metrics = spec.metrics.map(function (item) { return item.metric ? metricOf(info, item.metric) : null; });
  if (fitsMeasures(spec, info)) {
    Object.assign(out, { dataset: spec.dataset, measure: metrics[0].measure });
    if (metrics.length > 1) out.measures = metrics.slice(1).map(function (metric) { return metric.measure; });
    spec.by.forEach(function (group) { if (group.field_id === info.time_field) out.grain = group.grain; else out.split = info.splits[group.field_id]; });
    if (spec.list_records) out.list_records = true;
    out.title = spec.title || titleOf(spec);
    return { component: out };
  }
  if (spec.list_records) return { problem: TEXT.listOnlyPlain };
  out.table = spec.dataset;
  const filters = finished(spec.filters);
  let conditions = filters.items.map(function (item) { return Object.assign({ field_id: item.field_id, operator: CHART_OPS[item.operator] }, item.value === undefined ? {} : { value: item.value }); });
  let logic = filters.logic;
  if (metrics.length === 1 && metrics[0]) {
    const query = metrics[0].query;
    if (query.conditions.length && logic === "or" && conditions.length > 1) return { problem: say("matchAllOnly", { name: metrics[0].name }) };
    if (query.conditions.length) { conditions = clone(query.conditions).concat(conditions); logic = "and"; }
    if (query.count_all) out.count_all = true;
    else out.series = clone(query.series);
    if (query.number_format) out.number_format = clone(query.number_format);
    if (metrics[0].now) out.time_field = "";
  } else {
    if (metrics.some(function (metric) { return metric && (metric.query.conditions.length || metric.query.count_all || metric.query.number_format); })) return { problem: TEXT.oneMeasureOnly };
    out.series = [].concat.apply([], spec.metrics.map(function (item, index) { return metrics[index] ? clone(metrics[index].query.series) : [{ field_id: item.field_id, rollup: item.rollup }]; }));
  }
  if (conditions.length > 10) return { problem: TEXT.tooManyConditions };
  if (spec.by.length) out.group_by = clone(spec.by);
  if (spec.across) out.pivot_by = clone(spec.across);
  if (conditions.length) out.filter = { conjunction: logic, conditions: conditions };
  if (spec.view_id) out.view_id = spec.view_id;
  if (spec.number_format) out.number_format = clone(spec.number_format);
  if (spec.time_field != null) out.time_field = spec.time_field;
  if (!spec.title && autoTitle(out) !== titleOf(spec)) out.title = titleOf(spec);
  return { component: out };
}

/* ---------- the page ---------- */

/** Opens the page on a component, on a new one that was prepared, or on a chart to start from. */
async function openDrawer(component, preset) {
  const ticket = (drawerTicket += 1);
  const given = component || preset;
  const lost = given && given.presentation !== "list" && given.table && !tableOf(given.table);
  let dataset = given && !lost ? given.table || given.dataset : ((DATASETS.filter(function (item) { return item.records > 0; })[0] || DATASETS[0] || {}).id || "");
  if (!dataset || (!given || given.presentation !== "list") && !DETAILS[dataset] && !(await loadDetail(dataset))) return;
  await loadViews();
  if (ticket !== drawerTicket) return;
  creating = !component;
  targetBoard = current;
  sources = null;
  if (given && given.presentation === "list") {
    draftSpec = null;
    draftComponent = clone(given);
    sanitize(draftComponent);
  } else {
    draftSpec = given && !lost ? specOf(given) : Object.assign(startSpec(dataset), given ? { id: given.id, title: given.title } : {});
    draftComponent = given && !lost ? clone(given) : chartOf(draftSpec).component;
  }
  $("#b-back").textContent = current.title;
  $("#drawer-title").textContent = creating ? TEXT.add : TEXT.edit;
  $("#d-delete").hidden = creating;
  $("#d-apply").textContent = creating ? TEXT.addToBoard : TEXT.doneAction;
  $("#b-target").hidden = !creating || boards.length < 2;
  $("#b-boards").innerHTML = boards.map(function (board) {
    return '<option value="' + esc(board.id) + '"' + (board.id === current.id ? " selected" : "") + ">" + esc(board.title) + "</option>";
  }).join("");
  $("#b-boards").onchange = function () { targetBoard = boards.filter(function (board) { return board.id === $("#b-boards").value; })[0]; schedulePreview(); };
  $("#b-more").open = false;
  $("#preview").innerHTML = blank(TEXT.loading);
  paintDrawer();
  openPanel("#drawer");
  document.querySelector(".bside").scrollTop = 0;
}
$("#b-back").onclick = $("#b-cancel").onclick = function () { closePanels(); };

/** Tries a change. One that cannot be drawn is explained and leaves the chart as it was. */
function changeSpec(change) {
  const next = clone(draftSpec);
  const plain = titleOf(next);
  change(next);
  settleSpec(next);
  const made = chartOf(next);
  if (made.problem) { toast(made.problem); paintDrawer(); return false; }
  if (next.title === plain) next.title = "";
  draftSpec = next;
  draftComponent = made.component;
  paintDrawer();
  return true;
}
async function changeDataset(dataset) {
  const ticket = (drawerTicket += 1);
  if (!DETAILS[dataset] && !(await loadDetail(dataset))) return paintDrawer();
  if (ticket !== drawerTicket) return;
  const next = Object.assign(startSpec(dataset), { id: draftSpec.id });
  const type = draftSpec.type;
  next.type = type;
  settleSpec(next);
  draftSpec = next;
  draftComponent = chartOf(next).component;
  paintDrawer();
}
async function changeType(type) {
  const before = draftComponent.presentation;
  if (type === before) return;
  if (type === "list") {
    const view = draftSpec.view_id;
    const dataset = draftSpec.dataset;
    draftSpec = null;
    draftComponent = { id: draftComponent.id, title: "", presentation: "list" };
    pickList(draftComponent, dataset, view);
    sanitize(draftComponent);
    return paintDrawer();
  }
  if (before === "list") {
    const dataset = draftComponent.table || LIST_TABLE;
    const ticket = (drawerTicket += 1);
    if (!DETAILS[dataset] && !(await loadDetail(dataset))) return;
    if (ticket !== drawerTicket) return;
    draftSpec = Object.assign(startSpec(dataset), { id: draftComponent.id });
    if (draftComponent.view_id) draftSpec.view_id = draftComponent.view_id;
  }
  changeSpec(function (spec) { spec.type = type; });
}
function paintDrawer() {
  const list = draftComponent.presentation === "list";
  const info = draftSpec && infoOf(draftSpec);
  document.querySelectorAll("#types button").forEach(function (button) {
    button.classList.toggle("on", button.dataset.type === draftComponent.presentation);
    button.setAttribute("aria-pressed", String(button.dataset.type === draftComponent.presentation));
    const lacking = Boolean(info) && (button.dataset.type === "pie" ? !splitFields(info).kinds.length : button.dataset.type === "pivot" && info.fields.filter(function (field) { return field.groupable; }).length < 2);
    button.disabled = lacking;
    button.title = lacking && button.dataset.type === "pivot" ? TEXT.pivotTwo : "";
    button.onclick = function () { changeType(button.dataset.type); };
  });
  $("#b-form").hidden = list;
  $("#b-try").hidden = list;
  $("#b-extra").hidden = list;
  $("#f-table").hidden = !list;
  const conversations = list && isConversationList(draftComponent);
  $("#b-more").hidden = conversations;
  ["lsource", "litem", "lrun", "lrange"].forEach(function (name) { $("#f-" + name).hidden = !conversations; });
  ["lfields", "lsort"].forEach(function (name) { $("#f-" + name).hidden = !conversations || Boolean(draftComponent.view_id); });
  if (document.activeElement !== $("#d-title")) $("#d-title").value = (list ? draftComponent.title : draftSpec.title) || "";
  if (list) {
    paintListDrawer();
    if (!conversations) $("#d-title").placeholder = listHeading(Object.assign({}, draftComponent, { title: "" }));
    else {
      paintSources();
      paintPills("#d-litem", labeledChoices(ITEM_FILTERS, "noneItem"), "item_statuses");
      paintPills("#d-lrun", labeledChoices(RUN_FILTERS, "noneRun"), "run_statuses");
      $("#d-lrange").checked = draftComponent.in_range === true;
      $("#d-lunreplied").checked = draftComponent.unreplied_only === true;
      paintFields();
      paintSort();
    }
  } else {
    $("#d-title").placeholder = titleOf(draftSpec);
    paintSpecForm(info);
    paintExtra(info);
    paintTry(info);
  }
  schedulePreview();
}
function optionGroup(label, pairs, value) { return pairs.length ? '<optgroup label="' + esc(label) + '">' + picks(pairs, value) + "</optgroup>" : ""; }
function formSection(label, body, hint) { return '<div class="section"><div class="label">' + esc(label) + (hint ? '<span class="hint">' + esc(hint) + "</span>" : "") + "</div>" + body + "</div>"; }
function paintSpecForm(info) {
  const spec = draftSpec;
  const active = document.activeElement && document.activeElement.closest && document.activeElement.closest("#b-form") ? document.activeElement.id : "";
  const views = VIEWS.filter(function (view) { return view.dataset_id === spec.dataset; });
  const beside = comparable(spec);
  const used = spec.metrics.map(function (item) { return item.metric || item.field_id; });
  const pairs = function (fields) { return fields.map(function (field) { return [field.id, field.name]; }); };
  const what = spec.metrics.map(function (item, index) {
    const own = item.metric || item.field_id;
    const free = function (id) { return id === own || used.indexOf(id) < 0; };
    const allowed = function (id) { return index === 0 || beside.some(function (one) { return (one.metric || one.field_id) === id; }); };
    const metrics = info.metrics.filter(function (metric) { return free(metric.id) && allowed(metric.id) && (metric.id === item.metric || !plainSum(info, metric)) && (spec.type !== "pie" || metric.additive || metric.stack); });
    const numbers = info.fields.filter(function (field) { return field.aggregatable && field.value_type !== "unknown" && free(field.id) && allowed(field.id) && (!field.helper || field.id === own); });
    const known = item.metric || infoField(info, item.field_id);
    return '<div class="crow"><select class="select" id="b-what-' + index + '" data-what="' + index + '" aria-label="' + esc(TEXT.whatToShow) + '">' + (known ? "" : '<option selected value="">' + esc(metricName(info, item)) + "</option>") +
      optionGroup(TEXT.commonMetrics, metrics.map(function (metric) { return ["metric:" + metric.id, metric.name]; }), item.metric ? "metric:" + item.metric : "") +
      optionGroup(TEXT.numberFields, numbers.filter(function (field) { return !field.helper; }).map(function (field) { return ["field:" + field.id, field.name]; }), item.field_id ? "field:" + item.field_id : "") +
      optionGroup(TEXT.sourceHelper, numbers.filter(function (field) { return field.helper; }).map(function (field) { return ["field:" + field.id, field.name]; }), item.field_id ? "field:" + item.field_id : "") + "</select>" +
      (item.field_id ? '<select class="select narrow" id="b-rollup-' + index + '" data-rollup="' + index + '" aria-label="' + esc(TEXT.howToCount) + '"' + (spec.type === "pie" ? " disabled" : "") + ">" + picks(ROLLUP_NAMES.map(function (row) { return [row[0], TEXT["rollup_" + row[0]]]; }), item.rollup) + "</select>" : "") +
      (spec.metrics.length > 1 ? '<button type="button" data-drop-what="' + index + '" title="' + esc(TEXT.removeWord) + '" aria-label="' + esc(TEXT.removeWord) + '">' + ICON.close + "</button>" : "") + "</div>";
  }).join("");
  const spare = beside.filter(function (item) { return used.indexOf(item.metric || item.field_id) < 0 && !(infoField(info, item.field_id) || {}).helper; });
  const goal = spec.type === "progress" ? goalHtml(spec) : "";
  const room = spec.metrics.length < (spec.type === "table" ? 8 : 4);
  const now = spec.metrics[0].metric && (metricOf(info, spec.metrics[0].metric) || {}).now;
  const splits = splitFields(info, true);
  const splitRow = function (index) {
    const across = index === "across";
    const group = (across ? spec.across : spec.by[index]) || { field_id: "" };
    const others = spec.by.concat(spec.across || []).filter(function (item) { return item !== group; }).map(function (item) { return item.field_id; });
    const free = function (field) { return others.indexOf(field.id) < 0; };
    const times = (now ? [] : splits.times).filter(function (field) { return free(field) && (index !== 1 || !isTime(info, spec.by[0].field_id)); });
    const lost = group.field_id && !infoField(info, group.field_id);
    return '<div class="crow' + (index ? " second" : "") + '"><select class="select" id="b-by-' + index + '" data-by="' + index + '" aria-label="' + esc(across ? TEXT.acrossBy : TEXT.splitBy) + '">' + (across || (spec.type === "pivot" && index === 0) ? "" : '<option value="">' + esc(TEXT.noSplit) + "</option>") + (lost ? '<option selected value="' + esc(group.field_id) + '">' + esc(lostName(info.id + "/" + group.field_id, TEXT.fieldWord)) + "</option>" : "") +
      optionGroup(TEXT.role_time, spec.type === "pie" ? [] : pairs(times.filter(function (field) { return !field.helper; })), group.field_id) + optionGroup(TEXT.role_dimension, pairs(splits.kinds.filter(free)), group.field_id) + optionGroup(TEXT.otherFields, pairs(splits.rest.filter(function (field) { return free(field) && (!field.helper || field.id === group.field_id); })), group.field_id) + "</select>" +
      (group.grain ? '<div class="seg" data-grain="' + index + '">' + ["day", "week", "month"].map(function (grain) { return '<button type="button" data-v="' + grain + '"' + (group.grain === grain ? ' class="on"' : "") + ">" + esc(TEXT[grain]) + "</button>"; }).join("") + "</div>" : "") + "</div>";
  };
  const by = splitRow(0) + (spec.by[1] ? splitRow(1) : "");
  datasetDetail = info;
  viewNodes = [];
  $("#b-form").innerHTML = formSection(TEXT.whichData, '<select class="select" id="b-data" aria-label="' + esc(TEXT.whichData) + '">' + tablePicks(spec.dataset) + "</select>" +
      (views.length || spec.view_id ? '<select class="select second" id="b-view" aria-label="' + esc(TEXT.viewWord) + '">' + (spec.view_id && !viewOf(spec.view_id) ? '<option selected value="' + esc(spec.view_id) + '">' + esc(TEXT.viewGone) + "</option>" : "") + picks([["", TEXT.allRecords]].concat(views.map(function (view) { return [view.id, say("fromView", { name: view.name })]; })), spec.view_id || "") + "</select>" : "")) +
    formSection(TEXT.whatToShow, what + (spare.length && room ? '<button type="button" class="addlink" id="b-add-what">＋ ' + esc(TEXT.addMetric) + "</button>" : "")) +
    goal +
    (spec.list_records || spec.type === "progress" ? "" : formSection(TEXT.splitBy, by + (spec.by.length === 1 && spec.type !== "pie" && (wide(spec) || spec.metrics.length === 1) ? '<button type="button" class="addlink" id="b-add-by">＋ ' + esc(TEXT.splitAgain) + "</button>" : ""), now ? TEXT.nowHint : "")) +
    (spec.across ? formSection(TEXT.acrossBy, splitRow("across")) : "") +
    formSection(TEXT.onlyThese, groupHtml(spec.filters, 0, true));
  $("#b-data").onchange = function () { changeDataset($("#b-data").value); };
  if ($("#b-view")) $("#b-view").onchange = function () { changeSpec(function (next) { if ($("#b-view").value) next.view_id = $("#b-view").value; else delete next.view_id; }); };
  const box = $("#b-form");
  const each = function (selector, bind) { box.querySelectorAll(selector).forEach(bind); };
  each("[data-what]", function (input) {
    input.onchange = function () {
      const at = input.value.indexOf(":");
      const id = input.value.slice(at + 1);
      const field = input.value.slice(0, at) === "field";
      changeSpec(function (next) { next.metrics[Number(input.dataset.what)] = field ? { field_id: id, rollup: "SUM" } : { metric: id }; });
    };
  });
  each("[data-rollup]", function (input) { input.onchange = function () { changeSpec(function (next) { next.metrics[Number(input.dataset.rollup)].rollup = input.value; }); }; });
  each("[data-drop-what]", function (button) { button.onclick = function () { changeSpec(function (next) { next.metrics.splice(Number(button.dataset.dropWhat), 1); }); }; });
  if ($("#b-add-what")) $("#b-add-what").onclick = function () { changeSpec(function (next) { next.metrics.push(clone(spare[0])); }); };
  each("[data-by]", function (input) {
    input.onchange = function () {
      const at = Number(input.dataset.by);
      if (input.dataset.by === "across") { changeSpec(function (next) { next.across = { field_id: input.value }; }); return; }
      changeSpec(function (next) {
        if (!input.value) { next.by.splice(at, 1); if (!next.by.length) next.type = "number"; return; }
        next.by[at] = { field_id: input.value };
        if (next.type === "number") next.type = "bar";
        if (next.type === "line" && !isTime(info, next.by[0].field_id)) next.type = "bar";
      });
    };
  });
  each("[data-grain] button", function (button) { button.onclick = function () { changeSpec(function (next) { const at = button.parentNode.dataset.grain; (at === "across" ? next.across : next.by[Number(at)]).grain = button.dataset.v; }); }; });
  if ($("#b-add-by")) $("#b-add-by").onclick = function () {
    const taken = draftSpec.by[0].field_id;
    const across = (draftSpec.across || {}).field_id;
    const next = splits.kinds.filter(function (field) { return field.id !== taken && field.id !== across; })[0] || (now || isTime(info, taken) ? null : splits.times.filter(function (field) { return field.id !== across; })[0]);
    if (!next) return toast(TEXT.nothingToGroup);
    changeSpec(function (spec) { spec.by.push({ field_id: next.id }); });
  };
  // Conditions are edited in place on the spec, so a half-filled one stays on screen.
  const filtersChanged = function (redraw) {
    const made = chartOf(draftSpec);
    if (made.problem) { toast(made.problem); draftSpec.filters.logic = "and"; paintDrawer(); return; }
    draftComponent = made.component;
    if (redraw) paintDrawer();
    else schedulePreview();
  };
  if (goal) bindGoal(box);
  bindGroup(box, true, function () { filtersChanged(true); }, function () { filtersChanged(false); });
  if (active && $("#" + active)) $("#" + active).focus();
}
/** What a typed target is counted in, so people write 10 for 10% and minutes for a length of time. */
function goalUnit(spec) {
  const info = infoOf(spec);
  const first = spec.metrics[0];
  const found = (first.metric ? metricOf(info, first.metric) : infoField(info, first.field_id)) || {};
  const format = spec.number_format || found.format || {};
  if (found.unit === "ratio" || /percentage/.test(format.formatter || "")) return { scale: 0.01, word: "%" };
  if (found.unit === "duration" || found.unit === "ms") return { scale: 60000, word: TEXT.minutes };
  return { scale: 1, word: found.unit === "minutes" ? TEXT.minutes : "" };
}
function numberFieldsOf(id) { return ((tableOf(id) || {}).fields || []).filter(function (field) { return field.result === "number"; }); }
function goalHtml(spec) {
  const target = spec.target || {};
  const unit = goalUnit(spec);
  const kind = target.kind || "";
  let more = "";
  if (kind === "value") {
    more = '<div class="crow second"><input class="text" id="b-goal-value" type="number" step="any" placeholder="' + esc(TEXT.goalNumber) + '" aria-label="' + esc(TEXT.goalNumber) + '" value="' + (target.value == null ? "" : Number((target.value / unit.scale).toPrecision(12))) + '">' + (unit.word ? "<span>" + esc(unit.word) + "</span>" : "") + '</div><input class="text" id="b-goal-note" maxlength="60" placeholder="' + esc(TEXT.goalNote) + '" aria-label="' + esc(TEXT.goalNote) + '" value="' + esc(target.note || "") + '">';
  }
  if (kind === "table") {
    const fields = numberFieldsOf(target.table);
    const views = VIEWS.filter(function (view) { return view.dataset_id === target.table; });
    more = '<select class="select second" id="b-goal-table" aria-label="' + esc(TEXT.whichData) + '">' + tablePicks(target.table) + "</select>" +
      (fields.length || target.field_id ? '<div class="crow second"><select class="select" id="b-goal-field" aria-label="' + esc(TEXT.fieldWord) + '">' + fieldPicks(fields, target.field_id, null, target.table) + '</select><select class="select narrow" id="b-goal-rollup" aria-label="' + esc(TEXT.howToCount) + '">' + picks(ROLLUP_NAMES.map(function (row) { return [row[0], TEXT["rollup_" + row[0]]]; }), target.rollup) + "</select></div>" : '<p class="tnote">' + esc(TEXT.goalMissing) + "</p>") +
      (views.length || target.view_id ? '<select class="select" id="b-goal-view" aria-label="' + esc(TEXT.viewWord) + '">' + (target.view_id && !viewOf(target.view_id) ? '<option selected value="' + esc(target.view_id) + '">' + esc(TEXT.viewGone) + "</option>" : "") + picks([["", TEXT.allRecords]].concat(views.map(function (view) { return [view.id, say("fromView", { name: view.name })]; })), target.view_id || "") + "</select>" : "");
  }
  return formSection(TEXT.targetWord, '<select class="select" id="b-goal" aria-label="' + esc(TEXT.targetWord) + '">' + picks([["", TEXT.goalNone], ["value", TEXT.goalValue], ["table", TEXT.goalTable]], kind) + "</select>" + more, kind === "value" && target.value == null ? TEXT.goalNeeded : "");
}
function bindGoal(box) {
  const on = function (id, change) { const node = box.querySelector("#b-goal" + id); if (node) node.onchange = function () { changeSpec(function (next) { change(next, node.value); }); }; };
  const fromTable = function (id) {
    const field = numberFieldsOf(id)[0];
    return Object.assign({ kind: "table", table: id, rollup: "SUM" }, field ? { field_id: field.id } : {});
  };
  on("", function (next, kind) {
    if (!kind) delete next.target;
    else if (kind === "value") next.target = { kind: "value" };
    // Targets are usually kept in a table people made themselves.
    else next.target = fromTable((TABLES.filter(function (table) { return !table.system && numberFieldsOf(table.id).length; })[0] || tableOf(next.dataset) || TABLES[0]).id);
  });
  on("-value", function (next, value) { if (value === "" || !isFinite(Number(value))) delete next.target.value; else next.target.value = Number((Number(value) * goalUnit(next).scale).toPrecision(12)); });
  on("-note", function (next, value) { if (value.trim()) next.target.note = value.trim(); else delete next.target.note; });
  on("-table", function (next, value) { next.target = fromTable(value); });
  on("-field", function (next, value) { next.target.field_id = value; });
  on("-rollup", function (next, value) { next.target.rollup = value; });
  on("-view", function (next, value) { if (value) next.target.view_id = value; else delete next.target.view_id; });
}
/** How many groups to keep and by which number they are ranked. */
function topHtml(info) {
  const spec = draftSpec;
  const top = spec.top;
  const counts = [3, 5, 10, 20, 50].concat(top && [3, 5, 10, 20, 50].indexOf(top.count) < 0 ? top.count : []).sort(function (left, right) { return left - right; });
  const ranked = spec.by.length > 1 && !wide(spec) ? spec.metrics.slice(0, 1) : spec.metrics;
  return formSection(TEXT.howMany, '<div class="crow"><select class="select" id="b-top" aria-label="' + esc(TEXT.howMany) + '">' + picks([["", TEXT.topAll]].concat(counts.map(function (count) { return [String(count), say("topFirst", { n: count })]; })), top ? String(top.count) : "") + "</select>" +
    (top ? '<select class="select narrow" id="b-top-order" aria-label="' + esc(TEXT.sort) + '">' + picks([["desc", TEXT.topDesc], ["asc", TEXT.topAsc]], top.order || "desc") + "</select>" : "") + "</div>" +
    (top && ranked.length > 1 ? '<div class="crow"><select class="select" id="b-top-by" aria-label="' + esc(TEXT.measure) + '">' + picks(ranked.map(function (item, index) { return [String(index), say("topBy", { name: metricName(info, item) })]; }), String(top.by || 0)) + "</select></div>" : "") +
    (top ? '<label class="toggle"><input type="checkbox" id="b-top-other"' + (top.other ? " checked" : "") + ">" + esc(TEXT.topOther) + "</label>" : ""));
}
function paintExtra(info) {
  const spec = draftSpec;
  const active = document.activeElement && document.activeElement.closest && document.activeElement.closest("#b-extra") ? document.activeElement.id : "";
  const group = spec.by[0];
  const times = info.fields.filter(function (field) { return field.value_type === "datetime"; });
  const now = spec.metrics[0].metric && (metricOf(info, spec.metrics[0].metric) || {}).now;
  const sorts = [["", TEXT.defaultOrder], ["value/desc", TEXT.sortValueDesc], ["value/asc", TEXT.sortValueAsc], ["group/asc", TEXT.sortNameAsc], ["group/desc", TEXT.sortNameDesc]];
  const formats = FORMAT_NAMES.map(function (row) { return [row[0], TEXT["format_" + (row[0] || "default")]]; });
  const format = spec.number_format || {};
  $("#b-extra").innerHTML = (group && spec.type !== "line" ? topHtml(info) : "") +
    (spec.type === "number" && !now ? formSection(TEXT.compareWith, '<select class="select" id="b-compare">' + picks([["", TEXT.noCompare], ["previous", TEXT.compare_previous], ["year", TEXT.compare_year]], spec.compare || "") + "</select>") : "") +
    (TARGETED.indexOf(spec.type) >= 0 && spec.type !== "progress" ? goalHtml(spec) : "") +
    (group ? formSection(TEXT.whenClicked, '<select class="select" id="b-click">' + picks([["", TEXT.clickDetail], ["filter", TEXT.clickFilter]], spec.on_click || "") + "</select>") : "") +
    (group && !spec.top ? formSection(TEXT.sort, '<select class="select" id="b-sort">' + picks(sorts, group.sort ? group.sort.type + "/" + group.sort.order : "") + "</select>") : "") +
    formSection(TEXT.numberFormat, '<div class="crow"><select class="select" id="b-format">' + picks(formats, format.formatter || "") + "</select>" + (format.formatter ? '<select class="select narrow" id="b-digits" aria-label="' + esc(TEXT.digits) + '">' + picks([["", TEXT.digitsAuto]].concat([0, 1, 2, 3, 4].map(function (count) { return [String(count), say("digitsCount", { n: count })]; })), format.precision == null ? "" : String(format.precision)) + "</select>" : "") + "</div>") +
    (times.length && !now ? formSection(TEXT.boardTime, '<select class="select" id="b-time">' + picks([["", TEXT.ignoreBoardTime]].concat(times.map(function (field) { return [field.id, say("byTimeField", { name: field.name })]; })), spec.time_field != null ? spec.time_field : (viewOf(spec.view_id) || {}).time_field || info.time_field || "") + "</select>") : "");
  const extra = $("#b-extra");
  const on = function (id, change) { const node = extra.querySelector(id); if (node) node.onchange = function () { changeSpec(function (next) { change(next, node); }); }; };
  on("#b-top", function (next, node) { if (node.value) next.top = Object.assign({ by: 0, order: "desc", other: false }, next.top, { count: Number(node.value) }); else delete next.top; });
  on("#b-top-order", function (next, node) { next.top.order = node.value; });
  on("#b-top-by", function (next, node) { next.top.by = Number(node.value); });
  on("#b-top-other", function (next, node) { next.top.other = node.checked; });
  on("#b-compare", function (next, node) { if (node.value) next.compare = node.value; else delete next.compare; });
  on("#b-click", function (next, node) { if (node.value) next.on_click = node.value; else delete next.on_click; });
  bindGoal(extra);
  if ($("#b-sort")) $("#b-sort").onchange = function () { changeSpec(function (next) { const parts = $("#b-sort").value.split("/"); if (parts[0]) next.by[0].sort = { type: parts[0], order: parts[1] }; else delete next.by[0].sort; }); };
  $("#b-format").onchange = function () { changeSpec(function (next) { if ($("#b-format").value) next.number_format = { formatter: $("#b-format").value }; else delete next.number_format; }); };
  if ($("#b-digits")) $("#b-digits").onchange = function () { changeSpec(function (next) { if ($("#b-digits").value === "") delete next.number_format.precision; else next.number_format.precision = Number($("#b-digits").value); }); };
  if ($("#b-time")) $("#b-time").onchange = function () { changeSpec(function (next) { if ($("#b-time").value === info.time_field && !next.view_id) delete next.time_field; else next.time_field = $("#b-time").value; }); };
  if (active && $("#" + active)) $("#" + active).focus();
}
function paintTry(info) {
  const shown = info.recommendations.filter(function (item) { return item.title !== titleOf(draftSpec); }).slice(0, 6);
  $("#b-try").innerHTML = shown.length ? "<h3>" + esc(TEXT.tryThese) + "</h3><div>" + shown.map(function (item) { return '<button type="button" data-try="' + esc(item.id) + '" title="' + esc(item.title) + '">' + (item.component.presentation === "number" ? '<span class="n">12</span>' : ICON[item.component.presentation]) + "<span>" + esc(item.title) + "</span></button>"; }).join("") + "</div>" : "";
  $("#b-try").querySelectorAll("[data-try]").forEach(function (button) {
    button.onclick = function () {
      const picked = info.recommendations.filter(function (item) { return item.id === button.dataset.try; })[0];
      draftSpec = Object.assign(settleSpec(specOf(picked.component)), { id: draftSpec.id, title: "" });
      draftComponent = chartOf(draftSpec).component;
      paintDrawer();
    };
  });
}
function schedulePreview() {
  clearTimeout(previewTimer);
  const ticket = (previewTicket += 1);
  previewTimer = setTimeout(async function () {
    const component = storedList(clone(draftComponent));
    dropUnfinished(component);
    if (draftSpec) component.title = component.title || titleOf(draftSpec);
    const board = draft();
    if (targetBoard && targetBoard.filter) board.filter = Object.assign({}, board.filter, targetBoard.filter, { timezone: localZone });
    board.components = [component];
    board.layout = [{ component_id: component.id, x: 0, y: 0, w: 12, h: 4 }];
    const result = await api("/api/query", "POST", board);
    if (ticket !== previewTicket) return;
    const data = result.error ? { error: result.error } : ((result.components || [])[0] || {}).result || {};
    previewRange = board.filter.range;
    $("#preview").innerHTML = cardHtml(listModel(component), data, false);
    previewRange = null;
  }, 200);
}
$("#d-title").oninput = function () {
  if (draftSpec) { draftSpec.title = $("#d-title").value; draftComponent = chartOf(draftSpec).component; }
  else draftComponent.title = $("#d-title").value;
  schedulePreview();
};
$("#d-delete").onclick = function () {
  closePanels();
  removeComponent(draftComponent);
};
$("#d-apply").onclick = function () {
  const board = creating ? targetBoard || current : current;
  if (draftSpec) {
    draftSpec.title = draftSpec.title.trim();
    draftComponent = chartOf(draftSpec).component;
  } else {
    draftComponent.title = isConversationList(draftComponent) ? draftComponent.title || "" : $("#d-title").value.trim();
    sanitize(draftComponent);
  }
  dropUnfinished(draftComponent);
  draftComponent = storedList(draftComponent);
  leaveData();
  current = board;
  resetListPage(draftComponent.id);
  delete viewEdits[listKey(draftComponent.id)];
  if (creating) {
    const type = draftComponent.presentation;
    const size = type === "number" ? [3, 2] : type === "progress" ? [3, 3] : type === "pivot" ? [8, 6] : type === "list" ? [12, 8] : [6, 5];
    const slot = freeSlot(size[0], size[1]);
    current.components.push(draftComponent);
    current.layout.push({ component_id: draftComponent.id, x: slot.x, y: slot.y, w: size[0], h: size[1] });
  } else {
    current.components = current.components.map(function (item) { return item.id === draftComponent.id ? draftComponent : item; });
  }
  closePanels();
  persist();
  paintChrome();
  query();
  if (creating) toast(say("chartAdded", { name: board.title }));
};
`;
