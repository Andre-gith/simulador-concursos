import React, { Suspense } from "react";
import ResetPasswordForm from "./ResetPasswordForm";
import { AppShell } from "@/components/layout/AppShell";

export default function ResetPasswordPage() {
  return (
    <AppShell isAuthenticated={false}>
      <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-7xl items-center justify-center px-4 py-12">
        <Suspense fallback={<div />}> 
          <ResetPasswordForm />
        </Suspense>
      </main>
    </AppShell>
  );
}
