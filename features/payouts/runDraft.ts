/**
 * Draft run kept in this browser tab (sessionStorage) until server-side
 * drafts exist. Never stores preview tokens or batch ids. Skipped when no
 * business scope is known, so a shared device never leaks another tenant's
 * draft.
 */
import type { RunRow } from "@/lib/services/payoutRuns";

export type RunDraft = {
  v: 1;
  name: string;
  sourceAccountId: string;
  rows: RunRow[];
  savedAt: string;
};

const PREFIX = "mboka.payout-run.draft.v1:";

function storage(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function key(scopeId: string | number | null | undefined): string | null {
  const id = scopeId === null || scopeId === undefined ? "" : String(scopeId).trim();
  return id ? `${PREFIX}${id}` : null;
}

export function loadRunDraft(scopeId: string | number | null | undefined): RunDraft | null {
  const k = key(scopeId);
  const s = storage();
  if (!k || !s) return null;
  try {
    const parsed = JSON.parse(s.getItem(k) || "null") as RunDraft | null;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.rows)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveRunDraft(scopeId: string | number | null | undefined, draft: Omit<RunDraft, "v" | "savedAt">) {
  const k = key(scopeId);
  const s = storage();
  if (!k || !s) return;
  try {
    s.setItem(k, JSON.stringify({ ...draft, v: 1, savedAt: new Date().toISOString() }));
  } catch {
    // Quota or private mode: the draft just isn't kept.
  }
}

export function clearRunDraft(scopeId: string | number | null | undefined) {
  const k = key(scopeId);
  const s = storage();
  if (k && s) s.removeItem(k);
}
