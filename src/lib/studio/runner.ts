import { useSyncExternalStore } from "react";
import { LEMMA_BY_WORD, needsArbiter, statusOf, type AgentSettings, type Row } from "./core";
import { arbitrateRow, labelRow } from "./gemini";
import type { ArbiterConfig } from "./config";
import { store } from "./store";

export type RunState = { status: "idle" | "running" | "pausing" | "paused" | "completed" | "error"; target: number; processed: number; current?: Row | undefined; error?: string | undefined };
let run: RunState = { status: "idle", target: 0, processed: 0 };
const ls = new Set<() => void>();
let stop = false;
const set = (p: Partial<RunState>) => { run = { ...run, ...p }; ls.forEach((l) => l()); };
export const useRun = () => useSyncExternalStore((l) => (ls.add(l), () => ls.delete(l)), () => run, () => run);

export type AgentConfig = { model: string; settings: AgentSettings };

/** Ask the arbiter for one row; a verdict already saved with the same model, settings and votes is reused. */
export async function arbitrate(row: Row, arb: AgentConfig) {
  const a = store.get().records[row.rowId];
  const v1 = a?.votes[1], v2 = a?.votes[2];
  if (!v1 || !v2) return;
  const prev = a.arbiter;
  if (prev && prev.model === arb.model && JSON.stringify(prev.settings) === JSON.stringify(arb.settings) && prev.at > v1.labeledAt && prev.at > v2.labeledAt) return;
  const out = await arbitrateRow(store.get().apiKey, arb.model, LEMMA_BY_WORD.get(row.lemma)!, row, arb.settings, [v1, v2]);
  store.saveArbiter(row.rowId, { ...out, model: arb.model, settings: arb.settings, at: new Date().toISOString() });
}

export function pauseRun() { if (run.status === "running") { stop = true; set({ status: "pausing" }); } }

/** Each agent labels the row independently; a vote already saved with the same model and settings is reused. */
export async function startRun(rows: Row[], agents: [AgentConfig, AgentConfig], limit: number, arbiter?: ArbiterConfig) {
  if (run.status === "running" || run.status === "pausing") return;
  if (!store.get().ready) { set({ status: "error", error: "Saved data is still loading or storage is unavailable; not starting." }); return; }
  const key = store.get().apiKey;
  const pending = rows.filter((r) => ["pending", "partial"].includes(statusOf(store.get().records[r.rowId])));
  const batch = limit > 0 ? pending.slice(0, limit) : pending;
  stop = false;
  set({ status: batch.length ? "running" : "completed", target: batch.length, processed: 0, error: undefined, current: undefined });
  for (const row of batch) {
    if (stop) break;
    set({ current: row });
    const lemma = LEMMA_BY_WORD.get(row.lemma)!;
    try {
      await Promise.all(([1, 2] as const).map(async (n) => {
        const cfg = agents[n - 1]!;
        const existing = store.get().records[row.rowId]?.votes[n];
        if (existing && existing.model === cfg.model && JSON.stringify(existing.settings) === JSON.stringify(cfg.settings)) return;
        const { label, reason } = await labelRow(key, cfg.model, lemma, row, cfg.settings);
        store.saveVote(row.rowId, n, { label, reason, model: cfg.model, settings: cfg.settings, labeledAt: new Date().toISOString() });
      }));
      if (arbiter?.mode === "auto" && needsArbiter(store.get().records[row.rowId])) await arbitrate(row, arbiter);
    } catch (e) {
      set({ status: "error", error: (e as Error).message });
      return;
    }
    // Do not move on until this row is committed to disk; stop the run if saving fails.
    await store.flush();
    if (store.get().saveError) { set({ status: "error", error: `Saving failed, run stopped: ${store.get().saveError}` }); return; }
    set({ processed: run.processed + 1 });
  }
  await store.flush();
  set({ status: stop ? "paused" : "completed", current: undefined });
}
