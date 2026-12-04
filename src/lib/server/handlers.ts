import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { validateRegister, validateLogin, validateProfile, validatePasswordChange, validateApplicationFields, APPLICATION_STATUSES, APPLICATION_TYPES } from "@/lib/validation";
import { models } from "@/data/models";
import { canModerate, isUserRole } from "@/lib/roles";
import type { ApplicationStatus, ApplicationType, User } from "@/types/api";
import { applicationById, applicationTemplate, createApplication, currentApplicationEditReason, editApplication, idempotentApplication, listApplications, privatePhoto, reviewApplication, validateApplicationTarget, withdrawApplication } from "./applications";
import { createSession, deleteSession, hashPassword, ownUser, publicUser, requireAdmin, requireModerator, requireUser, sessionCookie, sessionUser, updateUserBlock, updateUserRole, userByEmail, userById, verifyPassword } from "./auth";
import { database, transaction, uploadsDirectory } from "./db";
import { ApiFailure, assertOrigin, digest, handle, json, rateLimit, readJson, validated } from "./http";
import { applicationFingerprint, assertPhotoCount, preparePhotos, prepareSavedPhotos, readMultipart, readPhotoIds } from "./uploads";
import { findOrganizerEvent } from "./organizers";

type IdContext = { params: Promise<{ id: string }> };
const minute = 60_000;
function mutation(request: Request, user?: User) { assertOrigin(request); if (user) rateLimit(`mutation:${user.id}`, 60, minute); }
export function authMe(request: Request) { return handle(() => json({ user: sessionUser(request) })); }
export function authRegister(request: Request) { return handle(async () => {
  mutation(request); rateLimit("registration:local", 20, 60 * minute); const input = validated(validateRegister(await readJson(request)));
  if (userByEmail(input.email)) throw new ApiFailure(409, "Аккаунт с этим email уже существует.", { email: "Используйте вход или другой email." });
  const passwordHash = await hashPassword(input.password);
  const result = transaction(() => { if (userByEmail(input.email)) throw new ApiFailure(409, "Аккаунт с этим email уже существует."); const id = randomUUID(); database().prepare("INSERT INTO users(id,name,email,password_hash,city,role,created_at) VALUES(?,?,?,?,?,?,?)").run(id, input.name, input.email, passwordHash, input.city, input.role ?? "viewer", new Date().toISOString()); return { user: ownUser(userById(id)!), token: createSession(id, request) }; });
  return json({ user: result.user }, 201, { "Set-Cookie": sessionCookie(request, result.token) });
}); }
export function authLogin(request: Request) { return handle(async () => {
  mutation(request); rateLimit("login:local", 120, 15 * minute); const input = validated(validateLogin(await readJson(request))); rateLimit(`login:${digest(input.email)}`, 12, 15 * minute);
  const row = userByEmail(input.email); const valid = await verifyPassword(input.password, row?.password_hash);
  if (!row || !valid) throw new ApiFailure(401, "Неверный email или пароль.");
  const result = transaction(() => {
    const current = userById(row.id);
    if (!current || current.email !== row.email || current.password_hash !== row.password_hash) {
      throw new ApiFailure(401, "Неверный email или пароль.");
    }
    return { user: ownUser(current), token: createSession(current.id, request) };
  });
  return json({ user: result.user }, 200, { "Set-Cookie": sessionCookie(request, result.token) });
}); }
export function authLogout(request: Request) { return handle(() => { mutation(request); deleteSession(request); return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(request, null) }); }); }
export function profileUpdate(request: Request) { return handle(async () => {
  const user = requireUser(request);
  mutation(request, user);
  const body = await readJson(request);
  const input = validated(validateProfile(body));
  const current = userById(user.id)!;
  const newEmail = input.email !== current.email ? input.email : undefined;
  if (newEmail !== undefined) {
    const password = body.currentPassword;
    if (typeof password !== "string" || !password || password.length > 128) {
      throw new ApiFailure(422, "Подтвердите смену email текущим паролем.", { currentPassword: "Введите текущий пароль." });
    }
    rateLimit(`password:${user.id}`, 10, 60 * minute);
    if (!(await verifyPassword(password, current.password_hash))) {
      throw new ApiFailure(422, "Текущий пароль неверен.", { currentPassword: "Проверьте текущий пароль." });
    }
  }
  const updated = transaction(() => {
    const latest = userById(user.id)!;
    if (latest.is_blocked) throw new ApiFailure(403, "Ваш аккаунт заблокирован.");
    if (newEmail !== undefined) {
      if (latest.email !== current.email || latest.password_hash !== current.password_hash) {
        throw new ApiFailure(409, "Данные для входа изменились. Обновите страницу и повторите попытку.");
      }
      if (userByEmail(newEmail)) throw new ApiFailure(409, "Аккаунт с этим email уже существует.", { email: "Укажите другой email." });
    }
    database().prepare(`
      UPDATE users
      SET name=?, city=?, email=?, phone=?, birth_date=?, height=?, chest=?, waist=?, hips=?, experience=?
      WHERE id=?
    `).run(
      input.name, input.city, newEmail ?? latest.email, input.phone ?? latest.phone, input.birthDate ?? latest.birth_date,
      input.height === undefined ? latest.height : input.height,
      input.chest === undefined ? latest.chest : input.chest,
      input.waist === undefined ? latest.waist : input.waist,
      input.hips === undefined ? latest.hips : input.hips,
      input.experience ?? latest.experience, user.id,
    );
    return ownUser(userById(user.id)!);
  });
  return json({ user: updated });
}); }
export function authPassword(request: Request) { return handle(async () => {
  const user = requireUser(request); mutation(request, user); rateLimit(`password:${user.id}`, 10, 60 * minute); const input = validated(validatePasswordChange(await readJson(request)));
  if (!(await verifyPassword(input.currentPassword, userById(user.id)!.password_hash))) throw new ApiFailure(422, "Текущий пароль неверен.", { currentPassword: "Проверьте текущий пароль." }); const passwordHash = await hashPassword(input.newPassword);
  const token = transaction(() => { database().prepare("UPDATE users SET password_hash=? WHERE id=?").run(passwordHash, user.id); database().prepare("DELETE FROM sessions WHERE user_id=?").run(user.id); return createSession(user.id, request); });
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(request, token) });
}); }
export function applicationsGet(request: Request) { return handle(() => { const user = requireUser(request); return json({ applications: listApplications(user.id) }); }); }
export function applicationGet(request: Request, context: IdContext) { return handle(async () => { const user = requireUser(request); const { id } = await context.params; const application = applicationById(id); if (!application || application.userId !== user.id) throw new ApiFailure(404, "Заявка не найдена."); return json({ application }); }); }
export function applicationTemplateGet(request: Request) { return handle(() => {
  const user = requireUser(request);
  const type = new URL(request.url).searchParams.get("type") || "model";
  if (!APPLICATION_TYPES.includes(type as ApplicationType)) throw new ApiFailure(422, "Выберите тип заявки.", { type: "Неизвестный тип заявки." });
  return json({ application: applicationTemplate(user.id, type as ApplicationType) });
}); }
function multipartFields(form: FormData) {
  const fields: Record<string, unknown> = {};
  for (const [key, value] of form.entries()) {
    if (key === "photos") continue;
    if (typeof value !== "string" || fields[key] !== undefined) throw new ApiFailure(422, "Некорректные поля формы.");
    fields[key] = value;
  }
  return fields;
}
export function applicationsPost(request: Request) { return handle(async () => {
  const user = requireUser(request); mutation(request, user); const form = await readMultipart(request); const fields = multipartFields(form);
  const input = validated(validateApplicationFields(fields)); if (input.email !== user.email) throw new ApiFailure(422, "Email заявки должен совпадать с email вашего аккаунта.", { email: "Используйте email аккаунта." });
  const photoIds = readPhotoIds(fields.photoIds) ?? [];
  assertPhotoCount(photoIds.length + form.getAll("photos").length, input.type === "model");
  const fingerprint = await applicationFingerprint(input, form, photoIds);
  const previous = idempotentApplication(user.id, input.idempotencyKey, fingerprint); if (previous) { if (previous.type !== input.type || previous.targetId !== input.targetId || previous.modelId !== input.modelId) throw new ApiFailure(409, "Идентификатор отправки уже использован. Обновите форму."); return json({ application: previous }); }
  rateLimit(`application:${user.id}`, 30, 60 * minute); validateApplicationTarget(input); const savedPhotos = prepareSavedPhotos(user.id, photoIds); const photos = [...savedPhotos, ...await preparePhotos(form, false)]; const result = createApplication(user, input, photos, fingerprint); return json({ application: result.application }, result.repeated ? 200 : 201);
}); }
export function applicationPatch(request: Request, context: IdContext) { return handle(async () => {
  const user = requireUser(request); mutation(request, user); const { id } = await context.params;
  const current = applicationById(id);
  if (!current || current.userId !== user.id) throw new ApiFailure(404, "Заявка не найдена.");
  const multipart = request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data;");
  const form = multipart ? await readMultipart(request) : new FormData();
  const body = multipart ? multipartFields(form) : await readJson(request);
  if (body.action === "withdraw") return json({ application: withdrawApplication(user, id) });
  if (body.action !== "edit") throw new ApiFailure(422, "Допустимые действия: редактировать или отозвать заявку.");
  if (typeof body.expectedUpdatedAt !== "string" || body.expectedUpdatedAt !== current.updatedAt) throw new ApiFailure(409, "Заявка уже изменилась. Обновите данные перед редактированием.");
  const unavailable = currentApplicationEditReason(current);
  if (unavailable) throw new ApiFailure(409, unavailable);
  for (const field of ["status", "userId", "user_id", "role", "adminNote", "admin_note", "id", "reference", "createdAt", "updatedAt"]) {
    if (body[field] !== undefined) throw new ApiFailure(422, "Служебные поля заявки изменять нельзя.");
  }
  for (const field of ["type", "targetId", "modelId"] as const) {
    if (body[field] !== undefined && (body[field] || null) !== (current[field] || null)) throw new ApiFailure(422, "Тип и выбранный проект отправленной заявки изменить нельзя.", { [field]: "Для другого проекта создайте новую заявку." });
  }
  if (body.email !== undefined && (typeof body.email !== "string" || body.email.trim().toLowerCase() !== user.email)) throw new ApiFailure(422, "Используйте текущий email аккаунта.", { email: "Email заявки должен совпадать с аккаунтом." });
  const fields: Record<string, unknown> = {
    type: current.type, targetId: current.targetId ?? "", modelId: current.modelId ?? "", email: user.email,
    name: current.name, phone: current.phone, city: current.city,
    age: current.age == null ? "" : String(current.age), height: current.height == null ? "" : String(current.height),
    measurements: current.measurements, description: current.description, projectType: current.projectType, projectDate: current.projectDate,
    consent: body.consent, idempotencyKey: randomUUID(),
  };
  for (const field of ["name", "phone", "city", "age", "height", "measurements", "description", "projectType", "projectDate"]) {
    if (body[field] === undefined) continue;
    const value = body[field];
    if (["age", "height"].includes(field) && (typeof value === "number" || value === null)) fields[field] = value === null ? "" : String(value);
    else if (typeof value === "string") fields[field] = value;
    else throw new ApiFailure(422, "Некорректное значение поля.", { [field]: "Проверьте значение." });
  }
  const input = validated(validateApplicationFields(fields));
  const retainedPhotoIds = readPhotoIds(body.photoIds);
  const retained = retainedPhotoIds ?? current.photos.map(photo => photo.id);
  if (retained.some(photoId => !current.photos.some(photo => photo.id === photoId))) throw new ApiFailure(422, "Сохранить можно только фотографии этой заявки.", { photos: "Выберите фотографии редактируемой заявки." });
  assertPhotoCount(retained.length + form.getAll("photos").length, current.type === "model");
  const photos = await preparePhotos(form, false);
  return json({ application: editApplication(user, id, body.expectedUpdatedAt, input, retainedPhotoIds, photos) });
}); }
export function uploadGet(request: Request, context: IdContext) { return handle(async () => {
  const { id } = await context.params;
  const user = requireUser(request);
  const photo = privatePhoto(id);
  if (!photo || !/^[a-f0-9-]{36}\.jpg$/.test(photo.file_name)) throw new ApiFailure(404, "Фотография не найдена.");
  const organizer = user.role === "organizer" && findOrganizerEvent(user.id, photo.target_id, photo.application_type);
  if (photo.user_id !== user.id && !canModerate(user.role) && !organizer) throw new ApiFailure(404, "Фотография не найдена.");
  let data: Buffer; try { data = readFileSync(path.join(uploadsDirectory(), photo.file_name)); } catch { throw new ApiFailure(404, "Фотография не найдена."); }
  return new Response(new Uint8Array(data), { headers: { "Content-Type": photo.content_type, "Content-Length": String(data.length), "X-Content-Type-Options": "nosniff", "Content-Disposition": `inline; filename="${photo.id}.jpg"`, "Cache-Control": "private, no-store" } });
}); }
export function favoritesGet(request: Request) { return handle(() => { const user = requireUser(request); const ids = (database().prepare("SELECT model_id FROM favorites WHERE user_id=? ORDER BY rowid").all(user.id) as { model_id: string }[]).map(item => item.model_id); return json({ ids, userId: user.id }); }); }
export function favoritesPut(request: Request) { return handle(async () => {
  const user = requireUser(request); mutation(request, user); const body = await readJson(request); if (body.expectedUserId !== undefined && body.expectedUserId !== user.id) throw new ApiFailure(409, "Аккаунт изменился в другой вкладке. Обновите страницу перед сохранением избранного."); const known = new Set(models.map(model => model.id)); if (!Array.isArray(body.ids) || body.ids.length > 100 || body.ids.some(id => typeof id !== "string" || !known.has(id))) throw new ApiFailure(422, "Некорректный список избранного.", { ids: "Выберите модели из каталога." }); const ids = [...new Set(body.ids)] as string[];
  transaction(() => { const db = database(); db.prepare("DELETE FROM favorites WHERE user_id=?").run(user.id); const insert = db.prepare("INSERT INTO favorites(user_id,model_id) VALUES(?,?)"); for (const id of ids) insert.run(user.id, id); }); return json({ ids });
}); }
export function adminApplicationsGet(request: Request) { return handle(() => { requireModerator(request); const query = new URL(request.url).searchParams; let applications = listApplications(); const status = query.get("status"); const type = query.get("type"); const search = (query.get("q") || "").trim().toLowerCase(); if (status) applications = applications.filter(item => item.status === status); if (type) applications = applications.filter(item => item.type === type); if (search) applications = applications.filter(item => `${item.name} ${item.email} ${item.reference} ${item.title}`.toLowerCase().includes(search)); return json({ applications }); }); }
export function adminApplicationPatch(request: Request, context: IdContext) { return handle(async () => {
  const admin = requireModerator(request); mutation(request, admin); const { id } = await context.params; const body = await readJson(request); const status = body.status as ApplicationStatus; const note = typeof body.note === "string" ? body.note.trim() : "";
  if (typeof body.expectedUpdatedAt !== "string" || !body.expectedUpdatedAt) throw new ApiFailure(409, "Обновите анкету перед рассмотрением.");
  if (!APPLICATION_STATUSES.includes(status) || !["reviewing", "accepted", "rejected", "waiting"].includes(status)) throw new ApiFailure(422, "Выберите допустимый статус.", { status: "На рассмотрении, принята, отклонена или лист ожидания." }); if (note.length > 2000) throw new ApiFailure(422, "Примечание — не более 2000 символов.", { note: "Сократите примечание." }); return json({ application: reviewApplication(admin, id, status, note, body.expectedUpdatedAt) });
}); }
const usersPerPage = 20;
const adminUserOrders = new Map([
  ["newest", "created_at DESC,id DESC"],
  ["oldest", "created_at ASC,id ASC"],
  ["name-asc", "runway_user_search(name) ASC,created_at DESC,id DESC"],
  ["name-desc", "runway_user_search(name) DESC,created_at DESC,id DESC"],
]);
export function adminUsersGet(request: Request) { return handle(() => {
  requireAdmin(request);
  const db = database();
  const query = new URL(request.url).searchParams;
  type UserRow = Parameters<typeof publicUser>[0];

  if (!["q", "role", "status", "sort", "page"].some(key => query.has(key))) {
    const users = db.prepare("SELECT * FROM users ORDER BY created_at DESC,id DESC").all() as unknown as UserRow[];
    return json({ users: users.map(publicUser) });
  }

  const conditions: string[] = [];
  const args: (string | number)[] = [];
  const search = query.get("q")?.trim().slice(0, 200).toLowerCase();
  const sort = query.get("sort") || "newest";
  const order = adminUserOrders.get(sort);
  if (!order) throw new ApiFailure(422, "Некорректная сортировка пользователей.");
  if (search || sort.startsWith("name-")) {
    db.function("runway_user_search", { deterministic: true }, (value) => typeof value === "string" ? value.toLowerCase() : "");
  }
  if (search) {
    conditions.push("(instr(runway_user_search(name), ?) > 0 OR instr(lower(email), ?) > 0)");
    args.push(search, search);
  }
  const role = query.get("role");
  if (role === "user") {
    conditions.push("role<>'admin'");
  } else if (role && role !== "all") {
    if (!isUserRole(role)) throw new ApiFailure(422, "Некорректная роль.");
    conditions.push("role=?");
    args.push(role);
  }
  const status = query.get("status");
  if (status && status !== "all") {
    if (status !== "active" && status !== "blocked") throw new ApiFailure(422, "Некорректный статус пользователя.");
    conditions.push("is_blocked=?");
    args.push(status === "blocked" ? 1 : 0);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { total } = db.prepare(`SELECT COUNT(*) AS total FROM users ${where}`).get(...args) as { total: number };
  const totalPages = Math.max(1, Math.ceil(total / usersPerPage));
  const requested = Number(query.get("page"));
  const page = Number.isSafeInteger(requested) ? Math.max(1, Math.min(requested, totalPages)) : 1;
  const users = db.prepare(`SELECT * FROM users ${where} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(...args, usersPerPage, (page - 1) * usersPerPage) as unknown as UserRow[];
  return json({ users: users.map(publicUser), page, total, totalPages });
}); }
export function adminUserPatch(request: Request, context: IdContext) { return handle(async () => {
  const admin = requireAdmin(request);
  mutation(request, admin);
  const { id } = await context.params;
  const { action, reason, role } = await readJson(request);
  if (action === "block") {
    const blockReason = typeof reason === "string" ? reason : "";
    return json({ user: transaction(() => updateUserBlock(admin.id, id, blockReason)) });
  }
  if (action === "unblock") {
    return json({ user: transaction(() => updateUserBlock(admin.id, id, null)) });
  }
  if (action !== undefined) throw new ApiFailure(422, "Неизвестное действие.");
  if (!isUserRole(role)) throw new ApiFailure(422, "Некорректная роль.");
  return json({ user: transaction(() => updateUserRole(admin.id, id, role)) });
}); }
export function healthGet() { return handle(() => { database().prepare("SELECT 1").get(); return json({ ok: true }); }); }
