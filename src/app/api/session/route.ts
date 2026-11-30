import { getCurrentAccount } from "@/server/session";

export async function GET() {
  const account = await getCurrentAccount();
  return Response.json(
    { isAdmin: account?.role === "admin" },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
