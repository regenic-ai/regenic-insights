import assert from "node:assert/strict";
import { test } from "node:test";
import { pageHtml } from "../src/page.mjs";
import { WORDS } from "../src/words.mjs";

const html = pageHtml();
const script = html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));

/** Runs functions of the page without a browser. Numbers are shown plainly, so the tests read what the functions add around them. */
function page(names, globals = {}) {
  const parts = names.map((name) => {
    const found = script.match(new RegExp(`^(?:function ${name}\\(.*\\}$|function ${name}\\([\\s\\S]*?\\n\\})`, "m"));
    assert.ok(found, `${name} is in the page`);
    return found[0];
  });
  const TEXT = WORDS.zh;
  const base = {
    TEXT, WORDS, COLUMNS: {}, MEASURE_UNITS: { failure_rate: "ratio" }, locale: "zh-CN", current: { id: "b" }, RESULTS: {}, GROUPS: {}, PICKED: {},
    say: (key, values = {}) => TEXT[key].replace(/\{(\w+)\}/g, (_, name) => values[name]),
    esc: (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
    fmt: (measure, value) => (value == null ? "—" : measure === "failure_rate" ? `${Math.round(value * 1000) / 10}%` : String(value)),
    labelOf: (key) => key, seriesName: (line) => line.label, seriesMeasure: (component) => component.measure, blank: (text) => `<blank>${text}`, pagerHtml: () => "",
    ...globals,
  };
  return new Function(...Object.keys(base), `${parts.join("\n")}\nreturn { ${names.join(", ")} };`)(...Object.values(base));
}

test("a comparison says what it compares with, and rates move by points instead of percent", () => {
  const { compareText } = page(["isShare", "signed", "compareText"]);
  const count = { measure: "run_count" };
  assert.match(compareText(count, { compare: { kind: "previous", value: 43, difference: -3, ratio: -3 / 43 } }), /↓ -7%.*-3/);
  assert.match(compareText({ measure: "failure_rate" }, { compare: { kind: "previous", value: 0.2, difference: 0.05, ratio: 0.25 } }), /↑ \+5/);
  assert.doesNotMatch(compareText({ measure: "failure_rate" }, { compare: { kind: "previous", value: 0.2, difference: 0.05, ratio: 0.25 } }), /25/);
  assert.match(compareText(count, { compare: { kind: "year", value: null, difference: null } }), new RegExp(WORDS.zh.nothingToCompare));
  assert.match(compareText(count, { compare: { kind: "previous", value: 3, difference: 0, ratio: 0 } }), new RegExp(WORDS.zh.unchanged));
  assert.equal(compareText(count, {}), "");
});

test("new dashboard starts with business goals and keeps the simpler paths available", () => {
  assert.match(html, /openWizard\("goal"\)/);
  assert.match(html, /data-goal/);
  assert.match(html, /goalOverview/);
  assert.match(html, /goalScore\(b, wizard\.goal\)/);
  assert.match(html, /goalPickCharts/);
  assert.doesNotMatch(html, /goalCost/);
  assert.match(html, /isConversationSpecialField/);
  assert.match(html, /id\.indexOf\("attr:"\)/);
  assert.match(html, /conversation_amount_/);
  assert.match(html, /dataSpecialField/);
  assert.match(html, /更多业务字段/);
  assert.equal(WORDS.zh.fromGoal, "选业务目标");
});

test("progress explains a missing value, a missing target and a target that cannot be divided by", () => {
  const { progressHtml } = page(["targetText", "doneShare", "shareText", "targetSource", "progressHtml"]);
  const draw = (data) => progressHtml({ measure: "run_count" }, data);
  assert.match(draw({ value: 30, target: { value: 60, source: "年度计划" } }), /aria-valuenow="50".*width:50%.*年度计划/s);
  assert.match(draw({ value: 90, target: { value: 60 } }), /150%.*width:100%/s);
  for (const [data, reason] of [[{ value: 30 }, "setTarget"], [{ value: null, target: { value: 60 } }, "noValue"], [{ value: 30, target: { value: 0 } }, "targetNotPositive"], [{ value: 30, target: { value: null } }, "noTargetValue"]]) {
    const shown = draw(data);
    assert.ok(shown.includes(WORDS.zh[reason]), reason);
    assert.doesNotMatch(shown, /aria-valuenow/);
  }
});

const pivot = {
  total: 1, limit: 50, group_label: "渠道 / 状态", across_label: "日期",
  columns: [{ key: "s0", label: "记录数" }],
  across: [{ key: "d1", label: "12-29" }, { key: "d2", label: "12-30" }],
  rows: [{ key: '["a","b"]', label: "<甲> / 成功", parts: ["<甲>", "成功"], cells: [[0], [null]], total: [0] }],
  totals: { cells: [[0], [null]], total: [0] },
};

test("a pivot table tells zero from no value, names its headers and escapes what people typed", () => {
  const { pivotHtml } = page(["pivotHtml"]);
  const shown = pivotHtml({}, pivot);
  assert.equal((shown.match(/scope="row"/g) ?? []).length, 3);
  assert.match(shown, /data-column="d1"[^>]*>0</);
  assert.doesNotMatch(shown, /data-column="d2"/);
  assert.match(shown, /&lt;甲>/);
  assert.doesNotMatch(shown, /<甲>/);
  assert.match(pivotHtml({}, { ...pivot, rows: [] }), /<blank>/);
});

test("charts are described in words, and cards that are text already are not repeated", () => {
  const { summaryOf } = page(["summaryOf"]);
  const point = (label, value) => ({ label, value });
  const line = summaryOf({ presentation: "line", measure: "run_count", title: "每天" }, { series: [{ key: "x", label: "邮件", points: [point("周一", 2), point("周二", 9), point("周三", 4)] }, { key: "y", label: "短信", points: [point("周一", null)] }] });
  for (const part of ["邮件", "周一", "周二", "9", "周三", `短信${WORDS.zh.colon}${WORDS.zh.emptyData}`]) assert.ok(line.includes(part), part);
  const many = summaryOf({ presentation: "bar", measure: "run_count" }, { buckets: Array.from({ length: 15 }, (_, at) => point(`组${at}`, at)) });
  assert.ok(many.includes("15") && many.includes("组11") && !many.includes("组12") && many.endsWith("…"));
  assert.ok(summaryOf({ presentation: "pivot" }, pivot).includes("渠道 / 状态"));
  for (const presentation of ["number", "progress"]) assert.equal(summaryOf({ presentation }, { value: 3 }), "");
  assert.equal(summaryOf({ presentation: "bar" }, { error: "x" }), "");
});

test("only a group that is one value can filter the dashboard", () => {
  const fields = [{ dataset_id: "t", field_id: "area" }, { dataset_id: "t", field_id: "kind" }];
  const { groupOf } = page(["groupOf"], { RESULTS: { one: { group_fields: fields.slice(0, 1) }, two: { group_fields: fields }, none: {} }, GROUPS: { one: { a: "东区" } } });
  assert.deepEqual(groupOf({ id: "one" }, "a"), [{ component_id: "one", values: ["a"], key: "a", label: "东区", dataset_id: "t", field_id: "area" }]);
  assert.deepEqual(groupOf({ id: "two" }, '["a","k"]').map((item) => [item.field_id, item.values[0]]), [["area", "a"], ["kind", "k"]]);
  for (const [id, key] of [["one", "other"], ["one", "all"], ["one", ""], ["two", '["a","other"]'], ["none", "a"]]) assert.equal(groupOf({ id }, key), null);
});
