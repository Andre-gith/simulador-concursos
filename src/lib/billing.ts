import type { PrismaClient } from "@/generated/prisma/client";

export const TRIAL_DAYS = 3;
export type PlanCode = "monthly" | "annual";
export function billingPlans(env = process.env) {
  const monthly = Number(env.BILLING_MONTHLY_PRICE_CENTS ?? 2990);
  const annual = Number(env.BILLING_ANNUAL_PRICE_CENTS ?? 23900);
  return [
    { code: "monthly" as const, name: "Mensal", amountCents: monthly, interval: "mês", frequency: 1 },
    { code: "annual" as const, name: "Anual", amountCents: annual, interval: "ano", frequency: 12 },
  ];
}
export function getPlan(code: string, env = process.env) {
  return billingPlans(env).find((plan) => plan.code === code);
}
export function trialEnd(start: Date) {
  return new Date(start.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
}

export async function getBillingAccess(db: PrismaClient, userId: string, now = new Date()) {
  if (process.env.DEPLOYMENT_MODE === "demo" || process.env.DEPLOYMENT_MODE === "lite") {
    return { allowed: true, reason: "DEMO" as const, trialEndsAt: null, subscriptionStatus: null };
  }
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true, createdAt: true, trialEndsAt: true } });
  if (!user) return { allowed: false, reason: "ACCOUNT_NOT_FOUND" as const, trialEndsAt: null, subscriptionStatus: null };
  if (user.role === "ADMIN") return { allowed: true, reason: "ADMIN" as const, trialEndsAt: user.trialEndsAt, subscriptionStatus: null };
  const trialEndsAt = user.trialEndsAt ?? trialEnd(user.createdAt);
  if (trialEndsAt > now) return { allowed: true, reason: "TRIAL" as const, trialEndsAt, subscriptionStatus: null };
  const subscription = await db.billingSubscription.findFirst({
    where: { userId, status: "ACTIVE", OR: [{ currentPeriodEndsAt: null }, { currentPeriodEndsAt: { gt: now } }] },
    orderBy: { updatedAt: "desc" }, select: { status: true, planCode: true, currentPeriodEndsAt: true },
  });
  if (subscription) return { allowed: true, reason: "SUBSCRIPTION" as const, trialEndsAt, subscriptionStatus: subscription.status, planCode: subscription.planCode, currentPeriodEndsAt: subscription.currentPeriodEndsAt };
  return { allowed: false, reason: "SUBSCRIPTION_REQUIRED" as const, trialEndsAt, subscriptionStatus: null };
}
