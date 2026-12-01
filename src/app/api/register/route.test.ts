import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn(), create: vi.fn(), hashPassword: vi.fn(), rateLimit: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique, create: mocks.create } } }));
vi.mock("@/lib/password", () => ({ hashPassword: mocks.hashPassword }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: mocks.rateLimit }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: () => "127.0.0.1" }));
import { POST } from "./route";

beforeEach(() => {
  vi.clearAllMocks(); mocks.findUnique.mockResolvedValue(null); mocks.create.mockResolvedValue({});
  mocks.hashPassword.mockResolvedValue("hashed-password"); mocks.rateLimit.mockResolvedValue({ allowed: true });
});

describe("POST /api/register", () => {
  it("starts new accounts on a three-day trial", async () => {
    const response = await POST(new Request("http://localhost/api/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Pessoa", email: "person@example.com", password: "password-123" }) }));
    expect(response.status).toBe(201);
    const user = mocks.create.mock.calls[0][0].data;
    expect(user.trialStartedAt).toBeInstanceOf(Date);
    expect(user.trialEndsAt.getTime() - user.trialStartedAt.getTime()).toBe(3 * 24 * 60 * 60 * 1000);
  });
});
