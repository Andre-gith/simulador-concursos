import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { join } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";

const state = vi.hoisted(() => ({ root: "" }));

vi.mock("../official-import/url-security", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../official-import/url-security")>();
  return { ...actual, validatePublicDns: vi.fn().mockResolvedValue(["203.0.113.10"]) };
});

vi.mock("../official-import/download", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../official-import/download")>();
  return {
    ...actual,
    safeImportPath: (_root: string, ...segments: string[]) => join(state.root, ...segments),
    downloadOfficialPdf: vi.fn(async ({ destination }: { destination: string }) => {
    const { dirname } = await import("node:path");
    const { mkdir, writeFile } = await import("node:fs/promises");
    const content = Buffer.from("%PDF-1.4\\nfixture\\n%%EOF");
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, content);
    return { finalUrl: "https://x.gov.br/prova.pdf", mimeType: "application/pdf", size: content.length, sha256: "fixture" };
    }),
  };
});

import { executeMonitor, OfficialPageDiscoveryProvider } from "./service";

describe("descoberta oficial integrada ao monitoramento", () => {
  beforeEach(async () => {
    state.root = await mkdtemp(join(tmpdir(), "official-monitor-"));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      '<a href="/prova.pdf">Caderno de prova</a>',
      { status: 200, headers: { "content-type": "text/html" } },
    )));
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(state.root, { recursive: true, force: true });
  });

  it("persiste confiança e sinais da descoberta em SourceDocument.metadata", async () => {
    const createDocument = vi.fn().mockImplementation(async ({ data }) => ({ id: "documento", ...data }));
    const monitor = {
      id: "monitor", sourceUrl: "https://x.gov.br/concurso", adapterType: "GenericOfficialPageAdapter",
      institution: "Órgão", contestId: null, editorialCatalogEntryId: null, frequency: "MANUAL",
      enabled: true, lastManualRunAt: null,
    };
    const prisma = {
      sourceMonitor: {
        findUnique: vi.fn().mockResolvedValue(monitor), updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue(monitor),
      },
      monitorRun: { create: vi.fn().mockResolvedValue({ id: "run" }), update: vi.fn().mockResolvedValue({ id: "run" }) },
      sourceDocument: { findMany: vi.fn().mockResolvedValue([]), create: createDocument },
      importJob: {
        findUnique: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({ id: "job" }),
        update: vi.fn().mockResolvedValue({ id: "job" }),
      },
      importArtifact: { upsert: vi.fn().mockResolvedValue({}) },
      documentChange: { create: vi.fn().mockResolvedValue({ id: "change" }) },
      adminNotification: { create: vi.fn().mockResolvedValue({}) },
      $transaction: vi.fn(async (callback) => callback(prisma)),
    } as never;

    await executeMonitor(prisma, monitor.id, { manual: true, provider: new OfficialPageDiscoveryProvider() });

    expect(createDocument).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      metadata: {
        confidence: "HIGH",
        classificationSignals: [
          { source: "TITLE", keyword: "prova/caderno" }, { source: "URL", keyword: "prova/caderno" },
        ],
      },
    }) }));
  });
});
