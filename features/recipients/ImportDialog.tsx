"use client";

import * as React from "react";
import { Notice } from "@/components/patterns/flow";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Textarea } from "@/components/ui/Input";
import {
  IMPORT_STATUS_VIEW,
  IMPORT_TEMPLATE_CSV,
  recipientErrorMessage,
  type ImportResult,
} from "@/lib/services/recipients";
import { useImportRecipients } from "./useRecipients";

const MAX_BYTES = 1_000_000;

/** Save the template through a Blob link (real app only; no network). */
function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([IMPORT_TEMPLATE_CSV], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "mboka-recipients-template.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * CSV import: paste or upload, check every row (dry run), then import the
 * rows that passed. Nothing is saved until "Import N recipients".
 */
export default function ImportDialog({ onClose, onDone }: { onClose: () => void; onDone: (message: string) => void }) {
  const run = useImportRecipients();
  const [csv, setCsv] = React.useState("");
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [preview, setPreview] = React.useState<ImportResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const readFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError("That file is too big. Split it into files under 1 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCsv(String(reader.result ?? ""));
      setFileName(file.name);
      setPreview(null);
      setError(null);
    };
    reader.onerror = () => setError("Couldn’t read that file. Try again or paste the rows.");
    reader.readAsText(file);
  };

  const check = () => {
    if (!csv.trim()) {
      setError("Paste your rows or choose a .csv file.");
      return;
    }
    setError(null);
    run.mutate(
      { csv, dryRun: true },
      {
        onSuccess: setPreview,
        onError: (err) => setError(recipientErrorMessage(err, "Couldn’t check the file. Try again.")),
      },
    );
  };

  const commit = () => {
    setError(null);
    run.mutate(
      { csv, dryRun: false },
      {
        onSuccess: (result) => {
          const saved = result.rows.filter((r) => r.status === "created" || r.status === "added_method").length;
          onDone(saved === 1 ? "1 recipient imported" : `${saved} recipients imported`);
        },
        onError: (err) => setError(recipientErrorMessage(err, "Couldn’t import. Nothing was saved. Try again.")),
      },
    );
  };

  const ready = preview?.ok ?? 0;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="lg"
        title="Import recipients"
        description="One row per payment method. Rows with the same name become one recipient."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            {preview ? (
              <Button onClick={commit} loading={run.isPending} disabled={ready === 0}>
                {ready === 1 ? "Import 1 recipient" : `Import ${ready} recipients`}
              </Button>
            ) : (
              <Button onClick={check} loading={run.isPending}>
                Check rows
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              aria-label="Choose a CSV file"
              onChange={(e) => readFile(e.target.files?.[0])}
            />
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              Choose a .csv file
            </Button>
            <Button variant="link" onClick={downloadTemplate}>
              Download the template
            </Button>
            {fileName ? <span className="text-body text-muted-foreground">{fileName}</span> : null}
          </div>
          <Field
            label="Or paste the rows"
            hint="Header row first: name, type, email, phone, country_code, destination_id, account, label, and detail.<key> for rail fields."
          >
            <Textarea
              rows={6}
              className="font-mono text-body"
              value={csv}
              onChange={(e) => {
                setCsv(e.target.value);
                setFileName(null);
                setPreview(null);
              }}
              spellCheck={false}
            />
          </Field>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {preview ? <ImportPreview result={preview} /> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ImportPreview({ result }: { result: ImportResult }) {
  return (
    <section aria-label="Import check" className="flex flex-col gap-2">
      <p role="status" className="text-body-lg text-foreground">
        {result.total} {result.total === 1 ? "row" : "rows"} checked · {result.ok} ready · {result.errors}{" "}
        {result.errors === 1 ? "problem" : "problems"}
      </p>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-body">
          <thead className="text-label font-bold uppercase tracking-label text-subtle-foreground">
            <tr className="border-b border-border">
              <th scope="col" className="px-3 py-2">
                Row
              </th>
              <th scope="col" className="px-3 py-2">
                Name
              </th>
              <th scope="col" className="px-3 py-2">
                Result
              </th>
              <th scope="col" className="px-3 py-2">
                Detail
              </th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row) => {
              const view = IMPORT_STATUS_VIEW[row.status] ?? IMPORT_STATUS_VIEW.error;
              return (
                <tr key={row.row} className="border-b border-border last:border-b-0">
                  <td className="px-3 py-2 font-mono">{row.row}</td>
                  <td className="px-3 py-2">{row.name || "—"}</td>
                  <td className="px-3 py-2">
                    <Badge tone={view.tone}>{view.label}</Badge>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {row.message ? `${row.message}${row.field ? ` (${row.field})` : ""}` : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
