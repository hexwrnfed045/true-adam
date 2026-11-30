import { json, memberResponse, readJson } from "@/server/community-api";
import { addReport } from "@/server/community-store.mjs";

export function POST(request: Request) {
  return memberResponse(async (accountId) => {
    const { targetType, targetId, reason } = await readJson(request);
    return json({ ok: true, id: addReport(accountId, targetType, targetId, reason) }, 201);
  });
}
