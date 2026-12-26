import { beforeEach, describe, expect, it, vi } from "vitest";

const apiEnvelope = vi.fn();
const apiDownloadBlob = vi.fn();
vi.mock("@/lib/apiClient", () => ({
  apiEnvelope: (...args: unknown[]) => apiEnvelope(...args),
  apiDownloadBlob: (...args: unknown[]) => apiDownloadBlob(...args),
}));

import {
  applySameAmount,
  checkPerson,
  countryFromPhone,
  currencyOptionsFor,
  emptyPerson,
  fixQueue,
  isBlankPerson,
  mobileNetworksFor,
  networkOptionsFor,
  normalizeRun,
  normalizeRunList,
  normalizeRunPreview,
  payoutCountries,
  peopleFromCsv,
  isRunActive,
  runProgress,
  runStatus,
  runStatusView,
  sendToManyApi,
  toPreviewRows,
  type Person,
} from "./sendToMany";

const G = "G" + "A".repeat(55);
const EVM = "0x" + "a".repeat(40);

function person(over: Partial<Person> = {}): Person {
  return { ...emptyPerson(), name: "Jane Mukami", destination: "+254712345678", country: "KE", network: "M-Pesa", amount: "1500", currency: "KES", ...over };
}

describe("bulk entry pickers", () => {
  it("lists payout countries with their local currency", () => {
    expect(payoutCountries()).toContainEqual({ code: "KE", name: "Kenya", currency: "KES" });
    expect(payoutCountries()).toContainEqual({ code: "UG", name: "Uganda", currency: "UGX" });
  });

  it("offers networks that fit the destination", () => {
    expect(networkOptionsFor({ destination: "+254712345678", country: "" })).toEqual(mobileNetworksFor("KE"));
    expect(networkOptionsFor({ destination: EVM, country: "" })).toEqual(["Base", "Polygon", "Ethereum"]);
    expect(networkOptionsFor({ destination: G, country: "" })).toEqual(["Stellar"]);
    const unknown = networkOptionsFor({ destination: "", country: "GH" });
    expect(unknown).toEqual([...mobileNetworksFor("GH"), "Base", "Polygon", "Ethereum"]);
  });

  it("puts the local currency first, then the extras, without repeats", () => {
    const list = currencyOptionsFor({ destination: "+233241234567", country: "" }, ["usdc", "GHS"]);
    expect(list.slice(0, 2)).toEqual(["GHS", "USDC"]);
    expect(new Set(list).size).toBe(list.length);
    expect(list).toContain("KES");
  });

  it("treats a row with no name, destination or amount as blank", () => {
    expect(isBlankPerson(emptyPerson())).toBe(true);
    expect(isBlankPerson({ ...emptyPerson(), country: "KE", currency: "KES" })).toBe(true);
    expect(isBlankPerson({ ...emptyPerson(), amount: "5" })).toBe(false);
  });
});

describe("countryFromPhone", () => {
  it.each([
    ["+254712345678", "KE"],
    ["+256 772 123456", "UG"],
    ["+23324123456", "GH"],
    ["0712345678", null],
    ["", null],
  ])("%s -> %s", (phone, expected) => {
    expect(countryFromPhone(phone)).toBe(expected);
  });
});

describe("checkPerson", () => {
  it("accepts a complete mobile money row", () => {
    expect(checkPerson(person())).toEqual([]);
  });

  it("asks for the country and suggests it from the phone prefix", () => {
    const issues = checkPerson(person({ destination: "+256772123456", country: "", currency: "UGX" }));
    expect(issues[0]).toMatchObject({ kind: "country", suggestion: "UG" });
    expect(issues[0].message).toMatch(/Uganda/);
  });

  it("asks for a chain on 0x wallets", () => {
    const issues = checkPerson(person({ destination: EVM, country: "", network: "", currency: "USDT" }));
    expect(issues.map((i) => i.kind)).toEqual(["chain"]);
  });

  it("accepts a Stellar wallet with no country or network", () => {
    expect(checkPerson(person({ destination: G, country: "", network: "", currency: "USDC", amount: "5" }))).toEqual([]);
  });

  it("flags a short phone and a missing amount together", () => {
    const kinds = checkPerson(person({ destination: "+23324123", country: "GH", currency: "GHS", amount: "" })).map((i) => i.kind);
    expect(kinds).toEqual(["phone", "amount"]);
  });

  it("asks which mobile money network a phone row uses", () => {
    const issues = checkPerson(person({ destination: "+2348031111111", country: "NG", network: "", currency: "NGN" }));
    expect(issues.map((i) => i.kind)).toEqual(["network"]);
    expect(issues[0].message).toMatch(/network/i);
  });

  it("asks for the country before the network when both are missing", () => {
    const kinds = checkPerson(person({ country: "", network: "" })).map((i) => i.kind);
    expect(kinds).toEqual(["country", "network"]);
  });

  it("flags rows with no destination", () => {
    expect(checkPerson(person({ destination: "" }))[0].kind).toBe("destination");
  });
});

describe("mobileNetworksFor", () => {
  it("lists the common networks for a country, else none", () => {
    expect(mobileNetworksFor("KE")).toEqual(["M-Pesa", "Airtel Money"]);
    expect(mobileNetworksFor("gh")).toContain("MTN");
    expect(mobileNetworksFor("XX")).toEqual([]);
  });
});

describe("fixQueue", () => {
  it("lists only people with blocking issues, in order", () => {
    const people = [person({ id: "a" }), person({ id: "b", country: "" }), person({ id: "c", amount: "" })];
    expect(fixQueue(people).map((p) => p.id)).toEqual(["b", "c"]);
  });
});

describe("peopleFromCsv", () => {
  it("reads payroll columns and ignores unknown ones", () => {
    const csv = [
      "recipient_name,phone,country,network,amount,currency,reference,department",
      "Jane Mukami,+254712345678,KE,M-Pesa,1500,KES,PAY-001,Ops",
      "Alex Guide,,,,5,USDC,PAY-002,Ops",
    ].join("\n");
    const { people, ignored } = peopleFromCsv(csv);
    expect(people).toHaveLength(2);
    expect(people[0]).toMatchObject({ name: "Jane Mukami", destination: "+254712345678", network: "M-Pesa", reference: "PAY-001" });
    expect(ignored).toEqual(["department"]);
  });

  it("accepts a destination/wallet column", () => {
    const { people } = peopleFromCsv(`name,wallet,chain,amount,currency\nNile,${EVM},Base,750,USDT`);
    expect(people[0]).toMatchObject({ destination: EVM, network: "Base", currency: "USDT" });
  });
});

describe("toPreviewRows", () => {
  it("maps phones, wallets and references for the API", () => {
    const rows = toPreviewRows([person({ reference: "PAY-1" }), person({ destination: G, country: "", network: "", currency: "USDC", amount: "5" })]);
    expect(rows[0]).toEqual({ phone: "+254712345678", country: "KE", network: "M-Pesa", recipient_name: "Jane Mukami", amount: "1500", currency: "KES", reference: "PAY-1" });
    expect(rows[1]).toEqual({ destination: G, recipient_name: "Jane Mukami", amount: "5", currency: "USDC" });
  });
});

describe("applySameAmount", () => {
  it("sets every person to the amount in the source currency", () => {
    const out = applySameAmount([person(), person({ currency: "GHS" })], "50", "USDC");
    expect(out.every((p) => p.amount === "50" && p.currency === "USDC")).toBe(true);
  });
});

describe("normalizeRunPreview", () => {
  it("reads source, totals and per-row prices", () => {
    const preview = normalizeRunPreview({
      preview_token: "tok",
      label: "December contractors",
      ready_count: 1,
      error_count: 1,
      source: { account_id: "17", currency: "USDT", network: "BASE", kind: "unified", available: "20" },
      totals: { currency: "USDT", total_debit: "11.66", total_fee: "0.05", complete: true, covered: true, shortfall: "0" },
      items: [
        { row_index: 1, rail: "mobile_money", recipient_label: "+2547", recipient_name: "Jane", amount: "1500", currency: "KES", status: "ready", destination_name: "M-Pesa", debit: "11.66", fee: "0.05", rate: "129.2", receive_amount: "1500", receive_currency: "KES" },
        { row_index: 2, rail: "mobile_money", recipient_label: "+2547", amount: "10", currency: "KES", status: "error", error: "Choose the network" },
      ],
    });
    expect(preview.token).toBe("tok");
    expect(preview.source).toMatchObject({ currency: "USDT", network: "BASE", available: "20" });
    expect(preview.totals).toMatchObject({ totalDebit: "11.66", covered: true, complete: true });
    expect(preview.items[0]).toMatchObject({ destinationName: "M-Pesa", debit: "11.66", rate: "129.2" });
    expect(preview.items[1]).toMatchObject({ status: "error", error: "Choose the network" });
  });

  it("fails closed on a missing token", () => {
    expect(() => normalizeRunPreview({ items: [] })).toThrow();
  });
});

describe("normalizeRun", () => {
  const raw = {
    id: 129,
    status: "processing",
    label: "December contractors",
    source_currency: "USDC",
    source_network: "STELLAR",
    total_debit: "2846.3",
    total_fee: "19.65",
    created_at: "2026-12-12T12:52:00Z",
    counts: { pending: 6, processing: 12, completed: 21, failed: 0 },
    items: [
      { id: 1, row_index: 1, rail: "mobile_money", recipient_label: "+254", recipient_name: "Jane", amount: "1500", currency: "KES", status: "completed", receipt_no: "MBK-129-001", debit_amount: "12.06", debit_currency: "USDC", rate: "129.2", merchant_order_id: 55 },
    ],
  };

  it("reads v2 fields", () => {
    const run = normalizeRun(raw);
    expect(run).toMatchObject({ id: "129", label: "December contractors", totalDebit: "2846.3", sourceCurrency: "USDC" });
    expect(run.items[0]).toMatchObject({ receiptNo: "MBK-129-001", debitAmount: "12.06", status: "completed" });
  });

  it("derives counts from items when the API omits them", () => {
    const run = normalizeRun({ ...raw, counts: undefined });
    expect(run.counts).toEqual({ pending: 0, processing: 0, completed: 1, failed: 0 });
  });

  it("lists runs", () => {
    expect(normalizeRunList({ batches: [raw] })[0].id).toBe("129");
    expect(normalizeRunList({})).toEqual([]);
  });
});

describe("runProgress and runStatusView", () => {
  it("counts paid, sending, queued and failed", () => {
    const run = normalizeRun({ id: 1, status: "processing", counts: { pending: 2, processing: 1, completed: 6, failed: 1 }, items: [] });
    expect(runProgress(run)).toEqual({ total: 10, paid: 6, sending: 1, queued: 2, failed: 1, pct: 60 });
  });

  it.each([
    ["processing", "Sending", "brand"],
    ["completed", "Completed", "success"],
    ["partially_failed", "Needs attention", "warning"],
    ["failed", "Failed", "danger"],
  ])("%s", (status, label, tone) => {
    expect(runStatusView(status)).toEqual({ label, tone });
  });

  const settled = (counts: Record<string, number>, status = "processing") => normalizeRun({ id: 1, status, counts, items: [] });

  it.each([
    [{ pending: 0, processing: 0, completed: 4, failed: 1 }, "partially_failed"],
    [{ pending: 0, processing: 0, completed: 5, failed: 0 }, "completed"],
    [{ pending: 0, processing: 0, completed: 0, failed: 5 }, "failed"],
    [{ pending: 1, processing: 0, completed: 4, failed: 0 }, "processing"],
  ])("derives the run status from settled rows %#", (counts, expected) => {
    expect(runStatus(settled(counts))).toBe(expected);
  });

  it("stops treating a run as live once every row has settled, even if the status lags", () => {
    expect(isRunActive(settled({ pending: 0, processing: 0, completed: 4, failed: 1 }))).toBe(false);
    expect(isRunActive(settled({ pending: 0, processing: 1, completed: 4, failed: 0 }, "completed"))).toBe(true);
  });
});

describe("sendToManyApi", () => {
  beforeEach(() => {
    apiEnvelope.mockReset();
    apiDownloadBlob.mockReset();
  });

  it("previews with label, partial rows and an idempotency key", async () => {
    apiEnvelope.mockResolvedValue({ preview_token: "t", items: [], totals: { currency: "USDC", total_debit: "0", total_fee: "0" } });
    await sendToManyApi.preview({ entityId: "pcus_1", accountId: "17", label: "Dec", people: [person()], idempotencyKey: "k-1" });
    const [method, path, body] = apiEnvelope.mock.calls[0];
    expect(method).toBe("POST");
    expect(path).toBe("/v1/payouts/batches/preview");
    expect(body).toMatchObject({ entity_id: "pcus_1", account_id: "17", label: "Dec", allow_partial: true, idempotency_key: "k-1" });
  });

  it("downloads exports and receipts through the proxy", async () => {
    apiDownloadBlob.mockResolvedValue({ blob: new Blob(["x"]), filename: "a.pdf" });
    await sendToManyApi.exportRun("pcus_1", "17", "129", "csv");
    await sendToManyApi.receipt("pcus_1", "17", "129", 5);
    expect(apiDownloadBlob.mock.calls[0][0]).toBe("/v1/entities/pcus_1/accounts/17/payout-batches/129/export?format=csv");
    expect(apiDownloadBlob.mock.calls[1][0]).toBe("/v1/entities/pcus_1/accounts/17/payout-batches/129/items/5/receipt");
  });
});
