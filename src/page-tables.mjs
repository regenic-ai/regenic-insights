/**
 * The tables screen and the "data table" half of the component drawer. `page.mjs` places these strings inside the page.
 * They are raw strings: write patterns and line breaks as in plain JavaScript, and avoid backticks.
 */
export const tablesCss = String.raw`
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

export const tablesScript = String.raw`
const FIELD_KINDS = { text: ["文本", "A"], number: ["数字", "#"], select: ["单选", "◉"], date: ["日期", "日"], datetime: ["时间", "时"], checkbox: ["复选框", "☑"], link: ["关联", "↗"], lookup: ["查找引用", "⌕"], formula: ["公式", "ƒ"], id: ["编号", "№"] };
const FORMAT_NAMES = [["", "默认"], ["digital", "千分位 1,234"], ["digital_without_separator", "整数或小数 1234"], ["percentage_rounded", "百分比 12%"], ["cyn_rounded", "人民币 ¥"], ["dollar_rounded", "美元 $"]];
const AGGREGATE_NAMES = [["sum", "求和"], ["average", "平均值"], ["max", "最大值"], ["min", "最小值"], ["counta", "计数"], ["unique_counta", "去重计数"], ["raw_value", "原样列出"], ["unique", "去重列出"], ["latest", "最新一条"]];
const LOOKUP_NAMES = [["==", "等于"], ["!=", "不等于"], [">", "大于"], [">=", "大于等于"], ["<", "小于"], ["<=", "小于等于"], ["empty", "为空"], ["non_empty", "不为空"]];
const FILTER_NAMES = [["is", "等于"], ["isNot", "不等于"], ["contains", "包含"], ["doesNotContain", "不包含"], ["isGreater", "大于"], ["isGreaterEqual", "大于等于"], ["isLess", "小于"], ["isLessEqual", "小于等于"], ["isEmpty", "为空"], ["isNotEmpty", "不为空"]];
const ROLLUP_NAMES = [["SUM", "求和"], ["AVERAGE", "平均值"], ["MAX", "最大值"], ["MIN", "最小值"], ["MEDIAN", "中位数"], ["P90", "P90"]];
let TABLES = [];
let FUNCTIONS = [];
/** Milliseconds in one unit of a field that measures a length of time. */
const UNIT_MS = { ms: 1, minutes: 60000 };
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
function isDated(field) { return Boolean(field) && field.result === "datetime"; }
function zoned(path) { return path + (path.indexOf("?") < 0 ? "?" : "&") + "timezone=" + encodeURIComponent(localZone); }
function picks(pairs, value) {
  return pairs.map(function (pair) { return '<option value="' + esc(pair[0]) + '"' + (pair[0] === value ? " selected" : "") + ">" + esc(pair[1]) + "</option>"; }).join("");
}
function fieldPicks(fields, value, empty, tableId) {
  const known = !value || fields.some(function (field) { return field.id === value; });
  const visible = fields.filter(function (field) { return !internalField(field) && (!isConversationSpecialField(field, tableId) || field.id === value); });
  const groups = [[TEXT.fieldsOwn, visible.filter(function (field) { return !field.system; })], [TEXT.fieldsSystem, visible.filter(function (field) { return field.system; })]]
    .filter(function (group) { return group[1].length; });
  const options = function (list) { return picks(list.map(function (field) { return [field.id, field.name]; }), value); };
  return (empty == null ? "" : '<option value="">' + esc(empty) + "</option>") + (known ? "" : '<option value="' + esc(value) + '" selected>' + esc(lostName(tableId + "/" + value, TEXT.fieldWord)) + "</option>") +
    (groups.length < 2 ? options(visible) : groups.map(function (group) { return '<optgroup label="' + group[0] + '">' + options(group[1]) + "</optgroup>"; }).join(""));
}
function internalField(field) { return Boolean(field) && (field.helper || /^(?:own_|default_|price_)/.test(field.id)); }
/** Conversation lists have joined run data and connector attributes, but ordinary field pickers start with core columns. */
function isConversationSpecialField(field, tableId) {
  if (tableId !== "conversations") return false;
  const id = String(field && field.id || "");
  return id.indexOf("attr:") === 0 || id.indexOf("conversation_amount_") === 0 || /^(?:run_count|completed_count|failed_count|uncached_input_tokens|cache_read_tokens|cache_write_tokens|output_tokens|latest_|item_status|last_run|latest_run)/.test(id);
}
/** Helpers only feed other fields, so they come last wherever fields are offered. */
function inOrder(fields) {
  return fields.filter(function (field) { return !field.helper; }).concat(fields.filter(function (field) { return field.helper; }));
}
function lostName(key, kind) { return REMOVED[key] ? say("deletedName", { name: REMOVED[key] }) : say("goneName", { kind: kind }); }
function tablePicks(value) {
  const group = function (part) {
    return part[1].length ? '<optgroup label="' + esc(part[0]) + '">' + picks(part[1].map(function (table) { return [table.id, tableLabel(table)]; }), value) + "</optgroup>" : "";
  };
  return (value && !tableOf(value) ? '<option value="' + esc(value) + '" selected>' + esc(lostName(value, TEXT.dataset)) + "</option>" : "") + tableGroups().map(group).join("");
}
/** Data people work with, their own tables, then whatever has nothing in it yet. */
function tableGroups() {
  const filled = function (table) { const info = datasetInfo(table.id); return !info || info.records > 0; };
  const system = TABLES.filter(function (table) { return table.system; });
  return [[TEXT.businessData, system.filter(filled)], [TEXT.myTables, TABLES.filter(function (table) { return !table.system; })], [TEXT.moreData, system.filter(function (table) { return !filled(table); })]];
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
  const [result] = await Promise.all([api(zoned("/api/tables")), SHARE ? null : loadDatasets()]);
  if (!result.tables) return result.error || "";
  TABLES = result.tables;
  FUNCTIONS = result.functions || [];
  REMOVED = result.removed || {};
  return "";
}

/* ---------- shared by the data page and the chart page ---------- */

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
    ((board.filter || {}).slicers || []).forEach(function (slicer) {
      if (renamed.fields.indexOf(slicer.dataset_id + "/" + slicer.field_id) >= 0) slicer.values = slicer.values.map(function (value) { return Object.hasOwn(renamed.names, value) ? renamed.names[value] : value; });
    });
    (board.components || []).forEach(function (component) {
      ((component.filter || {}).conditions || []).forEach(function (condition) {
        if (renamed.fields.indexOf(component.table + "/" + condition.field_id) >= 0 && Object.hasOwn(renamed.names, condition.value)) condition.value = renamed.names[condition.value];
      });
    });
  });
}
/** Added fields can be deleted. Regenic fields and a custom table's first field cannot. */
function canRemoveField(table, field) {
  return Boolean(table && field) && !field.system && table.fields[0].id !== field.id;
}
/** Drop a deleted field from the view on screen, so the next query does not ask for it. */
function dropFieldFromView(view, id) {
  if (!view) return;
  view.columns = (view.columns || []).filter(function (item) { return item !== id; });
  view.sorts = (view.sorts || []).filter(function (sort) { return sort.field_id !== id; });
  view.group_by = (view.group_by || []).filter(function (item) { return item !== id; });
  const strip = function (group) {
    if (!group || !group.items) return;
    group.items = group.items.filter(function (item) {
      if (item.items) { strip(item); return item.items.length > 0; }
      return item.field_id !== id;
    });
  };
  strip(view.filters);
}
function removeAddedField(field) {
  const table = tableOf(openTable);
  if (!canRemoveField(table, field)) return;
  confirmRemove(field.name, table.id + "/usage/" + encodeURIComponent(field.id), async function () {
    const removed = await api("/api/tables/" + table.id + "/fields/" + encodeURIComponent(field.id), "DELETE", {});
    if (removed.error) { toast(removed.error); return; }
    fieldDraft = null;
    $("#t-field").hidden = true;
    if (typeof shownView === "function" && inData()) dropFieldFromView(shownView(), field.id);
    await refreshTables();
    toastUndo("已删除「" + field.name + "」", removed.undo);
  });
}
/** Tells what was done and offers to take it back. */
function toastUndo(text, token) {
  toast(text, TEXT.undoWord, async function () {
    const undone = await api("/api/tables/undo", "POST", { token: token });
    if (undone.error) return toast(undone.error);
    renameOptions(undone.renamed);
    fieldDraft = null;
    $("#t-field").hidden = true;
    refreshTables();
  });
}
function cellText(field, cell) {
  if (!cell) return "";
  if (cell.error) return TEXT.cannotCompute;
  if (cell.unnamed) return say("unnamed", { tail: cell.text.slice(-6) });
  if (cell.number == null) return cell.text;
  return field.unit && !field.format ? formatMeasure(cell.number * UNIT_MS[field.unit], "value", "duration", locale) : formatNumber(cell.number, field.format);
}
function editCell(field, cell) {
  const attribute = ' data-cell="' + esc(field.id) + '"';
  const stored = cell ? (cell.number != null ? cell.number : cell.value != null ? cell.value : "") : "";
  if (field.type === "checkbox") return '<td class="edit"><input type="checkbox"' + attribute + (stored === true ? " checked" : "") + "></td>";
  if (field.type === "select") {
    return '<td class="edit"><select' + attribute + '><option value=""></option>' + picks(optionPairs(field), stored) + "</select></td>";
  }
  if (field.type === "link") return '<td class="edit"><button type="button"' + attribute + ' title="' + esc(cell ? cell.text : "") + '">' + (cell ? esc(cell.text) : '<span class="soft">' + esc(TEXT.leaveEmpty) + "</span>") + "</button></td>";
  const kind = field.type === "date" ? ' type="date"' : field.type === "number" ? ' type="text" inputmode="decimal"' : ' type="text"';
  return '<td class="edit"><input' + kind + attribute + ' autocomplete="off" value="' + esc(stored) + '"></td>';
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
    (from.time || (from.scope || []).length ? section("算哪些记录", '<select class="select" id="tf-follow">' + picks([["", "全部记录"], ["board", "跟随仪表盘的时间和筛选"]].concat((from.scope || []).length ? [["filters", "只跟随渠道和链路，不看时间"]] : []), draft.follow_board === "filters" ? "filters" : draft.follow_board ? "board" : "") + "</select>" +
      (draft.follow_board ? '<p class="tnote">在仪表盘上跟着筛选变化。数据集和下面的预览里没有筛选，按全部记录算。</p>' : "")) : "");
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
  on("#tf-follow", function (value) { if (value) draft.follow_board = value === "filters" ? "filters" : true; else delete draft.follow_board; again(); });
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
  if ($("#tf-remove")) $("#tf-remove").onclick = function () { removeAddedField(fieldOf(table.id, draft.id)); };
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
/** What a chart shows, said the way a person would: "conversations per day", "conversations by channel". */
function phrase(names, groups) {
  const text = names.length > 3 ? names.slice(0, 3).join(TEXT.listJoin) + "…" : names.join(TEXT.listJoin);
  const time = groups.filter(function (group) { return group.grain; })[0];
  const rest = groups.filter(function (group) { return group !== time; }).map(function (group) { return group.name; });
  if (document.documentElement.lang === "en") return text + (rest.length ? " by " + rest.join(" and ") : "") + (time ? " " + TEXT["per_" + time.grain] : "");
  const by = (time ? TEXT["per_" + time.grain] : "") + (rest.length ? "各" + rest.join("、") : "");
  return by ? by + "的" + (/^[!-~]/.test(text) ? " " : "") + text : text;
}
function autoTitle(component) {
  if (!component.table) return labelOf(component.measure);
  const table = tableOf(component.table) || { name: TEXT.dataset };
  const nameOf = function (item) { return (fieldOf(component.table, item.field_id) || { name: TEXT.fieldWord }).name; };
  const names = component.count_all ? [say(table.system === false ? "recordsOf" : "countOf", { name: tableLabel(table) })] : (component.series || []).map(nameOf);
  return phrase(names, (component.group_by || []).concat(component.pivot_by || []).map(function (group) { return { name: nameOf(group), grain: group.grain }; }));
}
/** Gives a table component the shape the chart functions draw. */
function chartView(component, data) {
  if (!component.table || component.presentation === "list") return component;
  (data.columns || []).forEach(function (column) { COLUMNS[column.key] = column; });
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
function operatorsFor(field) {
  const kind = field ? field.result : "any";
  const wanted = kind === "checkbox" ? ["is"] : kind === "number" || kind === "datetime" ? ["is", "isNot", "isGreater", "isGreaterEqual", "isLess", "isLessEqual", "isEmpty", "isNotEmpty"]
    : kind === "text" ? ["is", "isNot", "contains", "doesNotContain", "isEmpty", "isNotEmpty"] : FILTER_NAMES.map(function (pair) { return pair[0]; });
  return FILTER_NAMES.filter(function (pair) { return wanted.indexOf(pair[0]) >= 0; });
}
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

`;
