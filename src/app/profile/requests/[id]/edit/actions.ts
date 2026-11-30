"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readInquiryMessage, readRequestContact } from "@/app/request-fields";
import {
  getAccountRequestForEdit,
  InvalidApplicationPortfolioError,
  updateAccountRequest,
} from "@/server/application-store.mjs";
import { getCurrentAccount } from "@/server/session";

export type RequestEditState =
  | { status: "idle" }
  | { status: "conflict" }
  | { status: "error"; message: string };

export async function saveRequestEdit(
  id: string,
  _previous: RequestEditState,
  fields: FormData,
): Promise<RequestEditState> {
  const account = await getCurrentAccount();
  if (!account) redirect("/login");
  if (!(fields instanceof FormData)) {
    return { status: "error", message: "Проверьте поля формы и повторите отправку." };
  }

  const revisionValue = fields.get("revision");
  if (typeof revisionValue !== "string" || !/^\d{1,16}$/.test(revisionValue)) return { status: "conflict" };
  const revision = Number(revisionValue);
  if (!Number.isSafeInteger(revision)) return { status: "conflict" };

  const contact = readRequestContact(fields);
  if (!contact.ok) return { status: "error", message: contact.message };

  try {
    const request = getAccountRequestForEdit(account.id, id);
    if (!request) return { status: "error", message: "Заявка недоступна." };
    if (request.status !== "submitted") return { status: "conflict" };
    if (request.revision !== revision) return { status: "conflict" };
    const changes: Parameters<typeof updateAccountRequest>[3] = { name: contact.name, email: contact.email };
    const canEditPortfolio = request.kind === "application" || Boolean(request.portfolio);

    if (request.kind === "model-inquiry") {
      const message = readInquiryMessage(fields);
      if (!message.ok) return { status: "error", message: message.message };
      changes.message = message.message;
    } else if (canEditPortfolio && fields.get("attachPortfolio") === "yes") {
      const bio = fields.get("portfolioBio");
      const retainedPhotoIds = fields.getAll("retainedPhotoIds");
      const photoIds = fields.getAll("photoIds");
      if (typeof bio !== "string" || bio.trim().length > 1200) {
        return { status: "error", message: "Укажите описание длиной до 1200 символов." };
      }
      if (!retainedPhotoIds.every((value): value is string => typeof value === "string")
        || !photoIds.every((value): value is string => typeof value === "string")) {
        return { status: "error", message: "Проверьте выбранные фотографии." };
      }
      if (!bio.trim() && !retainedPhotoIds.length && !photoIds.length) {
        return { status: "error", message: "Добавьте описание или выберите хотя бы один кадр для портфолио." };
      }
      changes.portfolio = { bio, retainedPhotoIds, photoIds };
    } else if (canEditPortfolio) {
      changes.portfolio = null;
    }

    const result = updateAccountRequest(account.id, id, revision, changes);
    if (result === "conflict") return { status: "conflict" };
    if (result === "missing") return { status: "error", message: "Заявка недоступна." };
  } catch (error) {
    if (error instanceof InvalidApplicationPortfolioError) {
      return {
        status: "error",
        message: error.reason === "photos"
          ? "Проверьте выбранные фотографии и повторите отправку."
          : "Укажите описание длиной до 1200 символов.",
      };
    }
    console.error("Failed to update a Runway Models request");
    return { status: "error", message: "Не удалось сохранить изменения. Попробуйте ещё раз." };
  }

  const requestPathId = encodeURIComponent(id);
  revalidatePath("/profile");
  revalidatePath(`/profile/requests/${requestPathId}`);
  revalidatePath(`/profile/requests/${requestPathId}/edit`);
  redirect(`/profile?tab=requests&updated=${requestPathId}#request-${requestPathId}`);
}
