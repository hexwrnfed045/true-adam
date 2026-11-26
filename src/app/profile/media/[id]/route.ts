import { getCurrentAccount } from "@/server/session";
import {
  PROFILE_PHOTO_MAX_BYTES,
  PROFILE_PORTFOLIO_LIMIT,
  readProfilePhoto,
  saveProfilePhoto,
} from "@/server/profile-media";

type MediaRoute = { params: Promise<{ id: string }> };
const privateHeaders = { "Cache-Control": "private, no-store" };

function errorResponse(message: string, status: number) {
  return Response.json({ message }, { status, headers: privateHeaders });
}

async function readPhotoBody(request: Request) {
  if (Number(request.headers.get("content-length")) > PROFILE_PHOTO_MAX_BYTES) return null;
  if (!request.body) return Buffer.alloc(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks, bytes);
      bytes += value.byteLength;
      if (bytes > PROFILE_PHOTO_MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function GET(_request: Request, { params }: MediaRoute) {
  const account = await getCurrentAccount();
  if (!account) return new Response(null, { status: 404, headers: privateHeaders });

  const { id } = await params;
  const bytes = readProfilePhoto(account.id, id);
  if (!bytes) return new Response(null, { status: 404, headers: privateHeaders });

  return new Response(new Uint8Array(bytes), {
    headers: { ...privateHeaders, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" },
  });
}

export async function PUT(request: Request, { params }: MediaRoute) {
  const { id } = await params;
  if (id !== "avatar" && id !== "photo") return errorResponse("Страница не найдена.", 404);

  const account = await getCurrentAccount();
  if (!account) return errorResponse("Войдите, чтобы добавить фотографию.", 401);

  try {
    const body = await readPhotoBody(request);
    const result = body === null ? "size" : await saveProfilePhoto(account.id, id, body);
    if (result === "size") return errorResponse("Выберите фотографию размером до 8 МБ.", 413);
    if (result === "format") return errorResponse("Выберите обычную фотографию в формате JPEG, PNG или WebP.", 415);
    if (result === "limit") {
      return errorResponse(`В портфолио помещается до ${PROFILE_PORTFOLIO_LIMIT} фото. Удалите одно, чтобы добавить новое.`, 409);
    }
    return Response.json({ saved: true }, { headers: privateHeaders });
  } catch {
    return errorResponse("Не удалось загрузить фотографию. Попробуйте ещё раз.", 500);
  }
}
