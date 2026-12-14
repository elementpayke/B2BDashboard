import { describe, expect, it } from "vitest";
import type { SupportedCatalogData } from "@/lib/services/catalog";
import type { MixedPayoutBatch } from "@/lib/services/payoutBatches";
import {
  checkRun,
  cleanAmount,
  countryFromPhone,
  describeRunStatus,
  detectRow,
  emptyRunRow,
  isRunActive,
  mapHeaders,
  normalizePhone,
  parseRunTable,
  parseTable,
  rowsForRetry,
  runExportCsv,
  runProgress,
  toBatchRows,
} from "./payoutRuns";

const STELLAR = "GAIZK4AKUTPECFCZVLAZ47JDBMAGFXLTA465SWE7O3GXQOZ5C5O26YAW";
const EVM = "0x9b44c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8";

const catalog: SupportedCatalogData = {
  offramp: {
    countries: {
      KE: {
        country_code: "KE",
        country_name: "Kenya",
        currency: "KES",
        enabled: true,
        payment_methods: {
          mobile_money: {
            enabled: true,
            label: "Mobile Money",
            quote_type: "mobile_money",
            providers: [
              { code: "M PESA", name: "Mobile Wallet (M-PESA)", enabled: true, id: "yc-mpesa-id", max_amount: 150000 },
            ],
          },
        },
      },
    },
  },
} as unknown as SupportedCatalogData;

describe("phone helpers", () => {
  it("finds the country from an international number", () => {
    expect(countryFromPhone("+254 712 345 678")).toBe("KE");
    expect(countryFromPhone("234 803 123 4567")).toBe("NG");
    expect(countryFromPhone("0712345678")).toBeNull();
  });

  it("normalises local formats to E.164", () => {
    expect(normalizePhone("0712 345-678", "KE")).toBe("+254712345678");
    expect(normalizePhone("712345678", "KE")).toBe("+254712345678");
    expect(normalizePhone("254712345678", "KE")).toBe("+254712345678");
    expect(normalizePhone("12345", "KE")).toBeNull();
  });
});

describe("detectRow", () => {
  it("detects a Stellar wallet and defaults to USDC", () => {
    const row = detectRow(emptyRunRow({ destination: STELLAR }));
    expect(row).toMatchObject({ method: "wallet", chain: "Stellar", currency: "USDC" });
  });

  it("detects an EVM wallet but leaves the chain for the user", () => {
    const row = detectRow(emptyRunRow({ destination: EVM }));
    expect(row.method).toBe("wallet");
    expect(row.chain).toBeNull();
  });

  it("detects mobile money, country and local currency from a phone", () => {
    const row = detectRow(emptyRunRow({ destination: "+254712345678", network: "mpesa" }));
    expect(row).toMatchObject({ method: "mobile_money", country: "KE", currency: "KES" });
  });

  it("reads a local-format phone as mobile money when the country is known", () => {
    const row = detectRow(emptyRunRow({ destination: "0712345678", country: "KE" }));
    expect(row).toMatchObject({ method: "mobile_money", destination: "+254712345678" });
    const nuban = detectRow(emptyRunRow({ destination: "0123456789", country: "NG" }));
    expect(nuban.method).toBe("bank");
  });

  it("keeps a method the user picked", () => {
    const row = detectRow(emptyRunRow({ destination: STELLAR, method: "bank", method_locked: true }));
    expect(row.method).toBe("bank");
  });
});

describe("parsing", () => {
  it("splits tab-separated paste from a spreadsheet", () => {
    expect(parseTable("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("keeps quoted commas", () => {
    expect(parseTable('name,amount\n"Okeke, Chidi","1,500"')).toEqual([
      ["name", "amount"],
      ["Okeke, Chidi", "1,500"],
    ]);
  });

  it("maps messy headers", () => {
    expect(mapHeaders(["Mobile No.", "Amt (KES)", "Jina", "Foo"])).toEqual([
      "destination",
      "amount",
      "recipient_name",
      null,
    ]);
  });

  it("cleans amounts with separators", () => {
    expect(cleanAmount("1,500")).toBe("1500");
    expect(cleanAmount("KES 1,500.50")).toBe("1500.50");
    expect(cleanAmount("1.500,50")).toBe("1500.50");
  });

  it("parses a file into detected rows and reports ignored columns", () => {
    const parsed = parseRunTable(
      "Name,Phone,Country,Network,Amount,Ref,Department\nJane,0712345678,KE,mpesa,1500,P-1,Ops\nAlex," + STELLAR + ",,,5,P-2,Ops",
    );
    expect(parsed.hadHeader).toBe(true);
    expect(parsed.ignoredColumns).toEqual(["Department"]);
    expect(parsed.rows[0]).toMatchObject({
      recipient_name: "Jane",
      destination: "+254712345678",
      method: "mobile_money",
      currency: "KES",
    });
    expect(parsed.rows[1]).toMatchObject({ method: "wallet", chain: "Stellar" });
  });

  it("reads the legacy mixed CSV with separate phone and bank columns", () => {
    const parsed = parseRunTable(
      "destination,phone,bank_account_number,country,network,amount,currency,recipient_name,memo,reference\n,+2541111111111,,KE,mpesa,1500,KES,Jane Mukami,,EP-M-02",
    );
    expect(parsed.rows[0].destination).toBe("+2541111111111");
    expect(parsed.rows[0].recipient_name).toBe("Jane Mukami");
  });
});

describe("checkRun", () => {
  const ready = detectRow(
    emptyRunRow({ recipient_name: "Jane", destination: "+254712345678", network: "M-Pesa", amount: "1500", reference: "A" }),
  );

  it("passes a complete momo row and totals it", () => {
    const check = checkRun([ready], catalog);
    expect(check.ready).toBe(1);
    expect(check.blockers).toBe(0);
    expect(check.totals).toEqual([{ currency: "KES", amount: 1500, rows: 1 }]);
  });

  it("reports every problem, not just the first", () => {
    const bad = detectRow(emptyRunRow({ destination: "+254712345678", amount: "abc" }));
    const fields = checkRun([bad], catalog).rows[0].issues.map((i) => i.field);
    expect(fields).toEqual(expect.arrayContaining(["amount", "recipient_name", "network"]));
  });

  it("blocks amounts above the provider limit", () => {
    const big = { ...ready, amount: "200000" };
    expect(checkRun([big], catalog).rows[0].issues.some((i) => /up to 150,000/.test(i.message))).toBe(true);
  });

  it("flags a phone that lost its leading zero", () => {
    const short = detectRow(
      emptyRunRow({ recipient_name: "J", destination: "71234567", country: "KE", network: "M-Pesa", amount: "5", reference: "x" }),
    );
    expect(checkRun([short], catalog).rows[0].issues.some((i) => /one digit short/.test(i.message))).toBe(true);
  });

  it("needs a chain for 0x wallets and blocks chains not live in runs", () => {
    const evm = detectRow(emptyRunRow({ destination: EVM, amount: "5", reference: "e" }));
    expect(checkRun([evm]).rows[0].issues.some((i) => i.field === "chain")).toBe(true);
    const base = { ...evm, chain: "Base" as const };
    expect(checkRun([base]).rows[0].issues[0].message).toMatch(/coming soon/);
  });

  it("warns on duplicates and blocks repeated references", () => {
    const check = checkRun([ready, { ...ready, id: "other" }], catalog);
    const issues = check.rows[0].issues.map((i) => i.message).join(" ");
    expect(issues).toMatch(/more than once/);
    expect(issues).toMatch(/unique/);
  });

  it("ignores blank rows", () => {
    expect(checkRun([emptyRunRow()]).rows).toHaveLength(0);
  });
});

describe("toBatchRows", () => {
  it("maps wallet and momo rows to the batch API shape", () => {
    const wallet = detectRow(emptyRunRow({ destination: STELLAR, amount: "5", reference: "w" }));
    const momo = detectRow(
      emptyRunRow({ recipient_name: "Jane", destination: "+254712345678", network: "mpesa", amount: "1500", reference: "m" }),
    );
    const rows = toBatchRows(checkRun([wallet, momo], catalog).rows, catalog);
    expect(rows[0]).toMatchObject({ destination: STELLAR, amount: "5", currency: "USDC" });
    expect(rows[1]).toMatchObject({
      phone: "+254712345678",
      country: "KE",
      network: "Mobile Wallet (M-PESA)",
      network_id: "yc-mpesa-id",
    });
  });
});

describe("tracking", () => {
  const batch: MixedPayoutBatch = {
    batch_id: "42",
    status: "partially_failed",
    total_items: 3,
    stellar_item_count: 1,
    fiat_item_count: 2,
    created_at: "2026-12-12T10:00:00Z",
    finished_at: null,
    items: [
      { row_index: 1, rail: "stellar", recipient_label: STELLAR, amount: "5", currency: "USDC", status: "completed", tx_hash: "abc" },
      { row_index: 2, rail: "mobile_money", recipient_label: "+254712345678", recipient_name: "Jane, M", amount: "1500", currency: "KES", status: "failed", failure_code: "quote_rejected" },
      { row_index: 3, rail: "mobile_money", recipient_label: "+233241234567", amount: "200", currency: "GHS", status: "processing" },
    ],
  };

  it("describes partial failure as needing attention", () => {
    expect(describeRunStatus("partially_failed")).toEqual({ label: "Needs attention", tone: "warning" });
  });

  it("counts progress and knows the run is still moving", () => {
    expect(runProgress(batch.items)).toMatchObject({ paid: 1, failed: 1, sending: 1, done: 2, total: 3 });
    expect(isRunActive(batch)).toBe(true);
  });

  it("turns failed rows into a new draft", () => {
    const rows = rowsForRetry(batch.items);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ destination: "+254712345678", method: "mobile_money", country: "KE" });
  });

  it("exports a CSV with quoting", () => {
    const csv = runExportCsv(batch).split("\n");
    expect(csv[0]).toMatch(/^run_id,row,recipient_name/);
    expect(csv[2]).toContain('"Jane, M"');
    expect(csv).toHaveLength(4);
  });
});
