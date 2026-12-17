import { LEMMAS, type Annotation, type Row } from "./core";

const LOG_FACT: number[] = [0];
function logFact(n: number): number {
  for (let i = LOG_FACT.length; i <= n; i++) LOG_FACT.push((LOG_FACT[i - 1] ?? 0) + Math.log(i));
  return LOG_FACT[n] ?? 0;
}

/** Two-sided Fisher exact test for the table [[a, b], [c, d]]. */
export function fisherExact2x2(a: number, b: number, c: number, d: number): number {
  const r1 = a + b, r2 = c + d, c1 = a + c, n = r1 + r2;
  if (r1 === 0 || r2 === 0) return 1;
  const prob = (x: number) =>
    Math.exp(logFact(r1) + logFact(r2) + logFact(c1) + logFact(n - c1) - logFact(n) - logFact(x) - logFact(r1 - x) - logFact(c1 - x) - logFact(r2 - c1 + x));
  const lo = Math.max(0, c1 - r2), hi = Math.min(r1, c1), obs = prob(a);
  let p = 0;
  for (let x = lo; x <= hi; x++) { const q = prob(x); if (q <= obs * (1 + 1e-7)) p += q; }
  return Math.min(1, p);
}

/** Benjamini-Hochberg adjusted p values; null entries are skipped and stay null. */
export function benjaminiHochberg(ps: (number | null)[]): (number | null)[] {
  const idx = ps.map((p, i) => ({ p, i })).filter((x): x is { p: number; i: number } => x.p !== null).sort((x, y) => x.p - y.p);
  const out: (number | null)[] = ps.map(() => null);
  let min = 1;
  for (let k = idx.length - 1; k >= 0; k--) {
    const e = idx[k]!;
    min = Math.min(min, (e.p * idx.length) / (k + 1));
    out[e.i] = min;
  }
  return out;
}

export type Outcome = "Same dominant" | "Reversed" | "Tie" | "Too few" | "In progress";
export const MIN_TARGET_INSTANCES = 5;

/** Tie is checked first, then the minimum count, then whether the more frequent sense is the same in both corpora. */
export function outcomeOf(adult: [number, number], child: [number, number], complete: boolean): Outcome {
  if (!complete) return "In progress";
  if (adult[0] === adult[1] || child[0] === child[1]) return "Tie";
  if (adult[0] + adult[1] < MIN_TARGET_INSTANCES || child[0] + child[1] < MIN_TARGET_INSTANCES) return "Too few";
  return adult[0] > adult[1] === child[0] > child[1] ? "Same dominant" : "Reversed";
}

export type SimpleResult = "Same" | "Changed" | "Not comparable" | "In progress";
/** The plain wording used in the Excel report. A tie or too few instances cannot be compared. */
export const simpleResult = (o: Outcome): SimpleResult =>
  o === "Same dominant" ? "Same" : o === "Reversed" ? "Changed" : o === "In progress" ? "In progress" : "Not comparable";

/** Yes or No only for lemmas that can be compared; significant means adjusted p below .05. */
export function significantLabel(c: { outcome: Outcome; pAdjusted: number | null }): "Yes" | "No" | "" {
  const r = simpleResult(c.outcome);
  if ((r !== "Same" && r !== "Changed") || c.pAdjusted === null) return "";
  return c.pAdjusted < 0.05 ? "Yes" : "No";
}

/** "synset (61 vs 11)", or "equal" / "too few" in place of the synset when no dominant sense can be named. */
export function dominantText(senses: [string, string], counts: [number, number]): string {
  const hi = Math.max(...counts), lo = Math.min(...counts);
  const name = counts[0] === counts[1] ? "equal" : hi + lo < MIN_TARGET_INSTANCES ? "too few" : counts[0] > counts[1] ? senses[0] : senses[1];
  return `${name} (${hi} vs ${lo})`;
}

export type LemmaComparison = {
  lemma: string; priority: 1 | 2 | 3; senses: [string, string];
  adult: [number, number]; child: [number, number];
  total: number; resolved: number; other: number; outcome: Outcome;
  adultDominant: string | null; childDominant: string | null;
  /** Share of the more frequent sense among the two target senses. */
  adultShare: number | null; childShare: number | null;
  /** Share of the adult-dominant sense (first sense on an adult tie) in each corpus. */
  refAdultShare: number | null; refChildShare: number | null;
  p: number | null; pAdjusted: number | null; otherShare: number | null;
};

export function lemmaComparison(rows: Row[], records: Record<number, Annotation>): LemmaComparison[] {
  const total = new Map<string, number>(), resolved = new Map<string, number>(), byLabel = new Map<string, number>();
  for (const r of rows) {
    total.set(r.lemma, (total.get(r.lemma) ?? 0) + 1);
    const d = records[r.rowId]?.decision;
    if (!d) continue;
    resolved.set(r.lemma, (resolved.get(r.lemma) ?? 0) + 1);
    byLabel.set(`${r.lemma}|${d.label}`, (byLabel.get(`${r.lemma}|${d.label}`) ?? 0) + 1);
  }
  const share = (x: number, y: number) => (x + y > 0 ? x / (x + y) : null);
  const list = LEMMAS.filter((l) => l.senses.length >= 2).map((l): LemmaComparison => {
    const s0 = l.senses[0]!, s1 = l.senses[1]!;
    const adult: [number, number] = [s0.semcor ?? 0, s1.semcor ?? 0];
    const child: [number, number] = [byLabel.get(`${l.word}|${s0.synset}`) ?? 0, byLabel.get(`${l.word}|${s1.synset}`) ?? 0];
    const tot = total.get(l.word) ?? 0, res = resolved.get(l.word) ?? 0;
    const outcome = outcomeOf(adult, child, tot > 0 && res === tot);
    const dom = (c: [number, number]) => (c[0] === c[1] ? null : c[0] > c[1] ? s0.synset : s1.synset);
    const ref = adult[1] > adult[0] ? 1 : 0;
    const tested = outcome === "Same dominant" || outcome === "Reversed";
    const done = outcome !== "In progress";
    return {
      lemma: l.word, priority: l.priority, senses: [s0.synset, s1.synset], adult, child, total: tot, resolved: res,
      other: res - child[0] - child[1], outcome,
      adultDominant: dom(adult), childDominant: done ? dom(child) : null,
      adultShare: share(Math.max(...adult), Math.min(...adult)), childShare: done ? share(Math.max(...child), Math.min(...child)) : null,
      refAdultShare: share(adult[ref]!, adult[1 - ref]!), refChildShare: done ? share(child[ref]!, child[1 - ref]!) : null,
      p: tested && adult[0] + adult[1] > 0 && child[0] + child[1] > 0 ? fisherExact2x2(adult[0], adult[1], child[0], child[1]) : null,
      pAdjusted: null, otherShare: res > 0 ? (res - child[0] - child[1]) / res : null,
    };
  });
  const adj = benjaminiHochberg(list.map((c) => c.p));
  list.forEach((c, i) => { c.pAdjusted = adj[i] ?? null; });
  return list;
}
