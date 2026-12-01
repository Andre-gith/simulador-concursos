import type { ClassificationSignal, ContestSourceAdapter, DiscoveredDocument, SourceAnalysis } from "./types";

const classificationRules: Array<{
  documentType: DiscoveredDocument["documentType"];
  pattern: RegExp;
  signals: Array<{ pattern: RegExp; keyword: string }>;
}> = [
  { documentType: "ANSWER_KEY_FINAL", pattern: /gabarito.*final|definitiv/, signals: [{ pattern: /gabarito/, keyword: "gabarito" }, { pattern: /final|definitiv/, keyword: "final/definitivo" }] },
  { documentType: "ANSWER_KEY_PRELIMINARY", pattern: /gabarito/, signals: [{ pattern: /gabarito/, keyword: "gabarito" }] },
  { documentType: "EXAM", pattern: /prova|caderno/, signals: [{ pattern: /prova|caderno/, keyword: "prova/caderno" }] },
  { documentType: "RECTIFICATION", pattern: /retifica/, signals: [{ pattern: /retifica/, keyword: "retificação" }] },
  { documentType: "ANNULMENT_NOTICE", pattern: /anula/, signals: [{ pattern: /anula/, keyword: "anulação" }] },
  { documentType: "NOTICE", pattern: /edital/, signals: [{ pattern: /edital/, keyword: "edital" }] },
  { documentType: "RESULT", pattern: /resultado/, signals: [{ pattern: /resultado/, keyword: "resultado" }] },
];

export function classifyDocument(title: string, href: string): Pick<DiscoveredDocument, "documentType" | "confidence" | "classificationSignals"> {
  const text = `${title} ${href}`.toLowerCase();
  const rule = classificationRules.find((item) => item.pattern.test(text));
  if (!rule) return {
    documentType: "OTHER", confidence: "LOW",
    classificationSignals: [{ source: "URL", keyword: "arquivo PDF sem palavra-chave classificatória" }],
  };
  const values: Array<{ source: ClassificationSignal["source"]; value: string }> = [
    { source: "TITLE", value: title.toLowerCase() }, { source: "URL", value: href.toLowerCase() },
  ];
  const classificationSignals = values.flatMap((item) => rule.signals
    .filter((signal) => signal.pattern.test(item.value))
    .map((signal) => ({ source: item.source, keyword: signal.keyword })));
  return {
    documentType: rule.documentType,
    confidence: new Set(classificationSignals.map((signal) => signal.source)).size > 1 ? "HIGH" : "MEDIUM",
    classificationSignals,
  };
}

function links(base: URL, html: string) {
  const output: DiscoveredDocument[] = [];
  const pattern = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(pattern)) {
    try {
      const url = new URL(match[1], base);
      const title = match[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || url.pathname;
      if (url.protocol === "https:" && (/\.pdf(?:$|\?)/i.test(url.href) ||
        /prova|caderno|gabarito|edital|retifica|anula|resultado/i.test(title))) {
        output.push({ url: url.href, title, ...classifyDocument(title, url.href) });
      }
    } catch { /* href inválido é ignorado */ }
  }
  return [...new Map(output.map((item) => [item.url, item])).values()];
}

class PageAdapter implements ContestSourceAdapter {
  constructor(readonly name: string, private readonly hostPattern: RegExp, private readonly board?: string) {}
  supports(url: URL) { return this.hostPattern.test(url.hostname); }
  async analyze(url: URL, html: string): Promise<SourceAnalysis> {
    const documents = links(url, html);
    const hasExam = documents.some((item) => item.documentType === "EXAM");
    const hasKey = documents.some((item) => item.documentType.startsWith("ANSWER_KEY"));
    return {
      adapter: this.name, detectedBoard: this.board,
      status: hasExam && hasKey ? "READY" : "MANUAL_REVIEW_REQUIRED",
      warning: hasExam && hasKey ? undefined : "Prova e gabarito não foram identificados com segurança.",
      documents,
    };
  }
}

export class CebraspeSourceAdapter extends PageAdapter {
  constructor() { super("CebraspeSourceAdapter", /(?:cebraspe|cespe)\./i, "Cebraspe"); }
}
export class CesgranrioSourceAdapter extends PageAdapter {
  constructor() { super("CesgranrioSourceAdapter", /cesgranrio\./i, "Cesgranrio"); }
}
export class GenericOfficialPageAdapter extends PageAdapter {
  constructor() { super("GenericOfficialPageAdapter", /.*/); }
}
export class ManualSourceAdapter implements ContestSourceAdapter {
  readonly name = "ManualSourceAdapter";
  supports() { return true; }
  async analyze(url: URL): Promise<SourceAnalysis> {
    return { adapter: this.name, status: "MANUAL_REVIEW_REQUIRED",
      warning: "Informe e classifique manualmente as URLs HTTPS dos PDFs.", documents:
      /\.pdf(?:$|\?)/i.test(url.href) ? [{
        url: url.href, title: url.pathname.split("/").at(-1) ?? "PDF", documentType: "OTHER", confidence: "LOW",
        classificationSignals: [{ source: "URL", keyword: "URL de PDF informada manualmente" }],
      }] : [] };
  }
}

export const sourceAdapters: ContestSourceAdapter[] = [
  new CebraspeSourceAdapter(), new CesgranrioSourceAdapter(), new GenericOfficialPageAdapter(),
];
