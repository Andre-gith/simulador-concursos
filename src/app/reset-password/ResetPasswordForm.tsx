"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

export default function ResetPasswordForm() {
  const router = useRouter(); const searchParams = useSearchParams(); const [error, setError] = useState("");
  const token = searchParams.get("token") ?? "";
  return <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9"><p className="text-sm font-bold uppercase tracking-[.18em] text-emerald-800">Nota de Banca</p><h1 className="mt-3 text-3xl font-black">Nova senha</h1><form method="post" className="mt-7 space-y-5" onSubmit={async (event) => { event.preventDefault(); setError(""); const password = new FormData(event.currentTarget).get("password"); const response = await fetch("/api/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) }); const result = await response.json() as { error?: string }; if (!response.ok) return setError(result.error ?? "Não foi possível redefinir a senha."); router.replace("/login"); }}><label className="block text-sm font-semibold text-slate-800">Nova senha<input name="password" type="password" required minLength={8} autoComplete="new-password" className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-4" /></label>{error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}<button disabled={!token} className="min-h-12 w-full rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-950 disabled:opacity-50">Salvar nova senha</button></form><p className="mt-6 text-center text-sm"><Link href="/login" className="font-bold text-emerald-800">Voltar para entrar</Link></p></section>;
}
