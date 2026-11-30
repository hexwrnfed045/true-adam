import { apiResponse, json, memberResponse, readJson } from "@/server/community-api";
import { addComment, listComments } from "@/server/community-store.mjs";

export function GET(request: Request, { params }: RouteContext<"/api/feed/[postId]/comments">) {
  return apiResponse(async () => {
    const { postId } = await params;
    return json(listComments(postId, Number(new URL(request.url).searchParams.get("page"))));
  });
}

export function POST(request: Request, { params }: RouteContext<"/api/feed/[postId]/comments">) {
  return memberResponse(async (accountId) => {
    const [{ postId }, { body }] = await Promise.all([params, readJson(request)]);
    return json({ ok: true, id: addComment(accountId, postId, body) }, 201);
  });
}
