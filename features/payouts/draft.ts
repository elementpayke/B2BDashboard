/**
 * Unsent payment kept in this browser tab (sessionStorage) so a refresh or a
 * closed flow doesn't lose work. Scoped per business so a shared device never
 * shows another tenant's people. Never stores preview tokens.
 */
import type { Person } from "@/lib/services/sendToMany";

export type Draft = { v: 1; label: string; people: Person[]; savedAt: string };

const PREFIX = "mboka.send-to-many.draft.v1:";

function store(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function keyFor(scope: string | number | null | undefined): string | null {
  const id = scope === null || scope === undefined ? "" : String(scope).trim();
  return id ? PREFIX + id : null;
}

export function loadDraft(scope: string | number | null | undefined): Draft | null {
  const k = keyFor(scope);
  const s = store();
  if (!k || !s) return null;
  try {
    const parsed = JSON.parse(s.getItem(k) || "null") as Draft | null;
    return parsed && parsed.v === 1 && Array.isArray(parsed.people) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveDraft(scope: string | number | null | undefined, draft: { label: string; people: Person[] }) {
  const k = keyFor(scope);
  const s = store();
  if (!k || !s) return;
  try {
    s.setItem(k, JSON.stringify({ ...draft, v: 1, savedAt: new Date().toISOString() }));
  } catch {
    // Quota or private mode: the draft just isn't kept.
  }
}

export function clearDraft(scope: string | number | null | undefined) {
  const k = keyFor(scope);
  const s = store();
  if (k && s) s.removeItem(k);
}
