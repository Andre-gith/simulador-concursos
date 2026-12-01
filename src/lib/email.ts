type PasswordResetEmail = { to: string; resetUrl: string };

type ErrorDiagnostic = {
  httpStatus: number | null;
  errorName: string | null;
  errorCode: string | null;
  message: string;
  requestId: string | null;
};

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as JsonRecord
    : null;
}

function safeLabel(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const label = String(value).trim();
  return /^[A-Za-z0-9_.:-]{1,80}$/.test(label) ? label : null;
}

function safeRequestId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const requestId = value.trim();
  return /^[A-Za-z0-9_.:-]{1,128}$/.test(requestId) ? requestId : null;
}

function redactKnownValues(message: string, sensitiveValues: string[]) {
  let sanitized = message
    .replace(/Bearer\s+[^\s"']+/gi, "Bearer [redacted]")
    .replace(/\bre_[A-Za-z0-9_-]+\b/g, "[redacted-api-key]");
  for (const value of sensitiveValues) {
    if (value) sanitized = sanitized.split(value).join("[redacted]");
  }

  return sanitized
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[redacted-url]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted-email]")
    .replace(/\b(token|resetToken|api[_-]?key)\s*[:=]\s*[^&\s"'<>]+/gi, "$1=[redacted]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[redacted-value]")
    .replace(/[\r\n\t\u0000-\u001f\u007f]+/g, " ")
    .slice(0, 300);
}

function collectSensitiveValues(to: string, resetUrl: string, apiKey: string, from: string) {
  const values = [to, resetUrl, apiKey, from];
  try {
    const resetToken = new URL(resetUrl).searchParams.get("token");
    if (resetToken) values.push(resetToken);
  } catch {
    // The caller separately validates the app URL; do not expose it in diagnostics.
  }
  return values;
}

function requestIdFrom(headers: Headers, payload?: JsonRecord | null) {
  const headerId = headers.get("x-request-id")
    ?? headers.get("x-resend-id")
    ?? headers.get("resend-id");
  return safeRequestId(headerId ?? payload?.request_id ?? payload?.requestId);
}

function logDeliveryFailure(diagnostic: ErrorDiagnostic) {
  console.error("Resend password-reset email delivery failed", diagnostic);
}

function responseErrorDetails(payloadText: string, status: number, sensitiveValues: string[]) {
  let payload: unknown;
  try {
    payload = JSON.parse(payloadText);
  } catch {
    return {
      payload: null,
      errorName: "http_error",
      errorCode: String(status),
      message: "O Resend retornou uma resposta de erro sem JSON valido.",
    };
  }

  const record = asRecord(payload);
  const details = asRecord(record?.error) ?? record;
  const rawMessage = details?.message;
  return {
    payload: record,
    errorName: safeLabel(details?.name),
    errorCode: safeLabel(details?.code) ?? safeLabel(details?.statusCode) ?? String(status),
    message: typeof rawMessage === "string"
      ? redactKnownValues(rawMessage, sensitiveValues)
      : "O Resend retornou um erro HTTP sem mensagem reconhecida.",
  };
}

function connectionErrorDetails(error: unknown) {
  const record = asRecord(error);
  const cause = asRecord(record?.cause);
  const errorName = safeLabel(record?.name) ?? "connection_error";
  const errorCode = safeLabel(cause?.code) ?? safeLabel(record?.code);
  return { errorName, errorCode };
}

/**
 * Sends through Resend. Diagnostics are restricted to provider error metadata;
 * recipient, reset URL/token, sender and API key are never logged.
 */
export async function sendPasswordResetEmail({ to, resetUrl }: PasswordResetEmail) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) throw new Error("Password reset email is not configured.");

  const sensitiveValues = collectSensitiveValues(to, resetUrl, apiKey, from);
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [to],
        subject: "Redefinição de senha — Nota de Banca",
        html: `<p>Recebemos uma solicitação para redefinir a senha da sua conta no Nota de Banca.</p><p><a href="${resetUrl}">Redefinir minha senha</a></p><p>Este link expira em 1 hora e só pode ser usado uma vez.</p><p>Se você não solicitou a redefinição, ignore este e-mail.</p>`,
        text: `Recebemos uma solicitação para redefinir sua senha no Nota de Banca. Use este link em até 1 hora: ${resetUrl}\n\nSe você não solicitou a redefinição, ignore este e-mail.`,
      }),
    });
  } catch (error) {
    const details = connectionErrorDetails(error);
    logDeliveryFailure({
      httpStatus: null,
      ...details,
      message: "Falha de conexao ao chamar a API do Resend.",
      requestId: null,
    });
    throw new Error("Password reset email delivery failed.");
  }

  let responseText: string;
  try {
    responseText = await response.text();
  } catch {
    logDeliveryFailure({
      httpStatus: response.status,
      errorName: "response_read_error",
      errorCode: null,
      message: "Nao foi possivel ler o corpo da resposta do Resend.",
      requestId: requestIdFrom(response.headers),
    });
    throw new Error("Password reset email delivery failed.");
  }

  let payload: unknown = null;
  try {
    payload = responseText ? JSON.parse(responseText) : null;
  } catch {
    // Provider response bodies are not logged. Invalid bodies are handled below.
  }
  const payloadRecord = asRecord(payload);
  const requestId = requestIdFrom(response.headers, payloadRecord);

  if (!response.ok) {
    const details = responseErrorDetails(responseText, response.status, sensitiveValues);
    logDeliveryFailure({
      httpStatus: response.status,
      errorName: details.errorName,
      errorCode: details.errorCode,
      message: details.message,
      requestId: requestIdFrom(response.headers, details.payload),
    });
    throw new Error("Password reset email delivery failed.");
  }

  if (!payloadRecord || typeof payloadRecord.id !== "string" || !payloadRecord.id.trim()) {
    logDeliveryFailure({
      httpStatus: response.status,
      errorName: "unexpected_response",
      errorCode: "missing_email_id",
      message: "Resposta de sucesso do Resend sem o identificador do email.",
      requestId,
    });
    throw new Error("Password reset email delivery failed.");
  }
}
