import { MAX_PHOTOS } from "@/lib/validation";
import { requireUser } from "@/lib/server/auth";
import { transaction } from "@/lib/server/db";
import { ApiFailure, assertOrigin, handle, json, rateLimit, readJson } from "@/lib/server/http";
import { readPortfolioDraft, savePortfolioDraft, unpublishPortfolio } from "@/lib/server/portfolios";
import { preparePhotos, readMultipart, readPhotoIds } from "@/lib/server/uploads";
import type { PortfolioFields } from "@/types/portfolio";

export const runtime = "nodejs";

function requireModel(request: Request) {
  const user = requireUser(request);
  if (user.role !== "model") throw new ApiFailure(403, "Публичное портфолио доступно аккаунту модели.");
  return user;
}

function versionFor(userId: string, expectedUserId: unknown, value: unknown) {
  const version = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (expectedUserId !== userId || typeof version !== "number" || !Number.isSafeInteger(version) || version < 0) {
    throw new ApiFailure(409, "Сессия или версия портфолио изменились. Обновите редактор.");
  }
  return version;
}

function field(form: FormData, key: keyof PortfolioFields, max: number, min = 0) {
  const raw = form.get(key);
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value.length > max || value.length < min) {
    const details = min ? `Введите от ${min} до ${max} символов.` : `Введите не более ${max} символов.`;
    throw new ApiFailure(422, "Проверьте данные портфолио.", { [key]: details });
  }
  return value;
}

export function GET(request: Request) {
  return handle(() => json({ portfolio: readPortfolioDraft(requireModel(request).id) }));
}

export function PUT(request: Request) {
  return handle(async () => {
    assertOrigin(request);
    const user = requireModel(request);
    rateLimit(`portfolio-save:${user.id}`, 12, 60_000);
    const form = await readMultipart(request);
    const version = versionFor(user.id, form.get("expectedUserId"), form.get("expectedVersion"));
    const fields: PortfolioFields = {
      displayName: field(form, "displayName", 100, 2), city: field(form, "city", 80),
      specialty: field(form, "specialty", 100), description: field(form, "description", 1600),
    };
    const visibility = form.get("published");
    if (visibility !== "true" && visibility !== "false") throw new ApiFailure(422, "Укажите видимость портфолио.");
    const published = visibility === "true";
    const keep = readPhotoIds(form.get("keepPhotoIds") ?? undefined) ?? [];
    const total = keep.length + form.getAll("photos").length;
    if (total > MAX_PHOTOS || (published && total === 0)) {
      const details = published ? "Для публикации выберите от 1 до 3 фотографий." : "Можно сохранить до 3 фотографий.";
      throw new ApiFailure(422, details, { photos: details });
    }
    const photos = await preparePhotos(form, false);
    return json({ portfolio: transaction(() => {
      if (requireModel(request).id !== user.id) throw new ApiFailure(409, "Аккаунт изменился. Обновите редактор.");
      return savePortfolioDraft(user.id, version, fields, keep, photos, published);
    }) });
  });
}

export function PATCH(request: Request) {
  return handle(async () => {
    assertOrigin(request);
    const body = await readJson(request, 1024);
    return json({ portfolio: transaction(() => {
      const user = requireModel(request);
      const version = versionFor(user.id, body.expectedUserId, body.expectedVersion);
      return unpublishPortfolio(user.id, version);
    }) });
  });
}
