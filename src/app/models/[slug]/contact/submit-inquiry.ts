"use server";

import { revalidatePath } from "next/cache";
import { models } from "@/data/models";
import { getRequestAccess, requestAccessMessages } from "@/data/request-access";
import { saveModelInquiry } from "@/server/application-store.mjs";
import { getCurrentAccount } from "@/server/session";
import { readInquiryMessage, readRequestContact } from "@/app/request-fields";

export type InquiryState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "saved"; id: string };

const requestIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export async function submitInquiry(
  slug: string,
  requestId: string,
  _previousState: InquiryState,
  formData: FormData,
): Promise<InquiryState> {
  const model = models.find((entry) => entry.slug === slug);
  if (!model || typeof requestId !== "string" || !requestIdPattern.test(requestId)) {
    return { status: "error", message: "Откройте форму из каталога моделей и отправьте сообщение снова." };
  }

  if (!(formData instanceof FormData)) {
    return { status: "error", message: "Проверьте поля формы и отправьте сообщение снова." };
  }

  try {
    const account = await getCurrentAccount();
    if (!account) return { status: "error", message: "Войдите в аккаунт, чтобы отправить запрос." };
    if (getRequestAccess(account, "model-inquiry") !== "allowed") {
      return { status: "error", message: requestAccessMessages["model-inquiry"] };
    }

    const contact = readRequestContact(formData);
    if (!contact.ok) return { status: "error", message: contact.message };
    const inquiry = readInquiryMessage(formData);
    if (!inquiry.ok) return { status: "error", message: inquiry.message };
    const { name, email } = contact;
    const { message } = inquiry;

    const id = saveModelInquiry({ modelSlug: model.slug, modelName: model.name, name, email, message, requestId }, account.id);
    revalidatePath("/profile");
    return { status: "saved", id };
  } catch {
    console.error("Failed to save a Runway Models inquiry");
    return { status: "error", message: "Не удалось сохранить сообщение. Попробуйте отправить его ещё раз." };
  }
}
