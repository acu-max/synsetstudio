import { significantLabel, simpleResult, type LemmaComparison } from "./stats";

export type ChartImage = { key: "result" | "significance"; dataUrl: string; width: number; height: number };
type Bar = { label: string; value: number; color: string };

const INK = "#1f2937", MUTED = "#6b7280", GRID = "#d1d5db", GREEN = "#234c43", ORANGE = "#c2410c", GREY = "#9ca3af";
const FONT = "Arial, Helvetica, sans-serif";

/** Plain vertical bars with the count on top of each bar. Returns null where no canvas exists. */
function barChart(key: ChartImage["key"], title: string, subtitle: string, bars: Bar[]): ChartImage | null {
  if (typeof document === "undefined") return null;
  const width = 600, height = 320, left = 30, right = 30, top = 96, bottom = 46;
  const el = document.createElement("canvas");
  el.width = width * 2; el.height = height * 2;
  let ctx: CanvasRenderingContext2D | null = null;
  try { ctx = el.getContext("2d"); } catch { ctx = null; }
  if (!ctx) return null;
  const c = ctx;
  c.scale(2, 2);
  c.fillStyle = "#ffffff"; c.fillRect(0, 0, width, height);
  const text = (s: string, x: number, y: number, size: number, o: { bold?: boolean; color?: string; align?: CanvasTextAlign } = {}) => {
    c.font = `${o.bold ? "bold " : ""}${size}px ${FONT}`;
    c.fillStyle = o.color ?? INK; c.textAlign = o.align ?? "left"; c.textBaseline = "middle";
    c.fillText(s, x, y);
  };
  text(title, 16, 24, 17, { bold: true });
  text(subtitle, 16, 48, 12, { color: MUTED });
  const plotH = height - top - bottom, base = top + plotH, slot = (width - left - right) / bars.length, barW = Math.min(110, slot * 0.6);
  const max = Math.max(1, ...bars.map((b) => b.value));
  bars.forEach((b, i) => {
    const h = (plotH * b.value) / max, x = left + slot * i + (slot - barW) / 2;
    c.fillStyle = b.color; c.fillRect(x, base - h, barW, h);
    text(String(b.value), x + barW / 2, base - h - 16, 22, { bold: true, align: "center" });
    text(b.label, x + barW / 2, base + 20, 13, { align: "center" });
  });
  c.strokeStyle = GRID; c.lineWidth = 1; c.beginPath(); c.moveTo(left, base + 0.5); c.lineTo(width - right, base + 0.5); c.stroke();
  return { key, dataUrl: el.toDataURL("image/png"), width, height };
}

/** Browser only: the two overview charts as PNG data URLs. Returns [] where no canvas exists. */
export function renderCharts(list: LemmaComparison[]): ChartImage[] {
  const n = (r: string) => list.filter((c) => simpleResult(c.outcome) === r).length;
  const sig = (s: string) => list.filter((c) => significantLabel(c) === s).length;
  const result: Bar[] = [
    { label: "Same", value: n("Same"), color: GREEN },
    { label: "Changed", value: n("Changed"), color: ORANGE },
    { label: "Not comparable", value: n("Not comparable"), color: GREY },
  ];
  if (n("In progress") > 0) result.push({ label: "In progress", value: n("In progress"), color: "#e5e7eb" });
  return [
    barChart("result", "Is the dominant sense the same?", "Number of words. Adults (SemCor) compared with children (BNC).", result),
    barChart("significance", "Is the difference significant?", `Number of words, among the ${sig("Yes") + sig("No")} that can be compared.`, [
      { label: "Yes", value: sig("Yes"), color: GREEN },
      { label: "No", value: sig("No"), color: GREY },
    ]),
  ].filter((c): c is ChartImage => c !== null);
}
