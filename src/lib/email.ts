type PasswordResetEmail = { to: string; resetUrl: string };

/**
 * Delivers through Resend when configured. Credentials stay exclusively in
 * RESEND_API_KEY; callers must not log the recipient or reset URL.
 */
export async function sendPasswordResetEmail({ to, resetUrl }: PasswordResetEmail) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) throw new Error("Password reset email is not configured.");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Redefinição de senha — Nota de Banca",
      html: `<p>Recebemos uma solicitação para redefinir a senha da sua conta no Nota de Banca.</p><p><a href="${resetUrl}">Redefinir minha senha</a></p><p>Este link expira em 1 hora e só pode ser usado uma vez.</p><p>Se você não solicitou a redefinição, ignore este e-mail.</p>`,
      text: `Recebemos uma solicitação para redefinir sua senha no Nota de Banca. Use este link em até 1 hora: ${resetUrl}\n\nSe você não solicitou a redefinição, ignore este e-mail.`,
    }),
  });
  if (!response.ok) throw new Error("Password reset email delivery failed.");
}
