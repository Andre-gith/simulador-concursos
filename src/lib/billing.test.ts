import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { getBillingAccess, billingPlans, trialEnd } from "./billing";
import { verifyMercadoPagoSignature } from "./mercadopago";
import { createHmac } from "node:crypto";

describe("billing access", () => {
  it("starts a trial with exactly three days", () => {
    const start = new Date("2026-01-01T12:00:00.000Z");
    expect(trialEnd(start).toISOString()).toBe("2026-01-04T12:00:00.000Z");
  });
  it("uses configurable monthly and annual prices in BRL cents", () => {
    expect(billingPlans({ BILLING_MONTHLY_PRICE_CENTS: "3500", BILLING_ANNUAL_PRICE_CENTS: "30000" } as unknown as NodeJS.ProcessEnv).map((plan) => plan.amountCents)).toEqual([3500, 30000]);
  });
  it("allows active trial and denies expired trial without an active subscription", async () => {
    const db = { user: { findUnique: vi.fn().mockResolvedValue({ role: "USER", createdAt: new Date("2026-01-01"), trialEndsAt: new Date("2026-01-04") }) }, billingSubscription: { findFirst: vi.fn().mockResolvedValue(null) } } as unknown as PrismaClient;
    expect((await getBillingAccess(db, "u1", new Date("2026-01-03"))).reason).toBe("TRIAL");
    expect((await getBillingAccess(db, "u1", new Date("2026-01-05"))).allowed).toBe(false);
  });
  it("grants access for an active subscription after trial", async () => {
    const db = { user: { findUnique: vi.fn().mockResolvedValue({ role: "USER", createdAt: new Date("2026-01-01"), trialEndsAt: new Date("2026-01-04") }) }, billingSubscription: { findFirst: vi.fn().mockResolvedValue({ status: "ACTIVE", planCode: "monthly", currentPeriodEndsAt: null }) } } as unknown as PrismaClient;
    expect((await getBillingAccess(db, "u1", new Date("2026-01-05"))).reason).toBe("SUBSCRIPTION");
  });
});

describe("Mercado Pago webhook signature", () => {
  it("accepts matching HMAC and rejects altered request IDs", () => {
    const secret = "test-webhook-secret"; const ts = "1760000000"; const requestId = "request-123"; const dataId = "subscription-456";
    const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
    const v1 = createHmac("sha256", secret).update(manifest).digest("hex");
    const signature = `ts=${ts},v1=${v1}`;
    expect(verifyMercadoPagoSignature({ signature, requestId, dataId, secret })).toBe(true);
    expect(verifyMercadoPagoSignature({ signature, requestId: "other", dataId, secret })).toBe(false);
  });
});
