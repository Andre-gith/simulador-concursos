import LoginForm from "./LoginForm";
import { AppShell } from "@/components/layout/AppShell";

export default function LoginPage() {
  return (
    <AppShell isAuthenticated={false}>
      <main className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:px-8">
        <section className="hidden rounded-3xl bg-emerald-950 p-10 text-white lg:block">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-amber-400">Nota de Banca</p>
          <h1 className="mt-5 text-5xl font-black leading-tight">Estude com a nota que sua prova realmente cobra.</h1>
          <p className="mt-6 max-w-md text-lg leading-8 text-emerald-100">Organize seus simulados, acompanhe o desempenho e treine com regras de pontuação reais.</p>
        </section>
        <div className="flex justify-center"><LoginForm /></div>
      </main>
    </AppShell>
  );
}
