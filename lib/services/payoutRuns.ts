/**
 * Payout runs: the client-side model behind the redesigned Batch Payouts
 * screens (features/payouts). A run is a draft grid of rows that the user
 * builds by upload, paste or manual entry; every row is validated live and
 * the run is submitted through the existing mixed-rail batch endpoints
 * (`payoutBatchesApi` in ./payoutBatches).
 *
 * Detection here is UX only — Mboka stays authoritative at preview time.
 */

import type { SupportedCatalogData } from "@/lib/services/catalog";
import {
  matchOffRampProviderForNetwork,
  type MixedPayoutBatch,
  type MixedPayoutBatchItem,
  type MixedPayoutRow,
} from "@/lib/services/payoutBatches";
import { resolveMobileMoneyBrand } from "@/lib/services/mobileMoneyBrands";

export type RunMethod = "wallet" | "mobile_money" | "bank";

/** Chains a wallet row can name. Only Stellar runs through batch payouts today. */
export const RUN_WALLET_CHAINS = ["Stellar", "Base", "Polygon", "Ethereum"] as const;
export type RunWalletChain = (typeof RUN_WALLET_CHAINS)[number];

/** Chains the batch API can pay today. The rest wait for the API update. */
export const RUN_LIVE_CHAINS: ReadonlySet<RunWalletChain> = new Set(["Stellar"]);

/** Hard cap per run (matches Mboka `PayoutBatchPreviewIn.rows` max_length). */
export const RUN_MAX_ROWS = 200;

export type RunRow = {
  /** Local id, stable across edits. Never sent to the API. */
  id: string;
  recipient_name: string;
  /** Wallet address, phone number or bank account number, as typed. */
  destination: string;
  /** Detected or chosen; null until the destination says enough. */
  method: RunMethod | null;
  /** True when the user picked the method (detection stops overriding it). */
  method_locked?: boolean;
  /** Wallet rows only. `G…` is always Stellar; `0x…` needs an explicit chain. */
  chain: RunWalletChain | null;
  /** ISO-3166 alpha-2, upper case. Phone and bank rows only. */
  country: string;
  /** Mobile money operator or bank name / code. */
  network: string;
  amount: string;
  currency: string;
  reference: string;
};

export type RunField = keyof Omit<RunRow, "id" | "method_locked">;

export type RunIssue = {
  field: RunField | "row";
  level: "blocker" | "warning";
  message: string;
};

export type RunRowCheck = {
  row: RunRow;
  issues: RunIssue[];
  /** Blocker-free. */
  ready: boolean;
};

export type RunCheck = {
  rows: RunRowCheck[];
  blockers: number;
  warnings: number;
  ready: number;
  /** Sum of amounts per currency (as typed — not a price). */
  totals: { currency: string; amount: number; rows: number }[];
  /** Row counts by method, for the cost panel. */
  byMethod: Record<RunMethod, number>;
};

// ---------------------------------------------------------------------------
// Rows

let rowSeq = 0;

export function newRowId(): string {
  rowSeq += 1;
  return `r${Date.now().toString(36)}${rowSeq.toString(36)}`;
}

export function emptyRunRow(defaults?: Partial<RunRow>): RunRow {
  return {
    id: newRowId(),
    recipient_name: "",
    destination: "",
    method: null,
    chain: null,
    country: "",
    network: "",
    amount: "",
    currency: "",
    reference: "",
    ...defaults,
  };
}

export function isBlankRunRow(row: RunRow): boolean {
  return ![row.recipient_name, row.destination, row.amount, row.reference, row.network].some((v) =>
    v.trim(),
  );
}

// ---------------------------------------------------------------------------
// Detection

const STELLAR_ADDRESS = /^G[A-Z2-7]{55}$/;
const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** Calling codes of the corridors we pay out to, longest first for matching. */
const CALLING_CODES: Record<string, string> = {
  "254": "KE",
  "256": "UG",
  "255": "TZ",
  "250": "RW",
  "234": "NG",
  "233": "GH",
  "260": "ZM",
  "265": "MW",
  "237": "CM",
  "221": "SN",
  "225": "CI",
  "27": "ZA",
};

const COUNTRY_CALLING_CODE: Record<string, string> = Object.fromEntries(
  Object.entries(CALLING_CODES).map(([code, iso]) => [iso, code]),
);

/** National significant number length (digits after the calling code). */
const NATIONAL_LENGTH: Record<string, number> = {
  KE: 9,
  UG: 9,
  TZ: 9,
  RW: 9,
  NG: 10,
  GH: 9,
  ZM: 9,
  MW: 9,
  CM: 9,
  SN: 9,
  CI: 10,
  ZA: 9,
};

/** Local currency per country, used when a phone/bank row leaves currency empty. */
export const COUNTRY_CURRENCY: Record<string, string> = {
  KE: "KES",
  UG: "UGX",
  TZ: "TZS",
  RW: "RWF",
  NG: "NGN",
  GH: "GHS",
  ZM: "ZMW",
  MW: "MWK",
  CM: "XAF",
  SN: "XOF",
  CI: "XOF",
  ZA: "ZAR",
};

export function walletChainForAddress(value: string): RunWalletChain | "evm" | null {
  const v = value.trim();
  if (STELLAR_ADDRESS.test(v)) return "Stellar";
  if (EVM_ADDRESS.test(v)) return "evm";
  return null;
}

function digitsOnly(value: string): string {
  return value.replace(/[^\d]/g, "");
}

/** Country from an international phone number (`+254…` or `254…`). */
export function countryFromPhone(value: string): string | null {
  const v = value.trim();
  const digits = digitsOnly(v);
  if (!digits) return null;
  const international = v.startsWith("+") || v.startsWith("00");
  const body = v.startsWith("00") ? digits.slice(2) : digits;
  for (const len of [3, 2]) {
    const iso = CALLING_CODES[body.slice(0, len)];
    if (!iso) continue;
    const national = body.slice(len);
    // Without "+", only trust the prefix when the remaining length fits.
    if (international || national.length === NATIONAL_LENGTH[iso]) return iso;
  }
  return null;
}

/**
 * E.164 for a phone in a known country. Accepts `0712 345 678`, `712345678`,
 * `254712345678` and `+254 712-345-678`. Returns null when it can't tell.
 */
export function normalizePhone(value: string, country: string): string | null {
  const iso = country.trim().toUpperCase();
  const code = COUNTRY_CALLING_CODE[iso];
  const len = NATIONAL_LENGTH[iso];
  if (!code || !len) return null;
  let digits = digitsOnly(value);
  if (value.trim().startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith(code) && digits.length === code.length + len) {
    return `+${digits}`;
  }
  if (digits.startsWith("0") && digits.length === len + 1) return `+${code}${digits.slice(1)}`;
  if (digits.length === len) return `+${code}${digits}`;
  return null;
}

/** A phone that is exactly one digit short — the classic Excel leading-zero loss. */
export function looksTruncatedPhone(value: string, country: string): boolean {
  const iso = country.trim().toUpperCase();
  const len = NATIONAL_LENGTH[iso];
  if (!len) return false;
  const digits = digitsOnly(value);
  const code = COUNTRY_CALLING_CODE[iso];
  if (value.trim().startsWith("+") || (code && digits.startsWith(code))) return false;
  return digits.length === len - 1;
}

function looksLikePhone(value: string): boolean {
  const v = value.trim();
  if (!/^[+\d][\d\s\-().]*$/.test(v)) return false;
  if (v.startsWith("+")) return true;
  return countryFromPhone(v) !== null;
}

/** Network looks like a mobile money operator (M-Pesa, MTN, Airtel…). */
export function isMobileMoneyNetwork(network: string): boolean {
  const brand = resolveMobileMoneyBrand(network.trim());
  return Boolean(brand && brand.key !== "generic");
}

/**
 * Fill in what the destination and other cells imply: method, chain, country,
 * E.164 phone and local currency. Never overrides a method the user picked.
 */
export function detectRow(row: RunRow): RunRow {
  const next: RunRow = { ...row };
  const dest = row.destination.trim();
  const walletChain = walletChainForAddress(dest);

  if (!row.method_locked) {
    if (walletChain) next.method = "wallet";
    else if (looksLikePhone(dest)) next.method = "mobile_money";
    else if (/^\d{6,20}$/.test(digitsOnly(dest)) && dest.length > 0) {
      // A named network decides; otherwise a local-format phone ("07…" in KE) for the row's country reads as mobile money.
      const iso = row.country.trim().toUpperCase();
      const localPhone = /^0/.test(dest) && digitsOnly(dest).length === (NATIONAL_LENGTH[iso] ?? -1) + 1;
      next.method = row.network.trim()
        ? isMobileMoneyNetwork(row.network) ? "mobile_money" : "bank"
        : localPhone ? "mobile_money" : "bank";
    } else next.method = dest ? row.method : null;
  }

  if (next.method === "wallet") {
    if (walletChain === "Stellar") next.chain = "Stellar";
    else if (walletChain === "evm" && next.chain === "Stellar") next.chain = null;
    if (!next.currency.trim()) next.currency = "USDC";
  }

  if (next.method === "mobile_money") {
    if (!next.country.trim()) {
      const iso = countryFromPhone(dest);
      if (iso) next.country = iso;
    }
    const e164 = next.country ? normalizePhone(dest, next.country) : null;
    if (e164) next.destination = e164;
  }

  if ((next.method === "mobile_money" || next.method === "bank") && !next.currency.trim()) {
    const local = COUNTRY_CURRENCY[next.country.trim().toUpperCase()];
    if (local) next.currency = local;
  }

  next.country = next.country.trim().toUpperCase();
  next.currency = next.currency.trim().toUpperCase();
  return next;
}

// ---------------------------------------------------------------------------
// Parsing (upload + paste)

/** Header spellings we accept, normalised to lower-case alphanumerics. */
const HEADER_ALIASES: Record<RunField, string[]> = {
  recipient_name: [
    "recipientname", "recipient", "name", "fullname", "beneficiary", "beneficiaryname", "payee",
    "accountname", "accountholder", "employee", "vendor", "jina",
  ],
  destination: [
    "destination", "wallet", "walletaddress", "address", "phone", "phonenumber", "mobile",
    "mobileno", "mobilenumber", "msisdn", "momo", "bankaccountnumber", "accountnumber",
    "account", "accountno", "iban", "nuban",
  ],
  method: ["method", "payoutmethod", "type", "rail", "paymentmethod"],
  chain: ["chain", "blockchain", "network chain"],
  country: ["country", "countrycode", "iso"],
  network: ["network", "provider", "operator", "bank", "bankname", "bankcode", "mno"],
  amount: ["amount", "amt", "value", "pay", "payout", "sum", "total", "netpay"],
  currency: ["currency", "ccy", "cur"],
  reference: ["reference", "ref", "memo", "description", "narration", "invoice", "id", "employeeid"],
};

function headerKey(cell: string): string {
  // Drop a trailing "(KES)" style unit before matching.
  return cell.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");
}

/** Map spreadsheet headers to run fields. Unknown columns are ignored. */
export function mapHeaders(headers: string[]): (RunField | null)[] {
  const used = new Set<RunField>();
  return headers.map((h) => {
    const key = headerKey(h);
    if (!key) return null;
    for (const [field, aliases] of Object.entries(HEADER_ALIASES) as [RunField, string[]][]) {
      if (used.has(field)) continue;
      if (aliases.some((a) => a.replace(/\s/g, "") === key)) {
        used.add(field);
        return field;
      }
    }
    return null;
  });
}

function detectDelimiter(firstLine: string): string {
  const counts = ["\t", ",", ";"].map((d) => [d, firstLine.split(d).length - 1] as const);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ",";
}

/** RFC-4180-ish table parse with auto delimiter (tab from Sheets, comma or semicolon). */
export function parseTable(text: string): string[][] {
  const clean = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const firstLine = clean.split("\n", 1)[0] ?? "";
  const delimiter = detectDelimiter(firstLine);
  const rows: string[][] = [];
  let cell = "";
  let row: string[] = [];
  let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
      continue;
    }
    if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((r) => r.some((c) => c !== ""));
}

/** Amount cell as a plain decimal: strips thousand separators and currency words. */
export function cleanAmount(value: string): string {
  const v = value.trim().replace(/[^\d.,-]/g, "");
  // Nothing numeric: keep what was typed so validation can point at it.
  if (!/\d/.test(v)) return value.trim();
  // "1.500,50" (EU) → 1500.50; "1,500.50" → 1500.50; "1,500" → 1500.
  if (/,\d{1,2}$/.test(v) && v.includes(".")) return v.replace(/\./g, "").replace(",", ".");
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) return v.replace(/,/g, "");
  if (/^\d+,\d{1,2}$/.test(v)) return v.replace(",", ".");
  return v.replace(/,/g, "");
}

function methodFromCell(value: string): RunMethod | null {
  const v = value.trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (!v) return null;
  if (["wallet", "crypto", "stellar", "usdc", "stablecoin"].includes(v)) return "wallet";
  if (["mobilemoney", "momo", "mobile", "phone", "mpesa"].includes(v)) return "mobile_money";
  if (["bank", "banktransfer", "account"].includes(v)) return "bank";
  return null;
}

function chainFromCell(value: string): RunWalletChain | null {
  const v = value.trim().toLowerCase();
  return RUN_WALLET_CHAINS.find((c) => c.toLowerCase() === v) ?? null;
}

export type ParsedRunTable = {
  rows: RunRow[];
  /** Headers we could not use, so the UI can say what it ignored. */
  ignoredColumns: string[];
  /** True when the first line was recognised as a header row. */
  hadHeader: boolean;
};

/**
 * Turn an uploaded or pasted table into run rows. A recognised header row is
 * mapped by name; without one, the legacy Mboka column order is assumed.
 */
export function parseRunTable(text: string): ParsedRunTable {
  const table = parseTable(text);
  if (!table.length) return { rows: [], ignoredColumns: [], hadHeader: false };
  const mapping = mapHeaders(table[0]);
  const recognised = mapping.filter(Boolean).length;
  const hadHeader = recognised >= 2 && mapping.includes("amount");
  const fields: (RunField | null)[] = hadHeader
    ? mapping
    : ["recipient_name", "destination", "amount", "currency", "country", "network", "reference"];
  const body = hadHeader ? table.slice(1) : table;
  const ignoredColumns = hadHeader
    ? table[0].filter((_, i) => mapping[i] === null && table[0][i].trim() !== "")
    : [];

  const rows = body.map((cells) => {
    const row = emptyRunRow();
    // Several destination-ish columns (phone, bank account, wallet) → first filled one wins.
    fields.forEach((field, i) => {
      const value = (cells[i] ?? "").trim();
      if (!field || !value) return;
      if (field === "method") {
        const m = methodFromCell(value);
        if (m) {
          row.method = m;
          row.method_locked = true;
        }
      } else if (field === "chain") row.chain = chainFromCell(value);
      else if (field === "amount") row.amount = cleanAmount(value);
      else if (!row[field]) row[field] = value;
    });
    if (hadHeader) {
      // Pick up extra destination columns the mapping skipped (phone + bank_account_number files).
      table[0].forEach((h, i) => {
        const value = (cells[i] ?? "").trim();
        if (!value || row.destination) return;
        if (HEADER_ALIASES.destination.includes(headerKey(h))) row.destination = value;
      });
    }
    return detectRow(row);
  });
  return { rows, ignoredColumns, hadHeader };
}

// ---------------------------------------------------------------------------
// Validation

function amountValue(value: string): number | null {
  if (!/^\d+(\.\d+)?$/.test(value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const METHOD_NOUN: Record<RunMethod, string> = {
  wallet: "Wallet",
  mobile_money: "Mobile money",
  bank: "Bank",
};

export function methodLabel(method: RunMethod | null): string {
  return method ? METHOD_NOUN[method] : "Not set";
}

function rowIssues(
  row: RunRow,
  catalog: SupportedCatalogData | null | undefined,
): RunIssue[] {
  const issues: RunIssue[] = [];
  const blocker = (field: RunIssue["field"], message: string) =>
    issues.push({ field, level: "blocker", message });
  const warning = (field: RunIssue["field"], message: string) =>
    issues.push({ field, level: "warning", message });

  if (!row.destination.trim()) blocker("destination", "Add a wallet address, phone number or bank account.");
  if (!row.method && row.destination.trim()) blocker("method", "Choose how to pay this person.");

  const amount = amountValue(row.amount);
  if (!row.amount.trim()) blocker("amount", "Add an amount.");
  else if (amount === null) blocker("amount", "Use a number above zero, like 1500 or 25.50.");
  if (!row.currency.trim()) blocker("currency", "Add a currency, like KES or USDC.");

  if (row.method === "wallet") {
    const chain = walletChainForAddress(row.destination);
    if (row.destination.trim() && !chain) {
      blocker("destination", "This isn't a wallet address. Stellar starts with G, others with 0x.");
    } else if (chain === "evm" && !row.chain) {
      blocker("chain", "Choose the chain. A 0x address works on Base, Polygon and Ethereum.");
    } else if (chain === "evm" && row.chain === "Stellar") {
      blocker("chain", "A 0x address can't receive on Stellar.");
    } else if (row.chain && !RUN_LIVE_CHAINS.has(row.chain)) {
      blocker("chain", `${row.chain} payouts in a run are coming soon. Use Send for now.`);
    }
    if (row.currency && row.currency !== "USDC") {
      blocker("currency", "Wallet payouts are sent in USDC.");
    }
  }

  if (row.method === "mobile_money" || row.method === "bank") {
    if (!row.recipient_name.trim()) blocker("recipient_name", "Add the recipient's full name.");
    if (!row.country.trim()) blocker("country", "Add the country, like KE or NG.");
    if (!row.network.trim()) {
      blocker(
        "network",
        row.method === "bank" ? "Add the bank name, like Equity Bank." : "Add the network, like M-Pesa or MTN.",
      );
    } else if (catalog && row.country) {
      const match = matchOffRampProviderForNetwork(
        catalog,
        row.country,
        row.network,
        row.method === "bank" ? "bank" : "mobile",
        row.currency || undefined,
      );
      if (!match) {
        blocker(
          "network",
          `${row.network} isn't available for ${row.method === "bank" ? "bank" : "mobile money"} payouts in ${row.country}.`,
        );
      } else {
        const min = Number(match.min_amount ?? NaN);
        const max = Number(match.max_amount ?? NaN);
        if (amount !== null && Number.isFinite(max) && max > 0 && amount > max) {
          blocker("amount", `${match.name} allows up to ${max.toLocaleString("en-US")} per payout.`);
        } else if (amount !== null && Number.isFinite(min) && min > 0 && amount < min) {
          blocker("amount", `${match.name} needs at least ${min.toLocaleString("en-US")} per payout.`);
        }
      }
    }
  }

  if (row.method === "bank") {
    blocker("method", "Bank payouts in a run are coming soon. Use Send for bank transfers for now.");
  }

  if (row.method === "mobile_money" && row.country) {
    if (looksTruncatedPhone(row.destination, row.country)) {
      blocker("destination", "This number is one digit short. Spreadsheets often drop a leading 0.");
    } else if (!normalizePhone(row.destination, row.country)) {
      blocker("destination", `This doesn't look like a ${row.country} mobile number.`);
    }
  }

  if (!row.reference.trim()) warning("reference", "No reference. Add one to match this payout in your books.");
  return issues;
}

/** Validate every row (never stops at the first) and add run-level checks. */
export function checkRun(
  rows: RunRow[],
  catalog?: SupportedCatalogData | null,
): RunCheck {
  const active = rows.filter((r) => !isBlankRunRow(r));
  const keyCount = new Map<string, number>();
  const refCount = new Map<string, number>();
  for (const r of active) {
    const key = `${r.destination.trim().toLowerCase()}|${r.amount.trim()}|${r.currency}`;
    keyCount.set(key, (keyCount.get(key) ?? 0) + 1);
    const ref = r.reference.trim().toLowerCase();
    if (ref) refCount.set(ref, (refCount.get(ref) ?? 0) + 1);
  }

  const checked: RunRowCheck[] = active.map((row) => {
    const issues = rowIssues(row, catalog);
    const key = `${row.destination.trim().toLowerCase()}|${row.amount.trim()}|${row.currency}`;
    if (row.destination.trim() && (keyCount.get(key) ?? 0) > 1) {
      issues.push({
        field: "row",
        level: "warning",
        message: "Same recipient and amount appear more than once in this run.",
      });
    }
    const ref = row.reference.trim().toLowerCase();
    if (ref && (refCount.get(ref) ?? 0) > 1) {
      issues.push({ field: "reference", level: "blocker", message: "Each reference must be unique in a run." });
    }
    return { row, issues, ready: !issues.some((i) => i.level === "blocker") };
  });

  if (checked.length > RUN_MAX_ROWS) {
    checked.slice(RUN_MAX_ROWS).forEach((c) => {
      c.issues.push({
        field: "row",
        level: "blocker",
        message: `A run holds up to ${RUN_MAX_ROWS} payouts for now. Move the rest to another run.`,
      });
      c.ready = false;
    });
  }

  const totalsMap = new Map<string, { amount: number; rows: number }>();
  const byMethod: Record<RunMethod, number> = { wallet: 0, mobile_money: 0, bank: 0 };
  for (const c of checked) {
    if (c.row.method) byMethod[c.row.method] += 1;
    const amount = amountValue(c.row.amount);
    if (amount === null || !c.row.currency) continue;
    const t = totalsMap.get(c.row.currency) ?? { amount: 0, rows: 0 };
    t.amount += amount;
    t.rows += 1;
    totalsMap.set(c.row.currency, t);
  }

  return {
    rows: checked,
    blockers: checked.filter((c) => !c.ready).length,
    warnings: checked.filter((c) => c.ready && c.issues.some((i) => i.level === "warning")).length,
    ready: checked.filter((c) => c.ready).length,
    totals: [...totalsMap.entries()]
      .map(([currency, t]) => ({ currency, ...t }))
      .sort((a, b) => b.rows - a.rows),
    byMethod,
  };
}

// ---------------------------------------------------------------------------
// Submission mapping

/** Ready run rows → the mixed-rail batch rows Mboka's preview accepts. */
export function toBatchRows(
  checks: RunRowCheck[],
  catalog?: SupportedCatalogData | null,
): MixedPayoutRow[] {
  return checks
    .filter((c) => c.ready)
    .map(({ row }) => {
      const base: MixedPayoutRow = {
        amount: row.amount.trim(),
        currency: row.currency,
        recipient_name: row.recipient_name.trim() || null,
        reference: row.reference.trim() || null,
        memo: null,
      };
      if (row.method === "wallet") return { ...base, destination: row.destination.trim() };
      const match = catalog
        ? matchOffRampProviderForNetwork(
            catalog,
            row.country,
            row.network,
            row.method === "bank" ? "bank" : "mobile",
            row.currency,
          )
        : null;
      const common = {
        ...base,
        country: row.country,
        network: match?.name ?? row.network.trim(),
        network_id: match?.id ?? null,
      };
      if (row.method === "bank") {
        return { ...common, bank_account_number: row.destination.trim(), bank_code: common.network };
      }
      return { ...common, phone: row.destination.trim() };
    });
}

// ---------------------------------------------------------------------------
// Tracking

export type RunStatusTone = "neutral" | "brand" | "success" | "warning" | "danger";

export type RunStatusView = { label: string; tone: RunStatusTone };

/** Batch status → label + Badge tone. `partially_failed` reads as exceptions, not failure. */
export function describeRunStatus(status: string | null | undefined): RunStatusView {
  switch ((status || "").toLowerCase()) {
    case "completed":
      return { label: "Completed", tone: "success" };
    case "partially_failed":
      return { label: "Needs attention", tone: "warning" };
    case "failed":
      return { label: "Failed", tone: "danger" };
    case "pending":
    case "queued":
      return { label: "Queued", tone: "neutral" };
    case "processing":
    case "submitted":
      return { label: "Processing", tone: "brand" };
    default:
      return { label: status ? status.replace(/_/g, " ") : "Unknown", tone: "neutral" };
  }
}

export type RowStatusKey = "paid" | "sending" | "failed" | "returned" | "queued" | "other";

export function rowStatusKey(status: string | null | undefined): RowStatusKey {
  const s = (status || "").toLowerCase();
  if (["completed", "success", "succeeded", "paid", "settled"].includes(s)) return "paid";
  if (["failed", "rejected", "cancelled", "canceled", "expired"].includes(s)) return "failed";
  if (["reversed", "returned", "refunded"].includes(s)) return "returned";
  if (["pending", "queued", "ready"].includes(s)) return "queued";
  if (["processing", "submitted", "sending", "accepted", "in_progress"].includes(s)) return "sending";
  return "other";
}

export const ROW_STATUS_VIEW: Record<RowStatusKey, RunStatusView> = {
  paid: { label: "Paid", tone: "success" },
  sending: { label: "Sending", tone: "brand" },
  failed: { label: "Failed", tone: "danger" },
  returned: { label: "Returned", tone: "warning" },
  queued: { label: "Queued", tone: "neutral" },
  other: { label: "Unknown", tone: "neutral" },
};

export type RunProgress = Record<RowStatusKey, number> & { total: number; done: number };

export function runProgress(items: MixedPayoutBatchItem[]): RunProgress {
  const counts: RunProgress = { paid: 0, sending: 0, failed: 0, returned: 0, queued: 0, other: 0, total: items.length, done: 0 };
  for (const item of items) counts[rowStatusKey(item.status)] += 1;
  counts.done = counts.paid + counts.failed + counts.returned;
  return counts;
}

/** Still moving: worth polling. */
export function isRunActive(batch: Pick<MixedPayoutBatch, "status" | "items">): boolean {
  const s = (batch.status || "").toLowerCase();
  if (s === "processing" || s === "pending" || s === "submitted" || s === "queued") return true;
  return batch.items.some((i) => {
    const k = rowStatusKey(i.status);
    return k === "sending" || k === "queued";
  });
}

/** Failed and returned rows → a fresh draft run, so they can be fixed and sent again. */
export function rowsForRetry(items: MixedPayoutBatchItem[]): RunRow[] {
  return items
    .filter((i) => {
      const k = rowStatusKey(i.status);
      return k === "failed" || k === "returned";
    })
    .map((i) =>
      detectRow(
        emptyRunRow({
          recipient_name: i.recipient_name ?? "",
          destination: i.recipient_label,
          method: i.rail === "stellar" ? "wallet" : i.rail === "bank" ? "bank" : "mobile_money",
          method_locked: true,
          chain: i.rail === "stellar" ? "Stellar" : null,
          network: i.network ?? "",
          amount: i.amount,
          currency: i.currency,
        }),
      ),
    );
}

function csvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Reconciliation export of one run, one line per payout. */
export function runExportCsv(batch: MixedPayoutBatch): string {
  const header = [
    "run_id", "row", "recipient_name", "destination", "method", "network", "amount", "currency",
    "status", "failure_code", "failure_reason", "tx_hash", "run_created_at", "run_finished_at",
  ];
  const lines = batch.items.map((i) =>
    [
      batch.batch_id,
      i.row_index,
      i.recipient_name ?? "",
      i.recipient_label,
      i.rail === "stellar" ? "wallet" : i.rail,
      i.network ?? "",
      i.amount,
      i.currency,
      i.status,
      i.failure_code ?? "",
      i.last_error ?? "",
      i.tx_hash ?? "",
      batch.created_at ?? "",
      batch.finished_at ?? "",
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.join(","), ...lines].join("\n");
}

/** Sample file offered on the builder: one row per method we can pay today. */
export function sampleRunCsv(): string {
  return [
    "recipient_name,destination,country,network,amount,currency,reference",
    "Alex Guide,GAIZK4AKUTPECFCZVLAZ47JDBMAGFXLTA465SWE7O3GXQOZ5C5O26YAW,,,5.00,USDC,INV-001",
    "Jane Mukami,+254712345678,KE,M-Pesa,1500,KES,PAY-002",
    "Ama Mensah,+233241234567,GH,MTN,200,GHS,PAY-003",
    "Peter Okello,+256772123456,UG,MTN,100000,UGX,PAY-004",
  ].join("\n");
}
