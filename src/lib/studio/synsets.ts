import { applyLemmas, DEFAULT_LEMMAS, LEMMAS, type Annotation, type Lemma } from "./core";

const DEFS_KEY = "synset-studio:definitions:v1";
const BOOK_KEY = "synset-studio:workbook:v1";

/** Same rules as the original preprocessing: columns A word, B definition, C examples, D synset, E SemCor; priority from column A fill. */
export async function parseSynsetWorkbook(buf: ArrayBuffer): Promise<Lemma[]> {
  const ExcelJS = (await import("exceljs")).default;
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(buf);
  const ws = book.getWorksheet("synsets");
  if (!ws) throw new Error('The workbook has no "synsets" sheet.');
  const out: Lemma[] = [];
  const text = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "object" && v && "richText" in v ? (v as { richText: { text: string }[] }).richText.map((t) => t.text).join("") : String(v)).trim();
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const word = text(row.getCell(1).value), synset = text(row.getCell(4).value);
    if (!word || !synset) return;
    const fill = row.getCell(1).fill as { fgColor?: { argb?: string } } | undefined;
    const argb = (fill?.fgColor?.argb ?? "").toUpperCase().slice(-6);
    const priority = argb === "FFFF00" ? 1 : argb === "FEFFBB" ? 2 : 3;
    const sc = Number(row.getCell(5).value);
    const sense = { excelRow: n, synset, definition: text(row.getCell(2).value), examples: text(row.getCell(3).value), semcor: Number.isFinite(sc) && text(row.getCell(5).value) !== "" ? sc : null };
    const last = out[out.length - 1];
    if (last && last.word === word) last.senses.push(sense);
    else out.push({ word, priority, senses: [sense] });
  });
  if (!out.length) throw new Error("No synset rows found.");
  return out;
}

export function diffLemmas(before: Lemma[], after: Lemma[]): string[] {
  const msgs: string[] = [];
  const b = new Map(before.map((l) => [l.word, l])), a = new Map(after.map((l) => [l.word, l]));
  for (const l of after) {
    const o = b.get(l.word);
    if (!o) { msgs.push(`${l.word}: new lemma`); continue; }
    if (o.priority !== l.priority) msgs.push(`${l.word}: priority ${o.priority} to ${l.priority}`);
    const os = new Map(o.senses.map((s) => [s.synset, s]));
    for (const s of l.senses) {
      const x = os.get(s.synset);
      if (!x) msgs.push(`${l.word}: new synset ${s.synset}`);
      else {
        if (x.definition !== s.definition) msgs.push(`${s.synset}: definition changed`);
        if (x.examples !== s.examples) msgs.push(`${s.synset}: examples changed`);
        if (x.semcor !== s.semcor) msgs.push(`${s.synset}: SemCor changed`);
      }
    }
    for (const s of o.senses) if (!l.senses.some((y) => y.synset === s.synset)) msgs.push(`${l.word}: synset ${s.synset} removed`);
  }
  for (const l of before) if (!a.has(l.word)) msgs.push(`${l.word}: lemma removed`);
  return msgs;
}

const toB64 = (buf: ArrayBuffer) => { let s = ""; new Uint8Array(buf).forEach((c) => (s += String.fromCharCode(c))); return btoa(s); };

/** Apply saved custom definitions; call from effects only. */
export function loadDefinitions() {
  try { const raw = localStorage.getItem(DEFS_KEY); if (raw) applyLemmas(JSON.parse(raw) as Lemma[]); } catch { /* ignore */ }
}
export function hasCustomDefinitions() {
  try { return localStorage.getItem(DEFS_KEY) !== null; } catch { return false; }
}
export function saveDefinitions(list: Lemma[], workbook?: ArrayBuffer) {
  localStorage.setItem(DEFS_KEY, JSON.stringify(list));
  if (workbook) localStorage.setItem(BOOK_KEY, toB64(workbook));
  applyLemmas(list);
}
export function resetDefinitions() {
  localStorage.removeItem(DEFS_KEY); localStorage.removeItem(BOOK_KEY);
  applyLemmas(DEFAULT_LEMMAS);
}
export async function workbookBytes(): Promise<ArrayBuffer> {
  const b64 = localStorage.getItem(BOOK_KEY);
  if (b64) return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
  return (await fetch("/data/summary_stimuli_synsets.xlsx")).arrayBuffer();
}

export type Backup = { app: "synset-studio"; version: 1; exportedAt: string; records: Record<number, Annotation>; definitions?: Lemma[] };
export function makeBackup(records: Record<number, Annotation>): Backup {
  const b: Backup = { app: "synset-studio", version: 1, exportedAt: new Date().toISOString(), records };
  if (hasCustomDefinitions()) b.definitions = [...LEMMAS];
  return b;
}
export function parseBackup(text: string): Backup {
  const d = JSON.parse(text) as Partial<Backup>;
  if (d.app !== "synset-studio" || typeof d.records !== "object" || !d.records) throw new Error("This is not a Synset Studio backup file.");
  for (const [k, v] of Object.entries(d.records)) if (!Number.isFinite(Number(k)) || typeof v !== "object" || !v || !("votes" in v)) throw new Error("The backup file is damaged.");
  return d as Backup;
}
