import { relative, resolve, sep } from "node:path";
import { realpath } from "node:fs/promises";
import { PublicationStatus } from "@/generated/prisma/client";
import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { resolveImportVisualAsset } from "@/lib/visualAssets";
import { isPrivateStorageConfigured, privateStorage } from "@/lib/storage";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ assetId: string }> },
) {
  const { assetId } = await params;
  const asset = await prisma.questionVisualAsset.findUnique({
    where: { id: assetId },
    select: {
      assetPath: true,
      question: { select: { status: true } },
    },
  });
  if (!asset) return new NextResponse("Recurso não encontrado.", { status: 404 });

  const session = await auth();
  const isAdmin =
    Boolean(session?.user?.id) && session?.user?.role === "ADMIN";
  if (asset.question.status !== PublicationStatus.PUBLISHED && !isAdmin) {
    return new NextResponse("Recurso não encontrado.", { status: 404 });
  }
  if (!isPrivateStorageConfigured()) return new NextResponse("Recurso indisponível.", { status: 503 });

  const resolved = resolveImportVisualAsset(asset.assetPath);
  if (!resolved) {
    console.error("Caminho de recurso visual rejeitado.", { assetId });
    return new NextResponse("Recurso não encontrado.", { status: 404 });
  }

  const importsRoot = resolve(process.cwd(), "data", "imports");
  const safeAbsolutePath = await realpath(resolved.absolutePath).catch(() => "");
  if (
    !safeAbsolutePath ||
    (safeAbsolutePath !== importsRoot && !safeAbsolutePath.startsWith(`${importsRoot}${sep}`))
  ) {
    console.error("Caminho de recurso visual rejeitado após realpath.", {
      assetId,
      resolvedPath: resolved.absolutePath,
    });
    return new NextResponse("Recurso não encontrado.", { status: 404 });
  }

  try {
    const body = await privateStorage().get(relative(process.cwd(), safeAbsolutePath).replaceAll("\\", "/"));
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": resolved.mimeType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Falha ao ler recurso visual.", {
      assetId,
      error: error instanceof Error ? error.message : String(error),
    });
    return new NextResponse("Recurso não encontrado.", { status: 404 });
  }
}
