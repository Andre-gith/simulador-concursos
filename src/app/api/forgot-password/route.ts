import { NextResponse } from "next/server";
import { z } from "zod";

import { sendPasswordResetEmail } from "@/lib/email";
import { PASSWORD_RESET_MESSAGE, PASSWORD_RESET_TTL_MS, createPasswordResetToken, passwordResetUrl } from "@/lib/password-reset";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

const schema = z.object({ email: z.string().trim().email().transform((value) => value.toLowerCase()) }).strict();

export async function POST(request: Request) {
  const client = getClientIp(request);
  const limited = await enforceRateLimit(`forgot-password:${client}`, 5, 900);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Muitas tentativas. Tente novamente mais tarde." }, { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: PASSWORD_RESET_MESSAGE });

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email }, select: { id: true, email: true } });
  if (!user) return NextResponse.json({ message: PASSWORD_RESET_MESSAGE });

  const { token, tokenHash } = createPasswordResetToken();
  const resetUrl = passwordResetUrl(token);
  if (!resetUrl) return NextResponse.json({ message: PASSWORD_RESET_MESSAGE });

  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
    prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS) } }),
  ]);

  try {
    await sendPasswordResetEmail({ to: user.email, resetUrl });
  } catch {
    // Deliberately omit the recipient and token from logs and response.
    console.error("Password reset email delivery failed.");
  }
  return NextResponse.json({ message: PASSWORD_RESET_MESSAGE });
}
