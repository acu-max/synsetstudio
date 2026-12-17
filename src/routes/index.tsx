import { createFileRoute } from "@tanstack/react-router";
import { CountsPanel } from "@/components/studio/Counts";
import { useEffect, useMemo, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ExportPanel } from "@/components/studio/Export";
import { PriorityDot } from "@/components/studio/Context";
import { ReviewPanel } from "@/components/studio/Review";
import { applyLemmas, DEFAULT_LEMMAS, LEMMAS, orderRows, parseRows, PRIORITY_NAMES, type Annotation, type Row } from "@/lib/studio/core";
import { parseBackup } from "@/lib/studio/synsets";
import backupUrl from "../../backup/backup.json?url&no-inline";

export const Route = createFileRoute("/")({ component: Studio });

type Snapshot = { rows: Row[]; records: Record<number, Annotation> };

function Studio() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [scope, setScope] = useState<"lemma" | "full">("lemma");
  const [selectedLemma, setLemma] = useState<string>();
  const lemma = selectedLemma ?? LEMMAS[0]!.word;
  const rows = snapshot?.rows;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function loadSnapshot() {
      try {
        const [corpus, response] = await Promise.all([
          fetch(`${import.meta.env.BASE_URL}data/concordance.json`, { signal }),
          fetch(backupUrl, { signal }),
        ]);
        if (!corpus.ok || !response.ok) throw new Error("Could not load the published annotations.");
        const [rawRows, text] = await Promise.all([corpus.json(), response.text()]);
        const backup = parseBackup(text);
        const rows = parseRows(rawRows);
        if (signal.aborted) return;
        applyLemmas(backup.definitions ?? DEFAULT_LEMMAS);
        setSnapshot({ rows, records: backup.records });
      } catch {
        if (!signal.aborted) setLoadFailed(true);
      }
    }
    void loadSnapshot();
    return () => controller.abort();
  }, []);

  const scopeRows = useMemo(() => (rows ? orderRows(rows, scope, lemma) : []), [rows, scope, lemma]);
  const lemmaCounts = useMemo(() => {
    const m = new Map<string, number>();
    rows?.forEach((r) => m.set(r.lemma, (m.get(r.lemma) ?? 0) + 1));
    return m;
  }, [rows]);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-6 py-6">
          <div>
            <h1 className="font-display text-3xl tracking-tight">ACU Synset Studio</h1>
            <p className="text-sm text-muted-foreground">{LEMMAS.length} lemmas · {LEMMAS.reduce((n, l) => n + l.senses.length, 0)} senses · {rows ? rows.length.toLocaleString() : "..."} corpus rows</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <div className="mb-1 text-xs uppercase tracking-wider text-muted-foreground">Scope</div>
              <div className="inline-flex rounded-md border border-border p-0.5">
                {(["lemma", "full"] as const).map((s) => (
                  <button key={s} aria-pressed={scope === s} disabled={!snapshot} onClick={() => setScope(s)} className={`rounded px-3 py-1.5 text-sm ${scope === s ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}>
                    {s === "lemma" ? "Lemma-by-lemma" : "Full"}
                  </button>
                ))}
              </div>
            </div>
            {scope === "lemma" && (
              <div>
                <label htmlFor="lemma" className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">Lemma</label>
                <select id="lemma" disabled={!snapshot} value={lemma} onChange={(e) => setLemma(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                  {([1, 2, 3] as const).map((p) => (
                    <optgroup key={p} label={`Priority ${p}: ${PRIORITY_NAMES[p]}`}>
                      {LEMMAS.filter((l) => l.priority === p).map((l) => <option key={l.word} value={l.word}>{l.word} ({lemmaCounts.get(l.word) ?? 0})</option>)}
                    </optgroup>
                  ))}
                </select>
              </div>
            )}
            {scope === "lemma" && <PriorityDot p={LEMMAS.find((l) => l.word === lemma)!.priority} />}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        {loadFailed ? (
          <p role="alert" className="text-destructive">Could not load the published annotations. Refresh the page to try again.</p>
        ) : !snapshot ? (
          <p role="status" className="text-muted-foreground">Loading published annotations…</p>
        ) : (
          <Tabs defaultValue="review">
            <TabsList>
              <TabsTrigger value="review">Review Studio</TabsTrigger>
              <TabsTrigger value="counts">Sense Counts</TabsTrigger>
              <TabsTrigger value="export">Export</TabsTrigger>
            </TabsList>
            <TabsContent value="review" className="mt-6"><ReviewPanel key={scope === "full" ? "full" : lemma} scopeRows={scopeRows} records={snapshot.records} /></TabsContent>
            <TabsContent value="counts" className="mt-6"><CountsPanel rows={snapshot.rows} records={snapshot.records} /></TabsContent>
            <TabsContent value="export" className="mt-6"><ExportPanel rows={snapshot.rows} records={snapshot.records} /></TabsContent>
          </Tabs>
        )}
      </main>
    </div>
  );
}
