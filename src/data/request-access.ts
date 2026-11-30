export type RequestAccess = "viewer" | "model" | "student" | "model-inquiry";

type AccountRoles = { roles: readonly { id: string; status: "active" | "pending" }[] };

const eligibleRoles: Record<RequestAccess, readonly string[]> = {
  viewer: ["viewer"],
  model: ["model"],
  student: ["student"],
  "model-inquiry": ["brand", "photographer"],
};

export const requestAccessMessages: Record<RequestAccess, string> = {
  viewer: "Для записи на показ нужна роль зрителя.",
  model: "Для этого отклика нужна роль модели.",
  student: "Для записи на курс нужна роль ученика.",
  "model-inquiry": "Для запроса по модели нужна роль представителя бренда или фотографа.",
};

export function getRequestAccess(account: AccountRoles | null, access: RequestAccess) {
  if (!account) return "sign-in";

  return account.roles.some(({ id, status }) => status === "active" && eligibleRoles[access].includes(id))
    ? "allowed" : "role-required";
}
