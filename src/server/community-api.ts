import { AdminError } from "./admin-account-store.mjs";
import { getCurrentAccount } from "./session";

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") {
    throw new AdminError(415, "Ожидаются данные в формате JSON.");
  }
  let body: unknown;
  let bytes = 0;
  const limited = request.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      if (bytes > 16 * 1024) {
        controller.error(new AdminError(413, "Запрос слишком большой."));
        return;
      }
      controller.enqueue(chunk);
    },
  }));
  try {
    body = await new Response(limited).json();
  } catch (error) {
    if (error instanceof AdminError) throw error;
    throw new AdminError(400, "Не удалось прочитать запрос.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new AdminError(400, "Не удалось прочитать запрос.");
  return body as Record<string, unknown>;
}

export async function apiResponse(handler: () => Response | Promise<Response>) {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof AdminError) return json({ error: error.message }, error.status);
    console.error("Runway community request failed", error);
    return json({ error: "Не удалось выполнить запрос. Попробуйте позже." }, 500);
  }
}

export function memberResponse(handler: (accountId: string) => Response | Promise<Response>) {
  return apiResponse(async () => {
    const account = await getCurrentAccount();
    if (!account) return json({ error: "Войдите, чтобы продолжить." }, 401);
    return handler(account.id);
  });
}

export function adminResponse(handler: (accountId: string) => Response | Promise<Response>) {
  return apiResponse(async () => {
    const account = await getCurrentAccount();
    if (account?.role !== "admin") return json({ error: "Доступ разрешён только администраторам." }, 403);
    return handler(account.id);
  });
}
