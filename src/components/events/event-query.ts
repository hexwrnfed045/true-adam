import { getEventStatus, type RunwayEvent } from "../../data/events.ts";

export type EventPeriod = "upcoming" | "past" | "all";
export type EventCatalog = "events" | "shoots";
export type EventSort = "asc" | "desc" | "deadline" | "name";
export interface EventQuery {
  q: string;
  city: string;
  type: string;
  status: string;
  period: EventPeriod;
  from: string;
  to: string;
  sort: EventSort;
  view: "list" | "calendar";
  month: string;
}
const eventTypes = ["Показ", "Кастинг", "Съёмка"];
const statuses = ["Открыт набор", "Закрыто", "Отменено", "Завершено"];
export const eventSortOptions = [
  { value: "asc", label: "Сначала ближайшие" },
  { value: "desc", label: "Сначала поздние" },
  { value: "deadline", label: "Срок подачи заявки" },
  { value: "name", label: "По названию" },
] as const;
const byName = new Intl.Collator("ru", { numeric: true, sensitivity: "base" });

function searchable(value: string) {
  return value.toLocaleLowerCase("ru").replaceAll("ё", "е");
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function defaultEventQuery(today: string, catalog: EventCatalog = "events"): EventQuery {
  const shoots = catalog === "shoots";
  return {
    q: "", city: "all", type: shoots ? "Съёмка" : "all", status: "all", period: shoots ? "all" : "upcoming",
    from: "", to: "", sort: "asc", view: "list", month: today.slice(0, 7),
  };
}

export function eventCities(events: readonly { city: string }[]) {
  return Array.from(new Set(events.map(event => event.city))).sort();
}
export function parseEventQuery(query: Pick<URLSearchParams, "get">, today: string, cities: readonly string[] = ["Алматы", "Астана"], catalog: EventCatalog = "events"): EventQuery {
  const result = defaultEventQuery(today, catalog);
  result.q = (query.get("q") || "").replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 120);
  const city = query.get("city") || "";
  if (cities.includes(city)) result.city = city;
  const type = query.get("type") || "";
  if (catalog === "events" && eventTypes.includes(type)) result.type = type;
  const status = query.get("status") || "";
  if (statuses.includes(status)) result.status = status;
  const period = query.get("period");
  if (period === "past" || period === "all" || period === "upcoming") result.period = period;
  for (const name of ["from", "to"] as const) {
    const value = query.get(name) || "";
    if (validDate(value)) result[name] = value;
  }
  result.sort = eventSortOptions.find(option => option.value === query.get("sort"))?.value ?? result.sort;
  if (query.get("view") === "calendar") result.view = "calendar";
  const month = query.get("month") || "";
  if (/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(month)) result.month = month;
  return result;
}
export function eventQueryString(state: EventQuery, today: string, catalog: EventCatalog = "events") {
  const defaults = defaultEventQuery(today, catalog);
  const params = new URLSearchParams();
  for (const name of Object.keys(defaults) as (keyof EventQuery)[]) {
    if (state[name] !== defaults[name] || (name === "month" && state.view === "calendar")) params.set(name, state[name]);
  }
  return params.toString();
}
export function eventResultsHref(state: EventQuery, today: string, catalog: EventCatalog = "events") {
  const query = eventQueryString(state, today, catalog);
  return `/${catalog}/${query ? `?${query}` : ""}`;
}
/** Return only to an approved local program listing. */
export function safeEventReturnTo(value: string | undefined, today: string, cities?: readonly string[]) {
  if (!value || value.length > 2500 || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/events/";
  try {
    const url = new URL(value, "https://runway.local");
    if (url.origin !== "https://runway.local") return "/events/";
    const path = url.pathname.replace(/\/$/, "");
    if (path !== "/events" && path !== "/shoots") return "/events/";
    const catalog = path === "/events" ? "events" : "shoots";
    return eventResultsHref(parseEventQuery(url.searchParams, today, cities, catalog), today, catalog);
  } catch { return "/events/"; }
}

export function matchingEvents(events: readonly RunwayEvent[], state: EventQuery, today: string) {
  if (state.from && state.to && state.from > state.to) return [];
  const terms = searchable(state.q).trim().split(/\s+/u).filter(Boolean);
  return events.flatMap(event => {
    const status = getEventStatus(event, today);
    const past = event.date < today || status === "Завершено";
    if ((state.city !== "all" && event.city !== state.city) ||
        (state.type !== "all" && event.type !== state.type) ||
        (state.status !== "all" && status !== state.status) ||
        (state.period !== "all" && (state.period === "past" ? !past : past)) ||
        (state.from && event.date < state.from) || (state.to && event.date > state.to)) return [];
    const text = searchable([event.title, event.venue, event.city, event.organizer, event.description, ...event.requirements].join(" "));
    return terms.every(term => text.includes(term)) ? [{ event, open: status === "Открыт набор" }] : [];
  }).sort((a, b) => {
    const byTitle = byName.compare(a.event.title, b.event.title) || a.event.id.localeCompare(b.event.id);
    if (state.sort === "name") return byTitle;
    const byDate = a.event.date.localeCompare(b.event.date) || a.event.time.localeCompare(b.event.time);
    if (state.sort === "deadline") {
      return Number(b.open) - Number(a.open) || a.event.deadline.localeCompare(b.event.deadline) || byDate || byTitle;
    }
    return (state.sort === "asc" ? byDate : -byDate) || byTitle;
  }).map(({ event }) => event);
}
export function eventDetailHref(id: string, returnTo?: string) {
  return `/events/${encodeURIComponent(id)}/${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`;
}

export function eventReportHref(id: string) {
  return `${eventDetailHref(id)}report/`;
}
