import { describe, expect, it, vi } from "vitest";
import { classifyDocuments } from "./workflow";

describe("metadados de classificacao", () => {
  it("preserva confianca e sinais quando o administrador confirma a classificacao", async () => {
    const update = vi.fn((value) => value);
    const prisma = {
      sourceDocument: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue([{
          id: "documento", documentType: "EXAM", paperCode: null,
          metadata: { confidence: "HIGH", classificationSignals: [{ source: "TITLE", keyword: "prova/caderno" }] },
        }]),
        update,
      },
      importJob: { update: vi.fn((value) => value) },
      importAuditEvent: { create: vi.fn((value) => value) },
      $transaction: vi.fn().mockResolvedValue(undefined),
    } as never;

    await classifyDocuments(prisma, "job", [{ id: "documento", documentType: "EXAM", selected: true }], "admin");

    expect(update.mock.calls[0][0].data.metadata).toMatchObject({
      confidence: "HIGH", classificationSignals: [{ source: "TITLE", keyword: "prova/caderno" }],
      confirmedByAdmin: true, confirmedDocumentType: "EXAM",
    });
  });
});
