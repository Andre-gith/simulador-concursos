# Auditoria de dependencias

Atualizada em 2026-11-29.

## Resultado

- Next.js 16.4.6 e React 19.2.7.
- Zod 4.6.7.
- Prisma ORM e Prisma Client 7.10.1, com adapter PostgreSQL.
- Vitest 4.1.12.
- `npm audit`: zero vulnerabilidades.
- `npm audit --omit=dev`: zero vulnerabilidades no runtime.

A migracao major foi validada com 592 testes, build de producao, lint, validacao do schema Prisma e validacao dos blueprints Render. O lint termina sem erros, mas ainda reporta avisos antigos de codigo nao utilizado e uma dependencia ausente em hook.

O ambiente local usado nesta verificacao executa Node 20.20.1 e emite avisos de `engines`; as imagens Docker foram atualizadas para Node 22, que deve ser usado no build e runtime de producao.
