import { apiResponse, json, memberResponse, readJson } from "@/server/community-api";
import { addPost, listFeed } from "@/server/community-store.mjs";

export function GET(request: Request) {
  return apiResponse(() => json(listFeed(Number(new URL(request.url).searchParams.get("page")))));
}

export function POST(request: Request) {
  return memberResponse(async (accountId) => {
    const { body } = await readJson(request);
    return json({ ok: true, id: addPost(accountId, body) }, 201);
  });
}
