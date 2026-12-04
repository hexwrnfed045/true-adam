import { randomUUID } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import path from "node:path";
import { courses, type Course } from "@/data/courses";
import { events, type RunwayEvent } from "@/data/events";
import { isValidDate } from "@/lib/validation";
import type { ProgramKind, ProgramRecord } from "@/types/program";
import { assertActiveAdmin } from "./auth";
import { database, transaction } from "./db";
import { ApiFailure } from "./http";
import { notifyEventChange } from "./notifications";

type ProgramRow = { kind: ProgramKind; id: string; data: string; archived: number; updated_at: string };
type Fields = Record<string, unknown>;

const eventTypes = ["Показ", "Кастинг", "Съёмка"] as const satisfies readonly RunwayEvent["type"][];
const eventStatuses = ["Открыт набор", "Закрыто", "Отменено", "Завершено"] as const satisfies readonly RunwayEvent["status"][];
const imagePath = /^\/images\/(?:[a-z0-9_-][a-z0-9_.-]*\/)*[a-z0-9_-][a-z0-9_.-]*\.(?:avif|gif|jpe?g|png|webp)$/i;
const seeds: ProgramRecord[] = [
  ...events.map(data => ({ kind: "event" as const, data, archived: false, updatedAt: null })),
  ...courses.map(data => ({ kind: "course" as const, data, archived: false, updatedAt: null })),
];

function rowRecord(row: ProgramRow): ProgramRecord {
  const meta = { archived: row.archived === 1, updatedAt: row.updated_at };
  return row.kind === "event"
    ? { ...meta, kind: "event", data: JSON.parse(row.data) as RunwayEvent }
    : { ...meta, kind: "course", data: JSON.parse(row.data) as Course };
}

export function listProgramRecords(): ProgramRecord[] {
  const records = new Map(seeds.map(item => [`${item.kind}:${item.data.id}`, item]));
  const rows = database().prepare("SELECT kind,id,data,archived,updated_at FROM program_entries ORDER BY rowid")
    .all() as ProgramRow[];
  for (const row of rows) records.set(`${row.kind}:${row.id}`, rowRecord(row));
  return [...records.values()];
}

function findProgramRecord(kind: ProgramKind, id: string): ProgramRecord | undefined {
  const row = database().prepare("SELECT kind,id,data,archived,updated_at FROM program_entries WHERE kind=? AND id=?")
    .get(kind, id) as ProgramRow | undefined;
  return row ? rowRecord(row) : seeds.find(item => item.kind === kind && item.data.id === id);
}

export function listProgramEvents(): RunwayEvent[] {
  return listProgramRecords().flatMap(item => item.kind === "event" && !item.archived ? [item.data] : []);
}

export function listProgramCourses(): Course[] {
  return listProgramRecords().flatMap(item => item.kind === "course" && !item.archived ? [item.data] : []);
}

export function findProgramEvent(id: string | null | undefined, includeArchived = false): RunwayEvent | undefined {
  const item = id ? findProgramRecord("event", id) : undefined;
  if (item?.kind === "event" && (includeArchived || !item.archived)) return item.data;
}

export function findProgramCourse(id: string | null | undefined, includeArchived = false): Course | undefined {
  const item = id ? findProgramRecord("course", id) : undefined;
  if (item?.kind === "course" && (includeArchived || !item.archived)) return item.data;
}

function invalid(field: string, message: string): never {
  throw new ApiFailure(422, message, { [field]: message });
}

function text(input: Fields, key: string, label: string, max: number) {
  const field = input[key];
  const value = typeof field === "string" ? field.trim() : "";
  if (!value || value.length > max) invalid(key, `Заполните поле «${label}». Максимум ${max} символов.`);
  return value;
}

function list(input: Fields, key: string, label: string): string[] {
  const value = input[key];
  if (!Array.isArray(value) || value.length > 20 || value.some(item => typeof item !== "string" || !item.trim() || item.trim().length > 300)) {
    invalid(key, `Поле «${label}» должно содержать не более 20 строк до 300 символов каждая.`);
  }
  return value.map(item => item.trim());
}

function choice<T extends string>(input: Fields, key: string, label: string, options: readonly T[]): T {
  const selected = options.find(option => option === input[key]);
  if (selected === undefined) invalid(key, `Выберите значение поля «${label}» из списка.`);
  return selected;
}

function day(input: Fields, key: string, label: string) {
  const value = text(input, key, label, 10);
  if (value.startsWith("0000") || !isValidDate(value)) {
    invalid(key, `Укажите корректную дату в поле «${label}».`);
  }
  return value;
}

function image(input: Fields) {
  const value = text(input, "image", "Изображение", 200);
  if (!value.startsWith("/images/") || !imagePath.test(value)) invalid("image", "Укажите путь к изображению в папке /images/.");
  let exists = false;
  try {
    const directory = realpathSync(path.resolve(process.cwd(), "public", "images"));
    const file = realpathSync(path.join(directory, value.slice("/images/".length)));
    const relative = path.relative(directory, file);
    exists = Boolean(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative) && statSync(file).isFile();
  } catch {
    // Missing or unreadable files are not valid image choices.
  }
  if (!exists) invalid("image", "Изображение по этому пути не найдено в папке /images/.");
  return value;
}

function recordData(kind: ProgramKind, id: string, value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid("data", "Заполните данные записи программы.");
  const input = value as Fields;
  const base = {
    id,
    title: text(input, "title", "Название", 160),
    date: day(input, "date", "Дата"),
    image: image(input),
    description: text(input, "description", "Описание", 4000),
  };
  if (kind === "course") {
    if (input.registrationClosed !== undefined && typeof input.registrationClosed !== "boolean") {
      invalid("registrationClosed", "Укажите, закрыта ли запись на курс.");
    }
    const data: Course = {
      ...base,
      duration: text(input, "duration", "Продолжительность", 120),
      price: text(input, "price", "Цена", 100),
      teacher: text(input, "teacher", "Преподаватель", 160),
      format: text(input, "format", "Формат", 200),
      program: list(input, "program", "Программа"),
      schedule: list(input, "schedule", "Расписание"),
      registrationClosed: input.registrationClosed === true,
    };
    return { kind, data };
  }

  const deadline = day(input, "deadline", "Срок подачи заявки");
  if (deadline > base.date) invalid("deadline", "Срок подачи заявки должен быть не позднее даты события.");
  const time = text(input, "time", "Время", 5);
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) invalid("time", "Укажите время в формате ЧЧ:ММ.");
  const type = choice(input, "type", "Тип события", eventTypes);
  const { openToPublic, seats } = input;
  if (typeof openToPublic !== "boolean") invalid("openToPublic", "Укажите, доступна ли запись зрителям.");
  if (typeof seats !== "number" || !Number.isInteger(seats) || seats < 0 || seats > 10000) {
    invalid("seats", "Укажите целое число зрительских мест от 0 до 10000.");
  }
  if (type !== "Показ" && openToPublic) invalid("openToPublic", "Зрительская запись доступна только для показов.");
  if (type !== "Показ" && seats !== 0) invalid("seats", "Зрительские места доступны только для показов.");
  if (openToPublic && seats === 0) invalid("seats", "Для зрительской записи укажите хотя бы одно место.");
  const data: RunwayEvent = {
    ...base,
    type,
    deadline,
    time,
    openToPublic,
    seats,
    city: text(input, "city", "Город", 100),
    venue: text(input, "venue", "Площадка", 200),
    organizer: text(input, "organizer", "Организатор", 160),
    status: choice(input, "status", "Статус", eventStatuses),
    requirements: list(input, "requirements", "Требования"),
  };
  return { kind, data };
}

function programKind(value: unknown): ProgramKind {
  if (value !== "event" && value !== "course") invalid("kind", "Выберите событие или курс.");
  return value;
}

function requireAvailableSeats(event: RunwayEvent) {
  const { reserved } = database().prepare(`
    SELECT COUNT(*) AS reserved FROM applications
    WHERE type='viewer' AND target_id=? AND status IN ('submitted','reviewing','accepted')
  `).get(event.id) as { reserved: number };
  if (reserved && (event.type !== "Показ" || event.seats < reserved)) {
    throw new ApiFailure(409, `Зрители уже зарезервировали места (${reserved}). Сохраните тип «Показ» и не уменьшайте число мест ниже занятых.`);
  }
}

function saveRecord(actorId: string, record: ProgramRecord, action: "created" | "updated" | "archived" | "restored") {
  const db = database();
  db.prepare(`
    INSERT INTO program_entries(kind,id,data,archived,updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data,archived=excluded.archived,updated_at=excluded.updated_at
  `).run(record.kind, record.data.id, JSON.stringify(record.data), record.archived ? 1 : 0, record.updatedAt);
  db.prepare("INSERT INTO audit_log(actor_id,action,target_id,at,details) VALUES(?,?,?,?,?)")
    .run(actorId, `program.${record.kind}.${action}`, record.data.id, record.updatedAt, record.data.title);
  return record;
}

export function createProgramRecord(actorId: string, input: Fields) {
  const kind = programKind(input.kind);
  if (input.archived !== undefined && typeof input.archived !== "boolean") {
    invalid("archived", "Укажите, нужно ли поместить запись в архив.");
  }
  return transaction(() => {
    assertActiveAdmin(actorId);
    const record = recordData(kind, randomUUID(), input.data);
    return saveRecord(actorId, { ...record, archived: input.archived === true, updatedAt: new Date().toISOString() }, "created");
  });
}

export function updateProgramRecord(actorId: string, input: Fields) {
  const kind = programKind(input.kind);
  const { action, id, expectedUpdatedAt } = input;
  if (typeof id !== "string" || !id || id.length > 100) invalid("id", "Укажите запись программы.");
  if (action !== "update" && action !== "archive" && action !== "restore") invalid("action", "Неизвестное действие.");
  return transaction(() => {
    assertActiveAdmin(actorId);
    const current = findProgramRecord(kind, id);
    if (!current) throw new ApiFailure(404, "Запись программы не найдена.");
    if (current.updatedAt !== expectedUpdatedAt) {
      throw new ApiFailure(409, "Запись уже изменилась. Обновите данные перед сохранением.");
    }
    const updatedAt = new Date(Math.max(Date.now(), current.updatedAt ? Date.parse(current.updatedAt) + 1 : 0)).toISOString();
    if (action === "update") {
      const record = recordData(kind, id, input.data);
      if (record.kind === "event") requireAvailableSeats(record.data);
      const updated = saveRecord(actorId, { ...record, archived: current.archived, updatedAt }, "updated");
      if (current.kind === "event" && updated.kind === "event" && !updated.archived) {
        const previous = current.data;
        const next = updated.data;
        if (next.status === "Отменено" && previous.status !== next.status) {
          notifyEventChange(id, next.title, "event_canceled", updatedAt);
        } else if (next.status !== "Отменено" && (
          previous.status === "Отменено" || previous.date !== next.date || previous.time !== next.time ||
          previous.deadline !== next.deadline || previous.city !== next.city || previous.venue !== next.venue
        )) {
          notifyEventChange(id, next.title, "event_updated", updatedAt);
        }
      }
      return updated;
    }
    const archived = action === "archive";
    if (current.archived === archived) return current;
    const updated = saveRecord(actorId, { ...current, archived, updatedAt }, archived ? "archived" : "restored");
    if (updated.kind === "event") {
      const notice = archived ? "event_archived" : updated.data.status === "Отменено" ? "event_canceled" : "event_updated";
      notifyEventChange(id, updated.data.title, notice, updatedAt);
    }
    return updated;
  });
}
