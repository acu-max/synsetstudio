import type { AgentConfig } from "./runner";

const KEY = "synset-studio:settings:v2";
export type ArbiterMode = "off" | "manual" | "auto";
export type Prefs = { agents?: [AgentConfig, AgentConfig]; arbiter?: AgentConfig & { mode: ArbiterMode }; scope?: "lemma" | "full"; lemma?: string; limit?: number };

/** Settings (never the API key) persist in this browser. Call only from effects or handlers. */
export function loadPrefs(): Prefs {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Prefs; } catch { return {}; }
}
export function savePrefs(p: Partial<Prefs>) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...loadPrefs(), ...p })); } catch { /* ignore */ }
}
