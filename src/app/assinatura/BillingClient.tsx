"use client";
import { useEffect, useState } from "react";

type Plan = { code: "monthly" | "annual"; name: string; amountCents: number; interval: string; price: string };
type Access = { allowed: boolean; reason: string; trialEndsAt: string | null; currentPeriodEndsAt?: string | null };
export default function BillingClient({ plans, billingEnabled }: { plans: Plan[]; billingEnabled: boolean }) {
  const [access, setAccess] = useState<Access | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { fetch("/api/billing/status", { cache: "no-store" }).then(async (response) => { if (response.ok) setAccess(await response.json() as Access); }).catch(() => setError("Não foi possível consultar o status da assinatura.")); }, []);
  async function checkout(plan: Plan) {
    setBusy(plan.code); setError("");
    try {
      const response = await fetch("/api/billing/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: plan.code }) });
      const result = await response.json() as { checkoutUrl?: string; error?: string };
      if (!response.ok || !result.checkoutUrl) throw new Error(result.error ?? "Não foi possível abrir o pagamento.");
      window.location.assign(result.checkoutUrl);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível abrir o pagamento."); setBusy(null); }
  }
  const trialEnd = access?.trialEndsAt ? new Date(access.trialEndsAt).toLocaleString("pt-BR") : null;
  return <>
    {access && <section aria-live="polite" className="mt-7 rounded-2xl border border-emerald-200 bg-white p-5">
      {access.reason === "TRIAL" ? <p>Seu acesso gratuito está ativo até <strong>{trialEnd}</strong>.</p> : access.reason === "SUBSCRIPTION" ? <p>Assinatura ativa{access.currentPeriodEndsAt ? <> até <strong>{new Date(access.currentPeriodEndsAt).toLocaleDateString("pt-BR")}</strong></> : ""}.</p> : access.reason === "ADMIN" ? <p>Acesso administrativo liberado.</p> : access.reason === "DEMO" ? <p>Modo de demonstração: cobrança desativada.</p> : <p>Seu período gratuito terminou. Escolha um plano para continuar.</p>}
    </section>}
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
    {!billingEnabled ? <p className="mt-7 rounded-xl bg-amber-50 p-4 text-amber-900">Este ambiente é uma demonstração e não processa assinaturas.</p> : <div className="mt-7 grid gap-5 md:grid-cols-2">{plans.map((plan) => <article key={plan.code} className="rounded-2xl border bg-white p-6 shadow-sm">
      <h2 className="text-xl font-black">Plano {plan.name}</h2><p className="mt-4 text-3xl font-black text-emerald-900">{plan.price}<span className="text-base font-semibold text-slate-500">/{plan.interval}</span></p>
      <p className="mt-3 text-sm text-slate-600">Cobrança recorrente pelo Mercado Pago. Gerencie ou cancele a assinatura na sua conta do provedor.</p>
      <button disabled={busy !== null} onClick={() => checkout(plan)} className="mt-6 min-h-12 w-full rounded-xl bg-emerald-800 px-5 py-3 font-bold text-white disabled:opacity-60">{busy === plan.code ? "Abrindo pagamento…" : access?.reason === "TRIAL" ? "Escolher para continuar depois do teste" : "Assinar plano"}</button>
    </article>)}</div>}
  </>;
}
