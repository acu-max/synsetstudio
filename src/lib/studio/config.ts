import { useSyncExternalStore } from "react";
import { loadPrefs, savePrefs, type ArbiterMode } from "./prefs";
import type { AgentConfig } from "./runner";

export const DEFAULT_MODEL = "gemini-3.8-flash";
export type ArbiterConfig = AgentConfig & { mode: ArbiterMode };
export type Config = { agents: [AgentConfig, AgentConfig]; arbiter: ArbiterConfig; open: boolean };

const defaults = (): Config => ({
  agents: [
    { model: DEFAULT_MODEL, settings: { thinkingLevel: "LOW", seed: 0 } },
    { model: DEFAULT_MODEL, settings: { thinkingLevel: "MEDIUM", seed: 1 } },
  ],
  arbiter: { model: "gemini-4-hydrogen", settings: { thinkingLevel: "HIGH", seed: 2 }, mode: "manual" },
  open: false,
});

let cfg: Config = defaults();
const ls = new Set<() => void>();

/** Agent and arbiter settings shared by Settings, Runner and Review; saved in this browser. */
export const config = {
  get: () => cfg,
  hydrate() {
    const p = loadPrefs();
    cfg = { ...cfg, agents: p.agents ?? cfg.agents, arbiter: p.arbiter ?? cfg.arbiter };
    ls.forEach((l) => l());
  },
  set(p: Partial<Config>) {
    cfg = { ...cfg, ...p };
    savePrefs({ agents: cfg.agents, arbiter: cfg.arbiter });
    ls.forEach((l) => l());
  },
};
const d = defaults();
export const useConfig = () =>
  useSyncExternalStore(
    (l) => (ls.add(l), () => ls.delete(l)),
    () => cfg,
    () => d,
  );
