import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Annotation, Row } from "@/lib/studio/core";
import { buildExcel, downloadBlob } from "@/lib/studio/exporters";

export function ExportPanel({ rows, records }: { rows: Row[]; records: Record<number, Annotation> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function downloadExcel() {
    setBusy(true);
    setError(false);
    try {
      const date = new Date().toISOString().slice(0, 10);
      downloadBlob(await buildExcel(rows, records), `acu_synset_studio_${date}.xlsx`);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <Button disabled={busy} onClick={downloadExcel}>
        <FileSpreadsheet className="h-4 w-4" /> {busy ? "Preparing Excel" : "Download Excel"}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">Could not prepare the Excel report. Try again.</p>}
    </div>
  );
}
