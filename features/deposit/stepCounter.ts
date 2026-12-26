import type { DepositMethod } from "./types";

export type DepositScreen =
  | "account"
  | "method"
  | "country"
  | "provider"
  | "network"
  | "interac"
  | "fiat"
  | "amount"
  | "review"
  | "address";

export type DepositStepInput = {
  /** Opened on an account: no "Which account?" step. */
  locked: boolean;
  /** An account with bank details is picked. */
  fiatAccount: boolean;
  /** The fiat account is funded through mobile money / African bank. */
  fiatConverting: boolean;
  method: DepositMethod | null;
  screen: DepositScreen;
  group: "country" | "crypto";
  stepIs2: boolean;
};

/** Screens of the Add money flow in order, for the choices made so far. */
export function depositStepPath(o: DepositStepInput): DepositScreen[] {
  const head: DepositScreen[] = o.locked ? ["method"] : ["account", "method"];
  if (o.fiatAccount && !o.fiatConverting) return [...head, "fiat"];
  if (o.method === "crypto" || (o.method === null && o.group === "crypto" && o.stepIs2)) {
    return [...head, "network", "address"];
  }
  if (o.method === "interac") return [...head, "interac"];
  return [...head, "country", "provider", "amount", "review"];
}

/** Where each screen sits in the longest way through (account first). */
const ORDINAL: Record<DepositScreen, number> = {
  account: 1,
  method: 2,
  country: 3,
  network: 3,
  interac: 3,
  fiat: 3,
  provider: 4,
  address: 4,
  amount: 5,
  review: 6,
};

/**
 * Header counter. Until the way in is chosen the length of the flow is not
 * known, so it reads "Step N" with no total; after that "Step N of M", where M
 * only depends on the method. A screen missing from the path takes its usual
 * place in the flow rather than falling back to 1.
 */
export function depositStepCounter(o: DepositStepInput): { position: number; total: number | null } {
  const path = depositStepPath(o);
  const idx = path.indexOf(o.screen);
  const position = idx >= 0 ? idx + 1 : Math.max(1, ORDINAL[o.screen] - (o.locked ? 1 : 0));
  const choosing = o.screen === "account" || o.screen === "method";
  const known = !choosing || o.method !== null;
  return { position, total: known ? Math.max(path.length, position) : null };
}
