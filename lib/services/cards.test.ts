import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cardholderPrefillFromKybProfile,
  clearIssuedCardLivePatches,
  defaultDisposableExpiry,
  disposableExpiryError,
  describeCardStatus,
  describeUsdFunding,
  describeUsdFundingIssueNote,
  formatCardExpiry,
  formatCardPan,
  formatMaskedPan,
  detectCardBrand,
  resolveCardBrand,
  isActiveUsdFundingAccount,
  isCardActionable,
  isCardFailedStatus,
  isCardFrozenStatus,
  isValidCardE164,
  isValidCardholderEmail,
  newCardReference,
  noteIssuedCardLivePatch,
  reconcileIssuedCardsList,
  resolveUsdFundingAccount,
  resolveUsdFundingAccounts,
  describeUsdFundingOption,
  defaultCardName,
  isCardRemovable,
  CARD_TYPE_COPY,
  formatCardExpiryMonth,
  cardsApi,
  stripCardSecrets,
  type IssuedCard,
  type IssuedCardsList,
} from "./cards";

// Stub only the network surface; the row/normalization helpers stay real.
vi.mock("./entities", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./entities")>();
  return {
    ...actual,
    entitiesApi: { ...actual.entitiesApi, list: vi.fn(), listAccounts: vi.fn() },
  };
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("isActiveUsdFundingAccount", () => {
  it("requires USD and an active status", () => {
    expect(
      isActiveUsdFundingAccount({ id: "64", currency: "USD", status: "active" }),
    ).toBe(true);
    expect(
      isActiveUsdFundingAccount({ id: "64", currency: "usd", status: "active" }),
    ).toBe(true);
    expect(
      isActiveUsdFundingAccount({ id: "63", currency: "EUR", status: "active" }),
    ).toBe(false);
    expect(
      isActiveUsdFundingAccount({ id: "64", currency: "USD", status: "pending" }),
    ).toBe(false);
    expect(
      isActiveUsdFundingAccount({ id: "", currency: "USD", status: "active" }),
    ).toBe(false);
  });
});

describe("cardholder validation", () => {
  it("accepts E.164 phones and rejects stubs", () => {
    expect(isValidCardE164("+12125550198")).toBe(true);
    expect(isValidCardE164("+1")).toBe(false);
    expect(isValidCardE164("12125550198")).toBe(false);
  });

  it("validates email shape", () => {
    expect(isValidCardholderEmail("jane@company.com")).toBe(true);
    expect(isValidCardholderEmail("cards@elementpay.local")).toBe(true);
    expect(isValidCardholderEmail("not-an-email")).toBe(false);
    expect(isValidCardholderEmail("")).toBe(false);
  });
});

describe("cardholderPrefillFromKybProfile", () => {
  it("reads associate person fields and never invents values", () => {
    expect(cardholderPrefillFromKybProfile(null)).toEqual({});
    expect(
      cardholderPrefillFromKybProfile({
        associates: [
          {
            full_name: { first_name: "Jane", last_name: "Doe" },
            phone_number: "+12125550198",
            email: "jane@acme.test",
          },
        ],
      }),
    ).toEqual({
      first_name: "Jane",
      last_name: "Doe",
      phone_number: "+12125550198",
      email: "jane@acme.test",
    });
  });
});

describe("describeUsdFunding", () => {
  it("describes linked USD without inventing balances", () => {
    expect(describeUsdFunding(null)).toMatch(/active USD deposit/);
    expect(
      describeUsdFunding({
        entityId: "20",
        accountId: "64",
        currency: "USD",
        balanceLabel: "10.00",
        status: "active",
        accountMask: "GB82 ···· 1234",
      }),
    ).toBe("Linked to active USD · GB82 ···· 1234 · available $10.00");
    expect(
      describeUsdFundingIssueNote({
        entityId: "20",
        accountId: "64",
        currency: "USD",
        balanceLabel: "10.00",
        status: "active",
      }),
    ).toMatch(/no separate card balance/);
  });
});

describe("newCardReference", () => {
  it("slugifies the label and stays unique per call", () => {
    const a = newCardReference("Marketing Ads");
    const b = newCardReference("Marketing Ads");
    expect(a).toMatch(/^card-marketing-ads-[a-z0-9]+$/i);
    expect(a).not.toBe(b);
  });
});

describe("disposable expiry", () => {
  const now = new Date(2026, 11, 23);

  it("defaults to the month after now, rolling the year", () => {
    expect(defaultDisposableExpiry(now)).toEqual({ month: "01", year: "2027" });
    expect(defaultDisposableExpiry(new Date(2026, 4, 31))).toEqual({ month: "06", year: "2026" });
  });

  it("accepts the current month and later", () => {
    expect(disposableExpiryError("12", "2026", now)).toBeNull();
    expect(disposableExpiryError("3", "2028", now)).toBeNull();
  });

  it("rejects past, missing, or malformed values", () => {
    expect(disposableExpiryError("11", "2026", now)).toMatch(/past/);
    expect(disposableExpiryError("", "2027", now)).toMatch(/month/);
    expect(disposableExpiryError("13", "2027", now)).toMatch(/month/);
    expect(disposableExpiryError("01", "27", now)).toMatch(/year/);
  });
});

describe("describeCardStatus", () => {
  it("maps partner statuses to UI labels", () => {
    expect(describeCardStatus("active")).toBe("Active");
    expect(describeCardStatus("frozen")).toBe("Frozen");
    expect(describeCardStatus("blocked")).toBe("Frozen");
    expect(describeCardStatus("pending")).toBe("Pending");
    expect(describeCardStatus("failed")).toBe("Failed");
    expect(describeCardStatus("closed")).toBe("Closed");
    expect(describeCardStatus(null)).toBe("Unknown");
  });
});

describe("isCardFailedStatus / isCardActionable", () => {
  it("treats failed and closed partner states as non-actionable", () => {
    expect(isCardFailedStatus("failed")).toBe(true);
    expect(isCardFailedStatus("terminated")).toBe(true);
    expect(isCardFailedStatus("active")).toBe(false);
    expect(isCardActionable({ status: "active", provider_ready: true })).toBe(true);
    expect(isCardActionable({ status: "failed", provider_ready: true })).toBe(false);
    expect(isCardActionable({ status: "active", provider_ready: false })).toBe(false);
  });
});

describe("isCardFrozenStatus", () => {
  it("treats frozen and blocked as non-spendable", () => {
    expect(isCardFrozenStatus("frozen")).toBe(true);
    expect(isCardFrozenStatus("BLOCKED")).toBe(true);
    expect(isCardFrozenStatus("active")).toBe(false);
  });
});

describe("stripCardSecrets", () => {
  it("nulls PAN and CVV without dropping other fields", () => {
    expect(
      stripCardSecrets({
        id: "4",
        account_id: "a",
        entity_id: "e",
        type: "virtual",
        status: "active",
        currency: "USD",
        number: "4111111111111111",
        cvv: "123",
        last_four: "1111",
      }),
    ).toMatchObject({
      id: "4",
      last_four: "1111",
      number: null,
      cvv: null,
    });
  });
});

describe("resolveUsdFundingAccount", () => {
  const depositUsd = { id: "64", currency: "USD", status: "active" as const, iban: "US1234567890123456" };

  it("returns the entity that actually owns the deposit account id", async () => {
    const { entitiesApi } = await import("./entities");
    vi.mocked(entitiesApi.listAccounts).mockImplementation(async (entityId: string) =>
      entityId === "20"
        ? [{ id: "64", currency: "USD", asset_type: "fiat", status: "active" }]
        : [],
    );

    const funding = await resolveUsdFundingAccount({
      depositAccounts: [depositUsd],
      entities: [{ id: "19" }, { id: "20" }] as never,
    });
    expect(funding).toMatchObject({ entityId: "20", accountId: "64" });
  });

  it("does not pair the deposit account with an unverified entity", async () => {
    const { entitiesApi } = await import("./entities");
    // No entity owns account 64, and none exposes another USD account.
    vi.mocked(entitiesApi.listAccounts).mockResolvedValue([]);

    const funding = await resolveUsdFundingAccount({
      depositAccounts: [depositUsd],
      entities: [{ id: "19" }, { id: "20" }] as never,
    });
    expect(funding).toBeNull();
  });

  it("keeps scanning when one entity's account lookup fails", async () => {
    const { entitiesApi } = await import("./entities");
    vi.mocked(entitiesApi.listAccounts).mockImplementation(async (entityId: string) => {
      if (entityId === "19") throw new Error("upstream 503");
      return [{ id: "77", currency: "USD", asset_type: "fiat", status: "active" }];
    });

    const funding = await resolveUsdFundingAccount({
      depositAccounts: [],
      entities: [{ id: "19" }, { id: "20" }] as never,
    });
    expect(funding).toMatchObject({ entityId: "20", accountId: "77" });
  });
});

describe("formatCardPan / formatCardExpiry", () => {
  it("groups PAN digits and formats expiry", () => {
    expect(formatCardPan("4111111111119314")).toBe("4111 1111 1111 9314");
    expect(formatCardPan("4111-1111-1111-9314")).toBe("4111 1111 1111 9314");
    expect(formatCardPan("")).toBe("");
    expect(formatCardExpiry("12", "2030")).toBe("12/2030");
    expect(formatCardExpiry("", "2030")).toBeNull();
  });
});

describe("resolveCardBrand / formatMaskedPan", () => {
  it("detects brand from BIN and never invents last-four", () => {
    expect(detectCardBrand("5567666029351204")).toBe("mastercard");
    expect(detectCardBrand("4111111111111111")).toBe("visa");
    expect(resolveCardBrand({ brand: "MasterCard" })).toBe("mastercard");
    expect(resolveCardBrand({ number: "5567" })).toBe("mastercard");
    expect(formatMaskedPan("1204")).toBe("•••• •••• •••• 1204");
    expect(formatMaskedPan(null)).toBe("•••• •••• •••• ••••");
    expect(formatMaskedPan("----")).toBe("•••• •••• •••• ••••");
  });
});

describe("reconcileIssuedCardsList", () => {
  const baseCard = (overrides: Partial<IssuedCard> = {}): IssuedCard => ({
    id: "card_1",
    account_id: "acct_1",
    entity_id: "ent_1",
    type: "virtual",
    status: "pending",
    currency: "USD",
    provider_ready: false,
    ...overrides,
  });

  const list = (cards: IssuedCard[]): IssuedCardsList => ({
    account_id: "acct_1",
    entity_id: "ent_1",
    cards,
  });

  beforeEach(() => {
    clearIssuedCardLivePatches();
  });

  it("does not restore cards the server no longer returns", () => {
    noteIssuedCardLivePatch("card_gone", 50);
    const reconciled = reconcileIssuedCardsList(
      list([baseCard({ id: "card_1", status: "active", provider_ready: true })]),
      list([
        baseCard({ id: "card_1", status: "active", provider_ready: true }),
        baseCard({ id: "card_gone", status: "active", provider_ready: true }),
      ]),
      100,
    );
    expect(reconciled.cards.map((card) => card.id)).toEqual(["card_1"]);
  });

  it("lets a later refetch correct stale cached status/provider_ready", () => {
    noteIssuedCardLivePatch("card_1", 10);
    const reconciled = reconcileIssuedCardsList(
      list([baseCard({ status: "frozen", provider_ready: false })]),
      list([baseCard({ status: "active", provider_ready: true })]),
      100,
    );
    expect(reconciled.cards[0]).toMatchObject({
      status: "frozen",
      provider_ready: false,
    });
  });

  it("keeps SSE patches that arrived during the in-flight fetch", () => {
    noteIssuedCardLivePatch("card_1", 150);
    const reconciled = reconcileIssuedCardsList(
      list([baseCard({ status: "pending", provider_ready: false })]),
      list([baseCard({ status: "active", provider_ready: true })]),
      100,
    );
    expect(reconciled.cards[0]).toMatchObject({
      status: "active",
      provider_ready: true,
    });
  });
});

describe("resolveUsdFundingAccounts", () => {
  it("puts the primary USD account first and adds other active fiat USD accounts", async () => {
    const { entitiesApi } = await import("./entities");
    vi.mocked(entitiesApi.listAccounts).mockResolvedValue([
      { id: "22", currency: "USD", asset_type: "fiat", status: "active" },
      { id: "29", currency: "KES", asset_type: "fiat", status: "active" },
      { id: "25", currency: "USD", asset_type: "stablecoin", status: "active" },
      { id: "31", currency: "USD", asset_type: "fiat", status: "pending" },
      { id: "40", currency: "USD", asset_type: "fiat", status: "active" },
    ]);

    const accounts = await resolveUsdFundingAccounts({
      depositAccounts: [
        { id: "22", currency: "USD", status: "active", iban: "US1234567890123456", entity_id: "e1" } as never,
      ],
      entities: [{ id: "e1" }] as never,
    });

    expect(accounts.map((a) => a.accountId)).toEqual(["22", "40"]);
    expect(accounts[0].accountMask).toBe("US12 ···· 3456");
  });

  it("lists an account once when the business appears under two entity ids", async () => {
    const { entitiesApi } = await import("./entities");
    vi.mocked(entitiesApi.listAccounts).mockResolvedValue([
      { id: "22", currency: "USD", asset_type: "fiat", status: "active" },
    ]);

    const accounts = await resolveUsdFundingAccounts({
      depositAccounts: [],
      entities: [{ id: "pcus_1" }, { id: "9" }] as never,
    });
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ entityId: "pcus_1", accountId: "22" });
  });

  it("returns an empty list when there is no active USD account", async () => {
    const { entitiesApi } = await import("./entities");
    vi.mocked(entitiesApi.listAccounts).mockResolvedValue([
      { id: "29", currency: "KES", asset_type: "fiat", status: "active" },
    ]);

    const accounts = await resolveUsdFundingAccounts({
      depositAccounts: [],
      entities: [{ id: "e1" }] as never,
    });
    expect(accounts).toEqual([]);
  });
});

describe("create-card copy", () => {
  it("labels funding options with the account and its balance", () => {
    expect(
      describeUsdFundingOption({
        entityId: "e1", accountId: "22", currency: "USD", balanceLabel: "2.17", status: "active",
        accountMask: "US12 ···· 3456",
      }),
    ).toBe("USD US12 ···· 3456 · $2.17 available");
    expect(
      describeUsdFundingOption({
        entityId: "e1", accountId: "40", currency: "USD", balanceLabel: "—", status: "active",
      }),
    ).toBe("USD account #40 · balance unavailable");
  });

  it("names cards when the name is left empty", () => {
    expect(defaultCardName("virtual")).toBe("Virtual card");
    expect(defaultCardName("disposable")).toBe("Disposable card");
  });

  it("keeps type copy to one short line and never says single-use", () => {
    for (const kind of ["virtual", "disposable"] as const) {
      expect(CARD_TYPE_COPY[kind].desc.length).toBeLessThanOrEqual(32);
    }
    expect(CARD_TYPE_COPY.disposable.desc).not.toMatch(/single-use/i);
  });

  it("labels the automatic disposable expiry as a month", () => {
    expect(formatCardExpiryMonth(defaultDisposableExpiry(new Date(2026, 11, 26)))).toBe("Jan 2027");
    expect(formatCardExpiryMonth({ month: "02", year: "2027" })).toBe("Feb 2027");
  });
});

describe("isCardRemovable", () => {
  it("only allows removing cards that failed to issue", () => {
    expect(isCardRemovable({ status: "failed" })).toBe(true);
    expect(isCardRemovable({ status: "FAILED" })).toBe(true);
    for (const status of ["active", "blocked", "frozen", "pending", "closed", null]) {
      expect(isCardRemovable({ status })).toBe(false);
    }
  });
});

describe("cardsApi.remove", () => {
  it("sends DELETE to the card on its own account", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: "success", message: "Card removed.", data: { id: "1", account_id: "22", status: "closed" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const out = await cardsApi.remove("pcus_1", "22", "1");
      expect(out).toEqual({ id: "1", account_id: "22", status: "closed" });
      const [url, init] = fetchMock.mock.calls[0];
      expect(String(url)).toContain("/v1/entities/pcus_1/accounts/22/cards/1");
      expect(init.method).toBe("DELETE");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});


describe("pending USD accounts that are already open", () => {
  it("can fund cards once they carry their internal account number", () => {
    expect(
      isActiveUsdFundingAccount({
        id: "59",
        currency: "USD",
        status: "pending",
        internal_account_number: "8800112233",
      }),
    ).toBe(true);
    expect(
      isActiveUsdFundingAccount({ id: "59", currency: "USD", status: "pending" }),
    ).toBe(false);
    expect(
      isActiveUsdFundingAccount({
        id: "59",
        currency: "EUR",
        status: "pending",
        internal_account_number: "8800112233",
      }),
    ).toBe(false);
  });

  it("are listed as funding accounts alongside active ones", async () => {
    const { entitiesApi } = await import("./entities");
    vi.mocked(entitiesApi.listAccounts).mockResolvedValue([
      { id: "22", currency: "USD", asset_type: "fiat", status: "active" },
      { id: "31", currency: "USD", asset_type: "fiat", status: "pending" },
      {
        id: "59",
        currency: "USD",
        asset_type: "fiat",
        status: "pending",
        internal_account_number: "8800112233",
      },
    ]);

    const accounts = await resolveUsdFundingAccounts({
      depositAccounts: [
        { id: "22", currency: "USD", status: "active", entity_id: "e1" } as never,
      ],
      entities: [{ id: "e1" }] as never,
    });

    expect(accounts.map((a) => a.accountId)).toEqual(["22", "59"]);
  });
});
