import { afterEach, describe, expect, it, vi } from "vitest";
import { sendPasswordResetEmail } from "./email";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("password reset email delivery", () => {
  it("sends the reset link with the configured sender and private API key", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_secret");
    vi.stubEnv("EMAIL_FROM", "Nota de Banca <conta@example.com>");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    await sendPasswordResetEmail({ to: "student@example.com", resetUrl: "https://example.com/reset-password?token=opaque" });
    expect(fetchMock).toHaveBeenCalledWith("https://api.resend.com/emails", expect.objectContaining({
      headers: expect.objectContaining({ Authorization: "Bearer re_test_secret" }),
      body: expect.stringContaining("https://example.com/reset-password?token=opaque"),
    }));
  });
  it("fails explicitly when email delivery is not configured", async () => {
    vi.stubEnv("RESEND_API_KEY", ""); vi.stubEnv("EMAIL_FROM", "");
    await expect(sendPasswordResetEmail({ to: "student@example.com", resetUrl: "https://example.com/reset-password" })).rejects.toThrow("not configured");
  });
});
