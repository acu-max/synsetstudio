import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { readAll } from "@/lib/studio/db";
import { store } from "@/lib/studio/store";
import type { Vote } from "@/lib/studio/core";

const vote = (label: string): Vote => ({ label, model: "m", reason: "r".repeat(300), settings: {}, labeledAt: "2026-01-01" });

describe("annotation storage", () => {
  it("keeps all 11,366 rows on disk, beyond the old 5 MB localStorage cap", async () => {
    localStorage.setItem("synset-studio:annotations:v1", JSON.stringify({ 7: { votes: { 1: vote("legacy") } } }));
    await store.hydrate();
    expect(store.get().ready).toBe(true);
    for (let i = 1; i <= 11366; i++) { store.saveVote(i, 1, vote("a")); store.saveVote(i, 2, vote("b")); }
    await store.flush();
    expect(store.get().saveError).toBeNull();
    const disk = await readAll();
    expect(Object.keys(disk).length).toBe(11366);
    expect(disk[11366]?.votes[2]?.label).toBe("b");
  });
  it("reset of one row removes it from disk", async () => {
    await store.reset([5]);
    const disk = await readAll();
    expect(disk[5]).toBeUndefined();
    expect(disk[6]).toBeDefined();
  });
});
