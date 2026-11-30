import { getOrganizerApplicationPhoto } from "@/server/application-store.mjs";
import { getOrganizerAccount } from "../../../../account";

type PhotoRoute = { params: Promise<{ id: string; photoId: string }> };
const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: PhotoRoute) {
  const account = await getOrganizerAccount();
  if (!account) return new Response(null, { status: 404, headers: privateHeaders });

  const { id, photoId } = await params;
  const photo = getOrganizerApplicationPhoto(account.id, id, photoId);
  if (!photo) return new Response(null, { status: 404, headers: privateHeaders });

  return new Response(new Uint8Array(photo), {
    headers: { ...privateHeaders, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" },
  });
}
