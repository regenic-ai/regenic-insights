/**
 * Datasets, saved views and the "new dashboard" window. `page.mjs` places these strings inside the page, after the tables screen.
 * They are raw strings: write patterns as in plain JavaScript, and avoid backticks.
 */
export const catalogCss = String.raw`
  .tnav .item { display: flex; align-items: baseline; gap: 8px; }
  .tnav .item span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .tnav .item small { color: var(--muted); font-size: 11px; font-weight: 400; font-variant-numeric: tabular-nums; }
  .thead1 .seg { margin-left: 8px; }
  .thead1 .seg small { margin-left: 4px; color: var(--muted); font-size: 11px; }
  .tnote .facts { display: inline-flex; flex-wrap: wrap; gap: 2px 14px; }
  .tnote .late { color: #c27c00; }
  .fgrid td { height: 40px; }
  .fgrid td b { font-weight: 500; }
  .fgrid .yes { color: var(--good); }
  .fgrid .no { color: var(--muted); }
  .fgrid tr.off td { color: var(--muted); }
  .fgrid .why { display: block; color: var(--bad); font-size: 11.5px; }
  .fsearch { position: sticky; left: 0; padding: 10px 12px; border-bottom: 1px solid var(--line); }
  .fsearch input { width: min(260px, 100%); }
  .vlist { display: flex; flex-direction: column; }
  .vitem { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-bottom: 1px solid var(--line); }
  .vitem > div { flex: 1; min-width: 0; }
  .vitem b { font-weight: 600; }
  .vitem p { margin: 3px 0 0; color: var(--ink-2); font-size: 12px; line-height: 1.6; }
  .vitem .bad { color: var(--bad); }
  .vempty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; min-height: 260px; padding: 24px; text-align: center; color: var(--muted); }
  .vempty h4 { margin: 0; color: var(--ink); font-size: 14px; font-weight: 600; }
  .vempty p { max-width: 380px; margin: 0; line-height: 1.6; }
  .vcol { display: flex; align-items: center; gap: 2px; height: 32px; padding: 0 4px 0 10px; margin-bottom: 4px; border: 1px solid var(--line); border-radius: 8px; }
  .vcol span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .vcol.lost span { color: var(--bad); }
  .vcol button { width: 24px; height: 24px; display: grid; place-items: center; border-radius: 6px; color: var(--muted); }
  .vcol button:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
  .vcol button:disabled { opacity: .3; cursor: default; }
  .vcol svg { width: 13px; height: 13px; }
  .vgroup { padding: 10px 10px 8px; margin-bottom: 8px; border: 1px dashed var(--line-2); border-radius: 10px; }
  .vlinks { display: flex; gap: 14px; }
  .vsplit { display: flex; align-items: center; gap: 6px; flex: 1; }
  .vsplit .text { padding: 0 6px; }
  .conflict { padding: 10px 12px; margin-bottom: 14px; border-radius: 9px; background: rgba(230, 150, 20, .12); line-height: 1.6; }
  .conflict div { display: flex; gap: 8px; margin-top: 8px; }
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
    .tables { flex-direction: column; }
    .tnav { width: auto; max-height: 34vh; padding: 12px 10px 8px; border-right: 0; border-bottom: 1px solid var(--line); }
    .tnav h2 { margin-bottom: 4px; }
    .tmain { min-height: 0; padding: 12px 14px; }
    .thead1 { flex-wrap: wrap; }
    .thead1 .seg { margin-left: 0; }
    .tfield { position: fixed; inset: 0; z-index: 1; width: auto; }
    .tnav .item, .tnav .cap { flex-shrink: 0; }
    .vitem { flex-wrap: wrap; gap: 10px; }
    .vitem > div { flex: 1 0 100%; }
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
let tableTab = "data";
/** Fields of the open dataset, with what each can be used for. */
let datasetDetail = null;
let viewDraft = null;
let viewStart = "";
let viewTimer = null;
let viewTicket = 0;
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

/* ---------- the dataset screen ---------- */

function tabsHtml() {
  const table = tableOf(openTable);
  const views = VIEWS.filter(function (view) { return view.dataset_id === openTable; }).length;
  const tabs = [["data", TEXT.tabData, ""], ["fields", TEXT.tabFields, table.fields.length], ["views", TEXT.tabViews, views || ""]];
  return '<div class="seg" role="tablist" id="t-tabs">' + tabs.map(function (tab) {
    const on = tab[0] === tableTab;
    return '<button type="button" role="tab" aria-selected="' + on + '" data-tab="' + tab[0] + '"' + (on ? ' class="on"' : "") + ">" + esc(tab[1]) + (tab[2] === "" ? "" : "<small>" + tab[2] + "</small>") + "</button>";
  }).join("") + "</div>";
}
function bindTabs() {
  $("#t-tabs").querySelectorAll("button").forEach(function (button) {
    button.onclick = function () { leaveView(function () { openTab(button.dataset.tab); }); };
  });
  $("#t-add-view").onclick = function () { leaveView(function () { openViewEditor(null); }); };
}
function openTab(tab) {
  tableTab = tab;
  fieldDraft = null;
  viewDraft = null;
  $("#t-field").hidden = true;
  $("#t-grid").innerHTML = "";
  paintTables();
  return loadTab();
}
function loadTab() {
  $("#t-grid").classList.toggle("fgrid", tableTab === "fields");
  if (tableTab === "data") return loadRows();
  // An answer for the rows that is still on its way must not replace this tab.
  tableTicket += 1;
  $("#t-page").innerHTML = "";
  return tableTab === "fields" ? loadFields() : paintViews();
}
function paintDatasetNote() {
  const table = tableOf(openTable);
  const info = datasetInfo(openTable);
  if (!info) { $("#t-note").hidden = true; return; }
  const facts = [say("recordCount", { n: info.records.toLocaleString(locale) }), freshText(info.freshness)];
  if (table.system && FRESHNESS && FRESHNESS.history_from) facts.push(say("historyFrom", { time: clock(FRESHNESS.history_from) }));
  if (table.system) facts.push(TEXT.systemReadonly);
  $("#t-note").hidden = false;
  $("#t-note").innerHTML = esc(info.description) + '<br><span class="facts">' + facts.filter(Boolean).map(function (fact, index) {
    return "<span" + (index === 1 && info.freshness && info.freshness.state === "delayed" ? ' class="late"' : "") + ">" + esc(fact) + "</span>";
  }).join("") + "</span>";
}
async function loadDetail(id) {
  const result = await api(localized("/api/datasets/" + encodeURIComponent(id)));
  if (result.error) { toast(result.error); return null; }
  return result;
}
async function loadFields() {
  const id = openTable;
  const detail = await loadDetail(id);
  if (!detail || openTable !== id || tableTab !== "fields") return;
  datasetDetail = detail;
  const mark = function (on) { return on ? '<span class="yes">' + esc(TEXT.yes) + "</span>" : '<span class="no">' + esc(TEXT.no) + "</span>"; };
  const head = [TEXT.fieldName, TEXT.fieldType, TEXT.fieldRole, TEXT.fieldNullable, TEXT.fieldEditable, TEXT.fieldFilter, TEXT.fieldGroup, TEXT.fieldSum, TEXT.fieldSource];
  const rows = detail.fields.map(function (field) {
    const own = field.source !== "regenic";
    const name = own ? '<button type="button" class="addlink" style="font-size:13px" data-edit="' + esc(field.id) + '" title="' + esc(TEXT.editField) + '">' + esc(field.name) + "</button>" : "<b>" + esc(field.name) + "</b>";
    const type = (TEXT["type_" + field.type] || field.type) + (field.type === "formula" && field.value_type !== "unknown" ? " · " + (TEXT["type_" + field.value_type] || field.value_type) : "");
    return '<tr data-find="' + esc(field.name.toLowerCase()) + '"' + (field.unavailable ? ' class="off"' : "") + "><td>" + name + (field.unavailable ? '<span class="why">' + esc(field.unavailable) + "</span>" : "") + "</td><td>" + esc(type) + "</td><td>" + esc(TEXT["role_" + field.role] || field.role) + "</td><td>" +
      [field.nullable, field.editable, field.filterable, field.groupable, field.aggregatable].map(mark).join("</td><td>") + "</td><td>" + esc(own ? field.helper ? TEXT.sourceHelper : TEXT.sourceOwn : "Regenic") + "</td></tr>";
  }).join("");
  $("#t-grid").innerHTML = (detail.fields.length > 12 ? '<div class="fsearch"><input class="text" type="search" id="t-find" placeholder="' + esc(TEXT.findField) + '" aria-label="' + esc(TEXT.findField) + '"></div>' : "") +
    "<table><thead><tr>" + head.map(function (name) { return "<th>" + esc(name) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows + "</tbody></table>";
  if ($("#t-find")) $("#t-find").oninput = function () {
    const text = $("#t-find").value.trim().toLowerCase();
    $("#t-grid").querySelectorAll("[data-find]").forEach(function (row) { row.hidden = Boolean(text) && row.dataset.find.indexOf(text) < 0; });
  };
  $("#t-grid").querySelectorAll("[data-edit]").forEach(function (button) { button.onclick = function () { editField(fieldOf(id, button.dataset.edit)); }; });
}

/* ---------- saved views ---------- */

function fieldName(id, lost) {
  const field = ((datasetDetail && datasetDetail.id === openTable ? datasetDetail.fields : (tableOf(openTable) || {}).fields) || []).filter(function (item) { return item.id === id; })[0];
  return field ? field.name : lost || lostName(openTable + "/" + id, TEXT.fieldWord);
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
async function paintViews() {
  const id = openTable;
  if (!datasetDetail || datasetDetail.id !== id) datasetDetail = await loadDetail(id);
  if (openTable !== id || tableTab !== "views" || viewDraft) return;
  const list = VIEWS.filter(function (view) { return view.dataset_id === id; });
  $("#t-page").innerHTML = "";
  if (!list.length) {
    $("#t-grid").innerHTML = '<div class="vempty"><h4>' + esc(TEXT.noViews) + "</h4><p>" + esc(TEXT.noViewsHint) + '</p><button class="btn primary" type="button" id="v-first">' + ICON.plus + "<span>" + esc(TEXT.newView) + "</span></button></div>";
    $("#v-first").onclick = function () { openViewEditor(null); };
    return;
  }
  $("#t-grid").innerHTML = '<div class="vlist">' + list.map(function (view) {
    const lost = view.missing_fields || [];
    const parts = [say("viewColumns", { n: view.columns.length })];
    if (view.sorts.length) parts.push(TEXT.sort + "：" + view.sorts.map(function (sort) { return fieldName(sort.field_id) + (sort.direction === "asc" ? " ↑" : " ↓"); }).join("、"));
    return '<div class="vitem" data-view="' + esc(view.id) + '"><div><b>' + esc(view.name) + "</b><p>" + esc(parts.join(" · ")) + (view.filters.items.length ? "<br>" + esc(TEXT.filterWord + "：" + describeGroup(view.filters)) : "") + "</p>" +
      (lost.length ? '<p class="bad">' + esc(say("viewLost", { names: lost.map(function (field) { return field.name || field.id; }).join("、") })) + "</p>" : "") + "</div>" +
      '<button class="btn plain" type="button" data-use>' + esc(TEXT.viewToBoard) + '</button><button class="btn plain" type="button" data-change>' + esc(TEXT.editWord) + '</button><button class="btn danger" type="button" data-drop>' + esc(TEXT.deleteWord) + "</button></div>";
  }).join("") + "</div>";
  $("#t-grid").querySelectorAll("[data-view]").forEach(function (row) {
    const view = viewOf(row.dataset.view);
    row.querySelector("[data-change]").onclick = function () { openViewEditor(view); };
    row.querySelector("[data-drop]").onclick = function () { removeView(view); };
    row.querySelector("[data-use]").onclick = async function () {
      await closeTables();
      openDrawer(null, newList(view.dataset_id, view.id));
    };
  });
}
function newList(dataset, view) {
  const component = { id: "c" + Date.now().toString(16), title: "", presentation: "list" };
  pickList(component, dataset, view);
  return component;
}
function removeView(view) {
  confirmRemove(view.name, "/api/views/" + encodeURIComponent(view.id) + "/usage", async function () {
    const removed = await api("/api/views/" + encodeURIComponent(view.id), "DELETE", { revision: view.revision });
    if (removed.error) toast(removed.error);
    tableChanged = true;
    viewDraft = null;
    $("#t-field").hidden = true;
    await loadViews();
    paintTables();
    paintViews();
    if (!removed.error) toast(say("viewRemoved", { name: view.name }));
  });
}
/** Runs the next step right away, or asks first when a view has changes that were not saved. */
function leaveView(next) {
  if (!viewDraft || JSON.stringify(viewDraft) === viewStart) { viewDraft = null; return next(); }
  const box = document.createElement("div");
  box.className = "task";
  box.innerHTML = '<div role="dialog" aria-modal="true"><h2>' + esc(TEXT.discardTitle) + "</h2><p>" + esc(TEXT.discardHint) + '</p><footer><button class="btn plain" type="button" data-no>' + esc(TEXT.keepEditing) + '</button><button class="btn remove" type="button" data-yes>' + esc(TEXT.discard) + "</button></footer></div>";
  document.body.appendChild(box);
  box.querySelector("[data-no]").onclick = function () { box.remove(); };
  box.querySelector("[data-yes]").onclick = function () { box.remove(); viewDraft = null; next(); };
  box.querySelector("[data-no]").focus();
}
function closeViewEditor() { openTab("views"); }
async function openViewEditor(view) {
  const id = openTable;
  tableTab = "views";
  if (!datasetDetail || datasetDetail.id !== id) datasetDetail = await loadDetail(id);
  if (!datasetDetail || openTable !== id) return;
  const usable = datasetDetail.fields.filter(function (field) { return !field.helper && !field.unavailable; });
  viewDraft = view ? JSON.parse(JSON.stringify(view)) : {
    dataset_id: id, name: "", kind: "table", columns: startColumns(usable),
    filters: { logic: "and", items: [] }, sorts: [], page_size: 20
  };
  delete viewDraft.missing_fields;
  viewStart = JSON.stringify(viewDraft);
  fieldDraft = null;
  paintTables();
  $("#t-grid").classList.remove("fgrid");
  $("#t-grid").innerHTML = blank(TEXT.loading);
  $("#t-field").hidden = false;
  paintViewForm();
  previewView(0);
  if (!view) $("#v-name").focus();
}
/** What a new view or list shows first: names, categories and times say what a record is, numbers come after. */
function startColumns(fields) {
  const number = function (field) { return field.role ? field.role === "measure" : field.type === "number" || field.type === "formula"; };
  const plain = fields.filter(function (field) { return !number(field); });
  return plain.concat(fields.filter(number)).slice(0, 6).map(function (field) { return field.id; });
}
function choicesOf(field) {
  if (field.options) return field.options;
  return field.id === "channel" ? Object.keys(SOURCE_COUNTS).sort().map(function (id) { return { value: id, label: sourceLabel(id) }; }) : [];
}
function viewOps(field) {
  const ops = (field.operators || []).filter(function (op) { return op !== "in" || choicesOf(field).length; });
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
function groupHtml(group, depth) {
  const at = viewNodes.push({ group: group }) - 1;
  const body = group.items.map(function (item, index) {
    if (item.items) return '<div class="vgroup">' + groupHtml(item, depth + 1) + '<button type="button" class="addlink" style="color:var(--bad)" data-drop="' + (viewNodes.push({ group: group, index: index }) - 1) + '">' + esc(TEXT.dropGroup) + "</button></div>";
    const node = viewNodes.push({ group: group, index: index }) - 1;
    const field = datasetDetail.fields.filter(function (one) { return one.id === item.field_id; })[0];
    const usable = datasetDetail.fields.filter(function (one) { return one.filterable; });
    const op = item.value && item.value.relative ? "within" : item.operator;
    return '<div class="cbox" data-node="' + node + '"><div class="crow"><select class="select" data-field aria-label="' + esc(TEXT.fieldWord) + '">' + fieldPicks(usable.map(function (one) { return { id: one.id, name: one.name, helper: one.helper, system: one.source === "regenic" }; }), item.field_id, null, openTable) + '</select><select class="select narrow" data-op aria-label="' + esc(TEXT.operatorWord) + '">' +
      picks((field ? viewOps(field) : [op]).map(function (one) { return [one, TEXT["op_" + one]]; }), op) + '</select><button type="button" data-drop="' + node + '" title="' + esc(TEXT.dropCondition) + '">' + ICON.close + "</button></div>" +
      (isBare(item.operator) || !field ? "" : '<div class="crow">' + conditionValue(field, item) + "</div>") + "</div>";
  }).join("");
  return (group.items.length > 1 ? '<div class="crow"><select class="select" data-logic="' + at + '" aria-label="' + esc(TEXT.logicWord) + '">' + picks([["and", TEXT.matchAll], ["or", TEXT.matchAny]], group.logic) + "</select></div>" : "") + body +
    '<div class="vlinks"><button type="button" class="addlink" data-more="' + at + '">＋ ' + esc(TEXT.addCondition) + "</button>" + (depth < 1 ? '<button type="button" class="addlink" data-nest="' + at + '">＋ ' + esc(TEXT.addGroup) + "</button>" : "") + "</div>";
}
function paintViewForm() {
  const draft = viewDraft;
  const fields = datasetDetail.fields;
  const known = function (id) { return fields.filter(function (field) { return field.id === id; })[0]; };
  const plain = function (list) { return list.map(function (field) { return { id: field.id, name: field.name, helper: field.helper, system: field.source === "regenic" }; }); };
  const section = function (label, body, hint) { return '<div class="section"><div class="label">' + esc(label) + (hint ? '<span class="hint">' + esc(hint) + "</span>" : "") + "</div>" + body + "</div>"; };
  viewNodes = [];
  const rest = fields.filter(function (field) { return draft.columns.indexOf(field.id) < 0 && !field.unavailable; });
  const times = fields.filter(function (field) { return field.type === "date" || field.type === "datetime"; });
  const sortable = fields.filter(function (field) { return field.filterable; });
  const scroll = ($("#t-field .panel-body") || {}).scrollTop || 0;
  $("#t-field").innerHTML = '<div class="panel-head"><h2>' + esc(draft.id ? TEXT.editViewTitle : TEXT.newView) + '</h2><button class="close" id="v-close" type="button" title="' + esc(TEXT.closeWord) + '">' + ICON.close + '</button></div><div class="panel-body"><div id="v-conflict"></div>' +
    section(TEXT.viewName, '<input class="text" id="v-name" maxlength="60" placeholder="' + esc(TEXT.viewNameHint) + '" value="' + esc(draft.name) + '">') +
    section(TEXT.shownColumns, draft.columns.map(function (id, index) {
      const field = known(id);
      const name = field ? field.name : fieldName(id);
      const button = function (action, icon, label, off) { return '<button type="button" data-' + action + '="' + index + '" title="' + esc(label) + '" aria-label="' + esc(label + " " + name) + '"' + (off ? " disabled" : "") + ">" + icon + "</button>"; };
      return '<div class="vcol' + (field ? "" : " lost") + '"><span title="' + esc(name) + '">' + esc(name) + "</span>" + button("up", ICON.up, TEXT.moveUp, index === 0) + button("down", ICON.down, TEXT.moveDown, index === draft.columns.length - 1) + button("off", ICON.close, TEXT.removeWord) + "</div>";
    }).join("") + (rest.length ? '<select class="select" id="v-add" aria-label="' + esc(TEXT.addColumn) + '">' + fieldPicks(plain(rest), "", "＋ " + TEXT.addColumn, openTable) + "</select>" : "")) +
    section(TEXT.filterWord, groupHtml(draft.filters, 0)) +
    section(TEXT.sort, draft.sorts.map(function (sort, index) {
      return '<div class="crow" data-order="' + index + '"><select class="select" data-field aria-label="' + esc(TEXT.sort) + '">' + fieldPicks(plain(sortable), sort.field_id, null, openTable) + '</select><select class="select narrow" data-dir aria-label="' + esc(TEXT.sort) + '">' + picks([["asc", TEXT.ascending], ["desc", TEXT.descending]], sort.direction) + '</select><button type="button" data-off title="' + esc(TEXT.removeWord) + '">' + ICON.close + "</button></div>";
    }).join("") + (draft.sorts.length < 3 ? '<button type="button" class="addlink" id="v-sort">＋ ' + esc(TEXT.addSort) + "</button>" : "")) +
    (times.length ? section(TEXT.viewTime, '<select class="select" id="v-time">' + fieldPicks(plain(times), draft.time_field || "", TEXT.viewNoTime, openTable) + '</select><p class="picked">' + esc(TEXT.viewTimeHint) + "</p>") : "") +
    section(TEXT.pageSize, '<div class="seg full" id="v-size">' + [10, 20, 50, 100].map(function (size) { return '<button type="button" data-v="' + size + '"' + ((draft.page_size || 20) === size ? ' class="on"' : "") + ">" + size + "</button>"; }).join("") + "</div>") +
    '<p class="terror" id="v-error" role="alert"></p></div><div class="panel-foot">' + (draft.id ? '<button class="btn danger" id="v-remove" type="button">' + esc(TEXT.deleteWord) + "</button>" : "") +
    '<div class="grow"></div><button class="btn plain" id="v-cancel" type="button">' + esc(TEXT.cancel) + '</button><button class="btn primary" id="v-save" type="button">' + esc(TEXT.saveView) + "</button></div>";
  $("#t-field .panel-body").scrollTop = scroll;
  bindViewForm();
}
function bindViewForm() {
  const draft = viewDraft;
  const box = $("#t-field");
  const again = function () { paintViewForm(); previewView(0); };
  const each = function (selector, bind) { box.querySelectorAll(selector).forEach(bind); };
  const move = function (from, to) { const id = draft.columns.splice(from, 1)[0]; draft.columns.splice(to, 0, id); again(); };
  $("#v-close").onclick = $("#v-cancel").onclick = function () { leaveView(closeViewEditor); };
  $("#v-save").onclick = saveView;
  if ($("#v-remove")) $("#v-remove").onclick = function () { removeView(viewOf(draft.id)); };
  $("#v-name").oninput = function () { draft.name = $("#v-name").value; };
  each("[data-up]", function (button) { button.onclick = function () { move(Number(button.dataset.up), Number(button.dataset.up) - 1); }; });
  each("[data-down]", function (button) { button.onclick = function () { move(Number(button.dataset.down), Number(button.dataset.down) + 1); }; });
  each(".vcol [data-off]", function (button) { button.onclick = function () { draft.columns.splice(Number(button.dataset.off), 1); again(); }; });
  if ($("#v-add")) $("#v-add").onchange = function () { if ($("#v-add").value) draft.columns.push($("#v-add").value); again(); };
  each("[data-logic]", function (input) { input.onchange = function () { viewNodes[input.dataset.logic].group.logic = input.value; previewView(0); }; });
  const fresh = function () {
    const field = datasetDetail.fields.filter(function (one) { return one.filterable && !one.helper && one.role !== "identifier"; })[0];
    return startCondition(field);
  };
  each("[data-more]", function (button) { button.onclick = function () { viewNodes[button.dataset.more].group.items.push(fresh()); again(); }; });
  each("[data-nest]", function (button) { button.onclick = function () { viewNodes[button.dataset.nest].group.items.push({ logic: "or", items: [fresh(), fresh()] }); again(); }; });
  each("[data-drop]", function (button) { button.onclick = function () { const node = viewNodes[button.dataset.drop]; node.group.items.splice(node.index, 1); again(); }; });
  each("[data-node]", function (row) {
    const node = viewNodes[row.dataset.node];
    const item = node.group.items[node.index];
    const field = datasetDetail.fields.filter(function (one) { return one.id === item.field_id; })[0];
    const read = function (text) {
      if (field.value_type === "boolean") return text === "" ? "" : text === "true";
      return field.value_type === "number" && text.trim() !== "" && isFinite(Number(text)) ? Number(text) : text.trim();
    };
    row.querySelector("[data-field]").onchange = function (event) {
      node.group.items[node.index] = startCondition(datasetDetail.fields.filter(function (one) { return one.id === event.target.value; })[0]);
      again();
    };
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
    if (value) value.oninput = function () { item.value = item.value && item.value.relative ? { relative: value.value } : read(value.value); previewView(300); };
    row.querySelectorAll("[data-edge]").forEach(function (input) { input.oninput = function () { item.value[Number(input.dataset.edge)] = read(input.value); previewView(300); }; });
    row.querySelectorAll("[data-pick]").forEach(function (button) {
      button.onclick = function () {
        const at = item.value.indexOf(button.dataset.pick);
        if (at >= 0) item.value.splice(at, 1);
        else item.value.push(button.dataset.pick);
        button.classList.toggle("on", at < 0);
        button.setAttribute("aria-pressed", String(at < 0));
        previewView(150);
      };
    });
  });
  each("[data-order]", function (row) {
    const sort = draft.sorts[Number(row.dataset.order)];
    row.querySelector("[data-field]").onchange = function (event) { sort.field_id = event.target.value; previewView(0); };
    row.querySelector("[data-dir]").onchange = function (event) { sort.direction = event.target.value; previewView(0); };
    row.querySelector("[data-off]").onclick = function () { draft.sorts.splice(Number(row.dataset.order), 1); again(); };
  });
  if ($("#v-sort")) $("#v-sort").onclick = function () {
    const used = draft.sorts.map(function (sort) { return sort.field_id; });
    const free = datasetDetail.fields.filter(function (field) { return field.filterable && used.indexOf(field.id) < 0; });
    const next = free.filter(function (field) { return field.role === "time"; })[0] || free[0];
    if (!next) return;
    draft.sorts.push({ field_id: next.id, direction: next.role === "time" || next.role === "measure" ? "desc" : "asc" });
    again();
  };
  if ($("#v-time")) $("#v-time").onchange = function () { if ($("#v-time").value) draft.time_field = $("#v-time").value; else delete draft.time_field; };
  $("#v-size").querySelectorAll("button").forEach(function (button) {
    button.onclick = function () {
      draft.page_size = Number(button.dataset.v);
      $("#v-size").querySelectorAll("button").forEach(function (other) { other.classList.toggle("on", other === button); });
    };
  });
}
function startCondition(field) {
  const op = viewOps(field)[0];
  if (op === "within") return { field_id: field.id, operator: "equals", value: { relative: "last_7_days" } };
  return { field_id: field.id, operator: op };
}
function emptyText(empty) {
  if (!empty) return TEXT.emptyRecords;
  return say("empty_" + empty.code, { time: empty.latest_at ? clock(empty.latest_at) : "" });
}
function previewView(wait) {
  clearTimeout(viewTimer);
  viewTimer = setTimeout(async function () {
    if (!viewDraft) return;
    const ticket = (viewTicket += 1);
    const draft = Object.assign({}, viewDraft, { filters: finished(viewDraft.filters) });
    const known = datasetDetail.fields.map(function (field) { return field.id; });
    draft.columns = draft.columns.filter(function (id) { return known.indexOf(id) >= 0; });
    if (!draft.columns.length) {
      $("#t-grid").innerHTML = '<div class="vempty"><p>' + esc(TEXT.pickColumn) + "</p></div>";
      $("#t-page").innerHTML = "";
      return;
    }
    const result = await api("/api/query/preview", "POST", { dataset_id: draft.dataset_id, view: draft, timezone: localZone, locale: locale });
    if (ticket !== viewTicket || !viewDraft) return;
    if (result.error) { $("#t-grid").innerHTML = '<div class="vempty"><p>' + esc(result.error) + "</p></div>"; $("#t-page").innerHTML = ""; return; }
    const columns = result.schema || [];
    $("#t-grid").innerHTML = result.total ? "<table><thead><tr>" + columns.map(function (column) { return "<th>" + esc(column.label) + "</th>"; }).join("") + "</tr></thead><tbody>" + result.rows.map(function (row) {
      return "<tr>" + columns.map(function (column) {
        const cell = row[column.id];
        const text = cellText({ format: column.number_format }, cell);
        return '<td class="' + (column.role === "measure" ? "numeric" : "") + (cell && cell.error ? " bad" : "") + '" title="' + esc(cell && cell.error ? cell.error : text) + '">' + esc(text) + "</td>";
      }).join("") + "</tr>";
    }).join("") + "</tbody></table>" : '<div class="vempty"><h4>' + esc(TEXT.emptyRecords) + "</h4><p>" + esc(emptyText(result.empty)) + "</p></div>";
    $("#t-page").innerHTML = result.total ? "<span>" + esc(say("previewCount", { shown: result.rows.length, total: result.total.toLocaleString(locale) })) + "</span>" : "";
  }, wait);
}
async function saveView() {
  const draft = viewDraft;
  const button = $("#v-save");
  $("#v-error").textContent = "";
  if (!draft.name.trim()) { $("#v-error").textContent = TEXT.viewNeedsName; $("#v-name").focus(); return; }
  button.disabled = true;
  const saved = await api(localized("/api/views" + (draft.id ? "/" + encodeURIComponent(draft.id) : "")), draft.id ? "PUT" : "POST", draft);
  if (button.isConnected) button.disabled = false;
  if (saved.code === "revision_conflict") return showConflict(saved.current);
  if (saved.error) { $("#v-error").textContent = saved.error; $("#v-error").scrollIntoView({ block: "nearest" }); return; }
  tableChanged = true;
  viewDraft = null;
  await loadViews();
  await openTab("views");
  toast(say("viewSaved", { name: saved.name }));
}
/** Someone saved this view in another window. Both versions stay until the reader chooses. */
function showConflict(theirs) {
  const box = $("#v-conflict");
  box.innerHTML = '<div class="conflict" role="alert">' + esc(say("conflict", { name: theirs.name })) + '<div><button class="btn plain" type="button" data-theirs>' + esc(TEXT.useTheirs) + '</button><button class="btn plain" type="button" data-mine>' + esc(TEXT.useMine) + "</button></div></div>";
  box.querySelector("[data-theirs]").onclick = async function () { viewDraft = null; await loadViews(); openViewEditor(viewOf(theirs.id)); };
  box.querySelector("[data-mine]").onclick = function () { viewDraft.revision = theirs.revision; box.innerHTML = ""; saveView(); };
  box.querySelector("[data-theirs]").focus();
  $("#t-field .panel-body").scrollTop = 0;
}

/* ---------- views and datasets in the component drawer ---------- */

function viewSection(component, section) {
  const views = VIEWS.filter(function (view) { return view.dataset_id === component.table; });
  if (!views.length && !component.view_id) return "";
  const view = viewOf(component.view_id);
  const list = component.presentation === "list";
  return section(esc(TEXT.viewWord), '<select class="select" id="dv-view">' + (component.view_id && !view ? '<option value="' + esc(component.view_id) + '" selected>' + esc(TEXT.viewGone) + "</option>" : "") +
    picks([["", TEXT.noView]].concat(views.map(function (item) { return [item.id, item.name]; })), component.view_id || "") + "</select>" +
    (view ? '<p class="picked">' + esc(list ? TEXT.viewRulesList : TEXT.viewRulesChart) + '</p><button class="text-link" id="dv-edit" type="button">' + esc(TEXT.editThisView) + "</button>" : ""));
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
  if ($("#dv-edit")) $("#dv-edit").onclick = async function () {
    await openTables(component.table);
    const view = viewOf(component.view_id);
    if (view) openViewEditor(view);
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
  component.columns = view ? [] : startColumns(fields.slice(1).filter(function (field) { return !field.helper && field.type !== "id"; }));
}
function sanitizeRecordList(component) {
  Object.assign(component, listModel(component));
  ["dataset", "measure", "measures", "split", "grain", "list_records", "series", "group_by", "count_all", "number_format", "source", "unreplied_only", "item_statuses", "run_statuses", "attribute_filters", "base_columns", "base_columns_rev", "table_fields", "other_attrs", "in_range"].forEach(function (key) { delete component[key]; });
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
  let html = section(esc(TEXT.dataset), '<select class="select" id="dt-table">' + tablePicks(component.table) + '</select><button class="text-link" id="dt-open" type="button">' + esc(TEXT.openDataset) + "</button>") + viewSection(component, section);
  if (own && table) {
    const primary = table.fields[0].id;
    const free = !component.view_id;
    if (free) {
      const boxes = function (fields) { return fields.map(function (field) { return '<label class="toggle"><input type="checkbox" data-column="' + esc(field.id) + '"' + (component.columns.indexOf(field.id) >= 0 ? " checked" : "") + ">" + esc(field.name) + "</label>"; }).join(""); };
      const choices = table.fields.filter(function (field) { return field.id !== primary; });
      const tucked = choices.filter(function (field) { return field.helper && component.columns.indexOf(field.id) < 0; });
      html += section(esc(TEXT.shownColumns), '<div class="checks">' + boxes(choices.filter(function (field) { return tucked.indexOf(field) < 0; })) + (tucked.length ? '<details class="tucked"><summary>' + esc(TEXT.sourceHelper) + "（" + tucked.length + "）</summary>" + boxes(tucked) + "</details>" : "") + "</div>", esc(say("alwaysShown", { name: table.fields[0].name })));
      html += conditionSection(component, table, section);
      const sort = sortOf(component).replace(/^field:/, "");
      html += section(esc(TEXT.sort), '<div class="crow"><select class="select" id="dl-sort">' + fieldPicks(table.fields, sort, TEXT.defaultOrder, table.id) + "</select>" + (sort ? '<select class="select narrow" id="dl-dir">' + picks([["asc", TEXT.ascending], ["desc", TEXT.descending]], sortDirOf(component)) + "</select>" : "") + "</div>");
    }
    html += timeSection(component, table.fields.filter(isDated), section);
  }
  const box = $("#f-table");
  box.innerHTML = html;
  const change = function () { sanitize(component); paintDrawer(); };
  $("#dt-table").onchange = function () { component.title = ""; pickList(component, $("#dt-table").value); change(); };
  $("#dt-open").onclick = function () { openTables(component.table); };
  bindViewSection(component, change);
  if (!own || !table) return;
  bindTime(component, change);
  if (component.view_id) return;
  bindConditions(component, table, change);
  box.querySelectorAll("[data-column]").forEach(function (input) {
    input.onchange = function () {
      const id = input.dataset.column;
      // Checked columns follow the order of the fields.
      component.columns = table.fields.map(function (field) { return field.id; }).filter(function (item) { return item === id ? input.checked : component.columns.indexOf(item) >= 0; });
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
  if (!current) return;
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
  $("#w-box").innerHTML = '<div class="whead"><h2 id="w-title">' + esc(TEXT.newBoardTitle) + '</h2><div class="seg" role="tablist">' + [["templates", TEXT.fromTemplates], ["datasets", TEXT.fromDataset], ["blank", TEXT.fromBlank]].map(function (tab) {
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
  if (step === "templates") return showTemplates();
  if (step === "template") return showTemplate(id);
  if (step === "datasets") return showDatasets();
  if (step === "dataset") return showDataset(id);
  wizardFrame('<div class="vempty"><h4>' + esc(TEXT.fromBlank) + "</h4><p>" + esc(TEXT.blankHint) + "</p></div>", nameField(TEXT.newBoard) + '<button class="btn primary" type="button" id="w-go">' + esc(TEXT.createBoard) + "</button>");
  $("#w-go").onclick = function () { createBoard([], [], $("#w-name").value.trim() || TEXT.newBoard); };
  bindName();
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
  wizardFrame('<div class="wtwo">' + miniLayout(item.components, item.layout, true) + "<div><h3>" + esc(item.name) + "</h3><p>" + esc(item.description) + "</p><h4>" + esc(TEXT.needsTitle) + '</h4><ul class="needs">' + lost + found + "</ul>" + (lost ? '<button class="text-link" type="button" id="w-check">' + esc(TEXT.checkAgain) + "</button>" : "") +
    "<h4>" + esc(say("contains", { n: item.components.length })) + "</h4><p>" + esc(item.components.map(function (component) { return component.title; }).join("、")) + '</p><p class="picked">' + esc(say("templateCopyHint", { version: item.version })) + "</p></div></div>",
    nameField(typed || item.name) + '<p class="terror" id="w-error" role="alert"></p><button class="btn plain" type="button" id="w-back">' + esc(TEXT.back) + '</button><button class="btn primary" type="button" id="w-go"' + (item.ready ? "" : " disabled") + ">" + esc(TEXT.installOpen) + "</button>");
  $("#w-back").onclick = function () { goWizard("templates"); };
  if ($("#w-check")) $("#w-check").onclick = function () { showTemplate(id); };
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
  wizardFrame('<p class="lead">' + esc(TEXT.datasetsLead) + '</p><div class="wcards">' + DATASETS.map(function (item) {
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
async function showDataset(id) {
  const ticket = (wizardTicket += 1);
  wizardFrame(blank(TEXT.loading));
  const detail = await loadDetail(id);
  if (ticket !== wizardTicket) return;
  if (!detail) return wizardProblem(TEXT.requestFailed, function () { showDataset(id); });
  const recs = detail.recommendations;
  const chosen = {};
  recs.forEach(function (item) { chosen[item.id] = item.picked; });
  const dated = Boolean(detail.time_field);
  wizardFrame('<div class="wsplit"><div><p class="lead" style="margin:0 0 10px;color:var(--ink-2)">' + esc(say("pickCharts", { name: detail.name })) + "</p>" + recs.map(function (item) {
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
  $("#w-back").onclick = function () { goWizard("datasets"); };
  $("#w-go").onclick = function () { const components = picked(); createBoard(components, packLayout(components), $("#w-name").value.trim() || detail.name, wizard.range); };
  bindName();
  draw();
}
`;
