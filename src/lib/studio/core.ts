import lemmasJson from "@/lib/lemmas.json";

export type Sense = { excelRow: number; synset: string; definition: string; examples: string; semcor: number | null };
export type Lemma = { word: string; priority: 1 | 2 | 3; senses: Sense[] };
export type Row = {
  rowId: number; lemma: string; textId: string; sentenceN: string; form: string; c5Tag: string;
  tagStatus: string; previous: string; sentence: string; next: string;
};
export type AgentSettings = { thinkingLevel?: string; temperature?: number; maxOutputTokens?: number; topP?: number; topK?: number; seed?: number };
export type Vote = { label: string; model: string; reason: string; settings: AgentSettings; labeledAt: string };
export type ArbiterVerdict = { label: string; reason: string; sides: "1" | "2" | "both" | "neither"; model: string; settings: AgentSettings; at: string };
export type Decision = { label: string; method: "approved" | "manual" | "arbiter"; note: string; decidedAt: string };
export type Annotation = { votes: { 1?: Vote; 2?: Vote }; decision?: Decision; arbiter?: ArbiterVerdict };
export type Status = "pending" | "partial" | "review" | "final";

export const PRIORITY_NAMES = { 1: "Dark yellow", 2: "Light yellow", 3: "No fill" } as const;
export const SPECIAL_LABELS = ["other", "uncertain"] as const;
/** Built-in definitions; replaced in place when the user loads their own (see synsets.ts). */
export const DEFAULT_LEMMAS = lemmasJson as Lemma[];
export const LEMMAS: Lemma[] = [...DEFAULT_LEMMAS];
export const LEMMA_BY_WORD = new Map(LEMMAS.map((l) => [l.word, l]));
export function applyLemmas(list: Lemma[]) {
  LEMMAS.splice(0, LEMMAS.length, ...list);
  LEMMA_BY_WORD.clear();
  list.forEach((l) => LEMMA_BY_WORD.set(l.word, l));
}

export function labelsFor(lemma: Lemma): string[] {
  return [...lemma.senses.map((s) => s.synset), ...SPECIAL_LABELS];
}

export function parseRows(raw: unknown[][]): Row[] {
  return raw.map((r) => ({
    rowId: r[0] as number, lemma: r[1] as string, textId: r[2] as string, sentenceN: r[3] as string,
    form: r[4] as string, c5Tag: r[5] as string, tagStatus: r[6] as string,
    previous: r[7] as string, sentence: r[8] as string, next: r[9] as string,
  }));
}

export function statusOf(a: Annotation | undefined): Status {
  if (!a) return "pending";
  if (a.decision) return "final";
  if (a.votes[1] && a.votes[2]) return "review";
  if (a.votes[1] || a.votes[2]) return "partial";
  return "pending";
}

export function agreement(a: Annotation | undefined): string | null {
  const v1 = a?.votes[1], v2 = a?.votes[2];
  return v1 && v2 && v1.label === v2.label ? v1.label : null;
}

/** The arbiter is only for rows with both votes, no decision, and a disagreement or an uncertain vote. */
export function needsArbiter(a: Annotation | undefined): boolean {
  const v1 = a?.votes[1], v2 = a?.votes[2];
  if (!v1 || !v2 || a?.decision) return false;
  return v1.label !== v2.label || v1.label === "uncertain";
}

/** Priority order: dark yellow, light yellow, no fill; workbook lemma order inside a group; CSV order inside a lemma. */
export function orderRows(rows: Row[], scope: "full" | "lemma", lemma?: string): Row[] {
  const index = new Map(LEMMAS.map((l, i) => [l.word, i]));
  const rank = (w: string) => {
    const l = LEMMA_BY_WORD.get(w);
    return (l ? l.priority : 9) * 1000 + (index.get(w) ?? 999);
  };
  return rows
    .filter((r) => scope === "full" || r.lemma === lemma)
    .sort((a, b) => rank(a.lemma) - rank(b.lemma) || a.rowId - b.rowId);
}

export function senseCounts(rows: Row[], records: Record<number, Annotation>) {
  const totals = new Map<string, number>(), resolved = new Map<string, number>(), confirmed = new Map<string, number>();
  for (const r of rows) {
    totals.set(r.lemma, (totals.get(r.lemma) ?? 0) + 1);
    const d = records[r.rowId]?.decision;
    if (d) {
      resolved.set(r.lemma, (resolved.get(r.lemma) ?? 0) + 1);
      confirmed.set(`${r.lemma}|${d.label}`, (confirmed.get(`${r.lemma}|${d.label}`) ?? 0) + 1);
    }
  }
  return LEMMAS.flatMap((l) =>
    l.senses.map((s) => ({
      lemma: l.word, priority: l.priority, excelRow: s.excelRow, synset: s.synset, semcor: s.semcor,
      confirmed: confirmed.get(`${l.word}|${s.synset}`) ?? 0,
      resolved: resolved.get(l.word) ?? 0, total: totals.get(l.word) ?? 0,
    })),
  );
}
