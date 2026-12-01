import { describe, expect, it } from "vitest";
import { CebraspeSourceAdapter, CesgranrioSourceAdapter, classifyDocument, GenericOfficialPageAdapter, ManualSourceAdapter } from "./adapters";

const html = `<a href="/prova.pdf">Caderno de prova</a><a href="https://x.gov.br/gabarito-final.pdf">Gabarito definitivo</a><a href="/edital.pdf">Edital</a>`;

describe("adaptadores oficiais", () => {
  it("descobre e classifica documentos sem estrutura fixa", async () => {
    const result = await new GenericOfficialPageAdapter().analyze(new URL("https://x.gov.br/concurso"), html);
    expect(result.status).toBe("READY");
    expect(result.documents.map((item) => item.documentType)).toEqual(["EXAM", "ANSWER_KEY_FINAL", "NOTICE"]);
  });
  it("registra sinais auditáveis e confiança sem alterar o tipo classificado", () => {
    const exam = classifyDocument("Caderno de prova", "https://x.gov.br/arquivos/prova.pdf");
    expect(exam.documentType).toBe("EXAM");
    expect(exam.confidence).toBe("HIGH");
    expect(exam.classificationSignals).toEqual([
      { source: "TITLE", keyword: "prova/caderno" }, { source: "URL", keyword: "prova/caderno" },
    ]);
    const other = classifyDocument("Documento", "https://x.gov.br/arquivo.pdf");
    expect(other).toMatchObject({ documentType: "OTHER", confidence: "LOW" });
    expect(other.classificationSignals[0].keyword).toContain("sem palavra-chave");
  });
  it("mantém gabarito definitivo quando a evidência está dividida entre título e URL", () => {
    const answerKey = classifyDocument("Gabarito", "https://x.gov.br/arquivos/final.pdf");
    expect(answerKey).toMatchObject({ documentType: "ANSWER_KEY_FINAL", confidence: "HIGH" });
    expect(answerKey.classificationSignals).toEqual([
      { source: "TITLE", keyword: "gabarito" }, { source: "URL", keyword: "final/definitivo" },
    ]);
  });
  it("identifica Cebraspe e Cesgranrio", () => {
    expect(new CebraspeSourceAdapter().supports(new URL("https://www.cebraspe.org.br/x"))).toBe(true);
    expect(new CesgranrioSourceAdapter().supports(new URL("https://concursos.cesgranrio.org.br/x"))).toBe(true);
  });
  it("modo manual nunca presume classificação segura", async () => {
    const result = await new ManualSourceAdapter().analyze(new URL("https://x.gov.br/prova.pdf"));
    expect(result.status).toBe("MANUAL_REVIEW_REQUIRED");
    expect(result.documents[0].confidence).toBe("LOW");
  });
});
