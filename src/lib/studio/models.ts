export type ModelInfo = {
  id: string; name: string; thinkingLevels: string[]; fields: SettingField[];
  maxTemperature?: number | undefined; outputLimit?: number | undefined; live?: boolean;
};
export type SettingField = "thinkingLevel" | "maxOutputTokens" | "seed" | "temperature" | "topP" | "topK";

export const CATALOG: Record<string, string> = {
  "gemini-3.1-flash-lite": "Gemini 3.1 Flash-Lite",
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite",
  "gemini-3.6-flash": "Gemini 3.6 Flash",
  "gemini-3.8-flash": "Gemini 3.8 Flash",
  "gemini-4-hydrogen": "Gemini 4 Hydrogen",
  "gemini-4-argon": "Gemini 4 Argon",
  "gemini-4-neon": "Gemini 4 Neon",
};
const STD = ["LOW", "MEDIUM", "HIGH"];
const FLASH = ["MINIMAL", ...STD];
const EXT = [...STD, "XHIGH"];
/** MINIMAL exists up to 3.6 Flash; 3.8 and Gemini 4 do not offer it. */
const LEVELS: Record<string, string[]> = {
  "gemini-3.1-flash-lite": FLASH, "gemini-3.5-flash-lite": FLASH, "gemini-3.6-flash": FLASH,
  "gemini-3-flash-preview": FLASH, "gemini-3.8-flash": STD, "gemini-3.1-pro-preview": STD,
  "gemini-3-pro-preview": ["LOW", "HIGH"], "gemini-4-hydrogen": EXT, "gemini-4-argon": STD,
  "gemini-4-neon": EXT, "gemini-4-carbon": ["LOW", "MEDIUM", "HIGH"],
};

export function thinkingLevelsFor(id: string, thinking?: boolean): string[] {
  if (thinking === false) return [];
  return LEVELS[id] ?? (thinking ? ["LOW", "HIGH"] : []);
}

function version(id: string): number[] {
  return (id.split("-")[1] ?? "0").split(".").map((n) => Number(n) || 0);
}
const older = (a: number[], b: number[]) => (a[0]! - b[0]! || (a[1] ?? 0) - (b[1] ?? 0)) < 0;

export function modelInfo(id: string, live?: { name?: string | undefined; thinking?: boolean; outputLimit?: number | undefined; maxTemperature?: number | undefined; topK?: number | undefined }): ModelInfo {
  const levels = thinkingLevelsFor(id, live?.thinking);
  const fields: SettingField[] = ["maxOutputTokens", "seed"];
  if (levels.length) fields.push("thinkingLevel");
  let maxTemperature: number | undefined;
  if (older(version(id), [3, 6])) {
    maxTemperature = live?.maxTemperature ?? 2;
    fields.push("temperature", "topP");
    if (!live || live.topK) fields.push("topK");
  }
  return { id, name: live?.name ?? CATALOG[id] ?? id, thinkingLevels: levels, fields, maxTemperature, outputLimit: live?.outputLimit, live: !!live };
}

export const catalogModels = () => Object.keys(CATALOG).map((id) => modelInfo(id));

/** Drops settings the chosen model does not accept, e.g. MINIMAL on 3.8 Flash. */
export function cleanSettings<T extends Record<string, unknown>>(m: ModelInfo, s: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) {
    if (v === undefined || !m.fields.includes(k as SettingField)) continue;
    if (k === "thinkingLevel" && !m.thinkingLevels.includes(v as string)) continue;
    out[k] = v;
  }
  return out as T;
}
