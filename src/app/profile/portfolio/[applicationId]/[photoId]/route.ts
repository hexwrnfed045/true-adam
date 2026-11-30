import { getAccountApplicationPortfolioPhoto } from "@/server/application-store.mjs";
import { getCurrentAccount } from "@/server/session";

type PortfolioPhotoRoute = { params: Promise<{ applicationId: string; photoId: string }> };
const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: PortfolioPhotoRoute) {
  const account = await getCurrentAccount();
  if (!account) return new Response(null, { status: 404, headers: privateHeaders });

  const { applicationId, photoId } = await params;
  const photo = getAccountApplicationPortfolioPhoto(account.id, applicationId, photoId);
  if (!photo) return new Response(null, { status: 404, headers: privateHeaders });

  return new Response(new Uint8Array(photo), {
    headers: { ...privateHeaders, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" },
  });
}
