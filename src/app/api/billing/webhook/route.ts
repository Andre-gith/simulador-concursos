import { getMercadoPagoSubscription, verifyMercadoPagoSignature } from "@/lib/mercadopago";
import { prisma } from "@/lib/prisma";

const subscriptionStatuses: Record<string, "PENDING" | "ACTIVE" | "PAUSED" | "PAST_DUE" | "CANCELLED"> = {
  pending: "PENDING", authorized: "ACTIVE", paused: "PAUSED", cancelled: "CANCELLED", rejected: "PAST_DUE",
};

export async function POST(request: Request) {
  const url = new URL(request.url);
  const dataId = url.searchParams.get("data.id") ?? url.searchParams.get("id");
  const valid = verifyMercadoPagoSignature({
    signature: request.headers.get("x-signature"), requestId: request.headers.get("x-request-id"), dataId,
    secret: process.env.MERCADOPAGO_WEBHOOK_SECRET,
  });
  if (!valid) return Response.json({ error: "Assinatura inválida." }, { status: 401 });
  const body = await request.json().catch(() => null) as { type?: string; action?: string } | null;
  const type = body?.type ?? body?.action?.split(".")[0];
  if (type !== "subscription_preapproval") return Response.json({ received: true });
  try {
    const provider = await getMercadoPagoSubscription(dataId!);
    if (!provider.id || !provider.status) return Response.json({ error: "Evento inválido." }, { status: 400 });
    const status = subscriptionStatuses[provider.status];
    if (!status) return Response.json({ received: true, ignored: true });
    const existing = await prisma.billingSubscription.findFirst({
      where: { OR: [{ providerSubscriptionId: provider.id }, ...(provider.external_reference ? [{ externalReference: provider.external_reference }] : [])] },
      select: { id: true },
    });
    if (!existing) return Response.json({ received: true, ignored: true });
    await prisma.billingSubscription.update({ where: { id: existing.id }, data: {
      providerSubscriptionId: provider.id, status, lastWebhookAt: new Date(),
      currentPeriodEndsAt: provider.next_payment_date ? new Date(provider.next_payment_date) : null,
    } });
    return Response.json({ received: true });
  } catch {
    return Response.json({ error: "Não foi possível processar o evento." }, { status: 503 });
  }
}
