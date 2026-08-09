import { createHash, randomBytes } from "node:crypto";

export const PASSWORD_RESET_MESSAGE =
  "Se existir uma conta associada a este e-mail, enviaremos instruções para redefinir sua senha.";
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

export function createPasswordResetToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashPasswordResetToken(token) };
}

export function hashPasswordResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function publicAppUrl(env = process.env) {
  const value = env.AUTH_URL || env.NEXT_PUBLIC_APP_URL;
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

export function passwordResetUrl(token: string, env = process.env) {
  const baseUrl = publicAppUrl(env);
  if (!baseUrl) return null;
  const url = new URL("/reset-password", baseUrl);
  url.searchParams.set("token", token);
  return url.toString();
}
