import { describe, expect, it } from "vitest";
import {
  applySyncedDepositAccount,
  assertDepositAccountOpened,
  buildCreateBankAccountPayload,
  buildDepositAccountDetailRows,
  buildDepositAccountDetailSections,
  currencyIso,
  currencyLabel,
  fiatRailLabel,
  describeDepositAccountStatus,
  formatBankAddress,
  isCurrencySupported,
  isStablecoinSupported,
  mapDepositAccountToCardView,
  maskAccountIdentifier,
  mergeDepositAccount,
  needsDepositInstructionsSync,
  resolveDepositDisclaimer,
  networksForStablecoin,
  SUPPORTED_IBAN_CURRENCIES,
  supportedCurrenciesFromEligibility,
  type DepositAccount,
  type DepositAccountEligibility,
} from "./depositAccounts";

describe("isCurrencySupported", () => {
  it("accepts EUR and USD only, case-insensitively, when no live list is given", () => {
    expect(isCurrencySupported("USD")).toBe(true);
    expect(isCurrencySupported("eur")).toBe(true);
    expect(isCurrencySupported("GBP")).toBe(false);
    expect(isCurrencySupported("kes")).toBe(false);
  });

  it("checks against an explicit supported list when one is given", () => {
    expect(isCurrencySupported("GBP", ["USD", "EUR", "GBP"])).toBe(true);
    expect(isCurrencySupported("kes", ["USD", "EUR", "GBP"])).toBe(false);
  });
});

describe("supportedCurrenciesFromEligibility", () => {
  it("falls back to SUPPORTED_IBAN_CURRENCIES when supported_accounts is absent or empty", () => {
    expect(supportedCurrenciesFromEligibility(undefined)).toEqual(
      SUPPORTED_IBAN_CURRENCIES,
    );
    expect(
      supportedCurrenciesFromEligibility({
        eligible: true,
        verification_status: "approved",
      }),
    ).toEqual(SUPPORTED_IBAN_CURRENCIES);
    expect(
      supportedCurrenciesFromEligibility({
        eligible: true,
        verification_status: "approved",
        supported_accounts: [],
      }),
    ).toEqual(SUPPORTED_IBAN_CURRENCIES);
  });

  it("adds supported_accounts currencies on top of USD/EUR rather than replacing them", () => {
    const eligibility: DepositAccountEligibility = {
      eligible: true,
      verification_status: "approved",
      supported_accounts: [
        { currency: "usd", rail_type: "ach_wire", fields: ["account_number", "routing_number"] },
        { currency: "GBP", country_code: "GB", rail_type: "local_bank", fields: ["account_number", "sort_code"] },
        { currency: "KES", country_code: "KE", rail_type: "local_bank", fields: ["account_number", "bank_code"] },
      ],
    };
    // supported_accounts is backend-declared *extra* rails, not the full
    // list — a backend that only ever declares GBP must not make EUR
    // disappear from the picker for a business that already has a EUR
    // account, or silently block Bank account creation once USD+GBP are
    // both occupied even though EUR remains available.
    expect(supportedCurrenciesFromEligibility(eligibility)).toEqual([
      "USD",
      "EUR",
      "GBP",
      "KES",
    ]);
  });

  it("drops entries with no usable currency rather than crashing", () => {
    const eligibility = {
      eligible: true,
      verification_status: "approved",
      supported_accounts: [
        { currency: "", rail_type: "local_bank", fields: [] },
        { currency: "GBP", rail_type: "local_bank", fields: ["sort_code"] },
      ],
    } as DepositAccountEligibility;
    expect(supportedCurrenciesFromEligibility(eligibility)).toEqual([
      "USD",
      "EUR",
      "GBP",
    ]);
  });
});

describe("stablecoin creation support", () => {
  it("keeps Base/Polygon USDT and adds allowlisted Stellar rails", () => {
    expect(isStablecoinSupported("USDC")).toBe(true);
    expect(isStablecoinSupported("USDT")).toBe(true);
    expect(isStablecoinSupported("EURC")).toBe(true);
    expect(networksForStablecoin("USDT")).toEqual(["BASE", "POLYGON", "STELLAR"]);
    expect(networksForStablecoin("EURC")).toEqual(["STELLAR"]);
  });

  it("restricts USDC to its single Stellar home wallet — Base/Polygon are bridge networks, not accounts", () => {
    expect(networksForStablecoin("USDC")).toEqual(["STELLAR"]);
  });

  it("rejects unknown stablecoins", () => {
    expect(isStablecoinSupported("DAI")).toBe(false);
    expect(networksForStablecoin("DAI")).toEqual([]);
  });
});

describe("occupiedFiatCurrencyCodes", () => {
  it("collects ISO codes already listed", async () => {
    const { occupiedFiatCurrencyCodes, isFiatCurrencyOccupied } = await import(
      "./depositAccounts"
    );
    const occupied = occupiedFiatCurrencyCodes([
      { currency: "usd" },
      { currency: "EUR" },
    ]);
    expect(occupied.has("USD")).toBe(true);
    expect(occupied.has("EUR")).toBe(true);
    expect(isFiatCurrencyOccupied([{ currency: "USD" }], "usd")).toBe(true);
    expect(isFiatCurrencyOccupied([{ currency: "USD" }], "EUR")).toBe(false);
  });
});

describe("currencyOptionsFor", () => {
  it("returns the known CURRENCY_OPTIONS list as-is when nothing extra is supported", async () => {
    const { currencyOptionsFor, CURRENCY_OPTIONS } = await import("./depositAccounts");
    expect(currencyOptionsFor(["USD", "EUR"])).toEqual(CURRENCY_OPTIONS);
  });

  it("names a backend-declared currency with no local display metadata by its ISO name (L-10)", async () => {
    const { currencyOptionsFor } = await import("./depositAccounts");
    const options = currencyOptionsFor(["USD", "EUR", "PHP", "UGX"]);
    expect(options.find((o) => o.code === "PHP")).toEqual({
      code: "PHP",
      label: "Philippine Peso",
      iso: null,
    });
    expect(options.find((o) => o.code === "UGX")?.label).toBe("Ugandan Shilling");
  });

  it("falls back to the raw code when the currency has no ISO name", async () => {
    const { currencyOptionsFor } = await import("./depositAccounts");
    const options = currencyOptionsFor(["USD", "ZZZ"]);
    expect(options.find((o) => o.code === "ZZZ")).toEqual({ code: "ZZZ", label: "ZZZ", iso: null });
  });
});

describe("fiatRailLabel", () => {
  it("labels USD by its US rails, not IBAN (M-05)", () => {
    expect(fiatRailLabel("USD")).toBe("ACH · Wire · SWIFT");
    expect(fiatRailLabel("usd")).toBe("ACH · Wire · SWIFT");
  });

  it("keeps the other currencies' rails", () => {
    expect(fiatRailLabel("EUR")).toBe("IBAN · SEPA");
    expect(fiatRailLabel("KES")).toBe("Mobile money");
    expect(fiatRailLabel("CAD")).toBe("Bank transfer");
  });
});

describe("currencyIso / currencyLabel", () => {
  it("looks up the flag ISO and display label for a known currency", () => {
    expect(currencyIso("USD")).toBe("us");
    expect(currencyIso("eur")).toBe("eu");
    expect(currencyLabel("USD")).toBe("US Dollar");
  });

  it("falls back gracefully for unknown or missing currencies", () => {
    expect(currencyIso("ZZZ")).toBeNull();
    expect(currencyIso(null)).toBeNull();
    expect(currencyLabel("ZZZ")).toBe("ZZZ");
    expect(currencyLabel("ugx")).toBe("Ugandan Shilling");
    expect(currencyLabel(undefined)).toBe("—");
  });
});

describe("describeDepositAccountStatus", () => {
  it("maps known backend statuses to display labels", () => {
    expect(describeDepositAccountStatus("active")).toBe("Active");
    expect(describeDepositAccountStatus("pending")).toBe("Pending — details being issued");
    expect(describeDepositAccountStatus("unavailable")).toBe("Unavailable");
    expect(describeDepositAccountStatus("deposit_unavailable")).toBe("Unavailable");
  });

  it("passes through unknown statuses rather than hiding them", () => {
    expect(describeDepositAccountStatus("weird_status")).toBe("weird_status");
    expect(describeDepositAccountStatus(null)).toBe("Unknown");
  });
});

describe("maskAccountIdentifier", () => {
  it("masks long identifiers to first-8/last-4, grouped in fours", () => {
    expect(maskAccountIdentifier("DE89370400440532013000")).toBe(
      "DE89 3704 ·· 3000",
    );
  });

  it("strips whitespace and normalizes case before masking", () => {
    expect(maskAccountIdentifier("de89 3704 0044 0532 0130 00")).toBe(
      "DE89 3704 ·· 3000",
    );
  });

  it("shows short identifiers in full rather than masking nothing useful", () => {
    expect(maskAccountIdentifier("12345678")).toBe("1234 5678");
  });

  it("returns an em dash when there is nothing to show", () => {
    expect(maskAccountIdentifier(null)).toBe("—");
    expect(maskAccountIdentifier(undefined)).toBe("—");
    expect(maskAccountIdentifier("")).toBe("—");
  });
});

describe("mapDepositAccountToCardView", () => {
  it("prefers the masked IBAN as the primary detail when present", () => {
    const account: DepositAccount = {
      currency: "EUR",
      status: "active",
      iban: "FR7630006000011234567890189",
      bic: "MODRFR21",
      account_holder_name: "ElementPay Business Ltd",
      bank_name: "Crédit Mutuel",
    };
    const view = mapDepositAccountToCardView(account);
    expect(view.currency).toBe("EUR");
    expect(view.name).toBe("Euro");
    expect(view.iso).toBe("eu");
    expect(view.status).toBe("active");
    expect(view.statusLabel).toBe("Active");
    expect(view.primaryDetail).toBe("FR76 3000 ·· 0189");
    expect(view.secondaryDetail).toBe("MODRFR21 · ElementPay Business Ltd");
  });

  it("falls back to bank name, then instructions, when there is no IBAN yet", () => {
    const pendingWithBankName: DepositAccount = {
      currency: "USD",
      status: "pending",
      bank_name: "Community National Bank",
    };
    expect(mapDepositAccountToCardView(pendingWithBankName).primaryDetail).toBe(
      "Community National Bank",
    );

    const pendingWithInstructions: DepositAccount = {
      currency: "USD",
      status: "pending",
      instructions: "Coordinates are being provisioned.",
    };
    expect(
      mapDepositAccountToCardView(pendingWithInstructions).primaryDetail,
    ).toBe("Coordinates are being provisioned.");

    const pendingWithNeither: DepositAccount = {
      currency: "USD",
      status: "pending",
    };
    expect(mapDepositAccountToCardView(pendingWithNeither).primaryDetail).toBe(
      "Details being issued",
    );
  });

  it("shows partner available balance when present, otherwise —", () => {
    const withBal: DepositAccount = {
      currency: "EUR",
      status: "active",
      iban: "FR7630006000011234567890189",
      balance: { available: "25.00", current: "25.00", currency: "EUR" },
    };
    const funded = mapDepositAccountToCardView(withBal);
    expect(funded.balance).toBe("25.00");
    expect(funded.hasBalance).toBe(true);

    const empty: DepositAccount = {
      currency: "USD",
      status: "active",
      iban: "US1234567890123456",
    };
    const blank = mapDepositAccountToCardView(empty);
    expect(blank.balance).toBe("—");
    expect(blank.hasBalance).toBe(false);
  });

  it("filters closed accounts from listedDepositAccounts", async () => {
    const { listedDepositAccounts } = await import("./depositAccounts");
    const rows = [
      { id: "1", currency: "ZAR", status: "active" as const },
      { id: "2", currency: "USD", status: "closed" as const },
    ];
    expect(listedDepositAccounts(rows)).toEqual([rows[0]]);
  });

  it("shows deposit unavailable copy instead of pending coordinates when fiat rails are off", () => {
    const account: DepositAccount = {
      currency: "USD",
      status: "deposit_unavailable",
      bank_name: "Community National Bank",
      instructions: "This rail is unavailable.",
    };
    const view = mapDepositAccountToCardView(account);
    expect(view.statusLabel).toBe("Unavailable");
    expect(view.primaryDetail).toBe("Deposit rail unavailable");
  });
});

describe("buildDepositAccountDetailRows", () => {
  it("includes only the fields the backend actually returned", () => {
    const account: DepositAccount = {
      currency: "EUR",
      status: "active",
      iban: "FR7630006000011234567890189",
      bic: "MODRFR21",
    };
    const rows = buildDepositAccountDetailRows(account);
    expect(rows).toEqual([
      { label: "IBAN", value: "FR7630006000011234567890189", copyValue: "FR7630006000011234567890189" },
      { label: "BIC / SWIFT", value: "MODRFR21", copyValue: "MODRFR21" },
    ]);
  });

  it("returns no rows for a bare pending account rather than inventing placeholders", () => {
    const account: DepositAccount = { currency: "USD", status: "pending" };
    expect(buildDepositAccountDetailRows(account)).toEqual([]);
  });

  it("surfaces settlement asset/network as a single combined row", () => {
    const account: DepositAccount = {
      currency: "USD",
      status: "active",
      destination_asset: "USDC",
      destination_network: "Polygon",
    };
    expect(buildDepositAccountDetailRows(account)).toEqual([
      { label: "Settlement asset", value: "USDC · Polygon" },
    ]);
  });

  it("copies bank name and account holder, and omits blank strings", () => {
    const account: DepositAccount = {
      currency: "USD",
      status: "active",
      iban: "  ",
      bank_name: "CROSS RIVER BANK",
      account_holder_name: "Elementpay LTD",
      bank_address: { city: "New York", country: "US", street: "885 3rd Ave" },
    };
    expect(buildDepositAccountDetailRows(account)).toEqual([
      { label: "Bank", value: "CROSS RIVER BANK", copyValue: "CROSS RIVER BANK" },
      {
        label: "Bank address",
        value: "885 3rd Ave, New York, US",
        copyValue: "885 3rd Ave, New York, US",
      },
      { label: "Account name", value: "Elementpay LTD", copyValue: "Elementpay LTD" },
    ]);
  });
});

describe("buildDepositAccountDetailRows — local bank rails", () => {
  it("renders a UK sort-code account without needing an IBAN", () => {
    const account: DepositAccount = {
      currency: "GBP",
      status: "active",
      account_number: "12345678",
      sort_code: "04-00-04",
      bank_name: "Monzo Bank",
    };
    expect(buildDepositAccountDetailRows(account)).toEqual([
      { label: "Sort code", value: "04-00-04", copyValue: "04-00-04" },
      { label: "Account number", value: "12345678", copyValue: "12345678" },
      { label: "Bank", value: "Monzo Bank", copyValue: "Monzo Bank" },
    ]);
  });

  it("renders a Canadian institution/transit number pair", () => {
    const account: DepositAccount = {
      currency: "CAD",
      status: "active",
      account_number: "7834567",
      institution_number: "004",
      transit_number: "06003",
    };
    expect(buildDepositAccountDetailRows(account)).toEqual([
      { label: "Institution number", value: "004", copyValue: "004" },
      { label: "Transit number", value: "06003", copyValue: "06003" },
      { label: "Account number", value: "7834567", copyValue: "7834567" },
    ]);
  });

  it("labels a non-IBAN USD account number 'Account number', not 'IBAN'", () => {
    const account: DepositAccount = {
      currency: "USD",
      status: "active",
      iban: "391881521473",
      bic: "CSRVUS33COS",
      bank_name: "CROSS RIVER BANK",
    };
    expect(buildDepositAccountDetailRows(account)).toEqual([
      { label: "Account number", value: "391881521473", copyValue: "391881521473" },
      { label: "BIC / SWIFT", value: "CSRVUS33COS", copyValue: "CSRVUS33COS" },
      { label: "Bank", value: "CROSS RIVER BANK", copyValue: "CROSS RIVER BANK" },
    ]);
  });

  it("still labels a real IBAN 'IBAN'", () => {
    const account: DepositAccount = {
      currency: "EUR",
      status: "active",
      iban: "FR7630006000011234567890189",
    };
    expect(buildDepositAccountDetailRows(account)).toEqual([
      {
        label: "IBAN",
        value: "FR7630006000011234567890189",
        copyValue: "FR7630006000011234567890189",
      },
    ]);
  });

  it("includes a monthly maintenance fee row when the backend returns one", () => {
    const account: DepositAccount = {
      currency: "USD",
      status: "active",
      iban: "391881521473",
      monthly_maintenance_fee: { amount: "5.00", currency: "USD" },
    };
    expect(
      buildDepositAccountDetailRows(account).find((r) => r.label === "Monthly fee"),
    ).toEqual({ label: "Monthly fee", value: "5.00 USD/month" });
  });

  it("omits the monthly fee row when the backend doesn't return one", () => {
    const account: DepositAccount = {
      currency: "USD",
      status: "active",
      iban: "391881521473",
    };
    expect(
      buildDepositAccountDetailRows(account).some((r) => r.label === "Monthly fee"),
    ).toBe(false);
  });
});

describe("buildDepositAccountDetailSections", () => {
  it("splits a USD account into domestic and international rails", () => {
    const account: DepositAccount = {
      currency: "USD",
      status: "active",
      iban: "391881521473",
      bic: "CSRVUS33COS",
      routing_number: "021214891",
      bank_name: "CROSS RIVER BANK",
      bank_address: { city: "Fort Lee", country: "US", street: "2115 Linwood Ave" },
      account_holder_name: "Elementpay LTD",
    };

    expect(buildDepositAccountDetailSections(account)).toEqual([
      {
        title: "Domestic transfer (ACH/wire)",
        rows: [
          { label: "Account number", value: "391881521473", copyValue: "391881521473" },
          { label: "Routing number", value: "021214891", copyValue: "021214891" },
        ],
      },
      {
        title: "International wire",
        rows: [
          { label: "Account number", value: "391881521473", copyValue: "391881521473" },
          { label: "SWIFT/BIC", value: "CSRVUS33COS", copyValue: "CSRVUS33COS" },
        ],
      },
      {
        title: "Bank details",
        rows: [
          { label: "Bank", value: "CROSS RIVER BANK", copyValue: "CROSS RIVER BANK" },
          {
            label: "Bank address",
            value: "2115 Linwood Ave, Fort Lee, US",
            copyValue: "2115 Linwood Ave, Fort Lee, US",
          },
        ],
      },
    ]);
  });

  it("uses partner domestic/international groups when both are present (ZAR)", () => {
    const account: DepositAccount = {
      currency: "ZAR",
      status: "active",
      account_number: "63221650476",
      bank_code: "250655",
      bic: "FIRNZAJJ",
      bank_name: "FirstRand Bank",
      reference: "0014181033",
      domestic_deposit_only: true,
      domestic: {
        account_number: "63221650476",
        bank_code: "250655",
        bank_name: "FirstRand Bank",
      },
      international: {
        account_number: "63221650476",
        swift_bic: "FIRNZAJJ",
        bank_name: "FirstRand Bank",
      },
    };

    const sections = buildDepositAccountDetailSections(account);
    expect(sections.map((s) => s.title)).toEqual(["Domestic transfer", "Mboka transfer"]);
    expect(sections[0]?.rows).toEqual(
      expect.arrayContaining([
        { label: "Account number", value: "63221650476", copyValue: "63221650476" },
        { label: "Branch code", value: "250655", copyValue: "250655" },
      ]),
    );
    const mbokaTransfer = sections.find((s) => s.title === "Mboka transfer");
    expect(mbokaTransfer?.rows.some((r) => r.label === "Mboka number")).toBe(true);
  });

  it("uses flat domestic coords when partner sets domestic_deposit_only", () => {
    const account: DepositAccount = {
      currency: "ZAR",
      status: "active",
      account_number: "63221650476",
      bank_code: "250655",
      bic: "FIRNZAJJ",
      bank_name: "FirstRand Bank",
      reference: "0014181033",
      domestic_deposit_only: true,
    };

    const sections = buildDepositAccountDetailSections(account);
    expect(sections.map((s) => s.title)).toEqual(["Domestic transfer", "Mboka transfer"]);
    expect(sections[0]?.rows.some((r) => r.label === "Branch code")).toBe(true);
  });

  it("splits an IBAN+BIC account (no routing number) into domestic/international, matching Nuvion's own account-details view", () => {
    const account: DepositAccount = {
      currency: "EUR",
      status: "active",
      iban: "FR7630006000011234567890189",
      bic: "MODRFR21",
      bank_name: "SOCIETE GENERALE",
    };

    expect(buildDepositAccountDetailSections(account)).toEqual([
      {
        title: "Domestic transfer",
        rows: [
          {
            label: "Account number",
            value: "FR7630006000011234567890189",
            copyValue: "FR7630006000011234567890189",
          },
        ],
      },
      {
        title: "International wire",
        rows: [
          { label: "SWIFT/BIC", value: "MODRFR21", copyValue: "MODRFR21" },
          {
            label: "IBAN",
            value: "FR7630006000011234567890189",
            copyValue: "FR7630006000011234567890189",
          },
        ],
      },
      {
        title: "Bank details",
        rows: [{ label: "Bank", value: "SOCIETE GENERALE", copyValue: "SOCIETE GENERALE" }],
      },
    ]);
  });

  it("splits a GB-style account that only has account_number + BIC (no iban), matching live SEK/GBP accounts", () => {
    // The backend only aliases account_number -> iban for the legacy
    // USD/EUR rails (map_upstream_account's is_legacy_rail check) — every
    // other currency (GBP, SEK, ...) arrives with the identifier under
    // account_number instead. This must still get the domestic/international
    // split, not fall back to a flat "Bank details" section.
    const account: DepositAccount = {
      currency: "SEK",
      status: "active",
      account_number: "GB74GRFR04286206171089",
      bic: "GRFRGB22XXX",
      bank_name: "Global Remit Financial Services Ltd",
      bank_address: {
        line1: "Suite 6034, Unit 3A 34-35 Hatton Garden",
        city: "Holborn, London",
        postal_code: "EC1N 8DX",
        country: "England",
      },
    };

    expect(buildDepositAccountDetailSections(account)).toEqual([
      {
        title: "Domestic transfer",
        rows: [
          {
            label: "Account number",
            value: "GB74GRFR04286206171089",
            copyValue: "GB74GRFR04286206171089",
          },
        ],
      },
      {
        title: "International wire",
        rows: [
          { label: "SWIFT/BIC", value: "GRFRGB22XXX", copyValue: "GRFRGB22XXX" },
          {
            label: "IBAN",
            value: "GB74GRFR04286206171089",
            copyValue: "GB74GRFR04286206171089",
          },
        ],
      },
      {
        title: "Bank details",
        rows: [
          {
            label: "Bank",
            value: "Global Remit Financial Services Ltd",
            copyValue: "Global Remit Financial Services Ltd",
          },
          {
            label: "Bank address",
            value: "Suite 6034, Unit 3A 34-35 Hatton Garden, Holborn, London, EC1N 8DX, England",
            copyValue:
              "Suite 6034, Unit 3A 34-35 Hatton Garden, Holborn, London, EC1N 8DX, England",
          },
        ],
      },
    ]);
  });

  it("labels the international identifier 'Account number', not 'IBAN', when account_number isn't IBAN-shaped", () => {
    const account: DepositAccount = {
      currency: "GHS",
      status: "active",
      account_number: "0123456789",
      bic: "GHCBGHAC",
      bank_name: "Ghana Commercial Bank",
    };

    const sections = buildDepositAccountDetailSections(account);
    const international = sections.find((s) => s.title === "International wire");
    expect(international?.rows.map((r) => r.label)).toEqual(["SWIFT/BIC", "Account number"]);
  });

  it("falls back to a single domestic-only section when there is no SWIFT/BIC yet", () => {
    const account: DepositAccount = {
      currency: "USD",
      status: "active",
      iban: "391881521473",
      routing_number: "021214891",
      bank_name: "CROSS RIVER BANK",
    };

    expect(buildDepositAccountDetailSections(account)).toEqual([
      {
        title: "Domestic transfer (ACH/wire)",
        rows: [
          { label: "Account number", value: "391881521473", copyValue: "391881521473" },
          { label: "Routing number", value: "021214891", copyValue: "021214891" },
          { label: "Bank", value: "CROSS RIVER BANK", copyValue: "CROSS RIVER BANK" },
        ],
      },
    ]);
  });

  it("puts the partner reference in its own white-labeled section", () => {
    const account: DepositAccount = {
      currency: "USD",
      status: "active",
      iban: "391881521473",
      routing_number: "021214891",
      reference: "INV-42",
    };

    const sections = buildDepositAccountDetailSections(account);
    expect(sections.find((s) => s.title === "Mboka transfer")?.rows).toEqual([
      { label: "Mboka number", value: "INV-42", copyValue: "INV-42" },
    ]);
  });

  it("returns no sections for a bare pending account", () => {
    const account: DepositAccount = { currency: "USD", status: "pending" };
    expect(buildDepositAccountDetailSections(account)).toEqual([]);
  });

  it("keeps a single Bank details section for a UK sort-code account (no routing_number)", () => {
    const account: DepositAccount = {
      currency: "GBP",
      status: "active",
      account_number: "12345678",
      sort_code: "04-00-04",
      bank_name: "Monzo Bank",
    };
    expect(buildDepositAccountDetailSections(account)).toEqual([
      {
        title: "Bank details",
        rows: [
          { label: "Sort code", value: "04-00-04", copyValue: "04-00-04" },
          { label: "Account number", value: "12345678", copyValue: "12345678" },
          { label: "Bank", value: "Monzo Bank", copyValue: "Monzo Bank" },
        ],
      },
    ]);
  });
});

describe("assertDepositAccountOpened", () => {
  it("rejects a closed account so a 201 does not look like a new account", () => {
    expect(() =>
      assertDepositAccountOpened({ currency: "EUR", status: "closed", id: "72" }),
    ).toThrow(/EUR account is closed/);
  });

  it("returns an account that actually opened", () => {
    const account = { currency: "EUR", status: "pending" as const, id: "90" };
    expect(assertDepositAccountOpened(account)).toBe(account);
  });
});

describe("buildCreateBankAccountPayload", () => {
  it("sends the account name the customer typed", () => {
    const payload = buildCreateBankAccountPayload({
      currency: "usd",
      accountName: "Payroll",
    });
    expect(payload).toEqual({ currency: "USD", account_name: "Payroll" });
  });

  it("includes wallet_address only when provided", () => {
    const payload = buildCreateBankAccountPayload({
      currency: "EUR",
      walletAddress: "0xabc",
    });
    expect(payload).toEqual({ currency: "EUR", wallet_address: "0xabc" });
  });

  it("rejects unsupported currencies before hitting the network", () => {
    expect(() => buildCreateBankAccountPayload({ currency: "GBP" })).toThrow(
      /available yet/,
    );
  });

  it("accepts a currency once it's in an explicit live supported list", () => {
    const payload = buildCreateBankAccountPayload(
      { currency: "GBP" },
      ["USD", "EUR", "GBP"],
    );
    expect(payload).toEqual({ currency: "GBP" });
  });

  it("includes country_code only when provided", () => {
    const payload = buildCreateBankAccountPayload(
      { currency: "KES", countryCode: "KE" },
      ["KES"],
    );
    expect(payload).toEqual({ currency: "KES", country_code: "KE" });
  });
});

describe("buildDepositAccountDetailRows — balance row", () => {
  it("formats the balance so the detail row matches the card view", () => {
    const account: DepositAccount = {
      currency: "EUR",
      status: "active",
      iban: "FR7630006000011234567890189",
      balance: { available: "25", current: "25", currency: "EUR" },
    };
    const row = buildDepositAccountDetailRows(account).find(
      (r) => r.label === "Available balance",
    );
    expect(row?.value).toBe("25.00 EUR");
    expect(mapDepositAccountToCardView(account).balance).toBe("25.00");
  });

  it("omits the row when the partner returned no balance", () => {
    const account: DepositAccount = { currency: "USD", status: "active", iban: "US1234567890123456" };
    expect(
      buildDepositAccountDetailRows(account).some((r) => r.label === "Available balance"),
    ).toBe(false);
  });
});

describe("formatBankAddress", () => {
  it("joins known address keys and skips empty values", () => {
    expect(
      formatBankAddress({
        street: "885 3rd Ave",
        city: "New York",
        country: "US",
        extra: "",
      }),
    ).toBe("885 3rd Ave, New York, US");
  });

  it("returns null when the partner sent no address text", () => {
    expect(formatBankAddress(null)).toBeNull();
    expect(formatBankAddress({})).toBeNull();
  });
});

describe("needsDepositInstructionsSync", () => {
  it("returns true for active account with coords but no reference", () => {
    expect(
      needsDepositInstructionsSync({
        id: "81",
        status: "active",
        account_number: "63221650476",
        reference: null,
        deposit_disclaimer: null,
        deposit_reference_required: null,
      }),
    ).toBe(true);
  });

  it("returns false when reference and disclaimer are present", () => {
    expect(
      needsDepositInstructionsSync({
        id: "81",
        status: "active",
        account_number: "63221650476",
        reference: "0017068033",
        deposit_disclaimer: "Include 0017068033 in the payment reference.",
        deposit_reference_required: true,
      }),
    ).toBe(false);
  });
});

describe("resolveDepositDisclaimer", () => {
  it("returns null when reference is not required", () => {
    expect(
      resolveDepositDisclaimer({
        currency: "ZAR",
        reference: null,
        deposit_disclaimer: null,
        deposit_reference_required: null,
      }),
    ).toBeNull();
  });

  it("shows refresh hint when reference is required but not loaded yet", () => {
    expect(
      resolveDepositDisclaimer({
        currency: "ZAR",
        reference: null,
        deposit_disclaimer: null,
        deposit_reference_required: true,
      }),
    ).toMatch(/Refresh account/);
  });

  it("prefers API disclaimer text", () => {
    expect(
      resolveDepositDisclaimer({
        currency: "ZAR",
        reference: "0017068033",
        deposit_disclaimer: "Include 0017068033 in the payment reference.",
        deposit_reference_required: true,
      }),
    ).toBe("Include 0017068033 in the payment reference.");
  });
});

describe("applySyncedDepositAccount", () => {
  it("overlays sync payload onto the matching cached row", () => {
    const stub: DepositAccount = {
      id: "81",
      currency: "ZAR",
      status: "active",
      bic: "FIRNZAJJ",
    };
    const synced: DepositAccount = {
      id: "81",
      currency: "ZAR",
      status: "active",
      reference: "0017068033",
      deposit_disclaimer: "Include 0017068033 in the payment reference.",
    };
    expect(applySyncedDepositAccount([stub], "81", synced)).toMatchObject([
      { reference: "0017068033", bic: "FIRNZAJJ" },
    ]);
  });

  it("clears nullable sync fields when the API returns explicit null", () => {
    const stub: DepositAccount = {
      id: "81",
      currency: "ZAR",
      status: "active",
      reference: "0017068033",
    };
    const synced: DepositAccount = {
      id: "81",
      currency: "ZAR",
      status: "active",
      reference: null,
    };
    expect(applySyncedDepositAccount([stub], "81", synced)[0]?.reference).toBeNull();
  });
});

describe("mergeDepositAccount", () => {
  it("lets a full IBAN list row fill coordinates missing from bootstrap", () => {
    const stub: DepositAccount = {
      currency: "USD",
      status: "active",
      account_holder_name: "Elementpay LTD",
    };
    const overlay: DepositAccount = {
      currency: "USD",
      status: "active",
      iban: "US123456789012345678",
      bic: "021214891",
      bank_name: "CROSS RIVER BANK",
    };
    expect(mergeDepositAccount(stub, overlay)).toMatchObject({
      account_holder_name: "Elementpay LTD",
      iban: "US123456789012345678",
      bic: "021214891",
      bank_name: "CROSS RIVER BANK",
    });
  });

  it("does not overlay blank strings onto a stub", () => {
    const stub: DepositAccount = {
      currency: "EUR",
      status: "active",
      iban: "FR7630006000011234567890189",
    };
    expect(
      mergeDepositAccount(stub, { currency: "EUR", status: "active", iban: "  " })?.iban,
    ).toBe("FR7630006000011234567890189");
  });
});

describe("several accounts in one currency", () => {
  it("reads the provider limit from eligibility, defaulting to one", async () => {
    const { maxAccountsPerCurrency } = await import("./depositAccounts");
    expect(maxAccountsPerCurrency({ max_accounts_per_currency: 5 })).toBe(5);
    expect(maxAccountsPerCurrency({})).toBe(1);
    expect(maxAccountsPerCurrency(null)).toBe(1);
    expect(maxAccountsPerCurrency({ max_accounts_per_currency: 0 })).toBe(1);
    expect(maxAccountsPerCurrency({ max_accounts_per_currency: 2.5 })).toBe(1);
  });

  it("counts accounts per currency by account id, not by row", async () => {
    const { fiatAccountCounts, fullFiatCurrencyCodes } = await import("./depositAccounts");
    const accounts = [
      { id: "58", currency: "USD" },
      { id: "58", currency: "usd" }, // same account listed under a second entity id
      { id: "59", currency: "USD" },
      { id: "60", currency: "EUR" },
    ];
    expect(fiatAccountCounts(accounts)).toEqual({ USD: 2, EUR: 1 });
    expect([...fullFiatCurrencyCodes(accounts, 2)]).toEqual(["USD"]);
    expect([...fullFiatCurrencyCodes(accounts, 1)].sort()).toEqual(["EUR", "USD"]);
    expect(fullFiatCurrencyCodes(accounts, 5).size).toBe(0);
  });

  it("keys a fiat account by id and still resolves a currency key", async () => {
    const { fiatAccountKey, findFiatAccountByKey } = await import("./depositAccounts");
    const main = { id: "58", currency: "USD", display_name: "Main" };
    const payroll = { id: "59", currency: "USD", display_name: "Payroll" };
    const accounts = [main, payroll];
    expect(fiatAccountKey(payroll)).toBe("fiat:59");
    expect(fiatAccountKey({ currency: "eur" })).toBe("fiat:EUR");
    expect(findFiatAccountByKey(accounts, "fiat:59")).toBe(payroll);
    expect(findFiatAccountByKey(accounts, "fiat:58")).toBe(main);
    expect(findFiatAccountByKey(accounts, "fiat:USD")).toBe(main);
    expect(findFiatAccountByKey(accounts, "fiat:GBP")).toBeNull();
    expect(findFiatAccountByKey(accounts, "stablecoin:59")).toBeNull();
    expect(findFiatAccountByKey(accounts, "")).toBeNull();
  });

  it("labels an account by the name the customer gave it", async () => {
    const { fiatAccountLabel } = await import("./depositAccounts");
    expect(fiatAccountLabel({ currency: "USD", display_name: " Payroll " })).toBe("Payroll · USD");
    expect(fiatAccountLabel({ currency: "eur", display_name: "Payroll" })).toBe("Payroll · EUR");
    expect(fiatAccountLabel({ currency: "usd", display_name: "" })).toBe("USD account");
    expect(fiatAccountLabel({ currency: "USD" })).toBe("USD account");
  });

  it("finds a name already used in the same currency only", async () => {
    const { fiatAccountNamesByCurrency, isFiatAccountNameTaken } = await import(
      "./depositAccounts"
    );
    const names = fiatAccountNamesByCurrency([
      { currency: "USD", display_name: "Main" },
      { currency: "usd", display_name: "Payroll" },
      { currency: "EUR", display_name: null },
    ]);
    expect(names).toEqual({ USD: ["Main", "Payroll"] });
    expect(isFiatAccountNameTaken(names, "usd", "  PAYROLL ")).toBe(true);
    expect(isFiatAccountNameTaken(names, "EUR", "Payroll")).toBe(false);
    expect(isFiatAccountNameTaken(names, "USD", "")).toBe(false);
    expect(isFiatAccountNameTaken(undefined, "USD", "Main")).toBe(false);
  });

  it("asks for another account only when told to, and needs a name for it", async () => {
    const { buildCreateBankAccountPayload } = await import("./depositAccounts");
    expect(buildCreateBankAccountPayload({ currency: "usd", accountName: "Main" })).toEqual({
      currency: "USD",
      account_name: "Main",
    });
    expect(
      buildCreateBankAccountPayload({ currency: "usd", accountName: "Payroll", additional: true }),
    ).toEqual({ currency: "USD", account_name: "Payroll", additional: true });
    expect(() => buildCreateBankAccountPayload({ currency: "USD", additional: true })).toThrow(
      /name/i,
    );
  });
});

describe("pending account that is already open at the banking partner", () => {
  it("is usable only when pending and carrying its internal number", async () => {
    const { isPendingButUsable, describeDepositAccount } = await import("./depositAccounts");
    const usable = { status: "pending" as const, internal_account_number: "8800112233" };
    expect(isPendingButUsable(usable)).toBe(true);
    expect(isPendingButUsable({ status: "pending", internal_account_number: " " })).toBe(false);
    expect(isPendingButUsable({ status: "pending" })).toBe(false);
    expect(isPendingButUsable({ status: "active", internal_account_number: "1" })).toBe(false);
    expect(isPendingButUsable(null)).toBe(false);
    expect(describeDepositAccount(usable)).toBe("Open — no bank details yet");
    expect(describeDepositAccount({ status: "pending" })).toBe("Pending — details being issued");
    expect(describeDepositAccount({ status: "active" })).toBe("Active");
  });

  it("shows the internal number as the Mboka number before bank details exist", async () => {
    const { buildDepositAccountDetailRows, buildDepositAccountDetailSections, mapDepositAccountToCardView } =
      await import("./depositAccounts");
    const account = {
      id: "59",
      currency: "USD",
      status: "pending" as const,
      display_name: "cards",
      internal_account_number: "8800112233",
    };
    expect(buildDepositAccountDetailRows(account)).toContainEqual({
      label: "Mboka number",
      value: "8800112233",
      copyValue: "8800112233",
    });
    expect(buildDepositAccountDetailSections(account)).toContainEqual({
      title: "Mboka transfer",
      rows: [{ label: "Mboka number", value: "8800112233", copyValue: "8800112233" }],
    });
    expect(mapDepositAccountToCardView(account).statusLabel).toBe("Open — no bank details yet");
  });

  it("prefers the top-up reference when both are present", async () => {
    const { buildDepositAccountDetailRows } = await import("./depositAccounts");
    const rows = buildDepositAccountDetailRows({
      id: "58",
      currency: "USD",
      status: "active",
      reference: "REF-1",
      internal_account_number: "8800112233",
    });
    expect(rows.filter((r) => r.label === "Mboka number")).toEqual([
      { label: "Mboka number", value: "REF-1", copyValue: "REF-1" },
    ]);
  });
});
