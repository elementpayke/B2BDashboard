"use client";
import * as React from "react";
import { TickMark } from "@/components/patterns/flow";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { DocumentUploadState } from "@/lib/hooks/useKybWizard";
import { cn } from "@/lib/utils";

const ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

export function DocumentCard({
  row,
  index,
  disabled,
  onPick,
  onRetry,
  onView,
  onReplace,
}: {
  row: DocumentUploadState;
  index: number;
  disabled: boolean;
  onPick: (index: number, file: File | null) => void;
  onRetry: (index: number) => void;
  onView: (index: number) => void;
  onReplace: (index: number) => void | Promise<boolean>;
}) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = React.useState(false);
  const [replacing, setReplacing] = React.useState(false);
  const titleId = React.useId();
  const accepting = !row.submitted && !row.uploading && !disabled;

  const take = (file: File | null | undefined) => {
    if (file && accepting) onPick(index, file);
  };

  const replace = async () => {
    setReplacing(true);
    try {
      const ok = await onReplace(index);
      if (ok !== false) inputRef.current?.click();
    } finally {
      setReplacing(false);
    }
  };

  const status = row.uploading ? (
    <Badge tone="warning">Uploading</Badge>
  ) : row.submitted ? (
    <Badge tone="success">Uploaded</Badge>
  ) : row.error ? (
    <Badge tone="danger">Not uploaded</Badge>
  ) : (
    <Badge tone="neutral">Needed</Badge>
  );

  return (
    <li
      data-slot="kyb-document"
      aria-labelledby={titleId}
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4 transition-[border-color,background-color] duration-150 ease-standard",
        dragOver
          ? "border-primary bg-accent"
          : row.error
            ? "border-destructive"
            : "border-border",
      )}
      onDragOver={(e) => {
        if (!accepting) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        take(e.dataTransfer.files?.[0]);
      }}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-pill",
            row.submitted
              ? "bg-accent text-accent-foreground"
              : "bg-muted text-muted-foreground",
          )}
        >
          {row.submitted ? (
            <TickMark className="size-5" />
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="size-5"
            >
              <path
                d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"
                strokeLinejoin="round"
              />
              <path d="M14 3v5h5" strokeLinejoin="round" />
            </svg>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              id={titleId}
              className="text-lead font-semibold leading-snug text-foreground"
            >
              {row.label}
            </h3>
            {status}
          </div>
          <p className="mt-0.5 text-body leading-snug text-muted-foreground">
            {row.helpText || row.description}
          </p>
          {row.file && !row.submitted && !row.error ? (
            <p className="mt-1 truncate text-body text-foreground">
              {row.file.name}
            </p>
          ) : null}
          {row.error ? (
            <p
              role="alert"
              className="mt-2 text-body font-semibold text-destructive-text"
            >
              {row.error}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {row.submitted ? (
              <>
                {row.uploadedDocId && row.downloadable ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-11"
                    onClick={() => onView(index)}
                  >
                    View
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-11"
                  loading={replacing}
                  disabled={disabled}
                  onClick={() => void replace()}
                >
                  Replace
                </Button>
              </>
            ) : row.file && row.error && !row.uploading ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-11"
                  onClick={() => onRetry(index)}
                >
                  Try again
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-11"
                  onClick={() => inputRef.current?.click()}
                >
                  Choose another file
                </Button>
              </>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                className="h-11"
                loading={row.uploading}
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
              >
                {row.uploading ? "Uploading…" : "Choose file"}
              </Button>
            )}
            {accepting && !row.file ? (
              <span className="hidden text-body text-muted-foreground desktop:inline">
                or drop it here
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          take(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
    </li>
  );
}
