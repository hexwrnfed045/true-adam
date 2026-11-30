import { requireUser } from "@/lib/server/auth";
import { addComment, listComments } from "@/lib/server/community";
import { assertOrigin, handle, json, rateLimit, readJson } from "@/lib/server/http";

type Context = { params: Promise<{ postId: string }> };

export function GET(request: Request, { params }: Context) {
  return handle(async () => json(listComments((await params).postId, Number(new URL(request.url).searchParams.get("page")))));
}

export function POST(request: Request, { params }: Context) {
  return handle(async () => {
    const user = requireUser(request);
    assertOrigin(request);
    rateLimit(`community:comments:${user.id}`, 60, 60 * 60 * 1000);
    return json({ id: addComment(user.id, (await params).postId, (await readJson(request)).body) }, 201);
  });
}
