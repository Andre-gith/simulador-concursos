import { createHmac, timingSafeEqual } from "node:crypto";
import type { PlanCode } from "./billing";
import { getPlan } from "./billing";

const API = "https://api.mercadopago.com";
function accessToken() {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) throw new Error("Mercado Pago não configurado.");
  return token;
}
export async function createMercadoPagoSubscription(input: { code: PlanCode; email: string; externalReference: string }) {
  const plan = getPlan(input.code);
  if (!plan || !Number.isSafeInteger(plan.amountCents) || plan.amountCents < 100) throw new Error("Plano ou preço inválido.");
  const appUrl = process.env.AUTH_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) throw new Error("URL pública não configurada.");
  const response = await fetch(`${API}/preapproval`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken()}`, "Content-Type": "application/json", "X-Idempotency-Key": input.externalReference },
    body: JSON.stringify({
      reason: `Nota de Banca - plano ${plan.name}`,
      external_reference: input.externalReference,
      payer_email: input.email,
      back_url: new URL("/assinatura", appUrl).toString(),
      notification_url: new URL("/api/billing/webhook", appUrl).toString(),
      auto_recurring: { frequency: plan.frequency, frequency_type: "months", transaction_amount: plan.amountCents / 100, currency_id: "BRL" },
      status: "pending",
    }),
  });
  if (!response.ok) throw new Error("Não foi possível iniciar a assinatura no Mercado Pago.");
  const value = await response.json() as { id?: string; init_point?: string };
  if (!value.id || !value.init_point || !/^https:\/\//i.test(value.init_point)) throw new Error("Resposta de checkout inválida.");
  return { id: value.id, url: value.init_point };
}
export async function getMercadoPagoSubscription(id: string) {
  const response = await fetch(`${API}/preapproval/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${accessToken()}` }, cache: "no-store" });
  if (!response.ok) throw new Error("Não foi possível consultar a assinatura no Mercado Pago.");
  return await response.json() as { id?: string; status?: string; external_reference?: string; next_payment_date?: string };
}
export function verifyMercadoPagoSignature(input: { signature: string | null; requestId: string | null; dataId: string | null; secret?: string }) {
  if (!input.signature || !input.requestId || !input.dataId || !input.secret) return false;
  const parts = Object.fromEntries(input.signature.split(",").map((part) => part.trim().split("=", 2)));
  const ts = parts.ts;
  const signature = parts.v1;
  if (!ts || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const manifest = `id:${input.dataId};request-id:${input.requestId};ts:${ts};`;
  const expected = createHmac("sha256", input.secret).update(manifest).digest();
  const actual = Buffer.from(signature, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
