import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AppShell } from "@/components/layout/AppShell";
import { billingPlans } from "@/lib/billing";
import BillingClient from "./BillingClient";

export default async function SubscriptionPage() {
  const session = await auth();
  if (!session?.user.id) redirect("/login");
  const plans = billingPlans().map((plan) => ({ ...plan, price: (plan.amountCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) }));
  return <AppShell isAuthenticated isAdmin={session.user.role === "ADMIN"}><main className="mx-auto max-w-5xl px-4 py-12">
    <p className="text-sm font-bold uppercase tracking-widest text-emerald-800">Acesso à plataforma</p>
    <h1 className="mt-3 text-3xl font-black text-emerald-950">Seu período gratuito e seus planos</h1>
    <p className="mt-3 max-w-2xl text-slate-700">Sua conta começa com 3 dias gratuitos. Depois, é necessário escolher uma assinatura para iniciar novos simulados.</p>
    <BillingClient plans={plans} billingEnabled={process.env.DEPLOYMENT_MODE !== "demo" && process.env.DEPLOYMENT_MODE !== "lite"}/>
  </main></AppShell>;
}
