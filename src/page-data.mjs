/**
 * The data page: every dataset as a table that can be filtered, grouped and turned into a chart. `page.mjs` places these strings inside the page.
 * Everything on it follows from the field definitions, so a new dataset needs nothing here.
 * They are raw strings: write patterns as in plain JavaScript, and avoid backticks.
 */
export const dataCss = String.raw`
  .bar1 .vsep { width: 1px; height: 18px; margin: 0 14px 12px 8px; background: var(--line-2); }
  .app.data { height: 100%; }
  .app.data .toolbar, .app.data .canvas { display: none; }
  .tables { display: none; flex: 1; min-height: 0; }
  .tables.on { display: flex; }
  .tnav { flex: none; width: 212px; padding: 14px 12px; border-right: 1px solid var(--line); overflow: auto; }
  .tnav .cap { display: flex; align-items: center; height: 26px; margin: 12px 8px 2px; color: var(--muted); font-size: 12px; font-weight: 600; }
  .tnav .cap:first-child { margin-top: 0; }
  .tnav .cap span { flex: 1; }
  .tnav .cap button { width: 22px; height: 22px; display: grid; place-items: center; border-radius: 6px; color: var(--ink-2); }
  .tnav .cap button:hover { background: var(--hover); }
  .tnav svg { width: 14px; height: 14px; }
  .tnav .item { display: flex; align-items: baseline; gap: 8px; width: 100%; padding: 7px 8px; border-radius: 8px; }
  .tnav .item span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tnav .item small { color: var(--muted); font-size: 11px; font-weight: 400; font-variant-numeric: tabular-nums; }
  .tnav .item:hover { background: var(--hover); }
  .tnav .item.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
  .tnav .none { margin: 0 8px; color: var(--muted); font-size: 12px; line-height: 1.6; }
  .tnav details { margin-top: 12px; }
  .tnav summary { height: 26px; padding: 0 8px; color: var(--muted); font-size: 12px; font-weight: 600; line-height: 26px; cursor: pointer; }
  .tmain { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 16px 24px 12px; }
  .thead1 { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .thead1 h2 { margin: 0; font-size: 17px; font-weight: 600; }
  .thead1 .eyebrow { color: var(--muted); font-size: 11px; font-weight: 600; }
  .thead1 p { flex: 1; min-width: 0; margin: 0 0 0 4px; color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tintro { flex-basis: 100%; margin: 4px 0 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
  .vtabs { display: flex; align-items: center; gap: 4px; margin-top: 12px; overflow-x: auto; scrollbar-width: none; }
  .vtabs button { display: inline-flex; align-items: center; gap: 6px; flex: none; height: 30px; padding: 0 11px; border-radius: 8px; color: var(--ink-2); white-space: nowrap; }
  .vtabs button:hover { background: var(--hover); color: var(--ink); }
  .vtabs button.on { background: var(--card); color: var(--ink); font-weight: 600; box-shadow: 0 0 0 1px var(--line-2); }
  .vtabs small { color: var(--muted); font-size: 11.5px; font-weight: 400; font-variant-numeric: tabular-nums; }
  .vtabs svg { width: 12px; height: 12px; color: var(--muted); }
  .vtabs .sep { flex: none; width: 1px; height: 16px; margin: 0 4px; background: var(--line-2); }
  .tbar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 10px; }
  .tbar .label { align-self: center; margin: 0 4px 0 2px; color: var(--muted); font-size: 11px; font-weight: 600; }
  .tbar .label.analysis { margin-left: 10px; }
  .tbar .tool { display: inline-flex; align-items: center; gap: 6px; height: 30px; max-width: 300px; padding: 0 10px; border-radius: 8px; color: var(--ink-2); white-space: nowrap; }
  .tbar .tool span { overflow: hidden; text-overflow: ellipsis; }
  .tbar .tool svg { width: 14px; height: 14px; }
  .tbar .tool:hover { background: var(--hover); color: var(--ink); }
  .tbar .tool.on { background: var(--accent-soft); color: var(--accent); font-weight: 500; }
  .tbar .text { width: 200px; height: 30px; }
  .tgrid { flex: 1; min-height: 0; margin-top: 10px; overflow: auto; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
  .tgrid.busy table { opacity: .55; transition: opacity .15s .12s; }
  .tgrid table { border-collapse: separate; border-spacing: 0; min-width: 100%; }
  .tgrid th, .tgrid td { height: 42px; max-width: 320px; padding: 0 14px; border-bottom: 1px solid var(--line); text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 400; }
  .tgrid th { position: sticky; top: 0; z-index: 2; height: 36px; padding: 0 4px; background: var(--card); color: var(--muted); font-size: 12px; }
  .tgrid th > button { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px; border-radius: 6px; }
  .tgrid th > button:hover, .tgrid th > button.open { background: var(--hover); color: var(--ink); }
  .tgrid th svg { width: 11px; height: 11px; opacity: 0; }
  .tgrid th > button:hover svg, .tgrid th > button.open svg, .tgrid th.sorted svg { opacity: 1; }
  .tgrid th.sorted { color: var(--accent); }
  .tgrid th:first-child, .tgrid td:first-child { position: sticky; left: 0; z-index: 1; background: var(--card); }
  .tgrid th:first-child { z-index: 3; }
  .tgrid tbody tr[data-at] { cursor: pointer; }
  .tgrid tbody tr[data-at]:hover td { background: var(--hover); }
  .tgrid .name { font-weight: 500; }
  .tgrid .name button { max-width: 100%; overflow: hidden; text-overflow: ellipsis; vertical-align: middle; font-weight: 500; }
  .tgrid .numeric { text-align: right; font-variant-numeric: tabular-nums; }
  .tgrid .soft { color: var(--muted); }
  .tgrid td.bad { color: var(--bad); }
  .tgrid .yes { width: 15px; height: 15px; color: var(--good); vertical-align: middle; }
  .tgrid tr.ghead td { position: static; max-width: none; overflow: visible; height: 38px; background: var(--bg); font-weight: 600; }
  .tgrid tr.ghead td > span { position: sticky; left: 14px; }
  .tgrid tr.ghead small { margin-left: 8px; color: var(--muted); font-weight: 400; font-variant-numeric: tabular-nums; }
  .tgrid td.computed { color: var(--ink-2); }
  .tgrid td.edit { min-width: 130px; padding: 0; }
  .tgrid td.edit > input:not([type=checkbox]), .tgrid td.edit > select, .tgrid td.edit > button { display: block; width: 100%; height: 41px; padding: 0 14px; border: 0; background: transparent; overflow: hidden; text-overflow: ellipsis; }
  .tgrid td.edit > input:focus, .tgrid td.edit > select:focus { outline: 2px solid var(--accent); outline-offset: -2px; }
  .tgrid td.edit > input.wrong { outline: 2px solid var(--bad); outline-offset: -2px; }
  .tgrid td.edit > input[type=checkbox] { width: 15px; height: 15px; margin: 0 14px; accent-color: var(--accent); }
  .tgrid td.edit > button:hover { background: var(--hover); }
  .tgrid td.del { width: 72px; padding: 0 8px; }
  .tgrid td.del button { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 6px; color: var(--muted); }
  .tgrid td.del button:hover { background: var(--hover); color: var(--ink); }
  .tgrid td.del svg { width: 14px; height: 14px; }
  .tgrid td.addrow { position: static; max-width: none; padding: 0; }
  .tgrid td.addrow button { width: 100%; height: 40px; padding: 0 14px; color: var(--muted); }
  .tgrid td.addrow button:hover { background: var(--hover); color: var(--ink); }
  .tpage { display: flex; align-items: center; gap: 8px; min-height: 36px; padding-top: 8px; color: var(--muted); font-size: 12px; }
  .tpage button { height: 26px; padding: 0 10px; border: 1px solid var(--line-2); border-radius: 7px; background: var(--card); color: var(--ink-2); }
  .tpage button:disabled { opacity: .4; cursor: default; }
  .tpage .late { color: #c27c00; }
  .dpop { position: fixed; z-index: 11; width: 260px; max-width: calc(100vw - 16px); max-height: min(520px, calc(100vh - 24px)); overflow: auto; padding: 8px; }
  .dpop.wide { width: 420px; padding: 12px; }
  .dpop .mi { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 32px; padding: 0 8px; border-radius: 7px; color: var(--ink); }
  .dpop .mi span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dpop .mi:hover { background: var(--hover); }
  .dpop .mi svg { width: 14px; height: 14px; color: var(--muted); }
  .dpop .mi.on, .dpop .mi.on svg, .dpop .mi.main, .dpop .mi.main svg { color: var(--accent); }
  .dpop .mi.danger { color: var(--bad); }
  .dpop hr { margin: 4px 6px; border: 0; border-top: 1px solid var(--line); }
  .dpop .foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; }
  .dpop .vcol { display: flex; align-items: center; gap: 8px; min-height: 32px; padding: 0 2px 0 8px; border-radius: 7px; }
  .dpop .vcol:hover { background: var(--hover); }
  .dpop .vcol label { display: flex; align-items: center; gap: 9px; flex: 1; min-width: 0; cursor: pointer; }
  .dpop .vcol label span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dpop .vcol input { width: 14px; height: 14px; margin: 0; flex: none; accent-color: var(--accent); }
  .dpop .vcol button { width: 22px; height: 22px; display: grid; place-items: center; border-radius: 6px; color: var(--muted); opacity: 0; }
  .dpop .vcol:hover button, .dpop .vcol button:focus-visible { opacity: 1; }
  .dpop .vcol button:disabled { visibility: hidden; }
  .dpop .vcol button svg { width: 12px; height: 12px; }
  .dpop summary { padding: 8px; color: var(--muted); font-size: 12px; cursor: pointer; }
  .facts1 { display: grid; grid-template-columns: minmax(90px, 34%) minmax(0, 1fr); margin: 0; }
  .facts1 dt, .facts1 dd { margin: 0; padding: 9px 0; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; }
  .facts1 dt { padding-right: 12px; color: var(--muted); }
  .facts1 .yes { width: 15px; height: 15px; color: var(--good); }
  @media (max-width: 760px) {
    .bar1 .vsep { margin-left: 4px; margin-right: 10px; }
    .tables.on { flex-direction: column; }
    .tnav { display: flex; align-items: center; gap: 4px; width: auto; padding: 8px 16px; border-right: 0; border-bottom: 1px solid var(--line); overflow-x: auto; }
    .tnav .cap, .tnav .cap:first-child { flex: none; height: auto; margin: 0 2px; }
    .tnav .cap span, .tnav .none { display: none; }
    .tnav .item { flex: none; width: auto; }
    .tnav details { display: contents; }
    .tnav summary { flex: none; }
    .tmain { padding: 12px 16px; }
    .thead1 p { display: none; }
    .thead1 h2 { flex: 1; }
    .tbar .tool span { max-width: 90px; }
    .tbar .text { width: 100%; }
    .tfield { position: fixed; inset: 0; z-index: 4; width: auto; }
  }
`;

export const dataHtml = String.raw`
  <section class="tables" id="tables">
    <nav class="tnav" id="t-nav"></nav>
    <div class="tmain">
      <div class="thead1" id="t-head"></div>
      <div class="vtabs" id="t-views" role="tablist"></div>
      <div class="tbar" id="t-bar"></div>
      <div class="tgrid" id="t-grid"></div>
      <div class="tpage" id="t-page"></div>
    </div>
    <aside class="tfield" id="t-field" hidden></aside>
  </section>
`;

export const dataScript = String.raw`
const DATA_PAGE = 50;
/** Where the reader left each dataset: the open view, and what was changed in every view without saving. */
const PLACES = {};
let dataSearch = "";
let dataTimer = null;
let dataRows = [];
let quickCounts = {};

function inData() { return $("#tables").classList.contains("on"); }
async function openData(id) {
  closeMenu();
  closeFilterPopovers();
  if (renamingId !== null) return;
  $("#tables").classList.add("on");
  $(".app").classList.add("data");
  tableChanged = false;
  paintChrome();
  $("#t-grid").innerHTML = blank(TEXT.loading);
  const [problem] = await Promise.all([loadTables(), loadViews()]);
  if (problem) { toast(problem); return; }
  if (!inData()) return;
  const first = DATASETS.filter(function (item) { return item.records > 0; })[0] || DATASETS[0];
  await showTable(tableOf(id) ? id : tableOf(openTable) ? openTable : first.id);
}
/** Goes back to the dashboards. The caller draws the one to show. */
function leaveData() {
  if (!inData()) return;
  closeFilterPopovers();
  $("#tables").classList.remove("on");
  $(".app").classList.remove("data");
  fieldDraft = null;
  $("#t-field").hidden = true;
  tableTicket += 1;
  if (tableChanged) loadNames().then(function (names) { sources = names; });
}
async function showTable(id) {
  openTable = id;
  tableOffset = 0;
  dataSearch = "";
  dataRows = [];
  quickCounts = {};
  fieldDraft = null;
  $("#t-field").hidden = true;
  $("#t-grid").innerHTML = blank(TEXT.loading);
  $("#t-page").innerHTML = "";
  paintNav();
  datasetDetail = await loadDetail(id);
  if (!datasetDetail || openTable !== id) return;
  paintData();
  loadQuickCounts();
  await loadRows();
}
/** After a change to fields or tables: read the definitions again, then draw. */
async function refreshTables() {
  tableChanged = true;
  DETAILS = {};
  await Promise.all([loadTables(), loadViews()]);
  if (!tableOf(openTable)) { openTable = ""; return showTable(DATASETS[0].id); }
  const id = openTable;
  const detail = await loadDetail(id);
  if (!detail || openTable !== id) return;
  // A field that was just added is shown at once, otherwise adding it looks like nothing happened.
  const before = datasetDetail && datasetDetail.id === id ? datasetDetail.fields.map(function (field) { return field.id; }) : null;
  datasetDetail = detail;
  if (before) detail.fields.forEach(function (field) {
    const view = shownView();
    if (before.indexOf(field.id) < 0 && !field.helper && view.columns.indexOf(field.id) < 0 && view.columns.length < 40) view.columns.push(field.id);
  });
  paintNav();
  paintData();
  await loadRows();
}

/* ---------- views ---------- */

function viewParts(view) {
  const has = function (id) { return Boolean(dataField(id)); };
  const keep = function (group) { return { logic: group.logic === "or" ? "or" : "and", items: (group.items || []).map(function (item) { return item.items ? keep(item) : item; }).filter(function (item) { return item.items ? item.items.length : has(item.field_id); }) }; };
  return JSON.parse(JSON.stringify({
    columns: view.columns.filter(has), filters: keep(view.filters || { logic: "and", items: [] }),
    sorts: (view.sorts || []).filter(function (sort) { return has(sort.field_id); }),
    group_by: (view.group_by || []).filter(has).slice(0, 1)
  }));
}
function dataField(id) { return ((datasetDetail || {}).fields || []).filter(function (field) { return field.id === id; })[0]; }
function dataSpecialField(field) {
  const id = String(field && field.id || "");
  return openTable === "conversations" && (id.indexOf("attr:") === 0 || id.indexOf("conversation_amount_") === 0 || /^(?:run_count|completed_count|failed_count|uncached_input_tokens|cache_read_tokens|cache_write_tokens|output_tokens|latest_|item_status|last_run|latest_run)/.test(id));
}
function dataTabs() {
  const columns = datasetDetail.default_columns;
  return [{ key: "all", name: TEXT.allRecords, view: { columns: columns } }]
    .concat(datasetDetail.quick_views.map(function (item) { return { key: "quick:" + item.id, name: item.name, quick: item.id, view: { columns: columns, filters: item.filters } }; }))
    .concat(VIEWS.filter(function (view) { return view.dataset_id === openTable; }).map(function (view) { return { key: view.id, name: view.name, saved: view, view: view }; }));
}
function dataPlace() { return PLACES[openTable] || (PLACES[openTable] = { tab: "all", drafts: {} }); }
function dataTab() {
  const tabs = dataTabs();
  return tabs.filter(function (tab) { return tab.key === dataPlace().tab; })[0] || tabs[0];
}
function shownView() {
  const tab = dataTab();
  const drafts = dataPlace().drafts;
  return drafts[tab.key] || (drafts[tab.key] = viewParts(tab.view));
}
function viewChanged() {
  const tab = dataTab();
  const settled = function (view) { const parts = viewParts(view); parts.filters = finished(parts.filters); return stableJson(parts); };
  return settled(shownView()) !== settled(tab.view) || Boolean(tab.saved && (tab.saved.missing_fields || []).length);
}
function pickTab(key) {
  dataPlace().tab = key;
  tableOffset = 0;
  paintData();
  loadRows();
}
/** Draws and reads again after the view changed. Typing waits a moment before it reads. */
function dataChanged(wait) {
  tableOffset = 0;
  paintViewTabs();
  paintBar();
  clearTimeout(dataTimer);
  dataTimer = setTimeout(loadRows, wait || 0);
}
async function loadQuickCounts() {
  const id = openTable;
  await Promise.all(datasetDetail.quick_views.map(async function (item) {
    const result = await api("/api/query", "POST", { dataset_id: id, view: { name: item.name, columns: datasetDetail.default_columns.slice(0, 1), filters: item.filters }, dimensions: [], limit: 1, timezone: localZone, locale: locale });
    if (openTable === id && !result.error) quickCounts[item.id] = result.total;
  }));
  if (openTable === id && inData()) paintViewTabs();
}

/* ---------- the frame ---------- */

function paintNav() {
  const item = function (table) {
    const on = table.id === openTable;
    return '<button type="button" class="item' + (on ? " on" : "") + '" data-table="' + esc(table.id) + '" title="' + esc(tableLabel(table)) + '"' + (on ? ' aria-current="page"' : "") + "><span>" + esc(tableLabel(table)) + "</span><small>" + esc(countText(table.id)) + "</small></button>";
  };
  const groups = tableGroups();
  const rest = groups[2][1];
  const open = rest.some(function (table) { return table.id === openTable; }) || !groups[0][1].length;
  $("#t-nav").innerHTML = (groups[0][1].length ? '<div class="cap"><span>' + esc(groups[0][0]) + "</span></div>" + groups[0][1].map(item).join("") : "") +
    '<div class="cap"><span>' + esc(groups[1][0]) + '</span><button type="button" id="t-new" title="' + esc(TEXT.newTable) + '" aria-label="' + esc(TEXT.newTable) + '">' + ICON.plus + "</button></div>" + (groups[1][1].map(item).join("") || '<p class="none">' + esc(TEXT.newTableHint) + "</p>") +
    (rest.length ? "<details" + (open ? " open" : "") + "><summary>" + esc(groups[2][0]) + "</summary>" + rest.map(item).join("") + "</details>" : "");
  $("#t-nav").querySelectorAll("[data-table]").forEach(function (button) { button.onclick = function () { closeFilterPopovers(); showTable(button.dataset.table); }; });
  $("#t-new").onclick = async function () {
    const taken = TABLES.map(function (table) { return table.name; });
    let name = TEXT.newTableName;
    for (let index = 2; taken.indexOf(name) >= 0; index += 1) name = TEXT.newTableName + " " + index;
    const made = await api("/api/tables", "POST", { name: name });
    if (made.error) return toast(made.error);
    tableChanged = true;
    await loadTables();
    await showTable(made.id);
    renameTable($("#t-more"));
  };
}
function paintData() {
  const table = tableOf(openTable);
  $("#t-head").innerHTML = '<span class="eyebrow">' + esc(TEXT.dataset) + '</span><h2>' + esc(tableLabel(table)) + '</h2><p title="' + esc(datasetDetail.description) + '">' + esc(datasetDetail.description) + "</p>" +
    (table.system ? "" : '<button class="btn plain icon" id="t-more" type="button" data-pop title="' + esc(TEXT.more) + '" aria-label="' + esc(TEXT.more) + '">' + ICON.more + "</button>") +
    '<button class="btn primary" id="t-chart" type="button">' + ICON.bar + "<span>" + esc(TEXT.chartFromTable) + "</span></button>" +
    '<p class="tintro">' + esc(TEXT.dataPageHint) + '</p>';
  $("#t-chart").onclick = function () { chartFromData(""); };
  if (!table.system) $("#t-more").onclick = function () {
    const pop = dataPop($("#t-more"), "table", "");
    if (!pop) return;
    pop.innerHTML = menuItem("rename", ICON.rename, TEXT.rename) + "<hr>" + menuItem("remove", ICON.trash, TEXT.removeTable, "danger");
    bindMenu(pop, { rename: function () { renameTable($("#t-more")); }, remove: removeTable });
  };
  paintViewTabs();
  paintBar();
}
function renameTable(button) {
  const table = tableOf(openTable);
  namePop(button, TEXT.tableName, table.name, TEXT.rename, async function (name) {
    const saved = await api("/api/tables/" + table.id, "PUT", { name: name });
    if (saved.error) return saved.error;
    refreshTables();
  });
}
function removeTable() {
  const table = tableOf(openTable);
  confirmRemove(table.name, table.id + "/usage", async function () {
    const removed = await api("/api/tables/" + table.id, "DELETE", {});
    if (removed.error) return toast(removed.error);
    await refreshTables();
    toastUndo(say("removedName", { name: table.name }), removed.undo);
  });
}
function paintViewTabs() {
  const now = dataTab();
  const tabs = dataTabs();
  const saved = tabs.filter(function (tab) { return tab.saved; });
  const draw = function (tab) {
    const on = tab.key === now.key;
    const count = tab.quick != null ? quickCounts[tab.quick] : null;
    return '<button type="button" role="tab" aria-selected="' + on + '" data-tab="' + esc(tab.key) + '"' + (on ? ' class="on"' : "") + (on && tab.saved ? ' data-pop title="' + esc(TEXT.viewMenu) + '"' : "") + ">" + esc(tab.name) + (count == null ? "" : "<small>" + count.toLocaleString(locale) + "</small>") + (on && tab.saved ? ICON.down : "") + "</button>";
  };
  $("#t-views").innerHTML = tabs.filter(function (tab) { return !tab.saved; }).map(draw).join("") + (saved.length ? '<i class="sep"></i>' + saved.map(draw).join("") : "");
  $("#t-views").querySelectorAll("[data-tab]").forEach(function (button) {
    button.onclick = function () {
      if (button.dataset.tab !== now.key) { closeFilterPopovers(); return pickTab(button.dataset.tab); }
      if (now.saved) viewMenu(button, now.saved);
    };
  });
}
function viewMenu(button, view) {
  const pop = dataPop(button, "view", "");
  if (!pop) return;
  pop.innerHTML = menuItem("rename", ICON.rename, TEXT.rename) + "<hr>" + menuItem("remove", ICON.trash, TEXT.removeView, "danger");
  bindMenu(pop, {
    rename: function () {
      namePop(button, TEXT.viewName, view.name, TEXT.rename, async function (name) {
        const saved = await api(localized("/api/views/" + encodeURIComponent(view.id)), "PUT", Object.assign({}, view, viewParts(view), { name: name, missing_fields: undefined }));
        if (saved.error) return saved.error;
        tableChanged = true;
        await loadViews();
        paintViewTabs();
      });
    },
    remove: function () {
      confirmRemove(view.name, "/api/views/" + encodeURIComponent(view.id) + "/usage", async function () {
        const removed = await api("/api/views/" + encodeURIComponent(view.id), "DELETE", { revision: view.revision });
        await loadViews();
        if (removed.error) return toast(removed.error);
        tableChanged = true;
        delete dataPlace().drafts[view.id];
        pickTab("all");
        toast(say("viewRemoved", { name: view.name }));
      });
    }
  });
}
function paintBar() {
  const view = shownView();
  const tab = dataTab();
  const typing = document.activeElement && document.activeElement.id === "t-search";
  const count = finished(view.filters).items.length;
  const group = dataField(view.group_by[0]);
  const sort = view.sorts[0] && dataField(view.sorts[0].field_id);
  const tool = function (key, icon, text, on, title) { return '<button type="button" class="tool' + (on ? " on" : "") + '" data-tool="' + key + '" data-pop' + (title ? ' title="' + esc(title) + '"' : "") + ">" + icon + "<span>" + esc(text) + "</span></button>"; };
  $("#t-bar").innerHTML = '<span class="label">' + esc(TEXT.organizeData) + '</span>' + tool("filter", ICON.filter, count ? say("filterCount", { n: count }) : TEXT.filterWord, count, count ? describeGroup(finished(view.filters)) : "") +
    tool("group", ICON.group, group ? say("groupedBy", { name: group.name }) : TEXT.groupWord, group) +
    tool("sort", ICON.sort, sort ? say("sortedBy", { name: sort.name }) : TEXT.sort, sort) +
    tool("columns", ICON.columns, TEXT.shownColumns, false) + '<span class="label analysis">' + esc(TEXT.analyzeData) + '</span><div class="grow"></div>' +
    (viewChanged() ? '<button type="button" class="btn" id="t-reset">' + esc(TEXT.resetView) + "</button>" + (tab.saved ? '<button type="button" class="btn plain" id="t-save-as" data-pop>' + esc(TEXT.saveAs) + '</button><button type="button" class="btn plain" id="t-save">' + esc(TEXT.saveView) + "</button>" : '<button type="button" class="btn plain" id="t-save-as" data-pop>' + esc(TEXT.saveAsView) + "</button>") : "") +
    '<input class="text" type="search" id="t-search" placeholder="' + esc(TEXT.searchRows) + '" aria-label="' + esc(TEXT.searchRows) + '" value="' + esc(dataSearch) + '">';
  $("#t-search").oninput = function () { dataSearch = $("#t-search").value; tableOffset = 0; clearTimeout(dataTimer); dataTimer = setTimeout(loadRows, 250); };
  if (typing) { $("#t-search").focus(); $("#t-search").setSelectionRange(dataSearch.length, dataSearch.length); }
  $("#t-bar").querySelectorAll("[data-tool]").forEach(function (button) { button.onclick = function () { openTool(button.dataset.tool); }; });
  if ($("#t-reset")) $("#t-reset").onclick = function () { delete dataPlace().drafts[tab.key]; dataChanged(); };
  if ($("#t-save")) $("#t-save").onclick = function () { saveView(tab.saved); };
  if ($("#t-save-as")) $("#t-save-as").onclick = function () { saveViewAs($("#t-save-as")); };
}

/* ---------- popovers ---------- */

/** Opens a popover under a button, or closes it when that button had it open. */
function dataPop(button, kind, size) {
  const open = document.querySelector(".dpop");
  const same = open && open.dataset.kind === kind;
  closeFilterPopovers();
  if (same) return null;
  const pop = document.createElement("div");
  pop.className = "apop dpop " + size;
  pop.dataset.kind = kind;
  document.body.appendChild(pop);
  // Drawn after this returns, so the place is worked out once its size is known.
  const rect = button.getBoundingClientRect();
  const settle = function () {
    if (!pop.isConnected) return;
    pop.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - pop.offsetWidth - 8)) + "px";
    pop.style.top = Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - pop.offsetHeight - 8)) + "px";
  };
  new ResizeObserver(settle).observe(pop);
  settle();
  return pop;
}
function menuItem(key, icon, text, tone) { return '<button type="button" class="mi ' + (tone || "") + '" data-do="' + esc(key) + '">' + icon + "<span>" + esc(text) + "</span></button>"; }
function bindMenu(pop, actions) {
  pop.querySelectorAll("[data-do]").forEach(function (button) { button.onclick = function () { closeFilterPopovers(); actions[button.dataset.do](); }; });
}
/** Asks for one name. "save" returns what went wrong, if anything. */
function namePop(button, label, value, action, save) {
  const pop = dataPop(button, "name", "wide");
  if (!pop) return;
  pop.innerHTML = '<div class="ptitle">' + esc(label) + '</div><input class="text" maxlength="60" aria-label="' + esc(label) + '" value="' + esc(value) + '"><p class="terror" role="alert"></p><div class="foot"><button class="btn plain" type="button" data-no>' + esc(TEXT.cancel) + '</button><button class="btn primary" type="button" data-yes>' + esc(action) + "</button></div>";
  const input = pop.querySelector("input");
  const go = async function () {
    if (!input.value.trim()) { pop.querySelector(".terror").textContent = TEXT.needsName; input.focus(); return; }
    pop.querySelector("[data-yes]").disabled = true;
    const problem = await save(input.value.trim());
    if (!problem) return pop.remove();
    pop.querySelector("[data-yes]").disabled = false;
    pop.querySelector(".terror").textContent = problem;
  };
  input.onkeydown = function (event) { if (event.key === "Enter" && !event.isComposing) go(); };
  pop.querySelector("[data-no]").onclick = closeFilterPopovers;
  pop.querySelector("[data-yes]").onclick = go;
  input.focus();
  input.select();
}
function openTool(kind) {
  const pop = dataPop($('#t-bar [data-tool="' + kind + '"]'), kind, kind === "filter" || kind === "sort" ? "wide" : "");
  if (!pop) return;
  datasetDetail = DETAILS[openTable];
  if (kind === "filter" && !shownView().filters.items.length) paintFilterPop(pop, true);
  else ({ filter: paintFilterPop, group: paintGroupPop, sort: paintSortPop, columns: paintColumnsPop })[kind](pop);
}
function paintFilterPop(pop, start) {
  const view = shownView();
  viewNodes = [];
  pop.innerHTML = '<div class="ptitle">' + esc(TEXT.filterWord) + "<small>" + esc(TEXT.filterHint) + "</small></div>" + groupHtml(view.filters, 0);
  bindGroup(pop, false, function () { paintFilterPop(pop); dataChanged(); }, dataChanged);
  if (start) pop.querySelector("[data-more]").click();
}
function groupable(field) { return field.groupable && !field.helper && field.role !== "identifier" && (choicesOf(field).length || field.link || field.value_type === "boolean" || field.type === "select"); }
function paintGroupPop(pop) {
  const view = shownView();
  const fields = datasetDetail.fields.filter(groupable);
  const row = function (id, name) { const on = (view.group_by[0] || "") === id; return '<button type="button" class="mi' + (on ? " on" : "") + '" data-by="' + esc(id) + '"><span>' + esc(name) + "</span>" + (on ? ICON.check : "") + "</button>"; };
  pop.innerHTML = '<div class="ptitle">' + esc(TEXT.groupWord) + "</div>" + (fields.length ? row("", TEXT.noGroup) + fields.map(function (field) { return row(field.id, field.name); }).join("") : '<p class="pnote">' + esc(TEXT.nothingToGroup) + "</p>");
  pop.querySelectorAll("[data-by]").forEach(function (button) { button.onclick = function () { closeFilterPopovers(); view.group_by = button.dataset.by ? [button.dataset.by] : []; dataChanged(); }; });
}
function paintSortPop(pop) {
  const view = shownView();
  const sortable = datasetDetail.fields.filter(function (field) { return field.filterable; });
  const again = function () { paintSortPop(pop); dataChanged(); };
  pop.innerHTML = '<div class="ptitle">' + esc(TEXT.sort) + "</div>" + view.sorts.map(function (sort, index) {
    return '<div class="crow" data-order="' + index + '"><select class="select" data-field aria-label="' + esc(TEXT.sort) + '">' + fieldPicks(plainFields(sortable), sort.field_id, null, openTable) + '</select><select class="select narrow" data-dir aria-label="' + esc(TEXT.sort) + '">' + picks([["asc", TEXT.ascending], ["desc", TEXT.descending]], sort.direction) + '</select><button type="button" data-off title="' + esc(TEXT.removeWord) + '">' + ICON.close + "</button></div>";
  }).join("") + (view.sorts.length < 3 - view.group_by.length ? '<button type="button" class="addlink" data-add>＋ ' + esc(TEXT.addSort) + "</button>" : "");
  pop.querySelectorAll("[data-order]").forEach(function (row) {
    const sort = view.sorts[Number(row.dataset.order)];
    row.querySelector("[data-field]").onchange = function (event) {
      if (view.sorts.some(function (other) { return other !== sort && other.field_id === event.target.value; })) return again();
      sort.field_id = event.target.value;
      again();
    };
    row.querySelector("[data-dir]").onchange = function (event) { sort.direction = event.target.value; again(); };
    row.querySelector("[data-off]").onclick = function () { view.sorts.splice(Number(row.dataset.order), 1); again(); };
  });
  if (pop.querySelector("[data-add]")) pop.querySelector("[data-add]").onclick = function () {
    const free = sortable.filter(function (field) { return !field.helper && !view.sorts.some(function (sort) { return sort.field_id === field.id; }); });
    const next = free.filter(function (field) { return field.role === "time"; })[0] || free[0];
    if (!next) return;
    view.sorts.push({ field_id: next.id, direction: next.role === "time" || next.role === "measure" ? "desc" : "asc" });
    again();
  };
}
function paintColumnsPop(pop) {
  const view = shownView();
  const scroll = pop.scrollTop;
  const find = (pop.querySelector("[data-find]") || {}).value || "";
  const open = Boolean((pop.querySelector("details") || {}).open);
  const again = function () { paintColumnsPop(pop); dataChanged(); };
  const row = function (field, index) {
    const on = index >= 0;
    const move = function (step, icon, label) { const to = index + step; return '<button type="button" data-move="' + index + "," + to + '" title="' + esc(label) + '" aria-label="' + esc(label + " " + field.name) + '"' + (to < 0 || to >= view.columns.length ? " disabled" : "") + ">" + icon + "</button>"; };
    return '<div class="vcol" data-name="' + esc(field.name.toLowerCase()) + '"><label><input type="checkbox" data-column="' + esc(field.id) + '"' + (on ? " checked" : "") + (on && view.columns.length === 1 ? " disabled" : "") + '><span title="' + esc(field.name) + '">' + esc(field.name) + "</span></label>" + (on ? move(-1, ICON.up, TEXT.moveUp) + move(1, ICON.down, TEXT.moveDown) : "") + "</div>";
  };
  const hidden = datasetDetail.fields.filter(function (field) { return view.columns.indexOf(field.id) < 0; });
  const inner = function (field) { return field.helper || field.role === "identifier"; };
  const tucked = hidden.filter(inner);
  const special = hidden.filter(function (field) { return !inner(field) && dataSpecialField(field); });
  const ordinary = hidden.filter(function (field) { return !inner(field) && !dataSpecialField(field); });
  pop.innerHTML = '<div class="ptitle">' + esc(TEXT.shownColumns) + "</div>" + (datasetDetail.fields.length > 12 ? '<input class="pfield" type="search" data-find placeholder="' + esc(TEXT.findColumn) + '" aria-label="' + esc(TEXT.findColumn) + '" value="' + esc(find) + '">' : "") +
    view.columns.map(function (id, index) { return row(dataField(id), index); }).join("") + "<hr>" + ordinary.map(function (field) { return row(field, -1); }).join("") +
    (special.length ? "<details" + (open ? " open" : "") + "><summary>更多业务字段（" + special.length + "）</summary>" + special.map(function (field) { return row(field, -1); }).join("") + "</details>" : "") +
    (tucked.length ? "<details" + (open ? " open" : "") + "><summary>" + esc(say("innerColumns", { n: tucked.length })) + "</summary>" + tucked.map(function (field) { return row(field, -1); }).join("") + "</details>" : "") +
    "<hr>" + menuItem("add", ICON.plus, tableOf(openTable).system ? TEXT.addComputed : TEXT.addColumn, "main");
  const filter = function () {
    const text = ((pop.querySelector("[data-find]") || {}).value || "").trim().toLowerCase();
    pop.querySelectorAll("[data-name]").forEach(function (node) { node.hidden = Boolean(text) && node.dataset.name.indexOf(text) < 0; });
    if (text && pop.querySelector("details")) pop.querySelector("details").open = true;
  };
  if (pop.querySelector("[data-find]")) pop.querySelector("[data-find]").oninput = filter;
  if (find) filter();
  pop.querySelectorAll("[data-column]").forEach(function (input) {
    input.onchange = function () {
      if (!input.checked) view.columns = view.columns.filter(function (id) { return id !== input.dataset.column; });
      else if (view.columns.length >= 40) return again();
      else view.columns.push(input.dataset.column);
      again();
    };
  });
  pop.querySelectorAll("[data-move]").forEach(function (button) {
    button.onclick = function () { const at = button.dataset.move.split(",").map(Number); view.columns.splice(at[1], 0, view.columns.splice(at[0], 1)[0]); again(); };
  });
  bindMenu(pop, { add: function () { editField(null); } });
  pop.scrollTop = scroll;
}
function columnMenu(button, field) {
  const pop = dataPop(button, "column:" + field.id, "");
  if (!pop) return;
  button.classList.add("open");
  const view = shownView();
  const own = fieldOf(openTable, field.id);
  const chart = field.groupable && !field.helper && field.role !== "identifier" && field.role !== "measure";
  const free = field.filterable;
  const hide = view.columns.length > 1;
  const remove = canRemoveField(tableOf(openTable), own);
  pop.innerHTML = (chart ? menuItem("chart", ICON.bar, say("chartBy", { name: field.name }), "main") + "<hr>" : field.role === "measure" && field.aggregatable ? menuItem("chart", ICON.bar, say("chartOf", { name: field.name }), "main") + "<hr>" : "") +
    (free ? menuItem("filter", ICON.filter, TEXT.filterThis) : "") + (groupable(field) ? menuItem("group", ICON.group, TEXT.groupThis) : "") +
    (free ? menuItem("asc", ICON.up, TEXT.ascending) + menuItem("desc", ICON.down, TEXT.descending) : "") +
    (own && !own.system ? menuItem("edit", ICON.edit, TEXT.editColumn) : "") + (hide || remove ? "<hr>" : "") +
    (hide ? menuItem("hide", ICON.close, TEXT.hideColumn) : "") + (remove ? menuItem("remove", ICON.trash, TEXT.deleteColumn, "danger") : "");
  const order = function (direction) { return function () { view.sorts = [{ field_id: field.id, direction: direction }]; dataChanged(); }; };
  bindMenu(pop, {
    chart: function () { chartFromData(field.id); },
    filter: function () { view.filters.items.push(startCondition(field)); dataChanged(); openTool("filter"); },
    group: function () { view.group_by = [field.id]; dataChanged(); },
    asc: order("asc"), desc: order("desc"),
    edit: function () { editField(own); },
    hide: function () { view.columns = view.columns.filter(function (id) { return id !== field.id; }); dataChanged(); },
    remove: function () { removeAddedField(own); }
  });
}

/* ---------- saving ---------- */

function storedView(name) {
  const view = viewParts(shownView());
  return Object.assign(view, { dataset_id: openTable, name: name, kind: "table", filters: finished(view.filters) });
}
function saveViewAs(button) {
  const key = dataTab().key;
  namePop(button, TEXT.viewName, "", TEXT.saveView, async function (name) {
    const saved = await api(localized("/api/views"), "POST", storedView(name));
    if (saved.error) return saved.error;
    await viewWasSaved(key, saved);
  });
}
async function viewWasSaved(key, saved) {
  tableChanged = true;
  delete dataPlace().drafts[key];
  dataPlace().tab = saved.id;
  await loadViews();
  paintData();
  toast(say("viewSaved", { name: saved.name }));
}
async function saveView(view) {
  const body = Object.assign(storedView(view.name), { revision: view.revision }, view.time_field && dataField(view.time_field) ? { time_field: view.time_field } : {}, view.page_size ? { page_size: view.page_size } : {});
  const saved = await api(localized("/api/views/" + encodeURIComponent(view.id)), "PUT", body);
  if (saved.code === "revision_conflict") return viewConflict(view, saved.current);
  if (saved.error) return toast(saved.error);
  await viewWasSaved(view.id, saved);
}
/** Someone saved this view in another window. Both versions stay until the reader chooses. */
function viewConflict(mine, theirs) {
  const box = document.createElement("div");
  box.className = "task";
  box.innerHTML = '<div role="dialog" aria-modal="true"><h2>' + esc(TEXT.conflictTitle) + "</h2><p>" + esc(say("conflict", { name: theirs.name })) + '</p><footer><button class="btn plain" type="button" data-theirs>' + esc(TEXT.useTheirs) + '</button><button class="btn primary" type="button" data-mine>' + esc(TEXT.useMine) + "</button></footer></div>";
  document.body.appendChild(box);
  box.querySelector("[data-theirs]").onclick = async function () { box.remove(); delete dataPlace().drafts[mine.id]; await loadViews(); paintData(); loadRows(); };
  box.querySelector("[data-mine]").onclick = function () { box.remove(); saveView(Object.assign({}, mine, { name: theirs.name, revision: theirs.revision })); };
  box.querySelector("[data-mine]").focus();
}

/* ---------- rows ---------- */

/** Times read as "today 09:30". The full time is in the tooltip. */
function friendlyTime(text) {
  const found = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}:\d{2}))?/.exec(text || "");
  if (!found) return text;
  const day = new Date(Number(found[1]), Number(found[2]) - 1, Number(found[3]));
  const today = new Date();
  const away = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()) - day) / 86400000);
  const name = away === 0 ? TEXT.today : away === 1 ? TEXT.yesterday : day.toLocaleDateString(locale, day.getFullYear() === today.getFullYear() ? { month: "short", day: "numeric" } : { year: "numeric", month: "short", day: "numeric" });
  return name + (found[4] ? " " + found[4] : "");
}
/** What a cell says, by the type of its field. */
function cellHtml(field, cell) {
  if (!cell) return '<span class="soft">—</span>';
  if (cell.error) return esc(TEXT.cannotCompute);
  if (field.value_type === "boolean") return cell.text === "是" ? ICON.check.replace("<svg", '<svg class="yes" role="img" aria-label="' + esc(TEXT.yes) + '"') : '<span class="soft">' + esc(TEXT.no) + "</span>";
  if (cell.unnamed) return '<span class="soft">' + esc(cellText(field, cell)) + "</span>";
  if (field.type === "select") {
    const option = choicesOf(field).filter(function (item) { return item.value === cell.value; })[0];
    return '<span class="badge ' + ((option && option.tone) || "") + '">' + (option && option.tone ? "<i></i>" : "") + esc(cell.text) + "</span>";
  }
  return esc(field.value_type === "datetime" ? friendlyTime(cell.text) : cellText(field, cell));
}
function cellTip(field, cell) { return cell ? cell.error || (cell.number != null ? cellText(field, cell) : cell.text) : ""; }
function cellTd(field, cell, first) {
  const tone = (first ? "name " : "") + (field.value_type === "number" ? "numeric " : "") + (field.type === "formula" ? "computed " : "") + (cell && cell.error ? "bad" : "");
  const inner = cellHtml(field, cell);
  return '<td class="' + tone + '" data-computed="' + esc(field.id) + '" title="' + esc(cellTip(field, cell)) + '">' + (first ? '<button type="button" data-open>' + inner + "</button>" : inner) + "</td>";
}
function rowsRequest(view, limit, offset, columns) {
  const group = view.group_by[0];
  const sorts = (group ? [view.sorts.filter(function (sort) { return sort.field_id === group; })[0] || { field_id: group, direction: "asc" }] : []).concat(view.sorts.filter(function (sort) { return sort.field_id !== group; }));
  // Inside a group the newest stay on top, as they are without groups.
  if (sorts.length === 1 && group && datasetDetail.time_field && datasetDetail.time_field !== group) sorts.push({ field_id: datasetDetail.time_field, direction: "desc" });
  // The group is read along, because its heads are drawn from the rows even when its column is hidden.
  const shown = columns || (group && view.columns.indexOf(group) < 0 ? view.columns.slice(0, 39).concat(group) : view.columns);
  return { dataset_id: openTable, view: { name: "-", columns: shown, filters: finished(view.filters), sorts: sorts.slice(0, 3) }, dimensions: [], limit: limit, offset: offset, search: dataSearch, timezone: localZone, locale: locale };
}
async function loadRows() {
  clearTimeout(dataTimer);
  const id = openTable;
  const ticket = (tableTicket += 1);
  const view = shownView();
  const group = dataField(view.group_by[0]);
  $("#t-grid").classList.add("busy");
  const [result, counts] = await Promise.all([
    api("/api/query", "POST", rowsRequest(view, DATA_PAGE, tableOffset)),
    group ? api("/api/query", "POST", Object.assign(rowsRequest(view, 500, 0), { measures: ["count"], dimensions: [group.id] })) : {}
  ]);
  if (ticket !== tableTicket || openTable !== id || !inData()) return;
  $("#t-grid").classList.remove("busy");
  if (result.error) { $("#t-grid").innerHTML = '<div class="vempty"><p>' + esc(result.error) + "</p></div>"; $("#t-page").innerHTML = ""; return; }
  const last = Math.max(0, Math.ceil(result.total / DATA_PAGE) - 1) * DATA_PAGE;
  if (tableOffset > last) { tableOffset = last; return loadRows(); }
  dataRows = result.rows;
  const listed = DATASETS.filter(function (item) { return item.id === id; })[0];
  if (listed && !dataSearch.trim() && !finished(view.filters).items.length && listed.records !== result.total) { listed.records = result.total; paintNav(); }
  const totals = {};
  (counts.rows || []).forEach(function (row) { totals[row[group.id]] = row.count; totals["text:" + (row._labels || {})[group.id]] = row.count; });
  paintRows(result, view, group, totals);
}
function paintRows(result, view, group, totals) {
  const table = tableOf(openTable);
  const fields = view.columns.map(dataField).filter(Boolean);
  const width = fields.length + (table.system ? 0 : 1);
  const sort = view.sorts[0];
  const head = fields.map(function (field) {
    const on = sort && sort.field_id === field.id;
    return '<th class="' + (field.value_type === "number" ? "numeric " : "") + (on ? "sorted" : "") + '"' + (on ? ' aria-sort="' + (sort.direction === "asc" ? "ascending" : "descending") + '"' : "") + '><button type="button" data-pop data-field="' + esc(field.id) + '">' + esc(field.name) + (on && sort.direction === "asc" ? ICON.up : ICON.down) + "</button></th>";
  }).join("");
  let before = null;
  const rows = result.rows.map(function (row, index) {
    const cell = group ? row[group.id] : null;
    const key = group ? (cell ? String(cell.value != null ? cell.value : cell.text) : "") : null;
    const count = !group ? null : cell ? totals[key] != null ? totals[key] : totals["text:" + cell.text] : totals["(空)"];
    const opened = group && key !== before ? '<tr class="ghead"><td colspan="' + width + '"><span>' + (cell ? cellHtml(group, cell) : esc(TEXT.blankGroup)) + (count == null ? "" : "<small>" + count.toLocaleString(locale) + "</small>") + "</span></td></tr>" : "";
    before = key;
    return opened + "<tr " + (table.system ? 'data-at="' + index + '"' : 'data-row="' + esc(row._key) + '"') + ">" + fields.map(function (field, at) {
      const own = fieldOf(table.id, field.id);
      return table.system || own.type === "lookup" || own.type === "formula" ? cellTd(field, row[field.id], at === 0 && table.system) : editCell(own, row[field.id]);
    }).join("") + (table.system ? "" : '<td class="del"><button type="button" data-more="' + index + '" title="' + esc(TEXT.openRow) + '" aria-label="' + esc(TEXT.openRow) + '">' + ICON.info + '</button><button type="button" data-remove title="' + esc(TEXT.removeRow) + '" aria-label="' + esc(TEXT.removeRow) + '">' + ICON.trash + "</button></td>") + "</tr>";
  }).join("");
  const more = table.system ? "" : '<tr><td class="addrow" colspan="' + width + '"><button type="button" id="t-add-row">＋ ' + esc(TEXT.addRow) + "</button></td></tr>";
  const grid = $("#t-grid");
  const kept = [grid.scrollLeft, tableOffset === Number(grid.dataset.offset) ? grid.scrollTop : 0];
  grid.dataset.offset = tableOffset;
  if (!result.total && table.system) grid.innerHTML = '<div class="vempty"><h4>' + esc(TEXT.emptyRecords) + "</h4>" + (result.empty && result.empty.code !== "filtered" ? "<p>" + esc(emptyText(result.empty)) + "</p>" : "") + (viewChanged() || dataSearch ? '<button class="btn plain" type="button" id="t-clear">' + esc(TEXT.clearView) + "</button>" : "") + "</div>";
  else grid.innerHTML = "<table><thead><tr>" + head + (table.system ? "" : "<th></th>") + "</tr></thead><tbody>" + rows + more + "</tbody></table>";
  [grid.scrollLeft, grid.scrollTop] = kept;
  if ($("#t-clear")) $("#t-clear").onclick = function () { dataSearch = ""; delete dataPlace().drafts[dataTab().key]; dataChanged(); };
  const late = result.freshness && result.freshness.state === "delayed";
  $("#t-page").innerHTML = "<span>" + esc(say("recordCount", { n: result.total.toLocaleString(locale) })) + '</span><span class="' + (late ? "late" : "") + '">' + esc(freshText(result.freshness)) + '</span><div class="grow"></div>' + (result.total > DATA_PAGE
    ? "<span>" + (tableOffset / DATA_PAGE + 1) + " / " + Math.ceil(result.total / DATA_PAGE) + '</span><button type="button" data-turn="-1"' + (tableOffset ? "" : " disabled") + ">" + esc(TEXT.prevPage) + '</button><button type="button" data-turn="1"' + (tableOffset + DATA_PAGE < result.total ? "" : " disabled") + ">" + esc(TEXT.nextPage) + "</button>" : "");
  $("#t-page").querySelectorAll("[data-turn]").forEach(function (button) { button.onclick = function () { tableOffset += Number(button.dataset.turn) * DATA_PAGE; loadRows(); }; });
  grid.querySelectorAll("th [data-field]").forEach(function (button) { button.onclick = function () { columnMenu(button, dataField(button.dataset.field)); }; });
  grid.querySelectorAll("tr[data-at]").forEach(function (row) { row.onclick = function () { openRow(Number(row.dataset.at)); }; });
  if (!table.system) bindRows(table, result.total);
}
/** Everything known about one record. Blank fields are only counted, so what is there can be read. */
async function openRow(index) {
  const row = dataRows[index];
  const id = openTable;
  const view = shownView();
  const plain = datasetDetail.fields.filter(function (field) { return !field.helper; });
  const known = plain.filter(function (field) { return field.role === "identifier"; });
  const fields = plain.filter(function (field) { return field.role !== "identifier"; }).concat(known);
  const parts = [];
  for (let at = 0; at < fields.length; at += 40) parts.push(fields.slice(at, at + 40).map(function (field) { return field.id; }));
  $("#sheet-title").textContent = row._record.label || TEXT.detail;
  $("#sheet-body").innerHTML = blank(TEXT.loading);
  openPanel("#sheet");
  // Found by its number when it has one, else by its place. A search looks at the columns on screen, so its places mean nothing for other columns.
  const read = function (columns) {
    const request = rowsRequest(view, 1, known.length ? 0 : tableOffset + index, columns);
    if (known.length) { request.view.filters = { logic: "and", items: [{ field_id: known[0].id, operator: "equals", value: row._key }] }; request.search = ""; }
    return api("/api/query", "POST", request);
  };
  const found = {};
  if (dataSearch.trim() && !known.length) Object.assign(found, row);
  else for (const result of await Promise.all(parts.map(read))) {
    if (result.error || !result.rows.length || result.rows[0]._key !== row._key) { Object.assign(found, row); break; }
    Object.assign(found, result.rows[0]);
  }
  if (openTable !== id || !$("#sheet").classList.contains("on")) return;
  const filled = fields.filter(function (field) { return found[field.id]; });
  const blankCount = fields.filter(function (field) { return field.id in found && !found[field.id]; }).length;
  $("#sheet-body").innerHTML = '<dl class="facts1">' + filled.map(function (field) { return "<dt>" + esc(field.name) + '</dt><dd title="' + esc(cellTip(field, found[field.id])) + '">' + cellHtml(field, found[field.id]) + "</dd>"; }).join("") + "</dl>" +
    (blankCount ? '<p class="caption">' + esc(say("blankFields", { n: blankCount })) + "</p>" : "") +
    (row._record.target && window.regenic ? '<button type="button" class="btn plain" id="sheet-open" style="width:auto;margin-top:14px">' + esc(TEXT.openInRegenic) + "</button>" : "");
  if ($("#sheet-open")) $("#sheet-open").onclick = function () { window.regenic.openRecord({ target: row._record.target, record_id: row._record.record_id }); };
}

/* ---------- rows people type in ---------- */

function bindRows(table, total) {
  const base = "/api/tables/" + table.id + "/rows";
  const grid = $("#t-grid");
  $("#t-add-row").onclick = async function () {
    const made = await api(base, "POST", { cells: {} });
    if (made.error) return toast(made.error);
    tableChanged = true;
    tableOffset = Math.floor(total / DATA_PAGE) * DATA_PAGE;
    await loadRows();
    const line = grid.querySelector('[data-row="' + made.id + '"]');
    if (!line) return toast(TEXT.rowHidden);
    const first = line.querySelector("[data-cell]");
    if (first) first.focus();
  };
  grid.querySelectorAll("tr[data-row]").forEach(function (line) {
    const save = async function (field, value) {
      const cells = {};
      cells[field.id] = value;
      const saved = await api(base + "/" + line.dataset.row, "PUT", { cells: cells });
      if (saved.error) { toast(saved.error); return false; }
      tableChanged = true;
      recompute(table);
      return true;
    };
    line.querySelector("[data-more]").onclick = function (event) { openRow(Number(event.currentTarget.dataset.more)); };
    line.querySelector("[data-remove]").onclick = async function () {
      const removed = await api(base + "/" + line.dataset.row, "DELETE", {});
      if (removed.error) return toast(removed.error);
      tableChanged = true;
      await loadRows();
      toastUndo(TEXT.rowRemoved, removed.undo);
    };
    line.querySelectorAll("[data-cell]").forEach(function (input) {
      const field = fieldOf(table.id, input.dataset.cell);
      if (field.type === "link") {
        input.onclick = function (event) {
          event.stopPropagation();
          openLinkPicker(input, field, async function (option) {
            if (await save(field, option ? option.id : null)) {
              input.innerHTML = option ? esc(option.text) : '<span class="soft">' + esc(TEXT.leaveEmpty) + "</span>";
              input.title = option ? option.text : "";
            }
          });
        };
        return;
      }
      input.onchange = async function () {
        if (field.type === "checkbox") return save(field, input.checked);
        const text = input.value.trim();
        const wrong = field.type === "number" && text !== "" && !isFinite(Number(text));
        input.classList.toggle("wrong", wrong);
        if (wrong) return toast(say("needsNumber", { name: field.name }));
        save(field, text === "" ? null : field.type === "number" ? Number(text) : text);
      };
      input.onkeydown = function (event) { if (event.key === "Enter") input.blur(); };
    });
  });
}
/** Refreshes computed cells in place, so typing in the next cell is not interrupted. */
async function recompute(table) {
  const fields = shownView().columns.map(dataField).filter(function (field) { return field && field.type === "formula"; });
  if (!fields.length) return;
  const ticket = tableTicket;
  const result = await api("/api/query", "POST", rowsRequest(shownView(), DATA_PAGE, tableOffset));
  if (ticket !== tableTicket || result.error) return;
  result.rows.forEach(function (row) {
    const line = $("#t-grid").querySelector('[data-row="' + row._key + '"]');
    if (!line) return;
    fields.forEach(function (field) {
      const old = line.querySelector('[data-computed="' + field.id + '"]');
      if (old) old.outerHTML = cellTd(field, row[field.id], false);
    });
  });
}

/* ---------- from data to a chart ---------- */

/** Starts a chart from what is on screen, by one column when it was asked for there. */
function chartFromData(id) {
  const tab = dataTab();
  const view = shownView();
  const spec = startSpec(openTable);
  const field = id ? dataField(id) : dataField(view.group_by[0]);
  if (field && field.role === "measure") spec.metrics = [{ field_id: field.id, rollup: "SUM" }];
  else if (field) Object.assign(spec, { by: [{ field_id: field.id }], type: "bar" });
  let note = "";
  if (tab.saved && !viewChanged()) spec.view_id = tab.saved.id;
  else {
    const found = chartFilters(finished(view.filters));
    if (found.problem) {
      toast(TEXT.saveBeforeChart);
      return saveViewAs($("#t-save-as") || $("#t-chart"));
    }
    spec.filters = found.filters;
    if (found.time_field) {
      if (found.time_field !== datasetDetail.time_field) spec.time_field = found.time_field;
      note = TEXT.timeFollowsBoard;
    }
  }
  settleSpec(spec);
  if (chartOf(spec).problem) return toast(chartOf(spec).problem);
  openDrawer(null, chartOf(spec).component);
  if (note) toast(note);
}
/** The conditions a chart can keep. Relative days turn into the time the dashboard filters by. */
function chartFilters(filters) {
  const out = { logic: filters.logic, items: [] };
  let time = "";
  let problem = false;
  const alone = filters.items.length === 1;
  filters.items.forEach(function (item) {
    if (item.items) problem = true;
    else if (item.value && item.value.relative) {
      if (time || (filters.logic === "or" && !alone)) problem = true;
      time = item.field_id;
    } else if (item.operator === "in") {
      if (item.value.length > 1 && filters.logic !== "or" && !alone) { problem = true; return; }
      if (item.value.length > 1) out.logic = "or";
      item.value.forEach(function (value) { out.items.push({ field_id: item.field_id, operator: "equals", value: value }); });
    } else if (item.operator === "between") {
      if (filters.logic === "or" && !alone) { problem = true; return; }
      out.logic = "and";
      out.items.push({ field_id: item.field_id, operator: "gte", value: item.value[0] }, { field_id: item.field_id, operator: "lte", value: item.value[1] });
    } else out.items.push(item);
  });
  return problem || out.items.length > 10 ? { problem: true } : { filters: out, time_field: time };
}
`;
