import { NextResponse } from "next/server";
import { z } from "zod";

import { hashPassword } from "@/lib/password";
import { hashPasswordResetToken } from "@/lib/password-reset";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

const schema = z.object({ token: z.string().trim().min(20).max(512), password: z.string().min(8).max(128) }).strict();

export async function POST(request: Request) {
  const client = getClientIp(request);
  const limited = await enforceRateLimit(`reset-password:${client}`, 10, 900);
  if (!limited.allowed) return NextResponse.json({ error: "Muitas tentativas. Tente novamente mais tarde." }, { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Link de redefinição inválido ou expirado." }, { status: 400 });

  const tokenHash = hashPasswordResetToken(parsed.data.token);
  const record = await prisma.passwordResetToken.findFirst({
    where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true, userId: true },
  });
  if (!record) return NextResponse.json({ error: "Link de redefinição inválido ou expirado." }, { status: 400 });

  const passwordHash = await hashPassword(parsed.data.password);
  const updated = await prisma.$transaction(async (transaction) => {
    const consumed = await transaction.passwordResetToken.updateMany({ where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
    if (consumed.count !== 1) return false;
    await transaction.user.update({ where: { id: record.userId }, data: { passwordHash } });
    return true;
  });
  if (!updated) return NextResponse.json({ error: "Link de redefinição inválido ou expirado." }, { status: 400 });
  return NextResponse.json({ success: true });
}
