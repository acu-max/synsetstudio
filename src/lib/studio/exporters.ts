import { renderCharts, type ChartImage } from "./charts";
import { LEMMA_BY_WORD, LEMMAS, senseCounts, statusOf, type Annotation, type Row } from "./core";
import { dominantText, lemmaComparison, significantLabel, simpleResult, type SimpleResult } from "./stats";

export const EXPORT_COLUMNS = [
  "row_id", "lemma", "text_id", "sentence_n", "form", "c5_tag", "tag_status", "previous_sentence", "sentence", "next_sentence",
  "priority", "status", "final_label", "decision_method", "review_note", "decided_at",
  "agent_1_label", "agent_1_model", "agent_1_reason", "agent_1_labeled_at",
  "agent_2_label", "agent_2_model", "agent_2_reason", "agent_2_labeled_at",
  "agent_1_settings", "agent_2_settings",
  "arbiter_label", "arbiter_sides", "arbiter_model", "arbiter_reason",
] as const;
const SOURCE_COLS = 11;

export function exportRows(rows: Row[], records: Record<number, Annotation>): (string | number | null)[][] {
  return rows.map((r) => {
    const a = records[r.rowId], d = a?.decision;
    const v = (n: 1 | 2) => { const x = a?.votes[n]; return x ? [x.label, x.model, x.reason, x.labeledAt] : [null, null, null, null]; };
    const st = (n: 1 | 2) => { const x = a?.votes[n]; return x ? JSON.stringify(x.settings) : null; };
    return [r.rowId, r.lemma, r.textId, r.sentenceN, r.form, r.c5Tag, r.tagStatus, r.previous, r.sentence, r.next,
      LEMMA_BY_WORD.get(r.lemma)?.priority ?? null, statusOf(a),
      d?.label ?? null, d?.method ?? null, d?.note ?? null, d?.decidedAt ?? null, ...v(1), ...v(2), st(1), st(2),
      a?.arbiter?.label ?? null, a?.arbiter?.sides ?? null, a?.arbiter?.model ?? null, a?.arbiter?.reason ?? null];
  });
}

function csvCell(v: unknown, guard: boolean) {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (guard && /^[\s]*[=+\-@]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildCsv(rows: Row[], records: Record<number, Annotation>): string {
  const lines = [EXPORT_COLUMNS.join(",")];
  for (const row of exportRows(rows, records)) lines.push(row.map((v, i) => csvCell(v, i >= SOURCE_COLS)).join(","));
  return "\uFEFF" + lines.join("\r\n");
}

export const ANNOTATION_COLUMNS = [
  "row_id", "lemma", "previous_sentence", "sentence", "next_sentence",
  "agent_1_decision", "agent_1_reason", "agent_2_decision", "agent_2_reason",
  "arbiter_decision", "arbiter_reason", "final_decision",
] as const;

export function annotationRows(rows: Row[], records: Record<number, Annotation>): (string | number | null)[][] {
  return rows.map((r) => {
    const a = records[r.rowId];
    return [r.rowId, r.lemma, r.previous, r.sentence, r.next,
      a?.votes[1]?.label ?? null, a?.votes[1]?.reason ?? null, a?.votes[2]?.label ?? null, a?.votes[2]?.reason ?? null,
      a?.arbiter?.label ?? null, a?.arbiter?.reason ?? null, a?.decision?.label ?? null];
  });
}

const GREEN = "FF234C43";
const PRIORITY_FILL: Record<1 | 2 | 3, string | null> = { 1: "FFFFFF00", 2: "FFFEFFBB", 3: null };
const RESULT_FILL: Record<SimpleResult, string> = { Same: "FFE2EFDA", Changed: "FFF8CBAD", "Not comparable": "FFF2F2F2", "In progress": "FFF2F2F2" };
export const COMPARISON_COLUMNS = ["Lemma", "Dominant in adults (SemCor)", "Dominant in children (BNC)", "Result", "Significant?"] as const;
const clean = (v: string | number | null) => (typeof v === "string" ? v.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "") : v);

/** Workbook with four sheets: overview (four figures, two charts), synsets, comparison (five columns), annotations. */
export async function buildWorkbook(rows: Row[], records: Record<number, Annotation>, charts: ChartImage[] = []) {
  const ExcelJS = (await import("exceljs")).default;
  type Cell = import("exceljs").Cell;
  type Sheet = import("exceljs").Worksheet;
  const book = new ExcelJS.Workbook();
  const solid = (c: Cell, argb: string) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb } }; };
  const head = (c: Cell) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } }; solid(c, GREEN);
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  };
  const line = { style: "thin" as const, color: { argb: "FFBFBFBF" } };
  const box = (c: Cell) => { c.border = { top: line, left: line, bottom: line, right: line }; };
  const header = (ws: Sheet, names: readonly string[], widths: number[]) => {
    ws.addRow([...names]);
    ws.getRow(1).height = 32;
    names.forEach((_, i) => { head(ws.getCell(1, i + 1)); ws.getColumn(i + 1).width = widths[i] ?? 14; });
  };
  const comp = lemmaComparison(rows, records);
  const counts = new Map(senseCounts(rows, records).map((s) => [`${s.lemma}|${s.synset}`, s]));

  const over = book.addWorksheet("overview", { views: [{ showGridLines: false }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 1 } });
  const syn = book.addWorksheet("synsets", { views: [{ state: "frozen", ySplit: 1 }] });
  const cmp = book.addWorksheet("comparison", { views: [{ state: "frozen", xSplit: 1, ySplit: 1 }] });
  const ann = book.addWorksheet("annotations", { views: [{ state: "frozen", xSplit: 2, ySplit: 1 }] });

  // synsets: one row per sense, whole row filled by priority, Total contexts merged per lemma
  header(syn, ["word", "definition", "examples", "WordNet_synset", "semcor_instances (adult)", "NBC_instances (children)", "Total contexts"], [14, 80, 50, 24, 16, 16, 16]);
  for (const l of LEMMAS) {
    const start = syn.rowCount + 1;
    let total = 0;
    for (const s of l.senses) {
      const c = counts.get(`${l.word}|${s.synset}`);
      total = c?.total ?? 0;
      syn.addRow([l.word, clean(s.definition), clean(s.examples) || null, s.synset, s.semcor, c && c.total > 0 && c.resolved === c.total ? c.confirmed : null, null]);
    }
    const end = syn.rowCount;
    if (end < start) continue;
    if (end > start) syn.mergeCells(start, 7, end, 7);
    const tc = syn.getCell(start, 7);
    tc.value = total;
    tc.alignment = { vertical: "middle", horizontal: "center" };
    const fill = PRIORITY_FILL[l.priority];
    for (let r = start; r <= end; r++) for (let c = 1; c <= 7; c++) {
      const cell = syn.getCell(r, c);
      if (fill) solid(cell, fill);
      box(cell);
    }
  }

  // comparison: one row per lemma, five columns
  header(cmp, COMPARISON_COLUMNS, [16, 36, 36, 20, 16]);
  for (const c of comp) {
    const done = c.outcome !== "In progress", result = simpleResult(c.outcome), sig = significantLabel(c);
    const row = cmp.addRow([c.lemma, dominantText(c.senses, c.adult), done ? dominantText(c.senses, c.child) : null, result, sig || null]);
    row.height = 20;
    row.eachCell({ includeEmpty: true }, (cell) => { box(cell); cell.alignment = { vertical: "middle" }; });
    const fill = PRIORITY_FILL[c.priority];
    if (fill) solid(row.getCell(1), fill);
    row.getCell(1).font = { bold: true };
    solid(row.getCell(4), RESULT_FILL[result]);
    row.getCell(4).font = { bold: result === "Changed" };
    row.getCell(5).font = { bold: sig === "Yes" };
    for (const i of [4, 5]) row.getCell(i).alignment = { vertical: "middle", horizontal: "center" };
  }
  if (comp.length) cmp.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COMPARISON_COLUMNS.length } };

  // annotations: sentences, both agents, arbiter, final decision
  header(ann, ANNOTATION_COLUMNS, ANNOTATION_COLUMNS.map((h) => (/sentence|reason/.test(h) ? 48 : Math.max(14, h.length + 3))));
  for (const r of annotationRows(rows, records)) ann.addRow(r.map(clean));
  ann.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ANNOTATION_COLUMNS.length } };

  // overview: title, four figures, two charts, three short notes
  over.getColumn(1).width = 3;
  for (let i = 2; i <= 16; i++) over.getColumn(i).width = 13;
  const merged = (range: string, value: string | number, font: Partial<import("exceljs").Font>, wrap = false) => {
    over.mergeCells(range);
    const c = over.getCell(range.split(":")[0] ?? range);
    c.value = value; c.font = font; c.alignment = { vertical: "middle", horizontal: wrap ? "left" : "center", wrapText: wrap };
    return c;
  };
  merged("B1:P1", "Dominant senses: adults (SemCor) and children (BNC, ages 0 to 15)", { bold: true, size: 16, color: { argb: GREEN } }, true);
  merged("B2:P2", "Question: is the sense that is dominant for adults also the dominant one for children?", { size: 11, color: { argb: "FF595959" } }, true);
  over.getRow(1).height = 30;
  const kpis: [number, string, string][] = [
    [comp.length, "words (lemmas), two senses each", GREEN],
    [comp.filter((c) => simpleResult(c.outcome) === "Same").length, "same dominant sense in adults and children", GREEN],
    [comp.filter((c) => simpleResult(c.outcome) === "Changed").length, "dominant sense changed in children", "FFC2410C"],
    [comp.filter((c) => significantLabel(c) === "Yes").length, "words with a significant difference", GREEN],
  ];
  kpis.forEach(([value, label, color], i) => {
    const a = String.fromCharCode(66 + i * 4), b = String.fromCharCode(68 + i * 4);
    solid(merged(`${a}4:${b}5`, value, { bold: true, size: 24, color: { argb: "FFFFFFFF" } }), color);
    const t = merged(`${a}6:${b}7`, label, { size: 11, color: { argb: "FF234C43" } });
    t.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    solid(t, "FFE2EFDA");
  });
  const place = (key: ChartImage["key"], col: number) => {
    const ch = charts.find((x) => x.key === key);
    if (!ch) return;
    const id = book.addImage({ base64: ch.dataUrl, extension: "png" });
    over.addImage(id, { tl: { col, row: 8 }, ext: { width: ch.width, height: ch.height } });
  };
  place("result", 1);
  place("significance", 8);
  const notes = [
    "Same: the sense used most by adults is also the sense used most by children. Changed: children use the other sense most.",
    "Not comparable: the two senses are equally frequent in one corpus, or one corpus has fewer than 5 examples of the two senses.",
    "Significant = Yes: the adult and child counts differ more than chance would explain (Fisher's exact test, corrected for testing many words, p below .05). The comparison sheet lists every word.",
  ];
  notes.forEach((n, i) => {
    const r = 27 + i * 2;
    const c = merged(`B${r}:P${r + 1}`, n, { size: 11 }, true);
    c.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  });
  return book;
}

export async function buildExcel(rows: Row[], records: Record<number, Annotation>): Promise<Blob> {
  const book = await buildWorkbook(rows, records, renderCharts(lemmaComparison(rows, records)));
  const out = await book.xlsx.writeBuffer();
  return new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
