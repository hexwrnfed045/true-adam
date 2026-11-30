import { programDetails } from "./program-details";
import { programEventIds } from "./program-event-ids.mjs";

export const programSections = {
  shows: {
    title: "Показы",
    description: "Подиумные показы и открытые репетиции.",
    empty: "Новые показы появятся в программе.",
  },
  shoots: {
    title: "Съёмки",
    description: "Портретные серии, лукбуки и модные видео.",
    empty: "Новые съёмки появятся в программе.",
  },
  castings: {
    title: "Кастинги",
    description: "Отборы моделей для подиума, съёмок и рекламы.",
    empty: "Новые кастинги появятся в программе.",
  },
} as const;

export type ProgramSection = keyof typeof programSections;
export type ProgramDate = `${number}-${number}-${number}`;
export type ProgramStatus = "open" | "upcoming" | "ongoing" | "completed";

type ProgramTiming =
  | { kind: "event"; startsOn: ProgramDate; endsOn?: ProgramDate }
  | { kind: "deadline"; closesOn: ProgramDate; opensOn?: ProgramDate };

interface RunwayProgramEntry {
  id: string;
  section: ProgramSection;
  title: string;
  description: string;
  location: string;
  timing: ProgramTiming;
  conditions: readonly string[];
  acceptsModels?: boolean;
  application: { label: string; opensOn?: ProgramDate; closesOn?: ProgramDate };
}

export type ActiveRunwayProgramEntry = RunwayProgramEntry & {
  status: ProgramStatus;
  canApply: boolean;
};

const runwayEntries = [
  {
    id: programEventIds.openRunway,
    section: "shows",
    title: "Открытая репетиция",
    description: "Просмотр проходов моделей и пример работы команды перед показом.",
    location: "Алматы",
    timing: { kind: "event", startsOn: "2026-11-27", endsOn: "2026-11-29" },
    conditions: ["Роль зрителя", "Камерный формат"],
    application: { label: "Пробная запись", closesOn: "2026-11-28" },
  },
  {
    id: programEventIds.studioLines,
    section: "shows",
    title: "Studio Lines",
    description: "Показ капсульной коллекции с акцентом на силуэт и движение.",
    location: "Алматы",
    timing: { kind: "event", startsOn: "2026-12-12" },
    conditions: ["Вход по списку гостей", "Отдельный отбор моделей для подиума"],
    acceptsModels: true,
    application: { label: "Пробная запись", closesOn: "2026-12-10" },
  },
  {
    id: programEventIds.horizonLine,
    section: "shows",
    title: "Линия горизонта",
    description: "Подиумная коллекция из многослойных пальто и длинных силуэтов, вдохновлённых зимней степью.",
    location: "Астана",
    timing: { kind: "event", startsOn: "2026-12-19" },
    conditions: ["Места по предварительной записи", "Отдельный отбор моделей для подиума"],
    acceptsModels: true,
    application: { label: "Пробная запись", opensOn: "2026-12-01", closesOn: "2026-12-17" },
  },
  {
    id: programEventIds.afterEight,
    section: "shows",
    title: "После восьми",
    description: "Вечерний показ с коротким просмотром коллекции и встречей со стилистами.",
    location: "Алматы",
    timing: { kind: "event", startsOn: "2026-12-23" },
    conditions: ["Роль зрителя", "Вечерний формат"],
    application: { label: "Пробная запись", closesOn: "2026-12-21" },
  },
  {
    id: programEventIds.lightStudy,
    section: "shoots",
    title: "Свет в студии",
    description: "Студийная серия чёрно-белых портретов. Съёмка запланирована на 4 декабря.",
    location: "Алматы",
    timing: { kind: "deadline", closesOn: "2026-12-02" },
    conditions: ["Съёмка портрета", "Подходит начинающим моделям"],
    application: { label: "Пробная заявка" },
  },
  {
    id: programEventIds.winterDetails,
    section: "shoots",
    title: "Зимние детали",
    description: "Съёмка лукбука верхней одежды. Съёмочный день запланирован на 19 декабря.",
    location: "Астана",
    timing: { kind: "deadline", opensOn: "2026-12-04", closesOn: "2026-12-15" },
    conditions: ["Работа в кадре в полный рост", "Фотографии для портфолио"],
    application: { label: "Пробная заявка" },
  },
  {
    id: programEventIds.cityInMotion,
    section: "shoots",
    title: "Город в движении",
    description: "Уличные фотографии и короткие видео для проекта о повседневной городской одежде.",
    location: "Алматы",
    timing: { kind: "event", startsOn: "2026-12-13" },
    conditions: ["Модели 18+", "Съёмка на улице"],
    application: { label: "Пробная заявка", closesOn: "2026-12-08" },
  },
  {
    id: programEventIds.textureInFrame,
    section: "shoots",
    title: "Фактура в кадре",
    description: "Студийная предметная съёмка аксессуаров с моделями рук и крупными планами тканей.",
    location: "Астана",
    timing: { kind: "event", startsOn: "2026-12-22" },
    conditions: ["Модели рук 18+", "Работа в студии"],
    application: { label: "Пробная заявка", opensOn: "2026-12-05", closesOn: "2026-12-18" },
  },
  {
    id: programEventIds.newFaces,
    section: "castings",
    title: "Новые лица",
    description: "Первичный отбор моделей для студийных съёмок и подиумных проектов.",
    location: "Онлайн · Казахстан",
    timing: { kind: "deadline", closesOn: "2026-12-08" },
    conditions: ["Модели 18+", "Опыт съёмок необязателен"],
    application: { label: "Пробная заявка" },
  },
  {
    id: programEventIds.editorialCasting,
    section: "castings",
    title: "Редакционный кастинг",
    description: "Отбор моделей для серии кадров с простой стилизацией и жёстким светом.",
    location: "Алматы",
    timing: { kind: "deadline", opensOn: "2026-12-07", closesOn: "2026-12-18" },
    conditions: ["Модели 18+", "Знакомство с командой по итогам отбора"],
    application: { label: "Пробная заявка" },
  },
  {
    id: programEventIds.firstWalk,
    section: "castings",
    title: "Первый проход",
    description: "Очный отбор для подиумной группы с коротким проходом перед постановщиком.",
    location: "Караганда",
    timing: { kind: "event", startsOn: "2026-12-06", endsOn: "2026-12-07" },
    conditions: ["Модели 18+", "Подходит начинающим"],
    application: { label: "Пробная заявка", closesOn: "2026-12-04" },
  },
  {
    id: programEventIds.motionCasting,
    section: "castings",
    title: "Движение на камеру",
    description: "Онлайн-отбор участников для короткого ролика о танце и свободе движения.",
    location: "Онлайн · Казахстан",
    timing: { kind: "deadline", opensOn: "2026-12-05", closesOn: "2026-12-16" },
    conditions: ["Модели 18+", "Самопробы после первичного отбора"],
    application: { label: "Пробная заявка" },
  },
] as const satisfies readonly RunwayProgramEntry[];

export type ProgramEventId = typeof runwayEntries[number]["id"];

const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Oral",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "UTC",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function getCalendarDay(now: Date): ProgramDate {
  const parts = calendar.formatToParts(now);
  const year = parts.find(({ type }) => type === "year")?.value;
  const month = parts.find(({ type }) => type === "month")?.value;
  const day = parts.find(({ type }) => type === "day")?.value;
  return `${year}-${month}-${day}` as ProgramDate;
}

export function formatProgramDate(date: ProgramDate, endsOn?: ProgramDate) {
  const start = new Date(date + "T12:00:00Z");
  return endsOn && endsOn !== date
    ? dateFormatter.formatRange(start, new Date(endsOn + "T12:00:00Z"))
    : dateFormatter.format(start);
}

export function getProgramDates(entry: RunwayProgramEntry) {
  const { timing, application } = entry;
  if (timing.kind === "deadline") {
    return { opensOn: timing.opensOn, closesOn: timing.closesOn };
  }

  return {
    startsOn: timing.startsOn,
    endsOn: timing.endsOn,
    opensOn: application.opensOn,
    closesOn: application.closesOn ?? timing.endsOn ?? timing.startsOn,
  };
}

function asActiveRunwayEntry(entry: RunwayProgramEntry, day: ProgramDate): ActiveRunwayProgramEntry | undefined {
  const { startsOn, endsOn, opensOn, closesOn } = getProgramDates(entry);
  const lastDay = endsOn ?? startsOn ?? closesOn;
  if (day > lastDay) return;

  const canApply = (!opensOn || day >= opensOn) && day <= closesOn;
  return {
    ...entry,
    status: startsOn ? (day < startsOn ? "upcoming" : "ongoing") : (canApply ? "open" : "upcoming"),
    canApply,
  };
}

export function getRunwayProgramEntry(id: string, now = new Date()): ActiveRunwayProgramEntry | undefined {
  const entry = runwayEntries.find((candidate) => candidate.id === id);
  return entry ? asActiveRunwayEntry(entry, getCalendarDay(now)) : undefined;
}

export function getRunwayProgramDetails(id: string, now = new Date()) {
  const entry = runwayEntries.find((candidate) => candidate.id === id);
  if (!entry) return;

  const day = getCalendarDay(now);
  const active = asActiveRunwayEntry(entry, day);
  const details = programDetails[entry.id];
  const lastDay = details.schedule.reduce<ProgramDate>((latest, slot) => {
    const end = slot.endsOn ?? slot.date;
    return end > latest ? end : latest;
  }, details.schedule[0].date);
  const happeningToday = details.schedule.some((slot) => day >= slot.date && day <= (slot.endsOn ?? slot.date));
  const status: ProgramStatus = day > lastDay ? "completed" : happeningToday ? "ongoing" : active?.status ?? "upcoming";
  const { opensOn } = getProgramDates(entry);
  const applicationStatus = active?.canApply ? "open" : opensOn && day < opensOn ? "scheduled" : "closed";

  return { ...entry, details, status, applicationStatus };
}

export function getProgram(section: ProgramSection, now = new Date()) {
  const day = getCalendarDay(now);
  return runwayEntries.flatMap((entry) => {
    if (entry.section !== section) return [];
    const active = asActiveRunwayEntry(entry, day);
    return active ? [active] : [];
  });
}
