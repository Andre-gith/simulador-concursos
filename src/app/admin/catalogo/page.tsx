import Link from "next/link";
import { AdminShell } from "@/components/layout/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";
import { DEMO_AUTOMATION_MESSAGE, isDemoDeployment } from "@/lib/deployment-mode";
import { confirmCatalogEntryAction } from "./confirm-actions";

export default async function CatalogAdminPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  await requireAdmin(); const query = await searchParams;
  const demo = isDemoDeployment();
  const [entries, sources, pending, runs, candidates] = await Promise.all([
    prisma.editorialCatalogEntry.count(), prisma.catalogSource.count(),
    prisma.catalogConflict.count({ where: { status: "PENDING" } }), prisma.catalogSyncRun.count(),
    prisma.editorialCatalogEntry.findMany({ where: { status: "IN_REVIEW" }, orderBy: { updatedAt: "desc" }, take: 20 }),
  ]);
  return <AdminShell><main className="mx-auto max-w-6xl px-4 py-10">
    <Link href="/admin" className="font-bold text-emerald-800">← Painel administrativo</Link>
    <h1 className="mt-5 text-3xl font-black text-emerald-950">Catálogo editorial</h1>
    <p className="mt-2 text-slate-600">Fontes comunitárias alimentam apenas oportunidades em preparação. Nunca criam simulados, concursos ou questões.</p>
    {(query.error || query.notice) && <p className="mt-4 rounded-xl border p-3">{query.error || query.notice}</p>}
    {demo && <p className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 font-bold text-amber-900">{DEMO_AUTOMATION_MESSAGE}</p>}
    <div className="mt-6 grid gap-4 sm:grid-cols-4">{[["Entradas",entries],["Fontes",sources],["Conflitos",pending],["Execuções",runs]].map(([label,value])=><div key={label} className="rounded-2xl border bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="text-3xl font-black">{value}</p></div>)}</div>
    <nav className="mt-6 flex flex-wrap gap-3"><Link className="rounded-xl bg-emerald-800 px-4 py-3 font-bold text-white" href="/admin/catalogo/fontes">Fontes</Link><Link className="rounded-xl border px-4 py-3 font-bold" href="/admin/catalogo/sincronizacoes">Sincronizações</Link><Link className="rounded-xl border px-4 py-3 font-bold" href="/admin/catalogo/conflitos">Conflitos</Link></nav>
    <section className="mt-8">
      <h2 className="text-xl font-black">Candidatos em preparação</h2>
      <div className="mt-3 space-y-3">{candidates.map((entry) => <article key={entry.id} className="rounded-xl border bg-white p-4">
        <b>{entry.title}</b><p className="mt-1 text-sm text-slate-600">{entry.orgao} · {entry.trustLevel}</p>
        <div className="mt-3 flex gap-3"><form action={confirmCatalogEntryAction}><input type="hidden" name="entryId" value={entry.id}/><button disabled={demo || entry.trustLevel === "ADMIN_CONFIRMED"} className="rounded-lg border px-3 py-2 text-sm font-bold disabled:opacity-50">Confirmar dados editoriais</button></form><Link className="text-sm font-bold text-emerald-800" href={`/admin/importacoes/nova?editorialCatalogEntryId=${entry.id}`}>Confirmar por fonte oficial →</Link></div>
      </article>)}</div>
    </section>
  </main></AdminShell>;
}
