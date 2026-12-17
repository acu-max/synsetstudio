import { useMemo } from "react";
import { LEMMAS, type Annotation, type Row } from "@/lib/studio/core";
import { PriorityDot } from "./Context";

export function CountsPanel({ rows, records }: { rows: Row[]; records: Record<number, Annotation> }) {
  const data = useMemo(() => {
    const m = new Map<string, Record<string, number>>();
    for (const r of rows) {
      const c = m.get(r.lemma) ?? { total: 0, pending: 0 };
      c["total"]!++;
      const d = records[r.rowId]?.decision;
      if (d) c[d.label] = (c[d.label] ?? 0) + 1; else c["pending"]!++;
      m.set(r.lemma, c);
    }
    return m;
  }, [rows, records]);
  const th = "px-3 py-2 text-left text-xs uppercase tracking-wider text-muted-foreground";
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b border-border"><tr>
          <th className={th}>Lemma</th><th className={th}>Synset 1</th><th className={th}>Synset 2</th>
          <th className={th}>Other</th><th className={th}>Uncertain</th><th className={th}>Pending</th><th className={th}>Total</th>
        </tr></thead>
        <tbody>
          {LEMMAS.map((l) => {
            const c = data.get(l.word) ?? {};
            const n = (k: string) => c[k] ?? 0;
            return (
              <tr key={l.word} className="border-b border-border last:border-0">
                <td className="px-3 py-2"><span className="inline-flex items-center gap-2"><PriorityDot p={l.priority} />{l.word}</span></td>
                {[0, 1].map((i) => <td key={i} className="px-3 py-2 font-mono"><span title={l.senses[i]?.synset}>{l.senses[i] ? n(l.senses[i]!.synset) : "-"}</span><div className="text-xs text-muted-foreground">{l.senses[i]?.synset}</div></td>)}
                <td className="px-3 py-2 font-mono">{n("other")}</td>
                <td className="px-3 py-2 font-mono">{n("uncertain")}</td>
                <td className="px-3 py-2 font-mono">{n("pending")}</td>
                <td className="px-3 py-2 font-mono">{n("total")}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
