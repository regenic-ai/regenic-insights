import assert from "node:assert/strict";
import { test } from "node:test";
import { pageHtml } from "../src/page.mjs";
import { WORDS } from "../src/words.mjs";

const html = pageHtml();
const script = html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));
/** The page is one script. This takes out named top-level functions and one-line constants, so they can run without a browser. */
function take(names, globals) {
  const parts = names.map((name) => {
    const found = script.match(new RegExp(`^(?:function ${name}\\(.*\\}$|function ${name}\\([\\s\\S]*?\\n\\}|const ${name} = .*;$|const ${name} = [\\s\\S]*?\\n\\];$)`, "m"));
    assert.ok(found, `${name} is in the page`);
    return found[0];
  });
  return new Function(...Object.keys(globals), `${parts.join("\n")}\nreturn { ${names.join(", ")} };`)(...Object.values(globals));
}
const views = [{ id: "v1", dataset_id: "work_runs", name: "失败", columns: ["id", "status"], filters: { logic: "and", items: [] }, sorts: [{ field_id: "created_at", direction: "desc" }] }];
const page = take(
  ["LIST_TABLE", "LIST_BASE", "LIST_COLUMNS_REV", "LIST_RUN_FIELDS", "FIELD_TO_BASE", "BASE_TO_FIELDS", "FIELD_TO_SORT", "SORT_TO_FIELD", "SORTS_DESC", "isConversationList", "defaultSortOf", "sortNameOf", "naturalDir", "sortOf", "sortDirOf", "listScope", "listModel", "storedList"],
  { viewOf: (id) => views.find((view) => view.id === id), tableOf: () => ({ id: "work_runs", fields: [{ id: "id", type: "id" }, { id: "status", type: "select" }, { id: "created_at", type: "datetime" }] }), fieldOf: (_, id) => ({ id, type: id === "created_at" ? "datetime" : "text" }), current: { filter: {} } },
);
const again = (component) => JSON.parse(JSON.stringify(page.storedList(page.listModel(JSON.parse(JSON.stringify(component))))));

test("editing a conversation list keeps every column, the order and the sort", () => {
  const list = {
    id: "a", title: "订单", presentation: "list", table: "conversations", source: "crm", time_field: "last_activity_at",
    columns: ["channel", "attr:crm:owner", "attr:crm:status", "attr:lark:topic", "item_status", "latest_run_status", "latest_run_at", "failed_count", "last_activity_at", "latest_run_result"],
    sort: "field:failed_count", sort_dir: "asc", page_size: 50, column_widths: { source: 90 }, template: { id: "rules", version: 1 },
  };
  assert.deepEqual(again(list), list);
  // The time of the latest run can also stand on its own.
  assert.deepEqual(again({ ...list, columns: ["latest_run_at"] }).columns, ["latest_run_at"]);
});

test("a list on another dataset stays a list, and one on a view keeps following it", () => {
  const own = { id: "b", title: "", presentation: "list", table: "work_runs", columns: ["status", "created_at"], sort: "field:created_at", sort_dir: "asc" };
  assert.deepEqual(again(own), own);
  const viewed = { id: "c", title: "", presentation: "list", table: "work_runs", columns: [], view_id: "v1" };
  assert.deepEqual(again(viewed), viewed);
});

test("the page parses, and every text it asks for exists in both languages", () => {
  assert.doesNotThrow(() => new Function(script));
  assert.deepEqual(Object.keys(WORDS.zh).sort(), Object.keys(WORDS.en).sort());
  const used = new Set([...script.matchAll(/TEXT\.(\w+)|say\("(\w+)"/g)].map((found) => found[1] ?? found[2]));
  assert.deepEqual([...used].filter((key) => !key.endsWith("_") && !(key in WORDS.zh)), []);
});
