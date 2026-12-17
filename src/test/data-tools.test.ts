import { readFileSync } from "node:fs";
import { describe, expect, it, beforeEach } from "vitest";
import { parseBackup, parseSynsetWorkbook } from "@/lib/studio/synsets";
import { store } from "@/lib/studio/store";

const vote = (label: string) => ({ votes: { 1: { label, model: "m", reason: "", settings: {}, labeledAt: "" } } });
beforeEach(() => store.reset());

describe("backup and reset", () => {
  it("merge keeps rows not in the file, replace drops them", () => {
    store.importRecords({ 1: vote("a"), 2: vote("b") }, "replace");
    store.importRecords({ 2: vote("c") }, "merge");
    expect(store.get().records[1]?.votes[1]?.label).toBe("a");
    expect(store.get().records[2]?.votes[1]?.label).toBe("c");
    store.importRecords({ 3: vote("d") }, "replace");
    expect(Object.keys(store.get().records)).toEqual(["3"]);
  });
  it("lemma reset removes only that lemma's rows", () => {
    store.importRecords({ 1: vote("a"), 2: vote("b") }, "replace");
    store.reset([1]);
    expect(Object.keys(store.get().records)).toEqual(["2"]);
  });
  it("rejects files that are not backups", () => {
    expect(() => parseBackup('{"foo":1}')).toThrow();
  });
});

describe("synset workbook", () => {
  it("reads band as priority 1 with its two synsets", async () => {
    const b = readFileSync("public/data/summary_stimuli_synsets.xlsx");
    const list = await parseSynsetWorkbook(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    const band = list.find((l) => l.word === "band")!;
    expect(band.priority).toBe(1);
    expect(band.senses.map((s) => s.synset)).toEqual(["band.n.07", "dance_band.n.01"]);
    expect(list.length).toBe(57);
  });
});
