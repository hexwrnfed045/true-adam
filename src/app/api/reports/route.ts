import { getRunwayProgramDetails } from "@/data/program";
import { AdminError } from "@/server/admin-account-store.mjs";
import { json, memberResponse, readJson } from "@/server/community-api";
import { addEventReport, addReport } from "@/server/community-store.mjs";

export function POST(request: Request) {
  return memberResponse(async (accountId) => {
    const { targetType, targetId, reason, description } = await readJson(request);
    if (targetType === "event") {
      const entry = typeof targetId === "string" ? getRunwayProgramDetails(targetId) : undefined;
      if (!entry) throw new AdminError(404, "Мероприятие не найдено.");
      return json({ ok: true, id: addEventReport(accountId, entry, reason, description) }, 201);
    }
    return json({ ok: true, id: addReport(accountId, targetType, targetId, reason) }, 201);
  });
}
