import { boardTemplates, builtinBoards } from "./boards.mjs";
import { componentFields, datasetName } from "./datasets.mjs";
import { MEASURE_SPEC } from "./measure-table.mjs";
import { BoardError } from "./shared.mjs";
import { languageOf, words } from "./words.mjs";

/**
 * What the template centre says about each one. The components themselves have a single definition, in `boards.mjs`.
 * To ship a new version: raise `version`, keep the old board under `past` in `template-upgrade.mjs`, and when a number is
 * now worked out differently say so in `definition_changes: { <version>: { zh, en } }`.
 */
export const TEMPLATES = [
  {
    id: "automation", category: "automation", version: 1,
    copy: {
      zh: ["自动化效果", "看自动化跑得多不多、稳不稳：运行次数、失败率、每日趋势、token，以及每条链路的表现。"],
      en: ["Automation results", "How much automation runs and how reliably: runs, failure rate, daily trend, tokens and results per recipe."],
    },
  },
  {
    id: "conversations", category: "conversation", version: 1,
    copy: {
      zh: ["会话响应", "看回复快不快、有没有漏：首次响应中位数和 P90、当前未回复、等待最久的会话，以及各渠道对比。"],
      en: ["Conversation response", "How fast replies are and what was missed: first response median and P90, unreplied now, longest waits and channels compared."],
    },
  },
  {
    id: "rules", category: "automation", version: 1,
    copy: {
      zh: ["规则执行观测", "按链路排查失败：先看哪条链路失败多，再到会话列表里逐条打开。"],
      en: ["Recipe watch", "Track down failures by recipe: see which one fails most, then open the conversations one by one."],
    },
  },
  {
    id: "operations", category: "operations", version: 0, pending: true,
    copy: {
      zh: ["运营总览", "把自动化、会话和投递放在一页。组件和统计口径还在准备，现在不能安装。"],
      en: ["Operations overview", "Automation, conversations and deliveries on one page. Its components are still being prepared, so it cannot be installed yet."],
    },
  },
];

/** Board titles as shown in English. Titles without an entry stay as they are. */
const ENGLISH_TITLES = {
  runs: "Runs", completed: "Completed", failed: "Failed", rate: "Failure rate", daily_runs: "Runs per day", tokens: "Tokens per day",
  by_trigger: "By trigger", by_executor: "By executor", by_recipe: "By recipe", orchestration: "Conversation list",
  median: "First response median", p90: "First response P90", unanswered: "Unanswered", unreplied: "Unreplied now", waiting: "Longest waits", by_source: "By channel",
};

export function listTemplates(engine, locale = "zh") {
  return TEMPLATES.map((entry) => describe(entry, engine, locale));
}

export function getTemplate(id, engine, locale = "zh") {
  const entry = TEMPLATES.find((item) => item.id === id);
  if (!entry) throw new BoardError("模板不存在", 404, "template_not_found");
  return describe(entry, engine, locale);
}

/** `definitions` can be replaced in tests to describe a template with other needs. */
export function describe(entry, engine, locale = "zh", definitions = { ...builtinBoards(), ...boardTemplates() }) {
  const language = languageOf(locale);
  const board = structuredClone(definitions[entry.id] ?? { components: [], layout: [] });
  const [name, description] = entry.copy[language];
  if (language === "en") for (const component of board.components) component.title = ENGLISH_TITLES[component.id] ?? component.title;
  const fields = [...new Map(board.components.flatMap((component) => componentFields(component, MEASURE_SPEC)).map((item) => [`${item.dataset_id}/${item.field_id}`, item])).values()];
  const datasets = [...new Set(board.components.map((component) => component.table ?? component.dataset))];
  const missing = engine ? missingNeeds(engine, datasets, fields, locale) : [];
  return {
    id: entry.id,
    // `title` is what this endpoint returned before templates had metadata.
    title: name,
    name,
    description,
    category: entry.category,
    version: entry.version,
    builtin: false,
    ...(board.filter ? { filter: board.filter } : {}),
    components: board.components,
    layout: board.layout,
    required_datasets: datasets.map((id) => ({ id, name: engine?.schema.has(id) ? datasetName(engine.schema.get(id), locale) : words(language)[id] ?? id })),
    required_fields: fields,
    installable: !entry.pending,
    ...(entry.pending ? { unavailable: language === "en" ? "Still being prepared" : "还在准备" } : {}),
    missing,
    ready: !entry.pending && missing.length === 0,
  };
}

/** Each thing the template needs and cannot find, with what to do about it. */
function missingNeeds(engine, datasets, fields, locale) {
  const english = languageOf(locale) === "en";
  const lost = [];
  for (const id of datasets) {
    if (engine.schema.has(id)) continue;
    lost.push({ dataset_id: id, name: engine.removed[id] ?? id, suggestion: english ? "Create this dataset first, or start from another template." : "先建好这个数据集，或者换一个模板。" });
  }
  for (const { dataset_id: dataset, field_id: id } of fields) {
    const table = engine.schema.get(dataset);
    if (!table || table.byId.has(id)) continue;
    const name = engine.removed[`${dataset}/${id}`];
    const place = datasetName(table, locale);
    lost.push({
      dataset_id: dataset,
      field_id: id,
      name: `${place} · ${name ?? id}`,
      suggestion: english ? `Add the field back to ${place}, then check again.` : name ? `这个字段已被删除。到数据集「${place}」里重新添加后再检查。` : `到数据集「${place}」里补上这个字段后再检查。`,
    });
  }
  return lost;
}

/** Checks the needs again at the moment of installing, then hands over a complete board or nothing. */
export function installTemplate(id, { engine, boards, title, timezone, locale = "zh" }) {
  const template = getTemplate(id, engine, locale);
  if (!template.installable) throw new BoardError(`模板「${template.name}」还没有准备好，暂时不能安装`, 409, "template_not_ready");
  if (template.missing.length) throw new BoardError(`缺少 ${template.missing.length} 项数据，还不能安装`, 409, "template_requirements_missing", { missing: template.missing });
  if (title != null && (typeof title !== "string" || title.trim().length > 60)) throw new BoardError("名称最长 60 个字", 400, "invalid_title");
  return boards.install({
    title: title?.trim() || template.name,
    filter: { ...template.filter, timezone: timezone || "" },
    template: { id: template.id, version: template.version },
    components: template.components,
    layout: template.layout,
  }, { locale: languageOf(locale) });
}
