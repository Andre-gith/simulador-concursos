# Auditoria de producao

Atualizada em 2026-11-29, apos atualizacao para Next.js 16, Zod 4, Prisma 7 e Vitest 4.

## Validacoes realizadas

- Build de producao Next.js: aprovado. As rotas de assinatura, checkout e webhook foram geradas.
- Imagens Docker Web e Worker: aprovadas em Node 22. Instalacoes limpa completa e de runtime reportaram zero vulnerabilidades; bundles ESM do Worker e crons compilados sem avisos do Prisma.
- Testes: 296 aprovados em 57 arquivos.
- ESLint: sem erros; restam avisos legados de variaveis/imports nao usados e dependencias de hooks.
- `npm audit` e `npm audit --omit=dev`: zero vulnerabilidades.
- `prisma validate`: schema valido.
- Validacao dos blueprints Render: aprovada.
- `git diff --check`: aprovado.

O build gera tres avisos do Turbopack sobre caminhos de filesystem dinamicos, que podem ampliar os arquivos incluidos no tracing do servidor. A verificacao Docker aprovou a imagem standalone e confirmou que `.env`, PDFs e `data/imports` nao sao incluidos.

## Correcao operacional

Somente o servico Worker executa migrations no pre-deploy. O servico Web nao deve executar migrations em paralelo.

## Itens pendentes antes do go-live

- Configurar `AUTH_URL` e `NEXT_PUBLIC_APP_URL` com o dominio final.
- Configurar e verificar o dominio/remetente no Resend, e preencher `RESEND_API_KEY` e `EMAIL_FROM` para recuperacao de senha.
- Criar conta Mercado Pago, preencher token e segredo do webhook, cadastrar o endpoint de notificacoes e validar pagamentos de teste.
- Confirmar os precos propostos ou definir valores finais. Os defaults sao R$ 29,90 mensal e R$ 239,00 anual.
- Configurar PostgreSQL, Redis, storage privado persistente e demais variaveis de producao conforme `docs/ENVIRONMENT.md`.
- Fazer backup e revisar a aplicacao das migrations no banco alvo; nao aplicar migrations em producao sem verificar o estado atual do banco.
- Fazer smoke test apos deploy e verificar envio de e-mail, checkout, webhook, periodo de teste e bloqueio apos expiracao.

O build local e os testes nao substituem um smoke test com credenciais e servicos reais. Nenhum deploy ou pagamento real foi executado nesta auditoria.
