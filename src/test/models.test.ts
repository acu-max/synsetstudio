import { describe, expect, it } from "vitest";
import { cleanSettings, modelInfo, thinkingLevelsFor } from "@/lib/studio/models";

describe("model settings", () => {
  it("3.6 Flash offers MINIMAL", () => expect(thinkingLevelsFor("gemini-3.6-flash")).toContain("MINIMAL"));
  it("3.8 Flash has no MINIMAL", () => expect(thinkingLevelsFor("gemini-3.8-flash")).not.toContain("MINIMAL"));
  it("drops MINIMAL when switching to 3.8", () => {
    expect(cleanSettings(modelInfo("gemini-3.8-flash"), { thinkingLevel: "MINIMAL", seed: 42 })).toEqual({ seed: 42 });
  });
  it("temperature only below 3.6", () => {
    expect(modelInfo("gemini-3.5-flash-lite").fields).toContain("temperature");
    expect(modelInfo("gemini-3.6-flash").fields).not.toContain("temperature");
  });
});
