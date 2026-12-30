/**
 * The tables screen and the "data table" half of the component drawer. `page.mjs` places these strings inside the page.
 * They are raw strings: write patterns and line breaks as in plain JavaScript, and avoid backticks.
 */
export const tablesCss = String.raw`
  .tables { position: fixed; inset: 0; z-index: 10; display: flex; background: var(--bg); visibility: hidden; opacity: 0; transition: opacity .15s, visibility 0s .15s; }
  .tables.on { visibility: visible; opacity: 1; transition: opacity .15s; }
  .tnav { flex: none; width: 208px; display: flex; flex-direction: column; border-right: 1px solid var(--line); background: var(--card); overflow: auto; padding: 16px 10px; }
  .tnav h2 { margin: 0 8px 14px; font-size: 15px; font-weight: 600; }
  .tnav .cap { display: flex; align-items: center; margin: 10px 8px 4px; color: var(--muted); font-size: 12px; font-weight: 600; }
  .tnav .cap span { flex: 1; }
  .tnav .cap button { width: 22px; height: 22px; display: grid; place-items: center; border-radius: 6px; color: var(--ink-2); }
  .tnav .cap button:hover { background: var(--hover); }
  .tnav .cap svg { width: 14px; height: 14px; }
  .tnav .item { display: block; width: 100%; padding: 7px 8px; border-radius: 7px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tnav .item:hover { background: var(--hover); }
  .tnav .item.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
  .tnav .none { margin: 0 8px; color: var(--muted); font-size: 12px; }
  .tmain { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 16px 22px; }
  .thead1 { display: flex; align-items: center; gap: 8px; min-height: 30px; }
  .thead1 h3 { margin: 0; font-size: 15px; font-weight: 600; }
  .thead1 .text { width: 220px; }
  .tnote { margin: 6px 0 0; color: var(--muted); font-size: 12px; line-height: 1.6; }
  .tgrid { flex: 1; min-height: 0; margin-top: 12px; overflow: auto; border: 1px solid var(--line); border-radius: 10px; background: var(--card); }
  .tgrid table { border-collapse: separate; border-spacing: 0; min-width: 100%; }
  .tgrid th, .tgrid td { height: 36px; padding: 0 10px; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line); text-align: left; white-space: nowrap; max-width: 260px; overflow: hidden; text-overflow: ellipsis; font-weight: 400; }
  .tgrid th { position: sticky; top: 0; z-index: 1; background: var(--card); color: var(--ink-2); font-size: 12px; font-weight: 500; }
  .tgrid th button { display: inline-flex; align-items: center; gap: 6px; height: 100%; color: inherit; }
  .tgrid th button:hover { color: var(--accent); }
  .tgrid .glyph { display: inline-grid; place-items: center; min-width: 16px; color: var(--muted); font-size: 11px; font-style: normal; }
  .tgrid .own { color: var(--accent); }
  .tgrid td.numeric { text-align: right; font-variant-numeric: tabular-nums; }
  .tgrid td.computed { background: var(--bg); color: var(--ink-2); }
  .tgrid td.bad { color: var(--bad); }
  .tgrid td.edit { padding: 0; min-width: 130px; }
  .tgrid td.edit > input:not([type=checkbox]), .tgrid td.edit > select, .tgrid td.edit > button { display: block; width: 100%; height: 35px; padding: 0 10px; border: 0; background: transparent; }
  .tgrid td.edit > input:focus, .tgrid td.edit > select:focus { outline: 2px solid var(--accent); outline-offset: -2px; }
  .tgrid td.edit > input.wrong { outline: 2px solid var(--bad); outline-offset: -2px; }
  .tgrid td.edit > input[type=checkbox] { margin: 0 10px; width: 15px; height: 15px; accent-color: var(--accent); }
  .tgrid td.edit > button { overflow: hidden; text-overflow: ellipsis; }
  .tgrid td.edit > button:hover { background: var(--hover); }
  .tgrid td.edit .soft { color: var(--muted); }
  .tgrid td.del { width: 36px; padding: 0 6px; }
  .tgrid td.del button { width: 24px; height: 24px; display: grid; place-items: center; border-radius: 6px; color: var(--muted); }
  .tgrid td.del button:hover { background: var(--hover); color: var(--bad); }
  .tgrid td.del svg { width: 14px; height: 14px; }
  .tgrid .addrow { padding: 0; }
  .tgrid .addrow button { width: 100%; height: 36px; padding: 0 12px; color: var(--muted); }
  .tgrid .addrow button:hover { background: var(--hover); color: var(--ink); }
  .tpage { display: flex; align-items: center; gap: 8px; padding-top: 10px; color: var(--muted); font-size: 12px; }
  .tpage button { height: 26px; padding: 0 10px; border: 1px solid var(--line-2); border-radius: 7px; background: var(--card); color: var(--ink-2); }
  .tpage button:disabled { opacity: .4; cursor: default; }
  .tfield { flex: none; width: 380px; display: flex; flex-direction: column; border-left: 1px solid var(--line); background: var(--raise); }
  .area { width: 100%; min-height: 96px; padding: 8px 10px; border: 1px solid var(--line-2); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; line-height: 1.6; resize: vertical; }
  .area.code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; min-height: 120px; }
  .crow { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; }
  .crow .select, .crow .text { flex: 1; min-width: 0; padding: 0 6px; }
  .crow .narrow { flex: 0 0 104px; text-overflow: ellipsis; }
  .crow > button { flex: none; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 6px; color: var(--muted); }
  .crow > button:hover { background: var(--hover); color: var(--bad); }
  .crow > button svg { width: 13px; height: 13px; }
  .cbox { padding: 10px 10px 2px; margin-bottom: 8px; border: 1px solid var(--line); border-radius: 9px; }
  .addlink { color: var(--accent); font-size: 12px; }
  .chips { display: flex; flex-wrap: wrap; gap: 5px; max-height: 118px; overflow: auto; margin-top: 8px; }
  .chips button { padding: 2px 8px; border: 1px solid var(--line-2); border-radius: 6px; color: var(--ink-2); font-size: 12px; }
  .chips button:hover { border-color: var(--accent); color: var(--accent); }
  .tsample { border: 1px solid var(--line); border-radius: 9px; overflow: hidden; font-size: 12px; }
  .tsample div { display: flex; gap: 10px; padding: 7px 10px; border-bottom: 1px solid var(--line); }
  .tsample div:last-child { border-bottom: 0; }
  .tsample span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
  .tsample b { max-width: 60%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; font-variant-numeric: tabular-nums; }
  .tsample .bad, .terror { color: var(--bad); }
  .terror { font-size: 12px; line-height: 1.6; }
  .task { position: fixed; inset: 0; z-index: 12; display: grid; place-items: center; background: var(--scrim); }
  .task > div { width: 420px; max-width: calc(100vw - 40px); padding: 20px 22px 16px; border-radius: 12px; background: var(--raise); box-shadow: var(--shadow-lg); }
  .task h2 { margin: 0 0 8px; font-size: 15px; font-weight: 600; }
  .task p { margin: 0 0 8px; color: var(--ink-2); line-height: 1.6; }
  .task ul { max-height: 220px; margin: 0 0 8px; padding-left: 18px; overflow: auto; line-height: 1.8; }
  .task footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
  .btn.remove { background: var(--bad); color: #fff; }
  .tpop { position: fixed; z-index: 11; width: 280px; }
`;

export const tablesHtml = String.raw`
<div class="tables" id="tables">
  <nav class="tnav" id="t-nav"></nav>
  <section class="tmain">
    <div class="thead1" id="t-head"></div>
    <p class="tnote" id="t-note" hidden></p>
    <div class="tgrid" id="t-grid"></div>
    <div class="tpage" id="t-page"></div>
  </section>
  <aside class="tfield" id="t-field" hidden></aside>
</div>
`;

export const tablesScript = String.raw`
const FIELD_KINDS = { text: ["文本", "A"], number: ["数字", "#"], select: ["单选", "◉"], date: ["日期", "日"], datetime: ["时间", "时"], checkbox: ["复选框", "☑"], link: ["关联", "↗"], lookup: ["查找引用", "⌕"], formula: ["公式", "ƒ"], id: ["编号", "№"] };
const FORMAT_NAMES = [["", "默认"], ["digital", "千分位 1,234"], ["digital_without_separator", "整数或小数 1234"], ["percentage_rounded", "百分比 12%"], ["cyn_rounded", "人民币 ¥"], ["dollar_rounded", "美元 $"]];
const AGGREGATE_NAMES = [["sum", "求和"], ["average", "平均值"], ["max", "最大值"], ["min", "最小值"], ["counta", "计数"], ["unique_counta", "去重计数"], ["raw_value", "原样列出"], ["unique", "去重列出"], ["latest", "最新一条"]];
const LOOKUP_NAMES = [["==", "等于"], ["!=", "不等于"], [">", "大于"], [">=", "大于等于"], ["<", "小于"], ["<=", "小于等于"], ["empty", "为空"], ["non_empty", "不为空"]];
const FILTER_NAMES = [["is", "等于"], ["isNot", "不等于"], ["contains", "包含"], ["doesNotContain", "不包含"], ["isGreater", "大于"], ["isGreaterEqual", "大于等于"], ["isLess", "小于"], ["isLessEqual", "小于等于"], ["isEmpty", "为空"], ["isNotEmpty", "不为空"]];
const ROLLUP_NAMES = [["SUM", "求和"], ["AVERAGE", "平均值"], ["MAX", "最大值"], ["MIN", "最小值"], ["MEDIAN", "中位数"], ["P90", "P90"]];
const TABLE_PAGE = 50;
let TABLES = [];
let FUNCTIONS = [];
/** Last names of deleted tables and fields, by "table" and "table/field". */
let REMOVED = {};
/** Names and number formats of the columns now on screen, by series key. */
const COLUMNS = {};
/** What each group is called, by component id. Keys can be record ids. */
const GROUPS = {};
let openTable = "";
let tableOffset = 0;
let tableTicket = 0;
let tableChanged = false;
let fieldDraft = null;
let fieldTimer = null;
let fieldPreview = 0;

function tableOf(id) { return TABLES.filter(function (table) { return table.id === id; })[0]; }
function fieldOf(tableId, id) { return ((tableOf(tableId) || {}).fields || []).filter(function (field) { return field.id === id; })[0]; }
function isNumeric(field) { return field.type !== "id" && (field.result === "number" || field.result === "any"); }
function isDated(field) { return Boolean(field) && field.result === "datetime"; }
function zoned(path) { return path + (path.indexOf("?") < 0 ? "?" : "&") + "timezone=" + encodeURIComponent(localZone); }
function picks(pairs, value) {
  return pairs.map(function (pair) { return '<option value="' + esc(pair[0]) + '"' + (pair[0] === value ? " selected" : "") + ">" + esc(pair[1]) + "</option>"; }).join("");
}
function fieldPicks(fields, value, empty, tableId) {
  const known = !value || fields.some(function (field) { return field.id === value; });
  const plain = fields.filter(function (field) { return !field.helper; });
  const groups = [["自己添加的", plain.filter(function (field) { return !field.system; })], ["来自 Regenic", plain.filter(function (field) { return field.system; })], ["中间字段", fields.filter(function (field) { return field.helper; })]]
    .filter(function (group) { return group[1].length; });
  const options = function (list) { return picks(list.map(function (field) { return [field.id, field.name]; }), value); };
  return (empty == null ? "" : '<option value="">' + esc(empty) + "</option>") + (known ? "" : '<option value="' + esc(value) + '" selected>' + esc(lostName(tableId + "/" + value, "字段")) + "</option>") +
    (groups.length < 2 ? options(fields) : groups.map(function (group) { return '<optgroup label="' + group[0] + '">' + options(group[1]) + "</optgroup>"; }).join(""));
}
/** Helpers only feed other fields, so they come last wherever fields are offered. */
function inOrder(fields) {
  return fields.filter(function (field) { return !field.helper; }).concat(fields.filter(function (field) { return field.helper; }));
}
function lostName(key, kind) { return REMOVED[key] ? REMOVED[key] + "（已删除）" : kind + "已不存在"; }
function tablePicks(value) {
  const group = function (label, system) {
    const list = TABLES.filter(function (table) { return table.system === system; });
    return list.length ? '<optgroup label="' + label + '">' + picks(list.map(function (table) { return [table.id, tableLabel(table)]; }), value) + "</optgroup>" : "";
  };
  return (value && !tableOf(value) ? '<option value="' + esc(value) + '" selected>' + esc(lostName(value, "数据集")) + "</option>" : "") + group(TEXT.ownDatasets, false) + group(TEXT.systemDatasets, true);
}
function formatNumber(value, format) {
  const kind = (format || {}).formatter || "digital";
  const fixed = (format || {}).precision;
  if (kind === "cyn_rounded" || kind === "dollar_rounded") {
    const sign = kind === "dollar_rounded" ? "$" : "¥";
    const digits = fixed == null ? 2 : fixed;
    const least = Math.pow(10, -digits);
    if (value > 0 && value < least) return "<" + sign + least.toFixed(digits);
    return (value < 0 ? "-" : "") + sign + Math.abs(value).toLocaleString("zh-CN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  const scaled = kind === "percentage_rounded" ? value * 100 : value;
  // A small number such as a unit price keeps the digits that make it different from zero.
  const small = kind !== "percentage_rounded" && scaled && Math.abs(scaled) < 1;
  const options = fixed == null ? small ? { maximumSignificantDigits: 4 } : { maximumFractionDigits: kind === "percentage_rounded" ? 1 : 2 } : { minimumFractionDigits: fixed, maximumFractionDigits: fixed };
  options.useGrouping = kind !== "digital_without_separator";
  return Number(scaled).toLocaleString("zh-CN", options) + (kind === "percentage_rounded" ? "%" : "");
}
async function loadTables() {
  const [result] = await Promise.all([api(zoned("/api/tables")), loadDatasets()]);
  if (!result.tables) return result.error || "";
  TABLES = result.tables;
  FUNCTIONS = result.functions || [];
  REMOVED = result.removed || {};
  return "";
}

/* ---------- the tables screen ---------- */

async function openTables(id) {
  closeFilterPopovers();
  const [problem] = await Promise.all([loadTables(), loadViews()]);
  if (problem) return toast(problem);
  tableChanged = false;
  tableTab = "data";
  $("#tables").classList.add("on");
  showTable(tableOf(id) ? id : (TABLES.filter(function (table) { return !table.system; })[0] || TABLES[0]).id);
}
async function closeTables() {
  closeFilterPopovers();
  $("#tables").classList.remove("on");
  viewDraft = null;
  fieldDraft = null;
  $("#t-field").hidden = true;
  if (!tableChanged) return;
  sources = await loadNames();
  if ($("#drawer").classList.contains("on")) paintDrawer();
  if (current) query();
}
function showTable(id) {
  openTable = id;
  tableOffset = 0;
  fieldDraft = null;
  $("#t-field").hidden = true;
  viewDraft = null;
  $("#t-grid").innerHTML = "";
  paintTables();
  loadTab();
}
/** After a change: read the definitions again, then draw. */
async function refreshTables() {
  tableChanged = true;
  await loadTables();
  if (!tableOf(openTable)) return showTable(TABLES[0].id);
  paintTables();
  await loadTab();
}
/** Deleting leaves whatever used it in place, so say first what will stop working. With "change", the same for a new type. */
async function confirmRemove(name, path, act, change) {
  const used = await api(path.charAt(0) === "/" ? path : "/api/tables/" + path);
  if (used.error) return toast(used.error);
  const list = (used.fields || []).concat(used.views || [], used.components || []);
  if (change && !list.length) return act();
  const box = document.createElement("div");
  box.className = "task";
  box.innerHTML = '<div role="dialog" aria-modal="true"><h2>' + (change ? "修改" : "删除") + "「" + esc(name) + "」？</h2>" +
    (list.length ? "<p>" + (change ? "下面这些用到了它，改完后结果可能变化或算不出来：" : "下面这些用到了它。它们会保留，但会显示算不出来，重新选择后恢复：") + "</p><ul>" + list.map(function (item) { return "<li>" + esc(item) + "</li>"; }).join("") + "</ul>" : "<p>没有其他字段、视图或组件用到它。</p>") +
    '<footer><button class="btn plain" type="button" data-no>取消</button><button class="btn ' + (change ? "primary" : "remove") + '" type="button" data-yes>' + (change ? "修改" : "删除") + '</button></footer></div>';
  document.body.appendChild(box);
  const close = function () { box.remove(); };
  box.onclick = function (event) { if (event.target === box) close(); };
  box.querySelector("[data-no]").onclick = close;
  box.querySelector("[data-yes]").onclick = function () { close(); act(); };
  box.querySelector("[data-no]").focus();
}
/** Boards already open here hold their own copy of the filters. Without this, their next save would bring the old option name back. */
function renameOptions(renamed) {
  if (!renamed) return;
  boards.concat(current || [], draftComponent ? { components: [draftComponent] } : []).forEach(function (board) {
    (board.components || []).forEach(function (component) {
      ((component.filter || {}).conditions || []).forEach(function (condition) {
        if (renamed.fields.indexOf(component.table + "/" + condition.field_id) >= 0 && Object.hasOwn(renamed.names, condition.value)) condition.value = renamed.names[condition.value];
      });
    });
  });
}
/** Tells what was done and offers to take it back. */
function toastUndo(text, token) {
  toast(text, "撤销", async function () {
    const undone = await api("/api/tables/undo", "POST", { token: token });
    if (undone.error) return toast(undone.error);
    renameOptions(undone.renamed);
    fieldDraft = null;
    $("#t-field").hidden = true;
    refreshTables();
  });
}
function paintTables() {
  const items = function (system) {
    return TABLES.filter(function (table) { return table.system === system; }).map(function (table) {
      return '<button type="button" class="item' + (table.id === openTable ? " on" : "") + '" data-table="' + esc(table.id) + '" title="' + esc(tableLabel(table)) + '"' + (table.id === openTable ? ' aria-current="page"' : "") + '><span>' + esc(tableLabel(table)) + "</span><small>" + esc(countText(table.id)) + "</small></button>";
    }).join("");
  };
  $("#t-nav").innerHTML = "<h2>" + TEXT.datasets + "</h2>" +
    '<div class="cap"><span>' + TEXT.ownDatasets + '</span><button type="button" id="t-new" title="' + TEXT.newDataset + '">' + ICON.plus + "</button></div>" + (items(false) || '<p class="none">' + TEXT.newDatasetHint + "</p>") +
    '<div class="cap"><span>' + TEXT.systemDatasets + "</span></div>" + items(true);
  $("#t-nav").querySelectorAll("[data-table]").forEach(function (button) { button.onclick = function () { leaveView(function () { showTable(button.dataset.table); }); }; });
  $("#t-new").onclick = async function () {
    const taken = TABLES.map(function (table) { return table.name; });
    let name = "新数据集";
    for (let index = 2; taken.indexOf(name) >= 0; index += 1) name = "新数据集 " + index;
    const made = await api("/api/tables", "POST", { name: name });
    if (made.error) return toast(made.error);
    openTable = made.id;
    tableTab = "data";
    tableOffset = 0;
    fieldDraft = null;
    $("#t-field").hidden = true;
    await refreshTables();
    $("#t-name").focus();
    $("#t-name").select();
  };
  const table = tableOf(openTable);
  $("#t-head").innerHTML = (table.system ? "<h3>" + esc(tableLabel(table)) + "</h3>" : '<input class="text" id="t-name" maxlength="60" title="表名" value="' + esc(table.name) + '">') +
    tabsHtml() + '<div class="grow"></div>' +
    (table.system ? "" : '<button class="btn danger" id="t-remove" type="button">' + TEXT.removeDataset + "</button>") +
    '<button class="btn plain" id="t-add-field" type="button"' + (tableTab === "views" ? " hidden" : "") + ">" + ICON.plus + "<span>" + TEXT.addField + "</span></button>" +
    '<button class="btn plain" id="t-add-view" type="button"' + (tableTab === "views" ? "" : " hidden") + ">" + ICON.plus + "<span>" + TEXT.newView + "</span></button>" +
    '<button class="btn primary" id="t-done" type="button">' + TEXT.doneAction + "</button>";
  paintDatasetNote();
  bindTabs();
  $("#t-done").onclick = function () { leaveView(closeTables); };
  $("#t-add-field").onclick = function () { editField(null); };
  if (table.system) return;
  $("#t-name").onchange = async function () {
    const saved = await api("/api/tables/" + table.id, "PUT", { name: $("#t-name").value });
    if (saved.error) { toast(saved.error); $("#t-name").value = table.name; return; }
    refreshTables();
  };
  $("#t-remove").onclick = function () {
    confirmRemove(table.name, table.id + "/usage", async function () {
      const removed = await api("/api/tables/" + table.id, "DELETE", {});
      if (removed.error) return toast(removed.error);
      await refreshTables();
      toastUndo("已删除「" + table.name + "」", removed.undo);
    });
  };
}

function cellText(field, cell) {
  if (!cell) return "";
  if (cell.error) return "算不出";
  return cell.number == null ? cell.text : formatNumber(cell.number, field.format);
}
function readCell(field, cell) {
  const alone = "computed" + (field.result === "number" ? " numeric" : "") + (cell && cell.error ? " bad" : "");
  const shown = cellText(field, cell);
  return '<td class="' + alone + '" data-computed="' + esc(field.id) + '" title="' + esc(cell && cell.error ? cell.error : shown) + '">' + esc(shown) + "</td>";
}
function editCell(field, cell) {
  const attribute = ' data-cell="' + esc(field.id) + '"';
  const stored = cell ? (cell.number != null ? cell.number : cell.value != null ? cell.value : "") : "";
  if (field.type === "checkbox") return '<td class="edit"><input type="checkbox"' + attribute + (stored === true ? " checked" : "") + "></td>";
  if (field.type === "select") {
    return '<td class="edit"><select' + attribute + '><option value=""></option>' + picks(optionPairs(field), stored) + "</select></td>";
  }
  if (field.type === "link") return '<td class="edit"><button type="button"' + attribute + ' title="' + esc(cell ? cell.text : "") + '">' + (cell ? esc(cell.text) : '<span class="soft">留空</span>') + "</button></td>";
  const kind = field.type === "date" ? ' type="date"' : field.type === "number" ? ' type="text" inputmode="decimal"' : ' type="text"';
  return '<td class="edit"><input' + kind + attribute + ' autocomplete="off" value="' + esc(stored) + '"></td>';
}
async function loadRows() {
  const table = tableOf(openTable);
  const ticket = (tableTicket += 1);
  const limit = table.system ? TABLE_PAGE : 100;
  const result = await api(zoned("/api/tables/" + table.id + "/rows?offset=" + tableOffset + "&limit=" + limit));
  if (ticket !== tableTicket) return;
  if (result.error) { $("#t-grid").innerHTML = blank(result.error); return; }
  const last = Math.max(0, Math.ceil(result.total / limit) - 1) * limit;
  if (tableOffset > last) { tableOffset = last; return loadRows(); }
  const head = table.fields.map(function (field) {
    const kind = FIELD_KINDS[field.type] || ["", ""];
    const inner = '<i class="glyph' + (field.system ? "" : " own") + '">' + kind[1] + "</i>" + esc(field.name);
    return '<th title="' + esc(kind[0]) + '">' + (field.system ? inner : '<button type="button" data-field="' + esc(field.id) + '" title="修改字段">' + inner + "</button>") + "</th>";
  }).join("");
  const rows = result.rows.map(function (row) {
    return '<tr data-row="' + esc(row.id) + '">' + table.fields.map(function (field) {
      const computed = table.system || field.type === "lookup" || field.type === "formula";
      return computed ? readCell(field, row.cells[field.id]) : editCell(field, row.cells[field.id]);
    }).join("") + (table.system ? "" : '<td class="del"><button type="button" data-remove title="删除这一行">' + ICON.trash + "</button></td>") + "</tr>";
  }).join("");
  const more = table.system ? "" : '<tr><td class="addrow" colspan="' + (table.fields.length + 1) + '"><button type="button" id="t-add-row">＋ 添加一行</button></td></tr>';
  const kept = $("#t-grid").scrollLeft;
  $("#t-grid").innerHTML = "<table><thead><tr>" + head + (table.system ? "" : "<th></th>") + "</tr></thead><tbody>" + rows + more + "</tbody></table>";
  $("#t-grid").scrollLeft = kept;
  $("#t-page").innerHTML = "<span>共 " + result.total.toLocaleString(typeof locale === "string" ? locale : "zh-CN") + " 行</span>" + (result.total > limit
    ? '<div class="grow"></div><span>' + (tableOffset / limit + 1) + " / " + Math.ceil(result.total / limit) + '</span><button type="button" data-turn="-1"' + (tableOffset ? "" : " disabled") + '>上一页</button><button type="button" data-turn="1"' + (tableOffset + limit < result.total ? "" : " disabled") + ">下一页</button>"
    : "");
  $("#t-page").querySelectorAll("[data-turn]").forEach(function (button) {
    button.onclick = function () { tableOffset += Number(button.dataset.turn) * limit; loadRows(); };
  });
  $("#t-grid").querySelectorAll("[data-field]").forEach(function (button) { button.onclick = function () { editField(fieldOf(table.id, button.dataset.field)); }; });
  if (!table.system) bindCells(table, limit);
}
function bindCells(table, limit) {
  const base = "/api/tables/" + table.id + "/rows";
  $("#t-add-row").onclick = async function () {
    const made = await api(base, "POST", { cells: {} });
    if (made.error) return toast(made.error);
    tableChanged = true;
    tableOffset = Math.floor(Number($("#t-page span").textContent.replace(/\D/g, "")) / limit) * limit;
    await loadRows();
    const first = $("#t-grid").querySelector('[data-row="' + made.id + '"] [data-cell]');
    if (first) first.focus();
  };
  $("#t-grid").querySelectorAll("tr[data-row]").forEach(function (line) {
    const save = async function (field, value) {
      const cells = {};
      cells[field.id] = value;
      const saved = await api(base + "/" + line.dataset.row, "PUT", { cells: cells });
      if (saved.error) { toast(saved.error); return false; }
      tableChanged = true;
      recompute(table, limit);
      return true;
    };
    line.querySelector("[data-remove]").onclick = async function () {
      const removed = await api(base + "/" + line.dataset.row, "DELETE", {});
      if (removed.error) return toast(removed.error);
      tableChanged = true;
      await loadRows();
      toastUndo("已删除这一行", removed.undo);
    };
    line.querySelectorAll("[data-cell]").forEach(function (input) {
      const field = fieldOf(table.id, input.dataset.cell);
      if (field.type === "link") {
        input.onclick = function (event) {
          event.stopPropagation();
          openLinkPicker(input, field, async function (option) {
            if (await save(field, option ? option.id : null)) {
              input.innerHTML = option ? esc(option.text) : '<span class="soft">留空</span>';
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
        if (wrong) return toast("「" + field.name + "」要填数字");
        save(field, text === "" ? null : field.type === "number" ? Number(text) : text);
      };
      input.onkeydown = function (event) { if (event.key === "Enter") input.blur(); };
    });
  });
}
/** Refreshes computed cells in place, so typing in the next cell is not interrupted. */
async function recompute(table, limit) {
  const fields = table.fields.filter(function (field) { return field.type === "lookup" || field.type === "formula"; });
  if (!fields.length) return;
  const ticket = tableTicket;
  const result = await api(zoned("/api/tables/" + table.id + "/rows?offset=" + tableOffset + "&limit=" + limit));
  if (ticket !== tableTicket || result.error) return;
  result.rows.forEach(function (row) {
    const line = $("#t-grid").querySelector('[data-row="' + row.id + '"]');
    if (!line) return;
    fields.forEach(function (field) {
      const old = line.querySelector('[data-computed="' + field.id + '"]');
      if (old) old.outerHTML = readCell(field, row.cells[field.id]);
    });
  });
}
function openLinkPicker(button, field, choose) {
  closeFilterPopovers();
  const pop = document.createElement("div");
  pop.className = "apop tpop";
  pop.innerHTML = '<div class="pbody"><input class="pfield" type="search" placeholder="查找"><div class="opts"></div></div>';
  document.body.appendChild(pop);
  const rect = button.getBoundingClientRect();
  pop.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 288)) + "px";
  pop.style.top = Math.min(rect.bottom + 4, window.innerHeight - 330) + "px";
  const finder = pop.querySelector("input");
  let timer = null;
  let ticket = 0;
  const load = async function () {
    const mine = (ticket += 1);
    const result = await api("/api/tables/" + field.link_table + "/options?search=" + encodeURIComponent(finder.value));
    if (mine !== ticket || !pop.isConnected) return;
    const options = result.options || [];
    pop.querySelector(".opts").innerHTML = '<button type="button" class="opt gopt" data-at="-1"><span class="soft">留空</span></button>' + options.map(function (option, index) {
      return '<button type="button" class="opt gopt" style="width:100%" data-at="' + index + '" title="' + esc(option.text) + '"><span>' + esc(option.text) + "</span></button>";
    }).join("") + (options.length ? "" : '<span class="empty">没有找到</span>');
    pop.querySelectorAll("[data-at]").forEach(function (row) {
      row.onclick = function () { closeFilterPopovers(); choose(options[Number(row.dataset.at)] || null); };
    });
  };
  finder.oninput = function () { clearTimeout(timer); timer = setTimeout(load, 250); };
  finder.focus();
  load();
}

/* ---------- the field editor ---------- */

function editField(field) {
  const table = tableOf(openTable);
  fieldDraft = field ? JSON.parse(JSON.stringify(field)) : { name: "", type: table.system ? "lookup" : "text" };
  if (!field && fieldDraft.type === "lookup") startLookup();
  $("#t-field").hidden = false;
  paintField();
  if (!field) $("#tf-name").focus();
}
function startLookup() {
  const other = TABLES.filter(function (table) { return table.id !== openTable && !table.system; })[0] || TABLES.filter(function (table) { return table.id !== openTable; })[0];
  chooseSource(other.id);
}
/** Picks the condition that joins the two tables, so most lookups need no setup. */
function chooseSource(id) {
  const from = tableOf(id);
  const here = tableOf(openTable);
  fieldDraft.from = id;
  delete fieldDraft.follow_board;
  fieldDraft.conjunction = "and";
  let pair = null;
  const pointsTo = function (field, tableId) { return (field.type === "link" || field.type === "id") && field.link_table === tableId; };
  here.fields.forEach(function (mine) {
    from.fields.forEach(function (theirs) {
      if (pair || (mine.type === "id" && theirs.type === "id")) return;
      if (mine.link_table && pointsTo(theirs, mine.link_table) && pointsTo(mine, theirs.link_table)) pair = [theirs, mine];
    });
  });
  if (!pair) {
    const link = here.fields.filter(function (field) { return field.type === "link" && field.link_table === id; })[0];
    if (link) pair = [from.fields[0], link];
  }
  fieldDraft.where = [{ field_id: (pair ? pair[0] : from.fields[0]).id, operator: "==", value: { type: "field_ref", field_id: pair ? pair[1].id : "" } }];
  const used = pair ? pair[0].id : "";
  const best = from.fields.filter(function (field) { return field.id !== used && !field.helper && field.result === "number"; })[0] || from.fields.filter(function (field) { return field.id !== used; })[0] || from.fields[0];
  chooseSelect(best.id);
}
function chooseSelect(id) {
  const field = fieldOf(fieldDraft.from, id);
  fieldDraft.select = id;
  fieldDraft.aggregate = field && field.result === "number" ? "sum" : "raw_value";
}
function formatRow(format, prefix) {
  const kind = (format || {}).formatter || "";
  const digits = (format || {}).precision;
  return '<div class="crow"><select class="select" id="' + prefix + '-format">' + picks(FORMAT_NAMES, kind) + "</select>" +
    (kind ? '<select class="select narrow" id="' + prefix + '-digits" title="小数位">' + picks([["", "小数自动"]].concat([0, 1, 2, 3, 4, 6].map(function (count) { return [String(count), count + " 位小数"]; })), digits == null ? "" : String(digits)) + "</select>" : "") + "</div>";
}
function bindFormat(prefix, read, write) {
  const kind = $("#" + prefix + "-format");
  const digits = $("#" + prefix + "-digits");
  if (!kind) return;
  const change = function () {
    if (!kind.value) return write(null);
    const next = { formatter: kind.value };
    if (digits && digits.value !== "" && (read() || {}).formatter) next.precision = Number(digits.value);
    write(next);
  };
  kind.onchange = change;
  if (digits) digits.onchange = change;
}
/** The value side of a condition, shaped by the field it is compared with. */
function optionPairs(field) {
  return (field.options || []).map(function (option) { return [option, (field.labels && field.labels[option]) || option]; });
}
function valueInput(field, value, name) {
  const attribute = ' data-' + name + ' title="要比较的值"';
  if (field && field.result === "checkbox") return '<select class="select"' + attribute + ">" + picks([["", "请选择"], ["true", "是"], ["false", "否"]], value == null ? "" : String(value)) + "</select>";
  if (field && field.options && field.options.length) return '<select class="select"' + attribute + ">" + picks([["", "请选择"]].concat(optionPairs(field)), value == null ? "" : value) + "</select>";
  return '<input class="text"' + attribute + (isDated(field) ? ' type="date"' : ' type="text"') + ' placeholder="填写" value="' + esc(value == null ? "" : value) + '">';
}
function readValue(field, text) {
  if (field && field.result === "checkbox") return text === "" ? "" : text === "true";
  if (field && field.result === "number" && text.trim() !== "" && isFinite(Number(text))) return Number(text);
  return text.trim();
}

function paintField() {
  const table = tableOf(openTable);
  const draft = fieldDraft;
  const saved = Boolean(draft.id);
  const computed = draft.type === "lookup" || draft.type === "formula";
  const primary = saved && table.fields[0].id === draft.id;
  const plain = ["text", "number", "select", "date", "checkbox", "link"];
  const kinds = table.system ? ["lookup", "formula"] : primary ? plain : plain.concat("lookup", "formula");
  const changed = saved && !table.system && retyped(fieldOf(table.id, draft.id), draft);
  const section = function (label, body, hint) { return '<div class="section"><div class="label">' + label + (hint ? '<span class="hint">' + hint + "</span>" : "") + "</div>" + body + "</div>"; };
  let html = section("字段名", '<input class="text" id="tf-name" maxlength="60" value="' + esc(draft.name) + '">') +
    section("类型", '<select class="select" id="tf-type">' + picks(kinds.map(function (kind) { return [kind, FIELD_KINDS[kind][0]]; }), draft.type) + "</select>" + (changed ? '<p class="tnote">' + (computed ? "这一列会改为自动计算，手填的内容会清空。" : "能转换的内容会保留，转换不了的会清空。") + "保存后可以撤销。</p>" : ""));
  if (draft.type === "select") html += section("选项", '<textarea class="area" id="tf-options">' + esc((draft.options || []).join("\n")) + "</textarea>", changed ? "一行一个，留空就用现有内容" : saved ? "一行一个，直接改字就是改名" : "一行一个");
  if (draft.type === "link") {
    html += section("关联到", '<select class="select" id="tf-link"><option value="">请选择</option>' + tablePicks(draft.link_table || "") + "</select>");
  }
  if (draft.type === "lookup") html += lookupHtml(table, draft, section);
  if (draft.type === "formula") {
    const inserts = inOrder(table.fields.filter(function (field) { return field.id !== draft.id; }));
    html += section("公式", '<textarea class="area code" id="tf-formula" spellcheck="false" placeholder="[字段A] * [字段B]">' + esc(draft.expression || "") + "</textarea>" +
      '<div class="chips">' + inserts.map(function (field) { return '<button type="button" data-insert="[' + esc(field.name) + ']">' + esc(field.name) + "</button>"; }).join("") + "</div>", "点下面的字段插入") +
      section("函数", '<div class="chips">' + FUNCTIONS.map(function (item) { return '<button type="button" data-insert="' + esc(item.name) + '(" title="' + esc(item.usage + "　" + item.note) + '">' + esc(item.name) + "</button>"; }).join("") + "</div>", "悬停看用法");
  }
  if (draft.type === "number" || computed) html += section("数字格式", formatRow(draft.format, "tf"));
  if (!primary) html += '<div class="section"><label class="toggle"><input type="checkbox" id="tf-helper"' + (draft.helper ? " checked" : "") + '>中间字段</label><p class="tnote">只给其他字段用，例如单价。勾选后，在选字段的地方排到最后。</p></div>';
  if (computed) html += section("结果预览", '<div id="tf-preview"></div>');
  $("#t-field").innerHTML = '<div class="panel-head"><h2>' + (saved ? "修改字段" : "添加字段") + '</h2><button class="close" id="tf-close" type="button" title="关闭">' + ICON.close + "</button></div>" +
    '<div class="panel-body">' + html + (primary ? '<p class="tnote">第一个字段用来识别每一行，不能单独删除。可以改名，或删除整张表。</p>' : "") + '<p class="terror" id="tf-error"></p></div>' +
    '<div class="panel-foot">' + (saved && !primary ? '<button class="btn danger" id="tf-remove" type="button">删除字段</button>' : "") +
    '<div class="grow"></div><button class="btn primary" id="tf-save" type="button">保存</button></div>';
  bindField(table, draft);
  if (computed) scheduleFieldPreview();
}
/** A new type or another linked table means the cells have to be converted. */
function retyped(before, after) { return before.type !== after.type || (after.type === "link" && before.link_table !== after.link_table); }
function lookupHtml(table, draft, section) {
  const from = tableOf(draft.from) || { fields: [] };
  const conditions = draft.where.map(function (condition, index) {
    const bare = condition.operator === "empty" || condition.operator === "non_empty";
    const value = condition.value || { type: "field_ref", field_id: "" };
    const theirs = fieldOf(draft.from, condition.field_id);
    const right = bare ? "" : '<div class="crow"><select class="select narrow" data-side>' + picks([["field_ref", "本表字段"], ["constant", "固定值"]], value.type) + "</select>" +
      (value.type === "field_ref" ? '<select class="select" data-ref>' + fieldPicks(table.fields.filter(function (field) { return field.id !== draft.id; }), value.field_id, "请选择", table.id) + "</select>" : valueInput(theirs, value.value, "constant")) + "</div>";
    return '<div class="cbox" data-condition="' + index + '"><div class="crow"><select class="select" data-left>' + fieldPicks(from.fields, condition.field_id, null, draft.from) + '</select><select class="select narrow" data-operator>' + picks(LOOKUP_NAMES, condition.operator) + "</select>" +
      (draft.where.length > 1 ? '<button type="button" data-drop title="移除">' + ICON.close + "</button>" : "") + "</div>" + right + "</div>";
  }).join("");
  return section("从哪张表查找", '<select class="select" id="tf-from">' + tablePicks(draft.from) + "</select>") +
    section("条件", (draft.where.length > 1 ? '<div class="crow"><select class="select" id="tf-conjunction">' + picks([["and", "所有条件都满足"], ["or", "满足任意一个"]], draft.conjunction || "and") + "</select></div>" : "") + conditions +
      '<button type="button" class="addlink" id="tf-more">＋ 添加条件</button>', "左边是「" + esc(from.name || "") + "」的字段") +
    section("取哪个字段", '<select class="select" id="tf-select">' + fieldPicks(from.fields, draft.select, null, draft.from) + "</select>") +
    section("怎么汇总", '<select class="select" id="tf-aggregate">' + picks(AGGREGATE_NAMES, draft.aggregate) + "</select>" +
      (draft.aggregate === "latest" ? '<div style="margin-top:8px"><select class="select" id="tf-order">' + fieldPicks(from.fields, draft.order_by, "按哪个字段取最新", draft.from) + "</select></div>" : "")) +
    (from.time || (from.scope || []).length ? section("算哪些记录", '<select class="select" id="tf-follow">' + picks([["", "全部记录"], ["board", "只算仪表盘筛选范围内的记录"]], draft.follow_board ? "board" : "") + "</select>" +
      (draft.follow_board ? '<p class="tnote">在仪表盘上跟着日期、渠道和链路筛选变化。数据集和下面的预览里没有筛选，按全部记录算。</p>' : "")) : "");
}
function bindField(table, draft) {
  const again = function () { paintField(); };
  const on = function (selector, handler) { const node = $(selector); if (node) node.onchange = function () { handler(node.value); }; };
  $("#tf-close").onclick = function () { fieldDraft = null; $("#t-field").hidden = true; };
  $("#tf-name").oninput = function () { draft.name = $("#tf-name").value; };
  on("#tf-type", function (value) {
    draft.type = value;
    if (value === "lookup" && !draft.from) startLookup();
    again();
  });
  on("#tf-link", function (value) { draft.link_table = value; if (!draft.name.trim() && value) { draft.name = tableOf(value).name; } again(); });
  if ($("#tf-helper")) $("#tf-helper").onchange = function () { if ($("#tf-helper").checked) draft.helper = true; else delete draft.helper; };
  if ($("#tf-options")) $("#tf-options").oninput = function () { draft.options = $("#tf-options").value.split("\n"); };
  on("#tf-from", function (value) { chooseSource(value); again(); });
  on("#tf-select", function (value) { chooseSelect(value); again(); });
  on("#tf-aggregate", function (value) { draft.aggregate = value; if (value !== "latest") delete draft.order_by; again(); });
  on("#tf-order", function (value) { draft.order_by = value; scheduleFieldPreview(); });
  on("#tf-follow", function (value) { if (value) draft.follow_board = true; else delete draft.follow_board; again(); });
  on("#tf-conjunction", function (value) { draft.conjunction = value; scheduleFieldPreview(); });
  if ($("#tf-more")) $("#tf-more").onclick = function () {
    draft.where.push({ field_id: tableOf(draft.from).fields[0].id, operator: "==", value: { type: "constant", value: "" } });
    again();
  };
  $("#t-field").querySelectorAll("[data-condition]").forEach(function (box) {
    const condition = draft.where[Number(box.dataset.condition)];
    const part = function (name, handler) { const node = box.querySelector("[data-" + name + "]"); if (node) node.onchange = function () { handler(node.value); }; };
    part("left", function (value) { condition.field_id = value; if (condition.value && condition.value.type === "constant") condition.value.value = ""; again(); });
    part("operator", function (value) {
      condition.operator = value;
      if (value === "empty" || value === "non_empty") delete condition.value;
      else if (!condition.value) condition.value = { type: "field_ref", field_id: "" };
      again();
    });
    part("side", function (value) { condition.value = value === "constant" ? { type: "constant", value: "" } : { type: "field_ref", field_id: "" }; again(); });
    part("ref", function (value) { condition.value.field_id = value; scheduleFieldPreview(); });
    part("constant", function (value) { condition.value.value = readValue(fieldOf(draft.from, condition.field_id), value); scheduleFieldPreview(); });
    const drop = box.querySelector("[data-drop]");
    if (drop) drop.onclick = function () { draft.where.splice(Number(box.dataset.condition), 1); again(); };
  });
  const area = $("#tf-formula");
  if (area) {
    area.oninput = function () { draft.expression = area.value; scheduleFieldPreview(); };
    $("#t-field").querySelectorAll("[data-insert]").forEach(function (chip) {
      chip.onmousedown = function (event) { event.preventDefault(); };
      chip.onclick = function () {
        const text = chip.dataset.insert;
        area.setRangeText(text, area.selectionStart, area.selectionEnd, "end");
        area.focus();
        draft.expression = area.value;
        scheduleFieldPreview();
      };
    });
  }
  bindFormat("tf", function () { return draft.format; }, function (format) { if (format) draft.format = format; else delete draft.format; again(); });
  if ($("#tf-remove")) $("#tf-remove").onclick = function () {
    const name = fieldOf(table.id, draft.id).name;
    confirmRemove(name, table.id + "/usage/" + encodeURIComponent(draft.id), async function () {
      const removed = await api("/api/tables/" + table.id + "/fields/" + encodeURIComponent(draft.id), "DELETE", {});
      if (removed.error) { toast(removed.error); return; }
      fieldDraft = null;
      $("#t-field").hidden = true;
      await refreshTables();
      toastUndo("已删除「" + name + "」", removed.undo);
    });
  };
  const save = async function () {
    const saved = await api(zoned("/api/tables/" + table.id + "/fields" + (draft.id ? "/" + encodeURIComponent(draft.id) : "")), draft.id ? "PUT" : "POST", draft);
    if (saved.error) { $("#tf-error").textContent = saved.error; return; }
    renameOptions(saved.renamed);
    fieldDraft = null;
    $("#t-field").hidden = true;
    await refreshTables();
    const head = $("#t-grid").querySelector('[data-field="' + saved.id + '"]');
    if (head) head.scrollIntoView({ block: "nearest", inline: "nearest" });
    const check = saved.check ? "。" + saved.check.join("、") + "的公式里还写着旧选项名，请手动修改" : "";
    if (saved.undo) toastUndo((saved.lost ? "已修改，" + saved.lost + " 格内容对不上，已清空" : "已修改「" + draft.name.trim() + "」") + check, saved.undo);
    else if (check) toast("已修改「" + draft.name.trim() + "」" + check);
  };
  $("#tf-save").onclick = function () {
    const before = draft.id && fieldOf(table.id, draft.id);
    if (!before || table.system || !retyped(before, draft)) return save();
    confirmRemove(before.name, table.id + "/usage/" + encodeURIComponent(draft.id), save, true);
  };
}
function scheduleFieldPreview() {
  $("#tf-error").textContent = "";
  clearTimeout(fieldTimer);
  fieldTimer = setTimeout(async function () {
    const draft = fieldDraft;
    const box = $("#tf-preview");
    if (!draft || !box) return;
    if (draft.type === "formula" && !(draft.expression || "").trim()) { box.innerHTML = '<p class="terror" style="color:var(--muted)">写好公式后，这里显示前几行的结果。</p>'; return; }
    const ticket = (fieldPreview += 1);
    const result = await api(zoned("/api/tables/" + openTable + "/preview"), "POST", draft);
    if (ticket !== fieldPreview || !box.isConnected) return;
    if (result.error) { box.innerHTML = '<p class="terror">' + esc(result.error) + "</p>"; return; }
    const samples = result.samples || [];
    box.innerHTML = samples.length ? '<div class="tsample">' + samples.map(function (sample) {
      const failed = sample.cell && sample.cell.error;
      const text = failed ? sample.cell.error : cellText(draft, sample.cell);
      return '<div><span title="' + esc(sample.label) + '">' + esc(sample.label || "（未命名）") + '</span><b class="' + (failed ? "bad" : "") + '" title="' + esc(text) + '">' + esc(text || "空") + "</b></div>";
    }).join("") + "</div>" : '<p class="terror" style="color:var(--muted)">这张表还没有数据。</p>';
  }, 350);
}

/* ---------- components that read a table ---------- */

function groupPicks(table) { return table.fields.filter(function (field) { return field.type !== "id"; }); }
function timeOf(component) {
  if (component.time_field != null) return component.time_field;
  const view = viewOf(component.view_id);
  // A list on a view shows everything in it unless the view names a time.
  return (view && (view.time_field || (component.presentation === "list" ? "" : null))) ?? ((tableOf(component.table) || {}).time || "");
}
function autoTitle(component) {
  if (!component.table) return labelOf(component.measure);
  const table = tableOf(component.table) || { name: "数据集" };
  const names = component.count_all ? [table.name + "数"] : (component.series || []).map(function (item) { return (fieldOf(component.table, item.field_id) || { name: "字段" }).name; });
  const groups = (component.group_by || []).map(function (group) { return (fieldOf(component.table, group.field_id) || { name: "字段" }).name; });
  return (groups.length ? "按" + groups.join("、") + " · " : "") + names.join(" · ");
}
/** Gives a table component the shape the chart functions draw. A card on the board also remembers how its columns and groups are named, for its details; the preview in the drawer draws another page and must not. */
function chartView(component, data, remember) {
  if (!component.table || component.presentation === "list") return component;
  (data.columns || []).forEach(function (column) { COLUMNS[column.key] = column; });
  if (remember) {
    const names = (GROUPS[component.id] = {});
    (data.buckets || data.rows || ((data.series || [])[0] || {}).points || []).forEach(function (group) { names[group.key] = group.label; });
  }
  const keys = (data.columns || []).map(function (column) { return column.key; });
  return Object.assign({}, component, { measure: component.id + ":0", measures: component.presentation === "table" ? keys.slice(1) : [], group_label: data.group_label, stacked: data.stacked === true });
}
/** A condition without a value yet does not filter. One of them would otherwise refuse the whole board. */
function dropUnfinished(component) {
  if (!component.table || !component.filter) return;
  component.filter.conditions = (component.filter.conditions || []).filter(function (condition) {
    return condition.operator === "isEmpty" || condition.operator === "isNotEmpty" || (condition.value != null && condition.value !== "");
  });
  if (!component.filter.conditions.length) delete component.filter;
}
function sanitizeTable(component) {
  ["dataset", "measure", "measures", "split", "grain", "list_records", "sort", "sort_dir", "source", "columns", "base_columns", "base_columns_rev", "page_size", "in_range", "unreplied_only", "item_statuses", "run_statuses", "attribute_filters", "column_widths", "frozen_columns", "frozen_columns_rev", "table_fields", "other_attrs", "_model"].forEach(function (key) { delete component[key]; });
  const type = component.presentation;
  const table = tableOf(component.table);
  if (!table) return;
  const limit = type === "number" || type === "pie" ? 1 : type === "table" ? 8 : 4;
  if (component.count_all) delete component.series;
  else {
    component.series = (component.series || []).slice(0, limit);
    if (type === "pie") component.series.forEach(function (item) { item.rollup = "SUM"; });
    if (!component.series.length) { delete component.series; component.count_all = true; }
  }
  if (type === "number") delete component.group_by;
  else {
    const groups = (component.group_by || []).slice(0, type === "pie" ? 1 : 2);
    if (!groups.length) {
      const dated = fieldOf(table.id, timeOf(component));
      const plain = groupPicks(table).filter(function (field) { return field.result === "text"; })[0] || table.fields[0];
      groups.push({ field_id: ((type === "bar" || type === "line") && dated ? dated : plain).id });
    }
    if (groups.length === 2 && groups[0].field_id === groups[1].field_id) groups.pop();
    if (type !== "table" && groups.length === 2 && (component.series || []).length > 1) component.series = component.series.slice(0, 1);
    groups.forEach(function (group) {
      if (!isDated(fieldOf(table.id, group.field_id))) delete group.grain;
      else if (!group.grain) group.grain = "day";
    });
    component.group_by = groups;
  }
  if (component.filter && !(component.filter.conditions || []).length) delete component.filter;
}
function pickTable(component, id) {
  Object.keys(component).forEach(function (key) { if (["id", "title", "presentation"].indexOf(key) < 0) delete component[key]; });
  component.table = id;
  component.count_all = true;
}
function operatorsFor(field) {
  const kind = field ? field.result : "any";
  const wanted = kind === "checkbox" ? ["is"] : kind === "number" || kind === "datetime" ? ["is", "isNot", "isGreater", "isGreaterEqual", "isLess", "isLessEqual", "isEmpty", "isNotEmpty"]
    : kind === "text" ? ["is", "isNot", "contains", "doesNotContain", "isEmpty", "isNotEmpty"] : FILTER_NAMES.map(function (pair) { return pair[0]; });
  return FILTER_NAMES.filter(function (pair) { return wanted.indexOf(pair[0]) >= 0; });
}
const SORT_NAMES = [["", "默认排序"], ["value/desc", "数值从高到低"], ["value/asc", "数值从低到高"], ["group/asc", "名称从前到后"], ["group/desc", "名称从后到前"]];

function conditionSection(component, table, section) {
  const filter = component.filter || { conditions: [] };
  return section("筛选", (filter.conditions.length > 1 ? '<div class="crow"><select class="select" id="dt-conjunction">' + picks([["and", "所有条件都满足"], ["or", "满足任意一个"]], filter.conjunction || "and") + "</select></div>" : "") +
    filter.conditions.map(function (condition, index) {
      const field = fieldOf(table.id, condition.field_id);
      const bare = condition.operator === "isEmpty" || condition.operator === "isNotEmpty";
      return '<div class="cbox" data-filter="' + index + '"><div class="crow"><select class="select" data-field>' + fieldPicks(table.fields, condition.field_id, null, table.id) + '</select><select class="select narrow" data-operator>' + picks(operatorsFor(field), condition.operator) + '</select><button type="button" data-drop title="移除">' + ICON.close + "</button></div>" +
        (bare ? "" : '<div class="crow">' + valueInput(field, condition.value, "value") + "</div>") + "</div>";
    }).join("") + '<button type="button" class="addlink" id="dt-filter">＋ 添加条件</button>');
}
function timeSection(component, times, section) {
  return section("仪表盘的时间范围", '<select class="select" id="dt-time">' + picks([["", "不按时间筛选"]].concat(times.map(function (field) { return [field.id, "按「" + field.name + "」筛选"]; })), timeOf(component)) + "</select>");
}
function bindConditions(component, table, change) {
  const box = $("#f-table");
  if ($("#dt-conjunction")) $("#dt-conjunction").onchange = function () { component.filter.conjunction = $("#dt-conjunction").value; change(); };
  box.querySelectorAll("[data-filter]").forEach(function (node) {
    const part = function (name, handler) { const input = node.querySelector("[data-" + name + "]"); if (input) input[input.tagName === "BUTTON" ? "onclick" : "onchange"] = function () { handler(input.value); change(); }; };
    const at = Number(node.dataset.filter);
    const condition = component.filter.conditions[at];
    part("field", function (value) {
      condition.field_id = value;
      condition.operator = operatorsFor(fieldOf(table.id, value))[0][0];
      delete condition.value;
    });
    part("operator", function (value) { condition.operator = value; if (value === "isEmpty" || value === "isNotEmpty") delete condition.value; });
    part("value", function (value) { condition.value = readValue(fieldOf(table.id, condition.field_id), value); });
    part("drop", function () { component.filter.conditions.splice(at, 1); });
  });
  $("#dt-filter").onclick = function () {
    const field = groupPicks(table)[0];
    if (!component.filter) component.filter = { conjunction: "and", conditions: [] };
    component.filter.conditions.push({ field_id: field.id, operator: operatorsFor(field)[0][0] });
    change();
  };
}

function paintTableDrawer() {
  const component = draftComponent;
  const type = component.presentation;
  const table = tableOf(component.table);
  const box = $("#f-table");
  const section = function (label, body, hint) { return '<div class="section"><div class="label">' + label + (hint ? '<span class="hint">' + hint + "</span>" : "") + "</div>" + body + "</div>"; };
  let html = section(TEXT.dataset, '<select class="select" id="dt-table">' + tablePicks(component.table) + '</select><button class="text-link" id="dt-open" type="button">' + TEXT.openDataset + "</button>") + viewSection(component, section);
  if (table) {
    const numeric = table.fields.filter(isNumeric);
    const series = component.series || [];
    const limit = type === "number" || type === "pie" || (type !== "table" && (component.group_by || []).length === 2) ? 1 : type === "table" ? 8 : 4;
    html += section("统计", '<div class="seg full" id="dt-mode"><button type="button" data-v="count"' + (component.count_all ? ' class="on"' : "") + '>记录数</button><button type="button" data-v="field"' + (component.count_all ? "" : ' class="on"') + ">字段的数值</button></div>" +
      (component.count_all ? "" : '<div style="margin-top:10px">' + series.map(function (item, index) {
        return '<div class="crow" data-series-at="' + index + '"><select class="select" data-field>' + fieldPicks(numeric, item.field_id, null, table.id) + '</select><select class="select narrow" data-rollup' + (type === "pie" ? " disabled" : "") + ">" + picks(ROLLUP_NAMES, item.rollup) + "</select>" +
          (series.length > 1 ? '<button type="button" data-drop title="移除">' + ICON.close + "</button>" : "") + "</div>";
      }).join("") + (series.length < limit ? '<button type="button" class="addlink" id="dt-more">＋ 再统计一个字段</button>' : "") + "</div>"));
    if (type !== "number") {
      const groups = component.group_by || [];
      const second = type !== "pie" && (type === "table" || series.length < 2);
      html += section("分组", groups.map(function (group, index) {
        const dated = isDated(fieldOf(table.id, group.field_id));
        const choices = groupPicks(table).filter(function (field) { return field.id === group.field_id || !groups.some(function (other) { return other.field_id === field.id; }); });
        return '<div class="crow" data-group="' + index + '"><select class="select" data-field>' + fieldPicks(choices, group.field_id, null, table.id) + "</select>" +
          (dated ? '<select class="select narrow" data-grain>' + picks([["day", "按日"], ["week", "按周"], ["month", "按月"]], group.grain || "day") + "</select>" : "") +
          (index === 0 ? '<select class="select" data-sort>' + picks(SORT_NAMES, group.sort ? group.sort.type + "/" + group.sort.order : "") + "</select>" : "") +
          (index > 0 ? '<button type="button" data-drop title="移除">' + ICON.close + "</button>" : "") + "</div>";
      }).join("") + (second && groups.length < 2 ? '<button type="button" class="addlink" id="dt-group">＋ 再按一个字段分组</button>' : ""));
    }
    html += conditionSection(component, table, section);
    const times = table.fields.filter(isDated);
    html += timeSection(component, times, section);
    html += section("数字格式", formatRow(component.number_format, "dt"), "默认跟随字段");
  }
  box.innerHTML = html;
  const change = function () { sanitizeTable(component); paintDrawer(); };
  const on = function (selector, handler) { const node = $(selector); if (node) node.onchange = function () { handler(node.value); change(); }; };
  on("#dt-table", function (value) { pickTable(component, value); });
  $("#dt-open").onclick = function () { openTables(component.table); };
  if (!table) return;
  bindViewSection(component, change);
  document.querySelectorAll("#dt-mode button").forEach(function (button) {
    button.onclick = function () {
      if (button.dataset.v === "count") component.count_all = true;
      else {
        const first = table.fields.filter(function (field) { return isNumeric(field) && !field.system && !field.helper; }).pop() || table.fields.filter(isNumeric)[0];
        if (!first) return toast("这张表还没有数字字段");
        if (component.count_all) component.series = [{ field_id: first.id, rollup: "SUM" }];
        delete component.count_all;
      }
      change();
    };
  });
  const parts = function (selector, bind) {
    box.querySelectorAll(selector).forEach(function (node) {
      bind(node, function (name, handler) { const input = node.querySelector("[data-" + name + "]"); if (input) input[input.tagName === "BUTTON" ? "onclick" : "onchange"] = function () { handler(input.value); change(); }; });
    });
  };
  parts("[data-series-at]", function (node, part) {
    const at = Number(node.dataset.seriesAt);
    part("field", function (value) { component.series[at].field_id = value; });
    part("rollup", function (value) { component.series[at].rollup = value; });
    part("drop", function () { component.series.splice(at, 1); });
  });
  if ($("#dt-more")) $("#dt-more").onclick = function () {
    const used = component.series.map(function (item) { return item.field_id; });
    const next = inOrder(table.fields).filter(function (field) { return isNumeric(field) && used.indexOf(field.id) < 0; })[0] || table.fields.filter(isNumeric)[0];
    component.series.push({ field_id: next.id, rollup: "SUM" });
    change();
  };
  parts("[data-group]", function (node, part) {
    const group = component.group_by[Number(node.dataset.group)];
    part("field", function (value) { group.field_id = value; });
    part("grain", function (value) { group.grain = value; });
    part("sort", function (value) { if (value) group.sort = { type: value.split("/")[0], order: value.split("/")[1] }; else delete group.sort; });
    part("drop", function () { component.group_by.splice(1, 1); });
  });
  if ($("#dt-group")) $("#dt-group").onclick = function () {
    const rest = inOrder(groupPicks(table)).filter(function (field) { return field.id !== component.group_by[0].field_id; });
    const next = rest.filter(function (field) { return field.result === "text" && !field.helper; })[0] || rest.filter(isDated)[0] || rest[0];
    if (!next) return toast("没有其他可以分组的字段");
    component.group_by.push({ field_id: next.id });
    change();
  };
  bindConditions(component, table, change);
  bindTime(component, change);
  bindFormat("dt", function () { return component.number_format; }, function (format) { if (format) component.number_format = format; else delete component.number_format; change(); });
}
`;
