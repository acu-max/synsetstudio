import { describe, expect, it } from "vitest";
import { LEMMAS, type Annotation, type Row } from "@/lib/studio/core";
import { ANNOTATION_COLUMNS, COMPARISON_COLUMNS, buildWorkbook } from "@/lib/studio/exporters";
import { benjaminiHochberg, dominantText, fisherExact2x2, lemmaComparison, outcomeOf, significantLabel, simpleResult } from "@/lib/studio/stats";

describe("export statistics", () => {
  it("Fisher exact test matches the known tea-tasting table", () => {
    expect(fisherExact2x2(3, 1, 1, 3)).toBeCloseTo(0.4857, 4);
    expect(fisherExact2x2(10, 0, 0, 10)).toBeCloseTo(2 / 184756, 10);
    expect(fisherExact2x2(5, 5, 5, 5)).toBeCloseTo(1, 10);
  });
  it("adult 61 to 11 and child 7 to 20 is a reversal", () => {
    expect(outcomeOf([61, 11], [7, 20], true)).toBe("Reversed");
    expect(outcomeOf([61, 11], [20, 7], true)).toBe("Same dominant");
  });
  it("1 to 1 is a tie, small unequal counts are too few, unfinished lemmas are in progress", () => {
    expect(outcomeOf([1, 1], [7, 4], true)).toBe("Tie");
    expect(outcomeOf([1, 2], [7, 4], true)).toBe("Too few");
    expect(outcomeOf([61, 11], [7, 20], false)).toBe("In progress");
  });
  it("report wording: 61 to 11 against 7 to 20 is Changed and significant, 1 to 1 is Not comparable with no verdict", () => {
    const reversed = outcomeOf([61, 11], [7, 20], true);
    expect(simpleResult(reversed)).toBe("Changed");
    expect(significantLabel({ outcome: reversed, pAdjusted: fisherExact2x2(61, 11, 7, 20) })).toBe("Yes");
    expect(significantLabel({ outcome: "Same dominant", pAdjusted: 0.2 })).toBe("No");
    const tie = outcomeOf([1, 1], [7, 4], true);
    expect(simpleResult(tie)).toBe("Not comparable");
    expect(significantLabel({ outcome: tie, pAdjusted: 0.001 })).toBe("");
    expect(simpleResult("Too few")).toBe("Not comparable");
    expect(dominantText(["a.n.01", "a.n.02"], [7, 20])).toBe("a.n.02 (20 vs 7)");
    expect(dominantText(["a.n.01", "a.n.02"], [1, 1])).toBe("equal (1 vs 1)");
    expect(dominantText(["a.n.01", "a.n.02"], [1, 2])).toBe("too few (2 vs 1)");
  });
  it("Benjamini-Hochberg keeps the order and skips untested lemmas", () => {
    const adj = benjaminiHochberg([0.01, null, 0.04, 0.03, 0.005]);
    expect(adj[1]).toBeNull();
    expect(adj[4]).toBeCloseTo(0.02, 10);
    expect(adj[0]).toBeCloseTo(0.02, 10);
    expect(adj[3]).toBeCloseTo(0.04, 10);
    expect(adj[2]).toBeCloseTo(0.04, 10);
  });
});

describe("excel export", () => {
  const course = LEMMAS.find((l) => l.word === "course")!;
  const [a, b] = [course.senses[0]!.synset, course.senses[1]!.synset];
  const rows = Array.from({ length: 30 }, (_, i) => ({ rowId: i + 1, lemma: "course", previous: "p", sentence: "s", next: "n" }) as Row);
  const records: Record<number, Annotation> = {};
  rows.forEach((r, i) => {
    const label = i < 7 ? a : i < 27 ? b : "other";
    records[r.rowId] = { votes: { 1: { label, model: "m", reason: "r1", settings: {}, labeledAt: "" } }, decision: { label, method: "approved", note: "", decidedAt: "" } };
  });

  it("counts children's senses and other for a finished lemma", () => {
    const c = lemmaComparison(rows, records).find((x) => x.lemma === "course")!;
    expect(c.child).toEqual([7, 20]);
    expect(c.other).toBe(3);
    expect(c.otherShare).toBeCloseTo(0.1, 10);
    expect(c.outcome).toBe(c.adult[0] > c.adult[1] ? "Reversed" : "Same dominant");
    expect(c.p).not.toBeNull();
  });

  it("has four sheets, 12 annotation columns and Total contexts merged per lemma", async () => {
    const book = await buildWorkbook(rows, records);
    expect(book.worksheets.map((w) => w.name)).toEqual(["overview", "synsets", "comparison", "annotations"]);
    const cmp = book.getWorksheet("comparison")!;
    expect((cmp.getRow(1).values as unknown[]).slice(1)).toEqual([...COMPARISON_COLUMNS]);
    expect(COMPARISON_COLUMNS.length).toBe(5);
    expect(cmp.columnCount).toBe(5);
    const ann = book.getWorksheet("annotations")!;
    expect((ann.getRow(1).values as unknown[]).slice(1)).toEqual([...ANNOTATION_COLUMNS]);
    expect(ANNOTATION_COLUMNS.length).toBe(12);
    expect(ann.rowCount).toBe(31);
    const syn = book.getWorksheet("synsets")!;
    expect(syn.rowCount).toBe(1 + LEMMAS.reduce((n, l) => n + l.senses.length, 0));
    let row = 2;
    for (const l of LEMMAS) {
      if (l.senses.length === 2) expect(syn.getCell(row + 1, 7).master.address).toBe(syn.getCell(row, 7).address);
      const fill = syn.getCell(row, 2).fill as { fgColor?: { argb?: string } } | undefined;
      expect(fill?.fgColor?.argb).toBe(l.priority === 1 ? "FFFFFF00" : l.priority === 2 ? "FFFEFFBB" : undefined);
      if (l.word === "course") {
        expect(syn.getCell(row, 7).value).toBe(30);
        expect([syn.getCell(row, 6).value, syn.getCell(row + 1, 6).value]).toEqual([7, 20]);
      }
      row += l.senses.length;
    }
  });
});
