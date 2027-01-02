import { LIST_MEASURE } from "./catalog.mjs";
import { MEASURE_TIME } from "./measure-table.mjs";

const ROLLUP_OPERATORS = {
  SUM: "sum",
  AVERAGE: "avg",
  MAX: "max",
  MIN: "min",
  MEDIAN: "median",
  P90: "p90",
};

const FILTER_OPERATORS = {
  is: "equals",
  isNot: "not_equals",
  contains: "contains",
  doesNotContain: "not_contains",
  isEmpty: "is_empty",
  isNotEmpty: "is_not_empty",
  isGreater: "gt",
  isGreaterEqual: "gte",
  isLess: "lt",
  isLessEqual: "lte",
};

/**
 * Returns the query declaration shared by legacy and general dashboard components.
 * The declaration is metadata only. The legacy renderer can keep its result shape while
 * the dataset query engine consumes the same dataset, measures, dimensions and filters.
 */
export function componentQuery(component) {
  const datasetId = component?.table ?? component?.dataset;
  if (typeof datasetId !== "string" || !datasetId) return null;

  if (component.table) {
    const measures = component.count_all
      ? ["count"]
      : (component.series ?? []).map((item) => `${ROLLUP_OPERATORS[item.rollup] ?? String(item.rollup).toLowerCase()}:${item.field_id}`);
    const dimensions = [...(component.group_by ?? []), ...(component.pivot_by ? [component.pivot_by] : [])].map((item) => ({
      field_id: item.field_id,
      ...(item.grain ? { grain: item.grain } : {}),
    }));
    const timeField = component.time_field ?? null;
    const timeDimension = dimensions.find((item) => item.field_id === timeField);
    return compact({
      dataset_id: datasetId,
      ...(component.view_id ? { view_id: component.view_id } : {}),
      measures,
      ...(dimensions.length ? { dimensions } : {}),
      ...(timeField ? { time_field: timeField } : {}),
      ...(timeDimension?.grain ? { grain: timeDimension.grain } : {}),
      filters: filtersOf(component),
      ...(component.presentation === "list" ? { columns: component.columns ?? [] } : {}),
      presentation: component.presentation,
    });
  }

  const measures = [component.measure, ...(component.measures ?? [])].filter((id, at, all) => typeof id === "string" && all.indexOf(id) === at);
  const split = component.split === "source" ? "channel" : component.split;
  return compact({
    dataset_id: datasetId,
    ...(component.view_id ? { view_id: component.view_id } : {}),
    measures,
    ...(split ? { dimensions: [{ field_id: split }] } : {}),
    ...(component.grain ? { time_field: MEASURE_TIME[datasetId] ?? null, grain: component.grain } : {}),
    filters: filtersOf(component),
    ...(component.presentation === "list" ? { columns: component.columns ?? [] } : {}),
    presentation: component.presentation === "list" && component.measure === LIST_MEASURE ? "legacy_list" : component.presentation,
  });
}

/** Converts a component declaration into the generic query request shape when a time range is available. */
export function componentQueryRequest(component, { from, to, timezone = "UTC", permission_context = undefined } = {}) {
  const query = componentQuery(component);
  if (!query) return null;
  const timeField = query.time_field;
  return compact({
    dataset_id: query.dataset_id,
    ...(query.view_id ? { view_id: query.view_id } : {}),
    measures: query.measures,
    ...(query.dimensions ? { dimensions: query.dimensions.map((item) => item.field_id) } : {}),
    ...(timeField && from && to ? { time: { field: timeField, from, to, ...(query.grain ? { grain: query.grain } : {}) } } : {}),
    ...(query.filters ? { filters: query.filters } : {}),
    timezone,
    permission_context,
  });
}

/** A component that names a view has to satisfy the view's conditions and its own. */
function filtersOf(component) {
  const groups = [component.filters, component.filter].map(filterGroup).filter((group) => group?.items?.length);
  return groups.length > 1 ? { logic: "and", items: groups } : groups[0] ?? null;
}

function filterGroup(input) {
  if (!input) return null;
  if (Array.isArray(input.conditions)) {
    return compact({
      logic: input.conjunction === "or" ? "or" : "and",
      items: input.conditions.map(filterGroup).filter(Boolean),
    });
  }
  if (Array.isArray(input.items)) {
    return compact({
      logic: input.logic === "or" ? "or" : "and",
      items: input.items.map(filterGroup).filter(Boolean),
    });
  }
  if (typeof input.field_id !== "string") return null;
  const operator = FILTER_OPERATORS[input.operator] ?? input.operator;
  if (typeof operator !== "string") return null;
  return compact({ field_id: input.field_id, operator, ...(input.value === undefined ? {} : { value: input.value }) });
}

function compact(value) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item != null));
}
