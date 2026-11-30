import { requireUser } from "@/lib/server/auth";
import { addReport } from "@/lib/server/community";
import { assertOrigin, handle, json, rateLimit, readJson } from "@/lib/server/http";

export function POST(request: Request) {
  return handle(async () => {
    const user = requireUser(request);
    assertOrigin(request);
    rateLimit(`community:reports:${user.id}`, 30, 60 * 60 * 1000);
    return json({ id: addReport(user.id, await readJson(request)) }, 201);
  });
}
