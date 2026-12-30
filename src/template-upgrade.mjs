import { boardTemplates, builtinBoards } from "./boards.mjs";
import { describe, TEMPLATES } from "./templates.mjs";
import { BoardError } from "./shared.mjs";
import { languageOf } from "./words.mjs";

const COLUMNS = 12;
/** What decides which records count, and what decides how the answer is worked out. Every other key is appearance. */
const FILTER_KEYS = ["filter", "view_id", "time_field", "in_range", "item_statuses", "run_statuses", "attribute_filters", "unreplied_only", "source"];
const MEASURE_KEYS = ["dataset", "measure", "measures", "split", "grain", "table", "series", "count_all", "group_by", "pivot_by", "presentation", "list_records", "top", "compare", "target", "number_format"];
const partOf = (key) => (FILTER_KEYS.includes(key) ? "filter" : MEASURE_KEYS.includes(key) ? "measure" : "look");

/** The templates as shipped. `past[id][version]` keeps the board of an older version once a template gets a new one. */
export const SHIPPED = { entries: TEMPLATES, definitions: () => ({ ...builtinBoards(), ...boardTemplates() }), past: {} };

/** The newest version of the template a board came from, when that is newer than the board. */
export function newerVersion(board, catalog = SHIPPED) {
  const entry = catalog.entries.find((item) => item.id === board?.template?.id);
  return entry && !entry.pending && entry.version > board.template.version ? entry.version : null;
}

/**
 * What the new version would change. Three boards are compared: the template as installed, the board now and the new template.
 * A part the person changed too is marked `mine`, and stays theirs unless they pick the new one.
 */
export function previewUpgrade(id, { boards, engine, catalog = SHIPPED, locale }) {
  const { board, origin, entry, base, next, items } = compared(id, { boards, engine, catalog, locale });
  const shown = { board_id: id, revision: board.revision, history: origin.history ?? [], can_undo: Boolean(origin.previous), edited_since: Boolean(origin.previous) && origin.previous.upgraded_revision !== board.revision };
  if (!entry) return { ...shown, template: board.template ?? null, up_to_date: true, items: [] };
  const template = { id: entry.id, name: entry.copy[languageOf(locale)][0], from: board.template.version, to: entry.version };
  if (!next) return { ...shown, template, up_to_date: true, items: [] };
  if (!base) return { ...shown, template, up_to_date: false, unavailable: "找不到安装时的模板版本，不能比较差异", items: [] };
  return { ...shown, template, up_to_date: false, missing: next.missing, items: items.map(({ apply: _apply, ...item }) => item) };
}

/** Applies the picked changes as one save. The board as it was is kept, so the upgrade can be taken back. */
export function applyUpgrade(id, body, { boards, engine, catalog = SHIPPED, locale }) {
  const { board, origin, entry, base, next, items } = compared(id, { boards, engine, catalog, locale });
  if (!next || !base) throw new BoardError("这个仪表盘没有可用的模板升级", 409, "no_upgrade");
  if (body.to !== entry.version) throw new BoardError("模板又有了新版本，请重新查看差异", 409, "upgrade_changed");
  if (next.missing.length) throw new BoardError(`缺少 ${next.missing.length} 项数据，还不能升级`, 409, "template_requirements_missing", { missing: next.missing });
  const known = new Set(items.map((item) => item.key));
  const accepted = Array.isArray(body.accepted) ? [...new Set(body.accepted)] : null;
  if (!accepted || accepted.some((key) => !known.has(key))) throw new BoardError("升级里有不认识的变化，请重新查看差异", 409, "upgrade_changed");
  const notes = items.filter((item) => item.part === "definition").map((item) => item.key);
  if (notes.some((key) => !accepted.includes(key))) throw new BoardError("统计口径有变化，请先确认", 409, "definition_unconfirmed");
  const draft = structuredClone(board);
  // Parts are put onto a component only after a deleted one is back.
  for (const item of items) if (accepted.includes(item.key)) item.apply?.(draft);
  settleLayout(draft, next, accepted.includes("board/layout"));
  draft.template = { id: entry.id, version: entry.version };
  const record = { at: new Date().toISOString(), action: "upgrade", from: board.template.version, to: entry.version, accepted, kept: items.map((item) => item.key).filter((key) => !accepted.includes(key)) };
  return boards.upgrade(draft, body.revision, {
    baseline: pick(next),
    ...(origin.locale ? { locale: origin.locale } : {}),
    previous: { board, baseline: pick(base), upgraded_revision: board.revision + 1 },
    history: [...(origin.history ?? []), record].slice(-50),
  });
}

/** Puts back the board from before the last upgrade. Later edits would be lost, so those need an extra yes. */
export function undoUpgrade(id, body, { boards }) {
  const board = boards.get(id);
  if (!board) throw new BoardError("仪表盘不存在", 404);
  const { previous, history = [], locale } = boards.origin(id);
  if (!previous) throw new BoardError("没有可以撤回的升级", 409, "no_upgrade");
  if (previous.upgraded_revision !== board.revision && body.discard_edits !== true) throw new BoardError("升级后又改过这个仪表盘，撤回会丢掉这些修改", 409, "edited_since_upgrade");
  const record = { at: new Date().toISOString(), action: "undo", from: board.template?.version, to: previous.board.template.version };
  return boards.upgrade(previous.board, body.revision, { baseline: previous.baseline, ...(locale ? { locale } : {}), history: [...history, record].slice(-50) });
}

function compared(id, { boards, engine, catalog, locale }) {
  const board = boards.get(id);
  if (!board) throw new BoardError("仪表盘不存在", 404);
  const origin = boards.origin(id);
  const entry = catalog.entries.find((item) => item.id === board.template?.id);
  const nothing = { board, origin, entry, base: null, next: null, items: [] };
  if (!entry || !newerVersion(board, catalog)) return nothing;
  const definitions = catalog.definitions();
  const old = catalog.past[entry.id]?.[board.template.version];
  const shipped = (language) => old && boards.settle(describe(entry, engine, language, { ...definitions, [entry.id]: old }));
  // Boards installed before the language was kept are matched by their titles.
  const [guess] = ["zh", "en"].map((item) => ({ item, hits: sameTitles(shipped(item), board) })).sort((left, right) => right.hits - left.hits);
  const language = origin.locale ?? (guess.hits ? guess.item : languageOf(locale));
  const described = describe(entry, engine, language, definitions);
  const next = { ...boards.settle(described), missing: described.missing };
  const base = origin.baseline ?? (old ? shipped(language) : null);
  if (!base) return { ...nothing, next };
  return { board, origin, entry, base, next, items: changes(base, board, next, entry, languageOf(locale)) };
}

const sameTitles = (template, board) => (template?.components ?? []).filter((item) => board.components.some((mine) => mine.id === item.id && mine.title === item.title)).length;
const pick = ({ filter, components, layout }) => ({ filter, components, layout });

function changes(base, board, next, entry, language) {
  const items = [];
  const [before, mine, after] = [base, board, next].map(({ components }) => new Map(components.map((item) => [item.id, item])));
  for (const [id, component] of after) {
    const old = before.get(id);
    const own = mine.get(id);
    const about = { component_id: id, title: own?.title ?? component.title };
    const add = (draft) => { draft.components.push(structuredClone(component)); };
    if (!old) {
      // Something of the person's own may carry the same id; it is never replaced.
      if (!own) items.push({ ...about, key: `component/${id}/add`, part: "component", change: "added", mine: false, after: component, apply: add });
      continue;
    }
    const parts = ["measure", "filter", "look"].filter((part) => !same(section(old, part), section(component, part)));
    if (!own) {
      if (parts.length) items.push({ ...about, key: `component/${id}/restore`, part: "component", change: "restored", mine: true, after: component, apply: add });
      continue;
    }
    for (const part of parts) {
      if (same(section(own, part), section(component, part))) continue;
      items.push({
        ...about, key: `component/${id}/${part}`, part, change: "changed", mine: !same(section(old, part), section(own, part)),
        before: section(own, part), after: section(component, part),
        apply(draft) {
          const at = draft.components.findIndex((item) => item.id === id);
          draft.components[at] = structuredClone({ ...Object.fromEntries(Object.entries(draft.components[at]).filter(([key]) => key === "id" || partOf(key) !== part)), ...section(component, part) });
        },
      });
    }
  }
  for (const [id, old] of before) {
    const own = mine.get(id);
    if (after.has(id) || !own) continue;
    items.push({ component_id: id, title: own.title, key: `component/${id}/remove`, part: "component", change: "removed", mine: !same(old, own), before: own, apply(draft) { draft.components = draft.components.filter((item) => item.id !== id); } });
  }
  const filters = [base, board, next].map(({ filter }) => ({ ...filter, timezone: "" }));
  if (!same(filters[0], filters[2]) && !same(filters[1], filters[2])) {
    items.push({ key: "board/filter", part: "filter", change: "changed", mine: !same(filters[0], filters[1]), before: filters[1], after: filters[2], apply(draft) { draft.filter = { ...structuredClone(filters[2]), timezone: board.filter.timezone }; } });
  }
  const shared = new Set([...after.keys()].filter((id) => before.has(id) && mine.has(id)));
  const places = [base, board, next].map(({ layout }) => layout.filter((cell) => shared.has(cell.component_id)).sort((left, right) => (left.component_id < right.component_id ? -1 : 1)));
  if (!same(places[0], places[2]) && !same(places[1], places[2])) items.push({ key: "board/layout", part: "layout", change: "changed", mine: !same(places[0], places[1]) });
  for (const [version, copy] of Object.entries(entry.definition_changes ?? {})) {
    if (Number(version) > board.template.version && Number(version) <= entry.version) items.push({ key: `definition/${version}`, part: "definition", change: "changed", mine: false, title: copy[language] ?? copy.zh });
  }
  return items;
}

const section = (component, part) => Object.fromEntries(Object.entries(component).filter(([key]) => key !== "id" && partOf(key) === part));

/** Every component ends up with one free place: the template's when that was picked, otherwise where it was, otherwise below the rest. */
function settleLayout(draft, next, moved) {
  const own = new Map(draft.layout.map((cell) => [cell.component_id, cell]));
  const wanted = new Map(next.layout.map((cell) => [cell.component_id, cell]));
  const placed = [];
  const waiting = [];
  const free = (cell) => !placed.some((other) => cell.x < other.x + other.w && other.x < cell.x + cell.w && cell.y < other.y + other.h && other.y < cell.y + cell.h);
  const ids = draft.components.map((item) => item.id);
  const first = moved ? [...ids.filter((id) => wanted.has(id)), ...ids.filter((id) => !wanted.has(id))] : [...ids.filter((id) => own.has(id)), ...ids.filter((id) => !own.has(id))];
  for (const id of first) {
    const cell = structuredClone((moved ? wanted.get(id) ?? own.get(id) : own.get(id) ?? wanted.get(id)));
    if (free(cell)) placed.push(cell);
    else waiting.push(cell);
  }
  for (const cell of waiting) {
    let y = placed.reduce((max, other) => Math.max(max, other.y + other.h), 0);
    // Cards that lost their place share a row while they fit next to each other.
    const last = placed.at(-1);
    const x = last && last.shifted && last.x + last.w + cell.w <= COLUMNS ? last.x + last.w : 0;
    if (x) y = last.y;
    placed.push({ ...cell, x, y, shifted: true });
  }
  draft.layout = placed.map(({ shifted: _shifted, ...cell }) => cell);
}

const same = (left, right) => stable(left) === stable(right);

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).filter((key) => value[key] !== undefined).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
}
