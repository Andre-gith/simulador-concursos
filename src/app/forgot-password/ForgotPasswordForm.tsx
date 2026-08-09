"use client";

import Link from "next/link";
import { useState } from "react";
import { PASSWORD_RESET_MESSAGE } from "@/lib/password-reset-client";

export default function ForgotPasswordForm() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  return <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9"><p className="text-sm font-bold uppercase tracking-[.18em] text-emerald-800">Nota de Banca</p><h1 className="mt-3 text-3xl font-black">Redefinir senha</h1><p className="mt-2 text-sm leading-6 text-slate-600">Informe seu e-mail para receber as instruções.</p><form method="post" className="mt-7 space-y-5" onSubmit={async (event) => { event.preventDefault(); setError(""); const email = new FormData(event.currentTarget).get("email"); const response = await fetch("/api/forgot-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }); const result = await response.json() as { message?: string; error?: string }; if (response.status === 429) return setError(result.error ?? "Muitas tentativas. Tente novamente mais tarde."); setMessage(result.message ?? PASSWORD_RESET_MESSAGE); }}><label className="block text-sm font-semibold text-slate-800">E-mail<input name="email" type="email" required autoComplete="email" className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-4" /></label>{message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}{error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}<button className="min-h-12 w-full rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-950">Enviar instruções</button></form><p className="mt-6 text-center text-sm"><Link href="/login" className="font-bold text-emerald-800">Voltar para entrar</Link></p></section>;
}
