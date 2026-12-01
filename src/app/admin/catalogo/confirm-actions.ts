"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { confirmCatalogEntry } from "@/lib/catalog-sync/service";
import { DEMO_AUTOMATION_MESSAGE, isDemoDeployment } from "@/lib/deployment-mode";
import { prisma } from "@/lib/prisma";

export async function confirmCatalogEntryAction(data: FormData) {
  await requireAdmin();
  if (isDemoDeployment()) redirect(`/admin/catalogo?error=${encodeURIComponent(DEMO_AUTOMATION_MESSAGE)}`);
  const entryId = String(data.get("entryId") ?? "").trim();
  try { await confirmCatalogEntry(prisma, entryId); }
  catch (error) { redirect(`/admin/catalogo?error=${encodeURIComponent(error instanceof Error ? error.message : "Entrada inválida")}`); }
  revalidatePath("/admin/catalogo");
  redirect("/admin/catalogo?notice=Entrada confirmada e protegida contra atualizações comunitárias");
}
