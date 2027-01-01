import { describe, expect, it } from "vitest";
import {
  channelLabelForRail,
  customerSafeName,
  displayChannelName,
  isInternalProviderName,
  transactionPartyLabel,
} from "./channelLabels";

describe("channelLabelForRail", () => {
  it("maps rail types to brand-neutral labels", () => {
    expect(channelLabelForRail("mobile")).toBe("Mobile money");
    expect(channelLabelForRail("bank")).toBe("Bank transfer");
    expect(channelLabelForRail("crypto")).toBe("Stablecoin");
  });
});

describe("isInternalProviderName", () => {
  it("treats aggregator slugs as internal", () => {
    expect(isInternalProviderName("yellowcard")).toBe(true);
    expect(isInternalProviderName("YellowCard")).toBe(true);
    expect(isInternalProviderName("")).toBe(true);
  });

  it("allows real counterparty names", () => {
    expect(isInternalProviderName("Acme Supplies Ltd")).toBe(false);
  });
});

describe("transactionPartyLabel", () => {
  it("never headlines aggregator or institution providers", () => {
    expect(
      transactionPartyLabel({ direction: "in", currency: "kes", provider: "yellowcard" }),
    ).toBe("Deposit · KES");
    expect(
      transactionPartyLabel({ direction: "out", currency: "KES", provider: "M-Pesa" }),
    ).toBe("Payout · KES");
    expect(
      transactionPartyLabel({
        direction: "out",
        currency: "KES",
        provider: "Acme Supplies Ltd",
      }),
    ).toBe("Payout · KES");
  });
});

describe("displayChannelName", () => {
  it("softens momo and bank institution names to rail labels", () => {
    expect(displayChannelName("mobile", "M-Pesa")).toBe("Mobile money");
    expect(displayChannelName("bank", "NATIONAL BANK OF KENYA")).toBe("Bank transfer");
    expect(displayChannelName("bank", "NCBA Bank")).toBe("Bank transfer");
  });
});

describe("customerSafeName", () => {
  it("drops PSP and aggregator brands, even inside a phrase", () => {
    expect(customerSafeName("sent from Nuvion")).toBeNull();
    expect(customerSafeName("Yellow Card")).toBeNull();
    expect(customerSafeName("Paid via Modulr")).toBeNull();
  });

  it("drops internal book-transfer slugs", () => {
    expect(customerSafeName("book-transfer-inflow-for-a2416ced-9563-4954-9fa0-ceb258e79aee")).toBeNull();
  });

  it("keeps customer names, rail names and empty-safe input", () => {
    expect(customerSafeName("Jane Wanjiku")).toBe("Jane Wanjiku");
    expect(customerSafeName("M-PESA")).toBe("M-PESA");
    expect(customerSafeName("  ")).toBeNull();
    expect(customerSafeName(undefined)).toBeNull();
  });
});

describe("customerSafeName: order labels and internal ids", () => {
  it("drops our own order labels and internal ids", () => {
    expect(customerSafeName("O932 Elementpay fAJv6EfO")).toBeNull();
    expect(customerSafeName("plp_4DSkjQwe")).toBeNull();
  });

  it("drops generic placeholders the backend sends for wallet payouts", () => {
    expect(customerSafeName("Wallet")).toBeNull();
    expect(customerSafeName("Stablecoin send 146")).toBeNull();
  });
});
