/**
 * Datasets, saved views and the "new dashboard" window. `page.mjs` places these strings inside the page, after the tables screen.
 * They are raw strings: write patterns as in plain JavaScript, and avoid backticks.
 */
export const catalogCss = String.raw`
  .vempty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; min-height: 260px; padding: 24px; text-align: center; color: var(--muted); }
  .vempty h4 { margin: 0; color: var(--ink); font-size: 14px; font-weight: 600; }
  .vempty p { max-width: 380px; margin: 0; line-height: 1.6; }
  .vgroup { padding: 10px 10px 8px; margin-bottom: 8px; border: 1px dashed var(--line-2); border-radius: 10px; }
  .vlinks { display: flex; gap: 14px; }
  .vsplit { display: flex; align-items: center; gap: 6px; flex: 1; }
  .vsplit .text { padding: 0 6px; }
  .picked { margin: 8px 0 0; color: var(--muted); font-size: 12px; line-height: 1.6; }

  .wizard { position: fixed; inset: 0; z-index: 12; display: grid; place-items: center; padding: 24px; background: var(--scrim); visibility: hidden; opacity: 0; transition: opacity .15s, visibility 0s .15s; }
  .wizard.on { visibility: visible; opacity: 1; transition: opacity .15s; }
  .wbox { display: flex; flex-direction: column; width: min(1040px, 100%); height: min(720px, 100%); border-radius: 14px; background: var(--raise); box-shadow: var(--shadow-lg); overflow: hidden; }
  .whead { display: flex; align-items: center; gap: 12px; padding: 16px 16px 14px 22px; border-bottom: 1px solid var(--line); }
  .whead h2 { margin: 0; font-size: 15px; font-weight: 600; white-space: nowrap; }
  .wbody { flex: 1; min-height: 0; overflow: auto; padding: 20px 22px; }
  .wbody > .lead { margin: 0 0 16px; color: var(--ink-2); }
  .wfoot { display: flex; align-items: center; gap: 8px; padding: 14px 22px; border-top: 1px solid var(--line); }
  .wfoot label { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; color: var(--ink-2); font-size: 12px; font-weight: 600; white-space: nowrap; }
  .wfoot .text { max-width: 320px; font-size: 13px; font-weight: 400; }
  .btn:disabled { opacity: .45; cursor: default; filter: none; }
  .wcards { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 14px; }
  .wcard { display: flex; flex-direction: column; gap: 8px; padding: 14px; border: 1px solid var(--line-2); border-radius: 12px; background: var(--card); transition: border-color .12s, box-shadow .12s; }
  .wcard:hover:not(:disabled) { border-color: var(--accent); box-shadow: var(--shadow-sm); }
  .wcard:disabled { cursor: default; }
  .wcard:disabled .mini, .wcard:disabled strong { opacity: .5; }
  .wcard .top { display: flex; align-items: center; gap: 8px; }
  .wcard strong { flex: 1; min-width: 0; font-size: 14px; font-weight: 600; }
  .wcard p { flex: 1; margin: 0; color: var(--ink-2); font-size: 12.5px; line-height: 1.6; }
  .wcard p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
  .wcard small { color: var(--muted); font-size: 11.5px; }
  .mini { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 4px; height: 128px; padding: 8px; border-radius: 9px; background: var(--bg); }
  .mini i { display: grid; place-items: center; min-width: 0; min-height: 0; border: 1px solid var(--line-2); border-radius: 4px; background: var(--card); color: var(--muted); overflow: hidden; }
  .mini i svg { width: 14px; height: 14px; }
  .mini.none { display: grid; grid-template-columns: 1fr; place-items: center; color: var(--muted); font-size: 12px; }
  .wtwo { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 26px; }
  .wtwo .mini { height: 340px; }
  .wtwo .mini i span { max-width: 100%; padding: 0 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-style: normal; }
  .wtwo h3 { margin: 0 0 8px; font-size: 16px; font-weight: 600; }
  .wtwo h4 { margin: 20px 0 8px; font-size: 12px; font-weight: 600; color: var(--ink-2); }
  .wtwo p { margin: 0; color: var(--ink-2); line-height: 1.7; }
  .needs { margin: 0; padding: 0; list-style: none; }
  .needs li { display: flex; align-items: flex-start; gap: 8px; padding: 6px 0; line-height: 1.5; }
  .needs svg { width: 15px; height: 15px; margin-top: 2px; color: var(--good); }
  .needs .bad svg { color: var(--bad); }
  .needs small { display: block; color: var(--muted); font-size: 12px; }
  .wsplit { display: grid; grid-template-columns: 270px minmax(0, 1fr); gap: 20px; height: 100%; min-height: 0; }
  .wsplit > div { min-height: 0; overflow: auto; }
  .wrec { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 9px; cursor: pointer; }
  .wrec:hover { background: var(--hover); }
  .wrec input { width: 15px; height: 15px; margin: 0; accent-color: var(--accent); flex: none; }
  .wrec span { flex: 1; min-width: 0; }
  .wrec small { display: block; color: var(--muted); font-size: 11.5px; }
  .wrec svg { color: var(--muted); }
  .wview { display: flex; flex-direction: column; gap: 12px; padding: 14px; border-radius: 12px; background: var(--bg); }
  .wview .top { display: flex; align-items: center; gap: 10px; color: var(--muted); font-size: 12px; }
  .wgrid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); grid-auto-rows: 42px; gap: 10px; }
  .wgrid .widget { padding: 12px 14px; }
  .wgrid .head { cursor: default; margin-bottom: 6px; }
  .wgrid .metric { font-size: 26px; }
  .wgrid .body { pointer-events: none; }
  .notice { display: flex; align-items: flex-start; gap: 10px; padding: 11px 13px; border-radius: 10px; background: var(--accent-soft); color: var(--ink-2); line-height: 1.6; }
  .notice svg { margin-top: 2px; color: var(--accent); }
  .notice div { flex: 1; }
  .notice button { color: var(--accent); font-weight: 600; }
  @media (max-width: 760px) {
    .wizard { padding: 0; }
    .wbox { height: 100%; border-radius: 0; }
    .whead { flex-wrap: wrap; padding: 14px 16px; }
    .whead .grow { order: 1; }
    .whead .close { order: 2; }
    .whead .seg { order: 3; flex: 1 0 100%; }
    .whead .seg button { flex: 1; }
    .wtwo, .wsplit { grid-template-columns: minmax(0, 1fr); height: auto; }
    .wsplit > div { overflow: visible; }
    .wtwo .mini { height: 220px; }
    .wfoot { flex-wrap: wrap; }
    .wfoot label { flex: 1 0 100%; }
    .wfoot .text { max-width: none; }
    .wfoot .btn { flex: 1; justify-content: center; }
    .wgrid .widget { grid-column: 1 / -1 !important; grid-row: auto / span var(--h, 4) !important; }
  }
`;

export const catalogHtml = String.raw`
<div class="wizard" id="wizard"><div class="wbox" role="dialog" aria-modal="true" aria-labelledby="w-title" id="w-box"></div></div>
`;

export const catalogScript = String.raw`
let DATASETS = [];
let FRESHNESS = null;
let VIEWS = [];
/** Fields, metrics and suggestions of each dataset opened so far, by id. */
let DETAILS = {};
/** The dataset whose conditions are being edited. */
let datasetDetail = null;
let viewNodes = [];

function say(key, values) {
  return String(TEXT[key] || key).replace(/\{(\w+)\}/g, function (_, name) { return values && values[name] != null ? values[name] : ""; });
}
function localized(path) { return zoned(path) + "&locale=" + encodeURIComponent(locale); }
function viewOf(id) { return id ? VIEWS.filter(function (view) { return view.id === id; })[0] : undefined; }
function datasetInfo(id) { return DATASETS.filter(function (item) { return item.id === id; })[0]; }
function tableLabel(table) {
  if (!table) return "";
  const found = table.system && datasetInfo(table.id);
  return found ? found.name : table.name;
}
function countText(id) { const found = datasetInfo(id); return found ? found.records.toLocaleString(locale) : ""; }
async function loadDatasets() {
  const result = await api(localized("/api/datasets"));
  if (Array.isArray(result.datasets)) DATASETS = result.datasets;
  if (result.freshness) FRESHNESS = result.freshness;
}
async function loadViews() {
  const result = await api("/api/views");
  if (Array.isArray(result.views)) VIEWS = result.views;
}
function freshText(freshness) {
  if (!freshness) return "";
  if (freshness.source === "local") return TEXT.freshLocal;
  if (freshness.state === "delayed") return say("freshDelayed", { time: clock(freshness.updated_at) });
  return say("freshReady", { time: clock(freshness.updated_at) });
}

async function loadDetail(id) {
  const result = await api(localized("/api/datasets/" + encodeURIComponent(id)));
  if (result.error) { toast(result.error); return null; }
  return (DETAILS[id] = result);
}
/* ---------- conditions ---------- */

function fieldName(id, lost) {
  const field = ((datasetDetail || {}).fields || []).filter(function (item) { return item.id === id; })[0];
  return field ? field.name : lost || lostName(((datasetDetail || {}).id || "") + "/" + id, TEXT.fieldWord);
}
function describeCondition(item) {
  if (item.items) return "（" + describeGroup(item) + "）";
  const value = item.value && item.value.relative ? TEXT[item.value.relative] : Array.isArray(item.value) ? item.value.map(function (one) { return shownValue(item.field_id, one); }).join(item.operator === "between" ? " – " : "、") : item.value == null ? "" : shownValue(item.field_id, item.value);
  return [fieldName(item.field_id), item.value && item.value.relative ? "" : TEXT["op_" + item.operator], value].filter(Boolean).join(" ");
}
function describeGroup(group) { return group.items.map(describeCondition).join(group.logic === "or" ? TEXT.joinOr : TEXT.joinAnd); }
function shownValue(id, value) {
  if (typeof value === "boolean") return value ? TEXT.yes : TEXT.no;
  const field = ((datasetDetail || {}).fields || []).filter(function (item) { return item.id === id; })[0];
  const found = field && choicesOf(field).filter(function (choice) { return choice.value === value; })[0];
  return found ? found.label : String(value);
}
/** What a new view or list shows first: names, categories and times say what a record is, numbers come after. */
function startColumns(fields) {
  const number = function (field) { return field.role ? field.role === "measure" : field.type === "number" || field.type === "formula"; };
  const plain = fields.filter(function (field) { return !number(field); });
  return plain.concat(fields.filter(number)).slice(0, 6).map(function (field) { return field.id; });
}
function choicesOf(field) {
  return field.options || [];
}
/** A chart keeps plain comparisons only: its days come from the dashboard. */
const CHART_OPS = { equals: "is", not_equals: "isNot", contains: "contains", not_contains: "doesNotContain", gt: "isGreater", gte: "isGreaterEqual", lt: "isLess", lte: "isLessEqual", is_empty: "isEmpty", is_not_empty: "isNotEmpty" };
function viewOps(field, chart) {
  const ops = (field.operators || []).filter(function (op) { return op !== "in" || choicesOf(field).length; });
  if (chart) return ops.filter(function (op) { return CHART_OPS[op]; });
  return field.value_type === "datetime" ? ["within"].concat(ops) : ops;
}
function isBare(operator) { return operator === "is_empty" || operator === "is_not_empty"; }
/** Leaves out conditions that are still being filled in, so the preview can keep up while someone types. */
function finished(group) {
  const filled = function (value) { return value != null && value !== ""; };
  return { logic: group.logic, items: group.items.map(function (item) { return item.items ? finished(item) : item; }).filter(function (item) {
    if (item.items) return item.items.length;
    if (isBare(item.operator)) return true;
    if (item.operator === "between") return Array.isArray(item.value) && item.value.every(filled);
    return Array.isArray(item.value) ? item.value.length : filled(item.value);
  }) };
}
function conditionValue(field, item) {
  const choices = choicesOf(field);
  const label = ' aria-label="' + esc(TEXT.valueWord) + '"';
  if (item.value && item.value.relative) return '<select class="select" data-value' + label + ">" + picks(WITHIN.map(function (row) { return [row[0], TEXT[row[0]] || row[1]]; }), item.value.relative) + "</select>";
  if (item.operator === "in") return '<div class="pills">' + choices.map(function (choice) { const on = (item.value || []).indexOf(choice.value) >= 0; return '<button type="button" data-pick="' + esc(choice.value) + '" aria-pressed="' + on + '"' + (on ? ' class="on"' : "") + ">" + esc(choice.label) + "</button>"; }).join("") + "</div>";
  if (field.value_type === "boolean") return '<select class="select" data-value' + label + ">" + picks([["", TEXT.choose], ["true", TEXT.yes], ["false", TEXT.no]], item.value == null ? "" : String(item.value)) + "</select>";
  const kind = field.value_type === "datetime" ? ' type="date"' : field.value_type === "number" ? ' type="text" inputmode="decimal"' : ' type="text"';
  const input = function (value, part) { return '<input class="text"' + kind + " " + part + label + ' placeholder="' + esc(TEXT.fillIn) + '" value="' + esc(value == null ? "" : value) + '">'; };
  if (item.operator === "between") return '<div class="vsplit">' + input((item.value || [])[0], 'data-edge="0"') + "<span>–</span>" + input((item.value || [])[1], 'data-edge="1"') + "</div>";
  if (choices.length && (item.operator === "equals" || item.operator === "not_equals")) return '<select class="select" data-value' + label + ">" + picks([["", TEXT.choose]].concat(choices.map(function (choice) { return [choice.value, choice.label]; })), item.value == null ? "" : item.value) + "</select>";
  return input(item.value, "data-value");
}
function groupHtml(group, depth, chart) {
  const at = viewNodes.push({ group: group }) - 1;
  const body = group.items.map(function (item, index) {
    if (item.items) return '<div class="vgroup">' + groupHtml(item, depth + 1, chart) + '<button type="button" class="addlink" style="color:var(--bad)" data-drop="' + (viewNodes.push({ group: group, index: index }) - 1) + '">' + esc(TEXT.dropGroup) + "</button></div>";
    const node = viewNodes.push({ group: group, index: index }) - 1;
    const field = datasetDetail.fields.filter(function (one) { return one.id === item.field_id; })[0];
    const usable = datasetDetail.fields.filter(function (one) { return one.filterable; });
    const op = item.value && item.value.relative ? "within" : item.operator;
    return '<div class="cbox" data-node="' + node + '"><div class="crow"><select class="select" data-field aria-label="' + esc(TEXT.fieldWord) + '">' + fieldPicks(plainFields(usable), item.field_id, null, datasetDetail.id) + '</select><select class="select narrow" data-op aria-label="' + esc(TEXT.operatorWord) + '">' +
      picks((field ? viewOps(field, chart) : [op]).concat(field && viewOps(field, chart).indexOf(op) < 0 ? [op] : []).map(function (one) { return [one, TEXT["op_" + one]]; }), op) + '</select><button type="button" data-drop="' + node + '" title="' + esc(TEXT.dropCondition) + '">' + ICON.close + "</button></div>" +
      (isBare(item.operator) || !field ? "" : '<div class="crow">' + conditionValue(field, item) + "</div>") + "</div>";
  }).join("");
  return (group.items.length > 1 ? '<div class="crow"><select class="select" data-logic="' + at + '" aria-label="' + esc(TEXT.logicWord) + '">' + picks([["and", TEXT.matchAll], ["or", TEXT.matchAny]], group.logic) + "</select></div>" : "") + body +
    '<div class="vlinks"><button type="button" class="addlink" data-more="' + at + '">＋ ' + esc(TEXT.addCondition) + "</button>" + (depth < 1 && !chart ? '<button type="button" class="addlink" data-nest="' + at + '">＋ ' + esc(TEXT.addGroup) + "</button>" : "") + "</div>";
}
function plainFields(list) { return list.map(function (field) { return { id: field.id, name: field.name, helper: field.helper, system: field.source === "regenic" }; }); }
/** Wires up conditions drawn by "groupHtml". "again" draws them anew, "soon" only looks at the result. */
function bindGroup(box, chart, again, soon) {
  const each = function (selector, bind) { box.querySelectorAll(selector).forEach(bind); };
  const known = function (id) { return datasetDetail.fields.filter(function (one) { return one.id === id; })[0]; };
  const fresh = function () {
    const usable = datasetDetail.fields.filter(function (one) { return one.filterable && !one.helper && one.role !== "identifier"; });
    return startCondition(usable.filter(function (one) { return choicesOf(one).length; })[0] || usable[0] || datasetDetail.fields[0], chart);
  };
  each("[data-logic]", function (input) { input.onchange = function () { viewNodes[input.dataset.logic].group.logic = input.value; soon(0); }; });
  each("[data-more]", function (button) { button.onclick = function () { viewNodes[button.dataset.more].group.items.push(fresh()); again(); }; });
  each("[data-nest]", function (button) { button.onclick = function () { viewNodes[button.dataset.nest].group.items.push({ logic: "or", items: [fresh(), fresh()] }); again(); }; });
  each("[data-drop]", function (button) { button.onclick = function () { const node = viewNodes[button.dataset.drop]; node.group.items.splice(node.index, 1); again(); }; });
  each("[data-node]", function (row) {
    const node = viewNodes[row.dataset.node];
    const item = node.group.items[node.index];
    const field = known(item.field_id);
    const read = function (text) {
      if (field.value_type === "boolean") return text === "" ? "" : text === "true";
      return field.value_type === "number" && text.trim() !== "" && isFinite(Number(text)) ? Number(text) : text.trim();
    };
    row.querySelector("[data-field]").onchange = function (event) { node.group.items[node.index] = startCondition(known(event.target.value), chart); again(); };
    row.querySelector("[data-op]").onchange = function (event) {
      const op = event.target.value;
      const kept = !isBare(op) && op !== "in" && op !== "between" && !Array.isArray(item.value) && !(item.value && item.value.relative);
      item.operator = op === "within" ? "equals" : op;
      if (op === "within") item.value = { relative: "last_7_days" };
      else if (op === "in") item.value = item.value && typeof item.value === "string" ? [item.value] : [];
      else if (op === "between") item.value = ["", ""];
      else if (!kept) delete item.value;
      again();
    };
    const value = row.querySelector("[data-value]");
    if (value) value.oninput = function () { item.value = item.value && item.value.relative ? { relative: value.value } : read(value.value); soon(300); };
    row.querySelectorAll("[data-edge]").forEach(function (input) { input.oninput = function () { item.value[Number(input.dataset.edge)] = read(input.value); soon(300); }; });
    row.querySelectorAll("[data-pick]").forEach(function (button) {
      button.onclick = function () {
        const at = item.value.indexOf(button.dataset.pick);
        if (at >= 0) item.value.splice(at, 1);
        else item.value.push(button.dataset.pick);
        button.classList.toggle("on", at < 0);
        button.setAttribute("aria-pressed", String(at < 0));
        soon(150);
      };
    });
  });
}
function startCondition(field, chart) {
  const op = viewOps(field, chart)[0];
  if (op === "within") return { field_id: field.id, operator: "equals", value: { relative: "last_7_days" } };
  return { field_id: field.id, operator: op };
}
function emptyText(empty) {
  if (!empty) return TEXT.emptyRecords;
  return say("empty_" + empty.code, { time: empty.latest_at ? clock(empty.latest_at) : "" });
}
/* ---------- views and datasets in the component drawer ---------- */

function viewSection(component, section) {
  const views = VIEWS.filter(function (view) { return view.dataset_id === component.table; });
  if (!views.length && !component.view_id) return "";
  const view = viewOf(component.view_id);
  const list = component.presentation === "list";
  return section(esc(TEXT.viewWord), '<select class="select" id="dv-view">' + (component.view_id && !view ? '<option value="' + esc(component.view_id) + '" selected>' + esc(TEXT.viewGone) + "</option>" : "") +
    picks([["", TEXT.noView]].concat(views.map(function (item) { return [item.id, item.name]; })), component.view_id || "") + "</select>" +
    (view ? '<p class="picked">' + esc(list ? TEXT.viewRulesList : TEXT.viewRulesChart) + "</p>" : ""));
}
function bindViewSection(component, change) {
  if (!$("#dv-view")) return;
  $("#dv-view").onchange = function () {
    const id = $("#dv-view").value;
    if (component.presentation === "list") pickList(component, component.table, id);
    else if (id) component.view_id = id;
    else delete component.view_id;
    change();
  };
}
/** Starts a list over on a dataset, keeping only what identifies the component. */
function pickList(component, dataset, view) {
  Object.keys(component).forEach(function (key) { if (["id", "title", "presentation"].indexOf(key) < 0) delete component[key]; });
  component.presentation = "list";
  if (view) component.view_id = view;
  if (dataset === LIST_TABLE) {
    // With a view the columns come from it. Without one, "sanitize" fills in what conversation lists start with.
    if (view) Object.assign(component, { table: dataset, columns: [], time_field: "" });
    return;
  }
  component.table = dataset;
  const fields = ((tableOf(dataset) || {}).fields || []);
  component.columns = view ? [] : DETAILS[dataset] ? DETAILS[dataset].default_columns.slice() : startColumns(fields.slice(1).filter(function (field) { return !field.helper && field.type !== "id"; }));
}
function sanitizeRecordList(component) {
  Object.assign(component, listModel(component));
  ["dataset", "measure", "measures", "split", "grain", "list_records", "series", "group_by", "count_all", "number_format", "source", "unreplied_only", "item_statuses", "run_statuses", "attribute_filters", "base_columns", "base_columns_rev", "table_fields", "other_attrs", "in_range", "pivot_by", "top", "compare", "target", "on_click"].forEach(function (key) { delete component[key]; });
  component.columns = (component.columns || []).filter(function (id, index, all) { return all.indexOf(id) === index; }).slice(0, 40);
  if (component.filter && !(component.filter.conditions || []).length) delete component.filter;
  if (!component.sort) { delete component.sort; delete component.sort_dir; }
  if (!Object.keys(component.column_widths || {}).length) delete component.column_widths;
  if (!(component.frozen_columns > 0)) { delete component.frozen_columns; delete component.frozen_columns_rev; }
}
function paintListDrawer() {
  const component = draftComponent;
  const table = tableOf(component.table);
  const own = !isConversationList(component);
  const section = function (label, body, hint) { return '<div class="section"><div class="label">' + label + (hint ? '<span class="hint">' + hint + "</span>" : "") + "</div>" + body + "</div>"; };
  let html = section(esc(TEXT.whichData), '<select class="select" id="dt-table">' + tablePicks(component.table) + "</select>") + viewSection(component, section);
  if (own && table) {
    const primary = table.fields[0].id;
    const free = !component.view_id;
    if (free) {
      const boxes = function (fields) { return fields.map(function (field) { return '<label class="toggle"><input type="checkbox" data-column="' + esc(field.id) + '"' + (component.columns.indexOf(field.id) >= 0 ? " checked" : "") + ">" + esc(field.name) + "</label>"; }).join(""); };
      const choices = table.fields.filter(function (field) { return field.id !== primary; });
      const tucked = choices.filter(function (field) { return field.helper && component.columns.indexOf(field.id) < 0; });
      html += section(esc(TEXT.shownColumns), '<div class="checks">' + boxes(choices.filter(function (field) { return tucked.indexOf(field) < 0; })) + (tucked.length ? '<details class="tucked"><summary>' + esc(TEXT.sourceHelper) + "（" + tucked.length + "）</summary>" + boxes(tucked) + "</details>" : "") + "</div>", table.fields[0].type === "id" ? "" : esc(say("alwaysShown", { name: table.fields[0].name })));
      html += conditionSection(component, table, section);
      const sort = sortOf(component).replace(/^field:/, "");
      html += section(esc(TEXT.sort), '<div class="crow"><select class="select" id="dl-sort">' + fieldPicks(table.fields, sort, TEXT.defaultOrder, table.id) + "</select>" + (sort ? '<select class="select narrow" id="dl-dir">' + picks([["asc", TEXT.ascending], ["desc", TEXT.descending]], sortDirOf(component)) + "</select>" : "") + "</div>");
    }
    html += timeSection(component, table.fields.filter(isDated), section);
  }
  const box = $("#f-table");
  box.innerHTML = html;
  const change = function () { sanitize(component); paintDrawer(); };
  $("#dt-table").onchange = async function () {
    if (!DETAILS[$("#dt-table").value] && !(await loadDetail($("#dt-table").value))) return paintDrawer();
    component.title = ""; pickList(component, $("#dt-table").value);
    change();
  };
  bindViewSection(component, change);
  if (!own || !table) return;
  bindTime(component, change);
  if (component.view_id) return;
  bindConditions(component, table, change);
  box.querySelectorAll("[data-column]").forEach(function (input) {
    input.onchange = function () {
      const id = input.dataset.column;
      component.columns = component.columns.filter(function (item) { return item !== id; }).concat(input.checked ? id : []);
      schedulePreview();
    };
  });
  $("#dl-sort").onchange = function () { delete component.sort_dir; if ($("#dl-sort").value) component.sort = "field:" + $("#dl-sort").value; else delete component.sort; change(); };
  if ($("#dl-dir")) $("#dl-dir").onchange = function () { component.sort = sortOf(component); component.sort_dir = $("#dl-dir").value; change(); };
}
function bindTime(component, change) {
  if (!$("#dt-time")) return;
  $("#dt-time").onchange = function () {
    delete component.time_field;
    if ($("#dt-time").value !== timeOf(component)) component.time_field = $("#dt-time").value;
    change();
  };
}

/* ---------- new dashboard ---------- */

let wizard = null;
let wizardTicket = 0;
let wizardBack = null;

function openWizard(step) {
  closeMenu();
  closeFilterPopovers();
  wizardBack = document.activeElement;
  wizard = { step: step, range: "last_7_days" };
  $("#wizard").classList.add("on");
  goWizard(step);
}
function closeWizard() {
  wizard = null;
  wizardTicket += 1;
  $("#wizard").classList.remove("on");
  if (wizardBack && wizardBack.isConnected) wizardBack.focus();
}
$("#wizard").onclick = function (event) { if (event.target === $("#wizard")) closeWizard(); };
$("#wizard").onkeydown = function (event) {
  if (event.key !== "Tab") return;
  const stops = Array.prototype.filter.call($("#w-box").querySelectorAll("button, input, select"), function (node) { return !node.disabled && node.offsetParent; });
  if (!stops.length) return;
  const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
  if (document.activeElement !== edge) return;
  event.preventDefault();
  (event.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
};
/** Draws the window around one step. The three ways in stay visible, so going back is always one click. */
function wizardFrame(body, foot) {
  const first = wizard.step === "template" ? "templates" : wizard.step === "dataset" ? "datasets" : wizard.step;
  $("#w-box").innerHTML = '<div class="whead"><h2 id="w-title">' + esc(TEXT.newBoardTitle) + '</h2><div class="seg" role="tablist">' + [["goal", TEXT.fromGoal], ["templates", TEXT.fromTemplates], ["datasets", TEXT.fromDataset], ["blank", TEXT.fromBlank]].map(function (tab) {
    return '<button type="button" role="tab" aria-selected="' + (tab[0] === first) + '" data-step="' + tab[0] + '"' + (tab[0] === first ? ' class="on"' : "") + ">" + esc(tab[1]) + "</button>";
  }).join("") + '</div><div class="grow"></div><button class="close" type="button" id="w-close" title="' + esc(TEXT.closeWord) + '">' + ICON.close + '</button></div><div class="wbody">' + body + "</div>" + (foot ? '<div class="wfoot">' + foot + "</div>" : "");
  $("#w-close").onclick = closeWizard;
  $("#w-box").querySelectorAll("[data-step]").forEach(function (button) { button.onclick = function () { goWizard(button.dataset.step); }; });
}
function wizardProblem(text, again) {
  wizardFrame('<div class="vempty"><p>' + esc(text) + '</p><button class="btn plain" type="button" id="w-again">' + esc(TEXT.tryAgain) + "</button></div>");
  $("#w-again").onclick = again;
}
function goWizard(step, id) {
  wizard.step = step;
  if (step === "goal") return showGoals();
  if (step === "templates") return showTemplates();
  if (step === "template") return showTemplate(id);
  if (step === "datasets") { if (id) wizard.goal = id; return showDatasets(); }
  if (step === "dataset") return showDataset(id);
  wizardFrame('<div class="vempty"><h4>' + esc(TEXT.fromBlank) + "</h4><p>" + esc(TEXT.blankHint) + "</p></div>", nameField(TEXT.newBoard) + '<button class="btn primary" type="button" id="w-go">' + esc(TEXT.createBoard) + "</button>");
  $("#w-go").onclick = function () { createBoard([], [], $("#w-name").value.trim() || TEXT.newBoard); };
  bindName();
}
const GOALS = [
  { id: "overview", label: "goalOverview", detail: "goalOverviewHint" },
  { id: "trend", label: "goalTrend", detail: "goalTrendHint" },
  { id: "ranking", label: "goalRanking", detail: "goalRankingHint" },
  { id: "detail", label: "goalDetail", detail: "goalDetailHint" },
  { id: "cost", label: "goalCost", detail: "goalCostHint" }
];
async function showGoals() {
  wizardFrame('<p class="lead">' + esc(TEXT.goalLead) + '</p><div class="wcards">' + GOALS.map(function (goal) {
    return '<button type="button" class="wcard" data-goal="' + goal.id + '"><span class="top"><strong>' + esc(TEXT[goal.label]) + '</strong></span><p>' + esc(TEXT[goal.detail]) + '</p></button>';
  }).join("") + '</div>', '<button class="btn plain" type="button" id="w-blank">' + esc(TEXT.fromBlank) + '</button>');
  $("#w-box").querySelectorAll("[data-goal]").forEach(function (button) { button.onclick = function () { goWizard("datasets", button.dataset.goal); }; });
  $("#w-blank").onclick = function () { goWizard("blank"); };
  const first = $("#w-box").querySelector("[data-goal]");
  if (first) first.focus();
}
function nameField(value) { return "<label>" + esc(TEXT.boardName) + '<input class="text" id="w-name" maxlength="60" value="' + esc(value) + '"></label>'; }
function bindName() {
  $("#w-name").onkeydown = function (event) { if (event.key === "Enter" && !event.isComposing && !$("#w-go").disabled) $("#w-go").click(); };
  $("#w-name").focus();
  $("#w-name").select();
}
function miniLayout(components, layout, named) {
  if (!layout.length) return '<div class="mini none" aria-hidden="true">' + ICON.bar + "</div>";
  const rows = Math.max.apply(null, layout.map(function (cell) { return cell.y + cell.h; }));
  return '<div class="mini" aria-hidden="true" style="grid-template-rows:repeat(' + rows + ',minmax(0,1fr))">' + layout.map(function (cell) {
    const component = components.filter(function (item) { return item.id === cell.component_id; })[0] || {};
    const text = named && cell.h < 3 ? "<span>" + esc(component.title || "") + "</span>" : component.presentation === "number" ? "" : ICON[component.presentation] || "";
    return '<i style="grid-column:' + (cell.x + 1) + " / span " + cell.w + ";grid-row:" + (cell.y + 1) + " / span " + cell.h + '">' + text + "</i>";
  }).join("") + "</div>";
}
async function showTemplates() {
  const ticket = (wizardTicket += 1);
  wizardFrame(blank(TEXT.loading));
  const list = await api(localized("/api/templates"));
  if (ticket !== wizardTicket) return;
  if (!Array.isArray(list)) return wizardProblem(list.error || TEXT.requestFailed, showTemplates);
  wizardFrame('<p class="lead">' + esc(TEXT.templatesLead) + '</p><div class="wcards">' + list.map(function (item) {
    const state = !item.installable ? '<span class="badge">' + esc(TEXT.notReady) + "</span>" : item.missing.length ? '<span class="badge wait">' + esc(say("missingCount", { n: item.missing.length })) + "</span>" : "";
    return '<button type="button" class="wcard" data-template="' + esc(item.id) + '"' + (item.installable ? "" : " disabled") + ">" + miniLayout(item.components, item.layout) + '<span class="top"><strong>' + esc(item.name) + "</strong>" + state + "</span><p>" + esc(item.description) + "</p>" +
      (item.installable ? "<small>" + esc(say("templateFacts", { version: item.version, n: item.components.length, names: item.required_datasets.map(function (dataset) { return dataset.name; }).join("、") })) + "</small>" : "") + "</button>";
  }).join("") + "</div>");
  $("#w-box").querySelectorAll("[data-template]").forEach(function (button) { button.onclick = function () { goWizard("template", button.dataset.template); }; });
  const first = $("#w-box").querySelector("[data-template]:not(:disabled)");
  if (first) first.focus();
}
async function showTemplate(id) {
  const ticket = (wizardTicket += 1);
  const typed = $("#w-name") ? $("#w-name").value : "";
  wizardFrame(blank(TEXT.loading));
  const item = await api(localized("/api/templates/" + encodeURIComponent(id)));
  if (ticket !== wizardTicket) return;
  if (item.error) return wizardProblem(item.error, function () { showTemplate(id); });
  const lost = item.missing.map(function (need) { return '<li class="bad">' + ICON.close + "<span>" + esc(need.name) + "<small>" + esc(need.suggestion) + "</small></span></li>"; }).join("");
  const gone = item.missing.map(function (need) { return need.dataset_id; });
  const found = item.required_datasets.filter(function (dataset) { return gone.indexOf(dataset.id) < 0; }).map(function (dataset) {
    const count = item.required_fields.filter(function (field) { return field.dataset_id === dataset.id; }).length;
    return "<li>" + ICON.check + "<span>" + esc(dataset.name) + "<small>" + esc(say("fieldsFound", { n: count })) + "</small></span></li>";
  }).join("");
  wizardFrame('<div class="wsplit"><div><h3>' + esc(item.name) + "</h3><p>" + esc(item.description) + "</p><h4>" + esc(TEXT.needsTitle) + '</h4><ul class="needs">' + lost + found + "</ul>" + (lost ? '<button class="text-link" type="button" id="w-check">' + esc(TEXT.checkAgain) + "</button>" : "") +
    '<p class="picked">' + esc(say("templateCopyHint", { version: item.version })) + '</p></div><div class="wview"><div class="top"><span>' + esc(TEXT.preview) + '</span><div class="grow"></div><div class="seg" id="w-range">' + ["today", "last_7_days", "last_30_days"].map(function (range) { return '<button type="button" data-v="' + range + '"' + (range === wizard.range ? ' class="on"' : "") + ">" + esc(TEXT[range]) + "</button>"; }).join("") + '</div></div><div id="w-notice"></div><div class="wgrid" id="w-grid"></div></div></div>',
    nameField(typed || item.name) + '<p class="terror" id="w-error" role="alert"></p><button class="btn plain" type="button" id="w-back">' + esc(TEXT.back) + '</button><button class="btn primary" type="button" id="w-go"' + (item.ready ? "" : " disabled") + ">" + esc(TEXT.installOpen) + "</button>");
  const draw = async function () {
    const mine = (wizardTicket += 1);
    const range = { kind: "relative", preset: wizard.range };
    $("#w-grid").innerHTML = '<div class="vempty" style="grid-column:1/-1"><p>' + esc(TEXT.loading) + "</p></div>";
    const result = await api("/api/query", "POST", { id: "preview", title: "preview", builtin: false, filter: { range: range, timezone: localZone }, components: item.components, layout: item.layout });
    if (mine !== wizardTicket || !wizard) return;
    const results = {};
    (result.components || []).forEach(function (entry) { results[entry.id] = entry.result; });
    previewRange = range;
    $("#w-grid").innerHTML = result.error ? '<div class="vempty" style="grid-column:1/-1"><p>' + esc(result.error) + "</p></div>" : "";
    if (!result.error) item.layout.forEach(function (cell) {
      const component = item.components.filter(function (entry) { return entry.id === cell.component_id; })[0];
      if (!component) return;
      const card = document.createElement("article");
      card.className = "widget";
      place(card, cell);
      card.innerHTML = cardHtml(component, results[component.id] || {}, false);
      card.querySelectorAll("button").forEach(function (button) { button.tabIndex = -1; });
      $("#w-grid").appendChild(card);
    });
    previewRange = null;
  };
  const setRange = function (range) {
    wizard.range = range;
    $("#w-range").querySelectorAll("button").forEach(function (button) { button.classList.toggle("on", button.dataset.v === range); });
    draw();
  };
  $("#w-range").querySelectorAll("button").forEach(function (button) { button.onclick = function () { setRange(button.dataset.v); }; });
  $("#w-back").onclick = function () { goWizard("templates"); };
  if ($("#w-check")) $("#w-check").onclick = function () { showTemplate(id); };
  draw();
  $("#w-go").onclick = async function () {
    $("#w-go").disabled = true;
    const made = await api(localized("/api/templates/" + encodeURIComponent(id) + "/install"), "POST", { title: $("#w-name").value.trim(), timezone: localZone });
    if (!wizard) { if (!made.error) boards.push(made); return; }
    if (made.error) {
      // Something was deleted since the check: show the list again with what is missing now.
      if (made.code === "template_requirements_missing") return showTemplate(id);
      $("#w-go").disabled = false;
      $("#w-error").textContent = made.error;
      return;
    }
    openMade(made);
  };
  bindName();
}
function openMade(board) {
  leaveData();
  boards.push(board);
  current = board;
  closeWizard();
  paintChrome();
  $("#canvas").innerHTML = '<div class="loading"><span>' + esc(TEXT.loading) + "</span></div>";
  query();
  const tab = document.querySelector(".tab.on");
  if (tab) tab.scrollIntoView({ block: "nearest", inline: "nearest" });
  toast(say("boardMade", { name: board.title }));
}
async function createBoard(components, layout, title, range) {
  $("#w-go").disabled = true;
  const id = "board_" + Date.now().toString(16);
  const made = await api("/api/boards/" + encodeURIComponent(id), "PUT", { id: id, title: title, builtin: false, filter: { range: { kind: "relative", preset: range || "last_7_days" }, timezone: localZone }, components: components, layout: layout });
  if (made.error) { if ($("#w-go")) $("#w-go").disabled = false; return toast(made.error); }
  if (wizard) openMade(made);
  else boards.push(made);
}
async function showDatasets() {
  const ticket = (wizardTicket += 1);
  wizardFrame(blank(TEXT.loading));
  await loadDatasets();
  if (ticket !== wizardTicket) return;
  if (!DATASETS.length) return wizardProblem(TEXT.requestFailed, showDatasets);
  const goal = GOALS.filter(function (item) { return item.id === wizard.goal; })[0];
  wizardFrame('<p class="lead">' + esc(goal ? say("goalDatasetLead", { goal: TEXT[goal.label] }) : TEXT.datasetsLead) + '</p><div class="wcards">' + DATASETS.map(function (item) {
    return '<button type="button" class="wcard" data-dataset="' + esc(item.id) + '"><span class="top"><strong>' + esc(item.name) + '</strong><span class="badge">' + esc(item.kind === "system" ? "Regenic" : TEXT.sourceOwn) + "</span></span><p>" + esc(item.description) + "</p><small>" + esc(say("recordCount", { n: item.records.toLocaleString(locale) }) + " · " + freshText(item.freshness)) + "</small></button>";
  }).join("") + "</div>");
  $("#w-box").querySelectorAll("[data-dataset]").forEach(function (button) { button.onclick = function () { goWizard("dataset", button.dataset.dataset); }; });
  $("#w-box").querySelector("[data-dataset]").focus();
}
/** Numbers share the first rows, charts go two to a row, and an odd one takes the whole row. */
function packLayout(components) {
  const numbers = components.filter(function (item) { return item.presentation === "number"; });
  const charts = components.filter(function (item) { return item.presentation !== "number"; });
  const layout = numbers.map(function (item, index) { return { component_id: item.id, x: (index % 4) * 3, y: Math.floor(index / 4) * 2, w: 3, h: 2 }; });
  const top = Math.ceil(numbers.length / 4) * 2;
  return layout.concat(charts.map(function (item, index) {
    const alone = index === charts.length - 1 && index % 2 === 0;
    return { component_id: item.id, x: (index % 2) * 6, y: top + Math.floor(index / 2) * 5, w: alone ? 12 : 6, h: 5 };
  }));
}
function goalScore(item, goal) {
  if (!goal) return 0;
  const component = item.component || {};
  const title = String(item.title || "").toLowerCase();
  if (goal === "overview") return item.reason === "number" ? 30 : item.picked ? 10 : 0;
  if (goal === "trend") return item.reason === "trend" || component.presentation === "line" ? 30 : 0;
  if (goal === "ranking") return item.reason === "breakdown" || item.reason === "share" || component.presentation === "bar" || component.presentation === "pie" ? 30 : 0;
  if (goal === "detail") return component.presentation === "table" || component.presentation === "list" ? 30 : 0;
  if (goal === "cost") return /token|cost|price|amount|费用|成本|金额/.test(title) ? 40 : item.reason === "number" ? 10 : 0;
  return 0;
}
async function showDataset(id) {
  const ticket = (wizardTicket += 1);
  wizardFrame(blank(TEXT.loading));
  const detail = await loadDetail(id);
  if (ticket !== wizardTicket) return;
  if (!detail) return wizardProblem(TEXT.requestFailed, function () { showDataset(id); });
  const recs = detail.recommendations.slice().sort(function (a, b) { return goalScore(b, wizard.goal) - goalScore(a, wizard.goal); });
  const goal = GOALS.filter(function (item) { return item.id === wizard.goal; })[0];
  const chosen = {};
  recs.forEach(function (item) { chosen[item.id] = item.picked; });
  const dated = Boolean(detail.time_field);
  wizardFrame('<div class="wsplit"><div><p class="lead" style="margin:0 0 10px;color:var(--ink-2)">' + esc(goal ? say("goalPickCharts", { goal: TEXT[goal.label], name: detail.name }) : say("pickCharts", { name: detail.name })) + "</p>" + recs.map(function (item) {
    return '<label class="wrec"><input type="checkbox" data-rec="' + esc(item.id) + '"' + (item.picked ? " checked" : "") + "><span>" + esc(item.title) + "<small>" + esc(TEXT["reason_" + item.reason]) + "</small></span>" + (ICON[item.component.presentation] || "") + "</label>";
  }).join("") + '</div><div class="wview"><div class="top"><span>' + esc(TEXT.preview) + '</span><div class="grow"></div>' + (dated ? '<div class="seg" id="w-range">' + ["today", "last_7_days", "last_30_days"].map(function (range) { return '<button type="button" data-v="' + range + '"' + (range === wizard.range ? ' class="on"' : "") + ">" + esc(TEXT[range]) + "</button>"; }).join("") + "</div>" : "") + '</div><div id="w-notice"></div><div class="wgrid" id="w-grid"></div></div></div>',
    nameField(detail.name) + '<button class="btn plain" type="button" id="w-back">' + esc(TEXT.back) + '</button><button class="btn primary" type="button" id="w-go"></button>');
  const picked = function () { return recs.filter(function (item) { return chosen[item.id]; }).map(function (item) { return JSON.parse(JSON.stringify(item.component)); }); };
  const draw = async function () {
    const mine = (wizardTicket += 1);
    const components = picked();
    const layout = packLayout(components);
    $("#w-go").textContent = components.length ? say("createWith", { n: components.length }) : TEXT.createBoard;
    $("#w-go").disabled = !components.length;
    if (!components.length) { $("#w-notice").innerHTML = ""; $("#w-grid").innerHTML = '<div class="vempty" style="grid-column:1/-1"><p>' + esc(TEXT.pickOne) + "</p></div>"; return; }
    const range = { kind: "relative", preset: wizard.range };
    const [result, sample] = await Promise.all([
      api("/api/query", "POST", { id: "preview", title: "preview", builtin: false, filter: { range: range, timezone: localZone }, components: components, layout: layout }),
      api("/api/query/preview", "POST", Object.assign({ dataset_id: id, limit: 1, timezone: localZone, locale: locale }, dated ? { time: { relative: wizard.range } } : {}))
    ]);
    if (mine !== wizardTicket || !wizard) return;
    const results = {};
    (result.components || []).forEach(function (item) { results[item.id] = item.result; });
    previewRange = range;
    $("#w-grid").innerHTML = result.error ? '<div class="vempty" style="grid-column:1/-1"><p>' + esc(result.error) + "</p></div>" : "";
    if (!result.error) layout.forEach(function (cell) {
      const component = components.filter(function (item) { return item.id === cell.component_id; })[0];
      const card = document.createElement("article");
      card.className = "widget";
      place(card, cell);
      card.innerHTML = cardHtml(component, results[component.id] || {}, false);
      card.querySelectorAll("button").forEach(function (button) { button.tabIndex = -1; });
      $("#w-grid").appendChild(card);
    });
    previewRange = null;
    const wider = dated && sample.empty && sample.empty.code === "out_of_range" && wizard.range !== "last_30_days";
    $("#w-notice").innerHTML = sample.empty ? '<div class="notice" role="status">' + ICON.info + "<div>" + esc(emptyText(sample.empty)) + "<br>" + esc(freshText(detail.freshness)) + "</div>" + (wider ? '<button type="button" id="w-wider">' + esc(TEXT.last_30_days) + "</button>" : "") + "</div>" : "";
    if ($("#w-wider")) $("#w-wider").onclick = function () { setRange("last_30_days"); };
  };
  const setRange = function (range) {
    wizard.range = range;
    $("#w-range").querySelectorAll("button").forEach(function (button) { button.classList.toggle("on", button.dataset.v === range); });
    draw();
  };
  if (dated) $("#w-range").querySelectorAll("button").forEach(function (button) { button.onclick = function () { setRange(button.dataset.v); }; });
  $("#w-box").querySelectorAll("[data-rec]").forEach(function (input) { input.onchange = function () { chosen[input.dataset.rec] = input.checked; draw(); }; });
  $("#w-back").onclick = function () { goWizard("datasets", wizard.goal); };
  $("#w-go").onclick = function () { const components = picked(); createBoard(components, packLayout(components), $("#w-name").value.trim() || detail.name, wizard.range); };
  bindName();
  draw();
}
`;
