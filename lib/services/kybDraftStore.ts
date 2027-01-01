/**
 * Unsaved KYB answers for the screen the user is on, kept in sessionStorage so
 * a reload doesn't wipe them. Everything up to the last Continue is already
 * saved on the backend; this only covers typing since then.
 *
 * Privacy: sessionStorage lives in this tab only and is gone when the tab
 * closes. Government ID numbers, BVN and NIN are never written here, the copy
 * is removed on submit and on sign-out, and anything older than a day is ignored.
 */
import type { KybWizardAssociateDraft, KybWizardProfileDraft } from "./kyb";

const PREFIX = "mboka:kyb-draft:";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

type Stored = { v: 1; savedAt: number; draft: KybWizardProfileDraft };

const SENSITIVE: (keyof KybWizardAssociateDraft)[] = ["idNumber", "bvn", "nin"];

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function key(businessId: number): string {
  return `${PREFIX}${businessId}`;
}

/** The draft minus government ID numbers, BVN and NIN. */
export function redactKybDraft(draft: KybWizardProfileDraft): KybWizardProfileDraft {
  return {
    ...draft,
    associates: draft.associates.map((a) => {
      const copy = { ...a };
      for (const k of SENSITIVE) copy[k] = "" as never;
      return copy;
    }),
  };
}

export function saveLocalKybDraft(businessId: number, draft: KybWizardProfileDraft, now = Date.now()): void {
  const s = storage();
  if (!s) return;
  try {
    const value: Stored = { v: 1, savedAt: now, draft: redactKybDraft(draft) };
    s.setItem(key(businessId), JSON.stringify(value));
  } catch {
    // Storage full or blocked: the backend copy is still there.
  }
}

export function loadLocalKybDraft(businessId: number, now = Date.now()): KybWizardProfileDraft | null {
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(key(businessId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Stored>;
    if (parsed?.v !== 1 || typeof parsed.savedAt !== "number" || !parsed.draft) return null;
    if (now - parsed.savedAt > MAX_AGE_MS) {
      s.removeItem(key(businessId));
      return null;
    }
    const d = parsed.draft;
    if (typeof d !== "object" || !Array.isArray(d.associates)) return null;
    return d;
  } catch {
    return null;
  }
}

export function clearLocalKybDraft(businessId: number): void {
  try {
    storage()?.removeItem(key(businessId));
  } catch {
    // ignore
  }
}

/** On sign-out: drop every business's local KYB draft. */
export function clearAllLocalKybDrafts(): void {
  const s = storage();
  if (!s) return;
  try {
    for (let i = s.length - 1; i >= 0; i -= 1) {
      const k = s.key(i);
      if (k?.startsWith(PREFIX)) s.removeItem(k);
    }
  } catch {
    // ignore
  }
}

/**
 * Lay the local (newer, unsaved) answers over the backend's copy. A local field
 * only wins when it has a value, so a saved answer is never blanked; the
 * redacted ID numbers, BVN and NIN always come from the backend.
 */
export function mergeKybDrafts(server: KybWizardProfileDraft, local: KybWizardProfileDraft | null): KybWizardProfileDraft {
  if (!local) return server;
  const pick = <T,>(a: T, b: T): T => (typeof b === "string" ? (b.trim() ? b : a) : b ?? a);
  const merged: KybWizardProfileDraft = { ...server };
  for (const k of Object.keys(server) as (keyof KybWizardProfileDraft)[]) {
    if (k === "associates" || k === "attestedAccurate") continue;
    (merged as Record<string, unknown>)[k] = pick(server[k], local[k]);
  }
  const byId = new Map(server.associates.map((a) => [a.id, a]));
  const associates = local.associates.length
    ? local.associates.map((la) => {
        const sa = byId.get(la.id);
        if (!sa) return la;
        const out = { ...sa };
        for (const k of Object.keys(sa) as (keyof KybWizardAssociateDraft)[]) {
          if (SENSITIVE.includes(k)) continue;
          (out as Record<string, unknown>)[k] = pick(sa[k], la[k]);
        }
        return out;
      })
    : server.associates;
  merged.associates = associates;
  return merged;
}
