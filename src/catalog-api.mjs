import { catalog } from "./catalog.mjs";
import { drilldown, queryDataset } from "./dataset-query.mjs";
import { datasetFields, datasetName, describeDataset, listDatasets } from "./datasets.mjs";
import { measureCatalog } from "./measures.mjs";
import { BoardError } from "./shared.mjs";
import { componentPlaces } from "./tables-api.mjs";
import { getTemplate, installTemplate, listTemplates } from "./templates.mjs";
import { slicerValues } from "./selections.mjs";
import { missingFields } from "./views.mjs";

const HANDLED = /^\/api\/(?:datasets|measures|views|templates|query)(?:\/|$)/;

/**
 * Answers datasets, measures, views, templates and the dataset query. Returns undefined when no route matches,
 * so the older routes keep answering theirs. `engine(timezone)` opens the records, and `freshness` tells whether they are complete.
 */
export function handleCatalog({ method, url, body = {}, ifMatch = "", engine, views, boards, freshness, cached = (_key, compute) => compute() }) {
  if (!HANDLED.test(url.pathname)) return undefined;
  const [, kind, id, action] = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const locale = url.searchParams.get("locale") || body.locale || "zh";
  const timezone = zoneOf(body.timezone || url.searchParams.get("timezone") || "UTC");
  const open = () => engine(timezone);
  const rebuilding = freshness.state === "rebuilding";
  const settled = () => {
    if (rebuilding) throw new BoardError("正在整理数据，完成后再试", 409, "rebuilding");
    return open();
  };
  const about = { locale, freshness };

  if (kind === "datasets" && method === "GET") {
    // Counts would be wrong halfway through, so the list says it is not ready instead of showing part of it.
    if (!id) return rebuilding ? { rebuilding: true, freshness, datasets: [] } : { freshness, datasets: listDatasets(open(), about) };
    if (!action) return describeDataset(settled(), id, { ...about, detail: true });
    if (action === "fields") {
      const opened = settled();
      describeDataset(opened, id, about);
      return { dataset_id: id, fields: datasetFields(opened, id, locale) };
    }
    if (action === "values") return slicerValues(settled(), id, url.searchParams.get("field_id") ?? "", url.searchParams.get("search") ?? "");
    return undefined;
  }
  if (kind === "measures" && method === "GET" && !id) {
    const dataset = url.searchParams.get("dataset_id");
    return { measures: measureCatalog(locale).filter((item) => !dataset || item.dataset_id === dataset) };
  }
  if (kind === "views") {
    const wanted = revisionOf(body.revision, ifMatch);
    const described = (view) => ({ ...view, missing_fields: missingFields(view, open()) });
    if (!id) {
      if (method === "GET") return { views: views.list(url.searchParams.get("dataset_id") ?? "").map(described) };
      if (method === "POST") return views.create(body, settled());
      return undefined;
    }
    if (action === "usage" && method === "GET") {
      views.get(id);
      return { components: componentPlaces(boards.list(), open().schema, (component) => component.view_id === id) };
    }
    if (action) return undefined;
    if (method === "GET") return described(views.get(id));
    if (method === "PUT") return views.update(id, body, wanted, settled());
    if (method === "DELETE") {
      views.remove(id, wanted ?? revisionOf(Number(url.searchParams.get("revision")) || undefined, ""));
      return {};
    }
    return undefined;
  }
  if (kind === "templates") {
    if (method === "GET" && !id) return listTemplates(open(), locale);
    if (method === "GET" && !action) return getTemplate(id, open(), locale);
    if (method === "POST" && action === "install") return installTemplate(id, { engine: open(), boards, title: body.title, timezone: body.timezone, locale });
    return undefined;
  }
  if (kind === "query" && method === "POST") {
    // Requests with components or a board belong to the dashboards and are answered as before.
    if (!id && (body.components || body.board_id || !(body.dataset_id || body.view_id))) return undefined;
    if (id && !["preview", "drilldown"].includes(id)) return undefined;
    if (rebuilding) return { rebuilding: true, freshness, ...(id === "drilldown" ? { items: [], total: 0 } : { rows: [], schema: [] }) };
    const options = { viewOf: views.find, locale, freshness };
    const answer = cached(`dataset:${id ?? "query"}`, () => (id === "drilldown" ? drilldown(open(), body, options) : queryDataset(open(), body, { ...options, preview: id === "preview" })));
    // Freshness moves on while the answer stays the same.
    return answer.freshness && answer.freshness.source !== "local" ? { ...answer, freshness } : answer;
  }
  return undefined;
}

/** The older catalog, with names and definitions taken from the dataset and measure catalogs. */
export function legacyCatalog(engine, locale) {
  const old = catalog(locale);
  const measures = new Map(measureCatalog(locale).map((item) => [item.id, item]));
  return {
    ...old,
    datasets: old.datasets.map((item) => ({ ...item, name: datasetName(engine.schema.get(item.id), locale) })),
    measures: old.measures.map((item) => {
      const found = measures.get(item.measure);
      return found ? { ...item, name: found.name, description: found.description, format: found.format, time_field: found.time_field } : item;
    }),
  };
}

function revisionOf(value, ifMatch) {
  if (Number.isInteger(value)) return value;
  const text = String(ifMatch).replace(/^W\//, "").replaceAll('"', "").trim();
  return /^\d+$/.test(text) ? Number(text) : undefined;
}

function zoneOf(timezone) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return timezone;
  } catch {
    throw new BoardError("时区不合法", 400, "invalid_timezone");
  }
}
