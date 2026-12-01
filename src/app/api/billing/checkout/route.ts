import { randomUUID } from "node:crypto";
import { auth } from "@/auth";
import { getPlan, type PlanCode } from "@/lib/billing";
import { createMercadoPagoSubscription } from "@/lib/mercadopago";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { z } from "zod";

const schema = z.object({ plan: z.enum(["monthly", "annual"]) }).strict();

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production" && process.env.DEPLOYMENT_MODE !== "full") return Response.json({ error: "Assinaturas estão disponíveis somente na implantação full." }, { status: 503 });
  const session = await auth();
  if (!session?.user.id || !session.user.email) return Response.json({ error: "Não autenticado." }, { status: 401 });
  const limited = await enforceRateLimit(`billing:checkout:${session.user.id}`, 3, 900);
  if (!limited.allowed) return Response.json({ error: "Muitas tentativas. Tente novamente mais tarde." }, { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !getPlan(parsed.data.plan)) return Response.json({ error: "Plano inválido." }, { status: 400 });

  const externalReference = randomUUID();
  const pending = await prisma.billingSubscription.create({ data: {
    userId: session.user.id, planCode: parsed.data.plan as PlanCode, externalReference,
  }, select: { id: true } });
  try {
    const checkout = await createMercadoPagoSubscription({ code: parsed.data.plan, email: session.user.email, externalReference });
    await prisma.billingSubscription.update({ where: { id: pending.id }, data: { providerSubscriptionId: checkout.id, checkoutUrl: checkout.url } });
    return Response.json({ checkoutUrl: checkout.url });
  } catch {
    await prisma.billingSubscription.update({ where: { id: pending.id }, data: { status: "CANCELLED" } });
    return Response.json({ error: "Não foi possível abrir o pagamento agora. Tente novamente." }, { status: 502 });
  }
}
