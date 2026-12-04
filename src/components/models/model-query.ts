import type { Model } from "../../data/models";

export const modelSortOptions = [
  { value: "featured", label: "Выбор редакции" },
  { value: "name", label: "По имени: А–Я" },
  { value: "name-desc", label: "По имени: Я–А" },
  { value: "height", label: "По росту: сначала выше" },
  { value: "height-asc", label: "По росту: сначала ниже" },
] as const;

type ModelSort = typeof modelSortOptions[number]["value"];
type ReadableParams = Pick<URLSearchParams, "get">;

const byName = new Intl.Collator("ru", { sensitivity: "base" });

export function modelFilterOptions(models: readonly Model[]) {
  return {
    cities: [...new Set(models.map(({ city }) => city))].sort(byName.compare),
    specialties: [...new Set(models.map(({ specialty }) => specialty))].sort(byName.compare),
  };
}

export function readModelHeight(value: string) {
  return /^[1-9]\d{0,2}$/.test(value) ? value : "";
}

export function readModelQuery(params: ReadableParams, options: ReturnType<typeof modelFilterOptions>, home = false) {
  const query = (params.get(home ? "talent_q" : "q") || "").replace(/\p{Cc}/gu, " ").slice(0, 120);
  const requestedCity = params.get("city") || "";
  const requestedSpecialty = params.get("specialty") || "";
  const sort: ModelSort = (home ? undefined : modelSortOptions.find(({ value }) => value === params.get("sort"))?.value) || "featured";
  return {
    query,
    city: !home && options.cities.includes(requestedCity) ? requestedCity : "",
    specialty: !home && options.specialties.includes(requestedSpecialty) ? requestedSpecialty : "",
    minHeight: home ? "" : readModelHeight(params.get("minHeight") || ""),
    maxHeight: home ? "" : readModelHeight(params.get("maxHeight") || ""),
    sort,
    saved: !home && params.get("saved") === "1",
  };
}

export function modelQueryParams(filters: ReturnType<typeof readModelQuery>, home = false) {
  const params = new URLSearchParams();
  if (filters.query) params.set(home ? "talent_q" : "q", filters.query);
  if (filters.city) params.set("city", filters.city);
  if (filters.specialty) params.set("specialty", filters.specialty);
  if (filters.minHeight) params.set("minHeight", filters.minHeight);
  if (filters.maxHeight) params.set("maxHeight", filters.maxHeight);
  if (filters.sort !== "featured") params.set("sort", filters.sort);
  if (filters.saved) params.set("saved", "1");
  return params;
}

export function safeModelReturnTo(from: unknown, options: ReturnType<typeof modelFilterOptions>) {
  if (typeof from !== "string" || from.length >= 2000 || !from.startsWith("/") || from.startsWith("//") || from.includes("\\")) return "/models";
  try {
    const source = new URL(from, "http://runway.local");
    const home = source.pathname === "/" && source.hash === "#talent";
    if (source.origin !== "http://runway.local" || (!home && !["/models", "/models/"].includes(source.pathname))) return "/models";
    const query = modelQueryParams(readModelQuery(source.searchParams, options, home), home);
    return `${source.pathname}${query.size ? `?${query}` : ""}${home ? "#talent" : ""}`;
  } catch {
    return "/models";
  }
}

function normalize(value: string) {
  return value.toLocaleLowerCase("ru").replaceAll("ё", "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function filterModels(models: readonly Model[], filters: ReturnType<typeof readModelQuery>, favorites: readonly string[]) {
  const minimum = Number(filters.minHeight);
  const maximum = filters.maxHeight ? Number(filters.maxHeight) : Infinity;
  if (minimum > maximum) return { results: [], invalidRange: true };

  const words = normalize(filters.query).split(" ").filter(Boolean);
  const results = models.filter((model) => {
    if (filters.city && model.city !== filters.city) return false;
    if (filters.specialty && model.specialty !== filters.specialty) return false;
    if (filters.saved && !favorites.includes(model.id)) return false;
    if (model.height < minimum || model.height > maximum) return false;
    const searchable = normalize([model.name, model.city, model.specialty, model.experience, model.id].join(" "));
    return words.every((word) => searchable.includes(word));
  });
  if (filters.sort !== "featured") results.sort((first, second) => {
    const nameOrder = byName.compare(first.name, second.name);
    if (filters.sort === "name-desc") return -nameOrder;
    if (filters.sort === "height") return second.height - first.height || nameOrder;
    if (filters.sort === "height-asc") return first.height - second.height || nameOrder;
    return nameOrder;
  });
  return { results, invalidRange: false };
}
