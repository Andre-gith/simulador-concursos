import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { confirmCatalogEntry, syncCatalogSource } from "./service";

const record = {
  externalId: "community-1", institution: "Caixa", board: "Cesgranrio", position: "Técnico Bancário",
  specialty: "TI", year: 2026, edition: "1", possibleOfficialUrl: "https://www.caixa.gov.br/concurso",
  raw: { id: "community-1", institution: "Caixa", position: "Técnico Bancário" },
};

const source = {
  id: "source", enabled: true, providerType: "MANUAL", trustLevel: "COMMUNITY_UNVERIFIED",
  baseUrl: null, config: null, frequency: "MANUAL",
};

function prismaForSync(overrides: Record<string, unknown> = {}) {
  const external = { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({ id: "external" }), update: vi.fn().mockResolvedValue({}) };
  const entries = { findMany: vi.fn().mockResolvedValue([]), create: vi.fn().mockResolvedValue({ id: "entry" }) };
  const prisma = {
    catalogSource: { findUnique: vi.fn().mockResolvedValue(source), updateMany: vi.fn().mockResolvedValue({ count: 1 }), update: vi.fn().mockResolvedValue({}) },
    catalogSyncRun: { create: vi.fn().mockResolvedValue({ id: "run" }), update: vi.fn().mockResolvedValue({}) },
    catalogExternalRecord: external,
    editorialCatalogEntry: entries,
    catalogConflict: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(async (callback) => callback(prisma)),
    ...overrides,
  } as never;
  return { prisma, external, entries };
}

describe("sincronização do catálogo comunitário", () => {
  it("persiste apenas candidato editorial em preparação com origem e evidências auditáveis", async () => {
    const { prisma, external, entries } = prismaForSync();
    await syncCatalogSource(prisma, source.id, { provider: { type: "MANUAL", fetch: async () => ({ records: [record] }) } });
    expect(entries.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "IN_REVIEW" }) }));
    expect(external.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      normalizedPayload: expect.objectContaining({ audit: expect.objectContaining({ sourceId: source.id, sourceTrustLevel: source.trustLevel }) }),
    }) }));
  });

  it("é idempotente para o mesmo payload", async () => {
    const payloadHash = createHash("sha256").update(JSON.stringify(record.raw)).digest("hex");
    const { prisma, external, entries } = prismaForSync({
      catalogExternalRecord: {
        findFirst: vi.fn().mockResolvedValue({ id: "previous", payloadHash }), create: vi.fn(), update: vi.fn().mockResolvedValue({}),
      },
    });
    await syncCatalogSource(prisma, source.id, { provider: { type: "MANUAL", fetch: async () => ({ records: [record] }) } });
    expect(external.create).not.toHaveBeenCalled();
    expect(entries.create).not.toHaveBeenCalled();
  });

  it("não sobrescreve campo confirmado e cria conflito", async () => {
    const existing = {
      id: "entry", orgao: "Caixa Econômica Federal", banca: { name: "Cesgranrio" }, cargo: "Técnico Bancário",
      especialidade: "TI", ano: 2026, edicao: "1", trustLevel: "COMMUNITY_UNVERIFIED",
      manuallyConfirmedFields: ["possibleOfficialUrl"], possibleOfficialUrl: "https://antiga.example", informativeUrl: null, estimatedDate: null, forecastStatus: null,
    };
    const conflict = vi.fn().mockResolvedValue({});
    const { prisma } = prismaForSync({
      editorialCatalogEntry: { findMany: vi.fn().mockResolvedValue([existing]), create: vi.fn(), update: vi.fn() },
      catalogConflict: { create: conflict },
    });
    await syncCatalogSource(prisma, source.id, { provider: { type: "MANUAL", fetch: async () => ({ records: [record] }) } });
    expect(conflict).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: "PROTECTED_FIELD", field: "possibleOfficialUrl" }) }));
  });

  it("confirma administrativamente uma entrada em preparação e protege seus campos automáticos", async () => {
    const update = vi.fn().mockResolvedValue({ id: "entry" });
    const prisma = { editorialCatalogEntry: { findUnique: vi.fn().mockResolvedValue({ id: "entry", status: "IN_REVIEW", manuallyConfirmedFields: ["informativeUrl"] }), update } } as never;
    await confirmCatalogEntry(prisma, "entry");
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ trustLevel: "ADMIN_CONFIRMED", manuallyConfirmedFields: expect.arrayContaining(["informativeUrl", "possibleOfficialUrl", "forecastStatus"]) }) }));
  });
});
