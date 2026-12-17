import { useSyncExternalStore } from "react";
import { loadDefinitions } from "./synsets";
import { getMeta, readAll, setMeta, writeRows } from "./db";
import type { Annotation, AgentSettings, ArbiterVerdict, Decision, Vote } from "./core";

/** Old localStorage key: read once to migrate into IndexedDB, never written again, kept as a fallback copy. */
const LEGACY_KEY = "synset-studio:annotations:v1";
type State = {
  records: Record<number, Annotation>; apiKey: string; version: number;
  ready: boolean; saveError: string | null; unsaved: number;
};
let state: State = { records: {}, apiKey: "", version: 0, ready: false, saveError: null, unsaved: 0 };
const listeners = new Set<() => void>();

// Pending writes: rowId -> latest value (undefined = delete). Flushed in one transaction, serialized.
let dirty = new Map<number, Annotation | undefined>();
let clearPending = false;
let chain: Promise<void> = Promise.resolve();
let timer: ReturnType<typeof setTimeout> | undefined;

function emit() {
  state = { ...state, version: state.version + 1, unsaved: dirty.size };
  listeners.forEach((l) => l());
}
function patch(p: Partial<State>) { state = { ...state, ...p }; emit(); }

function scheduleFlush() {
  clearTimeout(timer);
  timer = setTimeout(() => { void flush(); }, 150);
}

/** Commits every pending change to IndexedDB. Resolves after commit; on failure keeps the rows pending and sets saveError. */
function flush(): Promise<void> {
  clearTimeout(timer);
  chain = chain.then(async () => {
    if (!dirty.size && !clearPending) return;
    const batch = dirty, clear = clearPending;
    dirty = new Map(); clearPending = false;
    try {
      await writeRows(batch, clear);
      if (state.saveError) state = { ...state, saveError: null };
    } catch (e) {
      // Put them back so nothing is lost; newer edits win.
      batch.forEach((v, k) => { if (!dirty.has(k)) dirty.set(k, v); });
      if (clear) clearPending = true;
      state = { ...state, saveError: (e as Error)?.message || "Saving failed" };
    }
    emit();
  });
  return chain;
}

function change(rowId: number, value: Annotation | undefined) {
  if (value === undefined) { const r = { ...state.records }; delete r[rowId]; state.records = r; }
  else state.records = { ...state.records, [rowId]: value };
  dirty.set(rowId, value);
  emit();
  scheduleFlush();
}

export const store = {
  get: () => state,
  subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); },
  async hydrate() {
    loadDefinitions();
    try {
      void navigator.storage?.persist?.();
      const fromDb = await readAll();
      if (!(await getMeta("migrated"))) {
        let legacy: Record<number, Annotation> = {};
        try { legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? "{}"); } catch { /* ignore */ }
        const add = new Map<number, Annotation>();
        Object.entries(legacy).forEach(([k, v]) => { const id = Number(k); if (!fromDb[id]) { add.set(id, v); fromDb[id] = v; } });
        if (add.size) await writeRows(add);
        await setMeta("migrated", true);
      }
      // Changes made before hydrate finished win over stored ones.
      state.records = { ...fromDb, ...state.records };
      patch({ ready: true, saveError: null });
    } catch (e) {
      patch({ ready: false, saveError: `Browser storage unavailable: ${(e as Error)?.message ?? e}. Nothing will be saved; do not run.` });
    }
  },
  flush,
  retrySave() { void flush(); },
  /** The Gemini key lives only in this page's memory: never persisted anywhere. */
  setKey(k: string) { patch({ apiKey: k }); },
  saveVote(rowId: number, agent: 1 | 2, vote: Vote) {
    const prev = state.records[rowId] ?? { votes: {} };
    change(rowId, { ...prev, votes: { ...prev.votes, [agent]: vote } });
  },
  decide(rowId: number, decision: Decision | undefined) {
    const prev = state.records[rowId] ?? { votes: {} };
    const next: Annotation = { votes: prev.votes };
    if (prev.arbiter) next.arbiter = prev.arbiter;
    if (decision) next.decision = decision;
    change(rowId, next);
  },
  saveArbiter(rowId: number, v: ArbiterVerdict) {
    const prev = state.records[rowId] ?? { votes: {} };
    change(rowId, { ...prev, arbiter: v });
  },
  /** Restore a backup: merge overwrites matching rows, replace swaps everything. */
  importRecords(records: Record<number, Annotation>, mode: "merge" | "replace") {
    if (mode === "replace") { state.records = { ...records }; dirty = new Map(); clearPending = true; }
    else state.records = { ...state.records, ...records };
    Object.entries(records).forEach(([k, v]) => dirty.set(Number(k), v));
    emit(); return flush();
  },
  reset(rowIds?: number[]) {
    if (!rowIds) { state.records = {}; dirty = new Map(); clearPending = true; emit(); return flush(); }
    const r = { ...state.records };
    rowIds.forEach((id) => { delete r[id]; dirty.set(id, undefined); });
    state.records = r; emit(); return flush();
  },
};

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (e) => {
    if (dirty.size || clearPending) { void flush(); e.preventDefault(); e.returnValue = ""; }
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void flush(); });
}

export function useStudio() {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
export type { AgentSettings };
