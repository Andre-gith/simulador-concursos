import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { trialEnd } from "../../../lib/billing";

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128),
}).strict();

export async function POST(request: Request) {
  const client = getClientIp(request);
  const limited = await enforceRateLimit(`register:${client}`, 5, 900);
  if (!limited.allowed) return NextResponse.json({ error: "Muitas tentativas. Tente novamente mais tarde." }, { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Informe nome, e-mail válido e senha com ao menos 8 caracteres." },
      { status: 400 },
    );
  }
  const existing = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Não foi possível criar a conta. Verifique os dados e tente novamente." },
      { status: 409 },
    );
  }

  try {
    const trialStartedAt = new Date();
    await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash: await hashPassword(parsed.data.password),
        role: "USER",
        trialStartedAt,
        trialEndsAt: trialEnd(trialStartedAt),
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Não foi possível criar a conta. Verifique os dados e tente novamente." },
        { status: 409 },
      );
    }
    throw error;
  }

  return NextResponse.json({ success: true }, { status: 201 });
}
