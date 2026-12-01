import { auth } from "@/auth";
import { getBillingAccess } from "@/lib/billing";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user.id) return Response.json({ error: "Não autenticado." }, { status: 401 });
  const access = await getBillingAccess(prisma, session.user.id);
  return Response.json(access, { headers: { "cache-control": "no-store" } });
}
