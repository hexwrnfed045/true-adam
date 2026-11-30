import { requireUser } from "@/lib/server/auth";
import { addPost, listFeed } from "@/lib/server/community";
import { assertOrigin, handle, json, rateLimit, readJson } from "@/lib/server/http";

export function GET(request: Request) {
  return handle(() => json(listFeed(Number(new URL(request.url).searchParams.get("page")))));
}

export function POST(request: Request) {
  return handle(async () => {
    const user = requireUser(request);
    assertOrigin(request);
    rateLimit(`community:posts:${user.id}`, 25, 60 * 60 * 1000);
    return json({ id: addPost(user.id, (await readJson(request)).body) }, 201);
  });
}
