import { useMemo, useState } from "react";
import { Check, Gavel } from "lucide-react";
import { Button } from "@/components/ui/button";
import { agreement, LEMMA_BY_WORD, statusOf, type Annotation, type Row } from "@/lib/studio/core";
import { CATALOG } from "@/lib/studio/models";
import { reviewPage } from "@/lib/studio/review-pagination";
import { Marked } from "./Context";

const FILTERS = {
  all: "All labeled",
  agree: "Agreements",
  disagree: "Disagreements",
  arbiter: "Arbiter suggested",
  final: "Finalized",
} as const;

type Filter = keyof typeof FILTERS;

function matchesFilter(filter: Filter, annotation: Annotation | undefined) {
  switch (filter) {
    case "all": return statusOf(annotation) !== "pending";
    case "agree": return agreement(annotation) !== null;
    case "disagree": {
      const first = annotation?.votes[1];
      const second = annotation?.votes[2];
      return !!first && !!second && first.label !== second.label;
    }
    case "arbiter": return !!annotation?.arbiter;
    case "final": return !!annotation?.decision;
  }
}

function VoteBox({ n, a }: { n: 1 | 2; a?: Annotation | undefined }) {
  const v = a?.votes[n];
  return (
    <div className="rounded-md border border-border bg-background p-3">
      <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Agent {n}</span><span className="font-mono">{v?.model ?? "no vote"}</span></div>
      {v && <>
        <div className="mt-1 font-mono text-sm font-semibold">{v.label}</div>
        <p className="mt-1 text-sm text-muted-foreground">{v.reason}</p>
      </>}
    </div>
  );
}

function ArbiterBox({ verdict }: { verdict: NonNullable<Annotation["arbiter"]> }) {
  const side = { "1": "sides with Agent 1", "2": "sides with Agent 2", both: "agrees with both", neither: "sides with neither" }[verdict.sides];
  return (
    <div className="mt-2 rounded-md border border-primary/40 bg-primary/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1"><Gavel className="h-3.5 w-3.5" /> Arbiter{side ? `, ${side}` : ""}</span>
        <span className="font-mono">{CATALOG[verdict.model] ?? verdict.model}</span>
      </div>
      <div className="mt-1 font-mono text-sm font-semibold">{verdict.label}</div>
      <p className="mt-1 text-sm text-muted-foreground">{verdict.reason}</p>
    </div>
  );
}

function Card({ row, a }: { row: Row; a?: Annotation | undefined }) {
  const lemma = LEMMA_BY_WORD.get(row.lemma);
  const agreed = agreement(a);
  const final = a?.decision;

  return (
    <article className={`rounded-lg border bg-card p-5 ${final ? "border-success/50" : agreed ? "border-border" : "border-warning/60"}`}>
      <header className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="rounded bg-secondary px-2 py-0.5 font-semibold text-secondary-foreground">{row.lemma}</span>
        <span className="font-mono">row {row.rowId}</span><span>·</span><span className="font-mono">{row.textId}:{row.sentenceN}</span>
        <span className="font-mono">{row.c5Tag}</span><span>{row.tagStatus}</span>
        <span className="ml-auto">{final ? `Final (${final.method})` : agreed ? "Agents agree" : statusOf(a) === "review" ? "Agents disagree" : "Partial annotation"}</span>
      </header>
      <div className="space-y-1 font-serif text-[15px] leading-relaxed">
        <p className="text-muted-foreground">{row.previous}</p>
        <p className="text-foreground"><Marked text={row.sentence} /></p>
        <p className="text-muted-foreground">{row.next}</p>
      </div>
      <div className="mt-4 grid gap-2 md:grid-cols-2"><VoteBox n={1} a={a} /><VoteBox n={2} a={a} /></div>
      {a?.arbiter && <ArbiterBox verdict={a.arbiter} />}
      {lemma && <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground">Candidate senses</summary>
        <ul className="mt-2 space-y-1">{lemma.senses.map((s) => <li key={s.synset}><span className="font-mono font-semibold">{s.synset}</span>: {s.definition}{s.examples && <em className="text-muted-foreground"> ({s.examples})</em>}</li>)}</ul>
      </details>}
      {final && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 rounded-md bg-success/15 px-3 py-1.5 font-mono text-sm text-success"><Check className="h-4 w-4" />{final.label}</span>
          {final.note && <span className="text-sm text-muted-foreground">Note: {final.note}</span>}
        </div>
      )}
    </article>
  );
}

export function ReviewPanel({ scopeRows, records }: { scopeRows: Row[]; records: Record<number, Annotation> }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(0);
  const list = useMemo(() => scopeRows.filter((r) => matchesFilter(filter, records[r.rowId])), [scopeRows, records, filter]);
  const { rows: visibleRows, pages, currentPage } = reviewPage(list, page);
  const pagination = pages > 1 && (
    <div className="flex items-center gap-3 text-sm">
      <Button size="sm" variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
      <span>Page {currentPage + 1} of {pages}</span>
      <Button size="sm" variant="outline" disabled={currentPage >= pages - 1} onClick={() => setPage(currentPage + 1)}>Next</Button>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => { setFilter(f); setPage(0); }} className={`rounded-full border px-3 py-1 text-sm ${filter === f ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-accent"}`}>
            {FILTERS[f]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">{list.length.toLocaleString()} rows</span>
        {pagination}
      </div>
      {list.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-10 text-center text-muted-foreground">No rows match this filter.</p>
      ) : (
        visibleRows.map((r) => <Card key={r.rowId} row={r} a={records[r.rowId]} />)
      )}
      {pagination && <div className="flex justify-center">{pagination}</div>}
    </div>
  );
}
