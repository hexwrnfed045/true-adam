"use server";

import { revalidatePath } from "next/cache";
import { InvalidApplicationPortfolioError, saveApplication } from "@/server/application-store.mjs";
import { getCurrentAccount } from "@/server/session";
import { getRunwayProgramEntry } from "@/data/program";
import { getRequestAccess, requestAccessMessages } from "@/data/request-access";
import { applicationDirections } from "../application-directions";
import { readRequestContact } from "../request-fields";
import { programTargets, type ApplicationKind } from "./program-target";

export type ApplicationState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "saved"; id: string };

export async function submitApplication(
  targetId: string,
  kind: ApplicationKind,
  _previousState: ApplicationState,
  formData: FormData,
): Promise<ApplicationState> {
  const event = getRunwayProgramEntry(targetId);
  const target = event
    ? event.canApply && programTargets(event).find((option) => option.kind === kind)
    : applicationDirections.find((option) => option.targetId === targetId && option.kind === kind);
  if (!target || !(formData instanceof FormData)) {
    return { status: "error", message: "Приём заявок по этому варианту недоступен. Проверьте программу и выберите открытое мероприятие." };
  }

  try {
    const account = await getCurrentAccount();
    if (!account) return { status: "error", message: "Войдите в аккаунт, чтобы отправить обращение." };
    if (getRequestAccess(account, target.access) !== "allowed") {
      return { status: "error", message: requestAccessMessages[target.access] };
    }

    const contact = readRequestContact(formData);
    if (!contact.ok) return { status: "error", message: contact.message };
    const { name, email } = contact;
    const attaching = formData.get("attachPortfolio") === "yes";
    if (attaching && target.kind !== "application") {
      return { status: "error", message: "Портфолио можно приложить к заявке модели на участие." };
    }

    let portfolio: { name: string; bio: string; photoIds: string[] } | undefined;
    if (attaching) {
      const bio = formData.get("portfolioBio");
      const photoIds = formData.getAll("photoIds");
      if (typeof bio !== "string" || !photoIds.every((id): id is string => typeof id === "string")) {
        return { status: "error", message: "Проверьте описание и выбранные фотографии." };
      }
      portfolio = { name, bio, photoIds };
    }
    const id = saveApplication({
      targetId: target.targetId,
      targetTitle: event ? `[Демо] ${target.destination}` : target.destination,
      kind: target.kind,
      name,
      email,
    }, account.id, portfolio);
    revalidatePath("/profile");
    return { status: "saved", id };
  } catch (error) {
    if (error instanceof InvalidApplicationPortfolioError) {
      return {
        status: "error",
        message: error.reason === "photos"
          ? "Добавьте описание или выберите доступные фотографии профиля и повторите отправку."
          : "Укажите описание длиной до 1200 символов.",
      };
    }
    console.error("Failed to save a Runway Models application");
    return { status: "error", message: "Не удалось сохранить данные. Попробуйте отправить их ещё раз." };
  }
}
