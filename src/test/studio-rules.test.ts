import { describe, expect, it } from "vitest";
import { LEMMAS, orderRows, senseCounts, type Row } from "@/lib/studio/core";

const mk = (rowId: number, lemma: string) => ({ rowId, lemma }) as Row;
const p1 = LEMMAS.find((l) => l.priority === 1)!.word;
const p2 = LEMMAS.find((l) => l.priority === 2)!.word;
const p3 = LEMMAS.find((l) => l.priority === 3)!.word;

describe("studio rules", () => {
  it("processes dark yellow, then light yellow, then no fill", () => {
    const out = orderRows([mk(5, p3), mk(4, p2), mk(9, p1), mk(3, p1)], "full");
    expect(out.map((r) => r.rowId)).toEqual([3, 9, 4, 5]);
  });
  it("lemma-by-lemma scope keeps only the chosen lemma", () => {
    expect(orderRows([mk(1, "band"), mk(2, "face"), mk(3, "band")], "lemma", "band").map((r) => r.rowId)).toEqual([1, 3]);
  });
  it("counts final labels per synset", () => {
    const syn = LEMMAS.find((l) => l.word === "band")!.senses[0]!.synset;
    const c = senseCounts([mk(1, "band"), mk(2, "band")], { 1: { votes: {}, decision: { label: syn, method: "manual", note: "", decidedAt: "" } } });
    const row = c.find((x) => x.synset === syn)!;
    expect([row.confirmed, row.resolved, row.total]).toEqual([1, 1, 2]);
  });
});

import { needsArbiter, type Vote } from "@/lib/studio/core";
const vote = (label: string) => ({ label, model: "m", reason: "r", settings: {}, labeledAt: "" }) as Vote;
describe("arbiter rules", () => {
  it("runs only on disagreements or uncertain agreements without a decision", () => {
    expect(needsArbiter({ votes: { 1: vote("a"), 2: vote("b") } })).toBe(true);
    expect(needsArbiter({ votes: { 1: vote("uncertain"), 2: vote("uncertain") } })).toBe(true);
    expect(needsArbiter({ votes: { 1: vote("a"), 2: vote("a") } })).toBe(false);
    expect(needsArbiter({ votes: { 1: vote("a") } })).toBe(false);
    expect(needsArbiter({ votes: { 1: vote("a"), 2: vote("b") }, decision: { label: "a", method: "manual", note: "", decidedAt: "" } })).toBe(false);
  });
});
