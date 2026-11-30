import { requireAdmin } from "@/lib/server/auth";
import { assertOrigin, handle, json, readJson } from "@/lib/server/http";
import { createProgramRecord, listProgramRecords, updateProgramRecord } from "@/lib/server/program";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const maximumProgramBody = 128 * 1024;

export function GET(request: Request) {
  return handle(() => {
    requireAdmin(request);
    return json({ items: listProgramRecords() });
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const admin = requireAdmin(request);
    assertOrigin(request);
    const item = createProgramRecord(admin.id, await readJson(request, maximumProgramBody));
    return json({ item }, 201);
  });
}

export function PATCH(request: Request) {
  return handle(async () => {
    const admin = requireAdmin(request);
    assertOrigin(request);
    const item = updateProgramRecord(admin.id, await readJson(request, maximumProgramBody));
    return json({ item });
  });
}
