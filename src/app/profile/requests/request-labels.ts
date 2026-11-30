import { applicationDirections } from "@/app/application-directions";
import type { AccountRequestStatus } from "@/server/application-store.mjs";

type RequestType = { kind: string; targetId: string };

export function getRequestTypeLabel({ kind, targetId }: RequestType) {
  if (kind === "registration") {
    return applicationDirections.some((direction) => direction.kind === "registration" && direction.targetId === targetId)
      ? "Запись на обучение"
      : "Запись зрителя";
  }
  if (kind === "application") return "Заявка модели";
  if (kind === "model-inquiry") return "Запрос по модели";
  return "Обращение";
}

export function getRequestStatusLabel(kind: string, status: AccountRequestStatus) {
  if (status === "accepted") return kind === "registration" ? "Подтверждена" : "Принята";
  if (status === "rejected") return "Отклонена";
  if (kind === "registration") return status === "withdrawn" ? "Отменена" : "Ожидает подтверждения";
  if (kind === "model-inquiry" || kind === "inquiry") return status === "withdrawn" ? "Отозвано" : "Отправлено";
  return status === "withdrawn" ? "Отозвана" : "Отправлена";
}
