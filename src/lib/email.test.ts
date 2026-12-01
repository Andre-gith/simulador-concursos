import { afterEach, describe, expect, it, vi } from "vitest";
import { sendPasswordResetEmail } from "./email";

const recipient = "student.private@example.com";
const resetUrl = "https://example.com/reset-password?token=opaque-private-reset-token";
const apiKey = "re_test_private_api_key";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function configureEmail() {
  vi.stubEnv("RESEND_API_KEY", apiKey);
  vi.stubEnv("EMAIL_FROM", "Nota de Banca <conta@example.com>");
}

describe("password reset email delivery", () => {
  it("sends the reset link with the configured sender and private API key", async () => {
    configureEmail();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "email_123" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await sendPasswordResetEmail({ to: recipient, resetUrl });

    expect(fetchMock).toHaveBeenCalledWith("https://api.resend.com/emails", expect.objectContaining({
      headers: expect.objectContaining({ Authorization: `Bearer ${apiKey}` }),
      body: expect.stringContaining(resetUrl),
    }));
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("logs sanitized Resend diagnostics for an HTTP error and throws only a generic error", async () => {
    configureEmail();
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      name: "validation_error",
      statusCode: 422,
      message: `Invalid key ${apiKey} for ${recipient}; link ${resetUrl}; token=opaque-private-reset-token`,
    }), { status: 422, headers: { "x-request-id": "req_abc-123" } })));

    await expect(sendPasswordResetEmail({ to: recipient, resetUrl })).rejects.toThrow("Password reset email delivery failed.");

    expect(errorLog).toHaveBeenCalledTimes(1);
    const diagnostic = errorLog.mock.calls[0][1] as Record<string, unknown>;
    expect(diagnostic).toMatchObject({
      httpStatus: 422,
      errorName: "validation_error",
      errorCode: "422",
      requestId: "req_abc-123",
    });
    const serialized = JSON.stringify(diagnostic);
    for (const secret of [apiKey, recipient, resetUrl, "opaque-private-reset-token"]) {
      expect(serialized).not.toContain(secret);
    }
    expect(diagnostic.message).toContain("[redacted-api-key]");
    expect(diagnostic.message).toContain("[redacted]");
  });

  it("logs a safe connection diagnostic without exposing sensitive request data", async () => {
    configureEmail();
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const connectionError = Object.assign(
      new TypeError(`fetch failed for ${recipient} ${resetUrl} ${apiKey}`),
      { cause: { code: "ECONNRESET", message: `connection to ${recipient}` } },
    );
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(connectionError));

    await expect(sendPasswordResetEmail({ to: recipient, resetUrl })).rejects.toThrow("Password reset email delivery failed.");

    const diagnostic = errorLog.mock.calls[0][1] as Record<string, unknown>;
    expect(diagnostic).toMatchObject({ httpStatus: null, errorName: "TypeError", errorCode: "ECONNRESET", requestId: null });
    const serialized = JSON.stringify(diagnostic);
    for (const secret of [apiKey, recipient, resetUrl, "opaque-private-reset-token"]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("treats malformed successful responses as unexpected and logs only safe metadata", async () => {
    configureEmail();
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(`unexpected ${recipient} ${resetUrl} ${apiKey}`, {
      status: 200,
      headers: { "x-resend-id": "req_safe-456" },
    })));

    await expect(sendPasswordResetEmail({ to: recipient, resetUrl })).rejects.toThrow("Password reset email delivery failed.");

    const diagnostic = errorLog.mock.calls[0][1] as Record<string, unknown>;
    expect(diagnostic).toMatchObject({
      httpStatus: 200,
      errorName: "unexpected_response",
      errorCode: "missing_email_id",
      requestId: "req_safe-456",
    });
    const serialized = JSON.stringify(diagnostic);
    for (const secret of [apiKey, recipient, resetUrl]) expect(serialized).not.toContain(secret);
  });

  it("handles unreadable provider response bodies without logging the thrown response error", async () => {
    configureEmail();
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = {
      ok: false,
      status: 503,
      headers: new Headers({ "x-request-id": "req_stream-789" }),
      text: vi.fn().mockRejectedValue(new Error(`${recipient} ${resetUrl} ${apiKey}`)),
    } as unknown as Response;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));

    await expect(sendPasswordResetEmail({ to: recipient, resetUrl })).rejects.toThrow("Password reset email delivery failed.");

    const diagnostic = errorLog.mock.calls[0][1] as Record<string, unknown>;
    expect(diagnostic).toMatchObject({
      httpStatus: 503,
      errorName: "response_read_error",
      requestId: "req_stream-789",
    });
    const serialized = JSON.stringify(diagnostic);
    for (const secret of [apiKey, recipient, resetUrl]) expect(serialized).not.toContain(secret);
  });

  it("fails explicitly when email delivery is not configured", async () => {
    vi.stubEnv("RESEND_API_KEY", ""); vi.stubEnv("EMAIL_FROM", "");
    await expect(sendPasswordResetEmail({ to: recipient, resetUrl })).rejects.toThrow("not configured");
  });
});
