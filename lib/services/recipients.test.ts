import { describe, expect, it } from "vitest";
import { ApiRequestError } from "@/lib/apiClient";
import { ACME, JANE, PETER, SEND_OPTIONS } from "@/features/recipients/fixtures";
import {
  accountForDestination,
  detailLines,
  formatAccount,
  availablePayMethods,
  destinationFields,
  destinationGroups,
  destinationIndex,
  duplicateFromError,
  errorInput,
  eventText,
  isMfaChallenge,
  lastPayment,
  listParams,
  nameCheckView,
  normalizeRecipientList,
  recipientError,
  recipientErrorMessage,
  recipientPermissions,
  routePlace,
  routeTitle,
} from "./recipients";

const apiError = (status: number, error: Record<string, unknown>) =>
  new ApiRequestError(String(error.message ?? "Request failed"), status, { error });

describe("listParams", () => {
  it("hides blocked recipients unless the Blocked chip is on", () => {
    expect(listParams("all", "")).toEqual({ status: "active" });
    expect(listParams("blocked", "")).toEqual({ status: "blocked" });
  });

  it("maps People / Businesses to the type filter and trims the search", () => {
    expect(listParams("individual", "  jane ")).toEqual({ status: "active", type: "individual", q: "jane" });
    expect(listParams("business", "")).toEqual({ status: "active", type: "business" });
  });
});

describe("normalizeRecipientList", () => {
  it("keeps recipients and chip counts", () => {
    const list = normalizeRecipientList({
      recipients: [JANE],
      counts: { all: 3, individual: 2, business: 1, blocked: 1 },
    });
    expect(list.recipients.map((r) => r.id)).toEqual(["rcp_jane"]);
    expect(list.counts).toEqual({ all: 3, individual: 2, business: 1, blocked: 1 });
  });

  it("never invents a count the API didn't send", () => {
    expect(normalizeRecipientList({ recipients: [] }).counts).toEqual({
      all: null,
      individual: null,
      business: null,
      blocked: null,
    });
  });

  it("fails closed on an empty envelope", () => {
    expect(() => normalizeRecipientList(null)).toThrow(/came back empty/);
  });
});

describe("errors", () => {
  it("reads data.error and passes the backend message through", () => {
    const err = apiError(409, {
      code: "account_already_saved",
      message: "This account is already saved as Jane Wanjiku.",
      field: "account",
      limit: { recipient_id: "rcp_jane", name: "Jane Wanjiku", route_id: "rte_jane_kcb" },
    });
    expect(recipientError(err)?.code).toBe("account_already_saved");
    expect(recipientErrorMessage(err, "fallback")).toBe("This account is already saved as Jane Wanjiku.");
    expect(duplicateFromError(err)).toEqual({ recipientId: "rcp_jane", name: "Jane Wanjiku", routeId: "rte_jane_kcb" });
  });

  it("spots a 2FA challenge", () => {
    expect(isMfaChallenge(apiError(403, { code: "mfa_required", message: "Enter the code" }))).toBe(true);
    expect(isMfaChallenge(apiError(403, { code: "mfa_invalid", message: "That code didn't work" }))).toBe(true);
    expect(isMfaChallenge(apiError(400, { code: "recipient_blocked", message: "Blocked" }))).toBe(false);
  });

  it("explains a bare 403 as an owner-only action", () => {
    expect(recipientErrorMessage(new ApiRequestError("Forbidden", 403), "x")).toBe("Only an account owner can do this.");
  });

  it("maps an error field to its form input", () => {
    expect(errorInput("account")).toBe("account");
    expect(errorInput("recipient.account")).toBe("account");
    expect(errorInput("details.routing_number")).toBe("routing_number");
    expect(errorInput("recipient_id")).toBeNull();
    expect(errorInput(null)).toBeNull();
  });
});

describe("recipientPermissions", () => {
  it("lets owners manage and money roles add", () => {
    expect(recipientPermissions({ role: "admin", hasBusiness: true, known: true })).toEqual({
      canAdd: true,
      canManage: true,
      canSend: true,
    });
    expect(recipientPermissions({ role: "finance", hasBusiness: true, known: true })).toEqual({
      canAdd: true,
      canManage: false,
      canSend: true,
    });
  });

  it("keeps viewers and developers read-only", () => {
    for (const role of ["viewer", "developer"]) {
      expect(recipientPermissions({ role, hasBusiness: true, known: true })).toEqual({
        canAdd: false,
        canManage: false,
        canSend: false,
      });
    }
  });

  it("gives a personal session full control, and nothing while the role is loading", () => {
    expect(recipientPermissions({ role: null, hasBusiness: false, known: true }).canManage).toBe(true);
    expect(recipientPermissions({ role: "admin", hasBusiness: true, known: false }).canAdd).toBe(false);
  });
});

describe("presentation", () => {
  const index = destinationIndex(SEND_OPTIONS);

  it("names each method by its provider", () => {
    expect(routeTitle(JANE.routes[0], index)).toBe("M-Pesa");
    expect(routeTitle(JANE.routes[1], index)).toBe("KCB Bank");
    expect(routeTitle(ACME.routes[1], index)).toBe("USDT · Polygon");
    expect(routeTitle({ ...JANE.routes[1], destination_id: "dst_gone" })).toBe("Bank account");
  });

  it("says where a method pays out", () => {
    expect(routePlace(JANE.routes[0])).toBe("Kenya · KES");
    expect(routePlace(ACME.routes[1])).toBe("USDT");
  });

  it("finds the latest payment across methods", () => {
    expect(lastPayment(JANE)).toEqual({ amount: { value: "12000.00", currency: "KES" }, at: "2026-12-28T09:00:00Z" });
    expect(lastPayment(PETER)).toBeNull();
  });

  it("never claims a name match the provider didn't give", () => {
    expect(nameCheckView({ name_check: "unavailable", holder_name: null })).toEqual({
      tone: "neutral",
      text: "Name can’t be checked for this account yet",
      holder: null,
    });
    expect(nameCheckView({ name_check: "match", holder_name: null }).tone).toBe("neutral");
    expect(nameCheckView({ name_check: "match", holder_name: "ACME LTD" })).toEqual({
      tone: "success",
      text: "Name matches",
      holder: "ACME LTD",
    });
    expect(nameCheckView({ name_check: "close", holder_name: "J MUTHONI" }).tone).toBe("warning");
    expect(nameCheckView({ name_check: "mismatch", holder_name: "SOMEONE ELSE" }).tone).toBe("danger");
  });

  it("describes history events", () => {
    expect(eventText({ action: "blocked", changes: { reason: "suspected_fraud" } })).toBe("Blocked · Suspected fraud");
    expect(eventText({ action: "updated", changes: { name: {}, email: { changed: true } } })).toBe(
      "Details changed · name, email",
    );
    expect(eventText({ action: "created", changes: { source: "manual" } })).toBe("Added manually");
    expect(eventText({ action: "method_replaced", changes: { from: "•••• 1111", to: "•••• 2222" } })).toBe(
      "Account details replaced · •••• 1111 → •••• 2222",
    );
  });
});

describe("destinations for Add recipient", () => {
  it("offers only methods with a live destination", () => {
    expect(availablePayMethods(SEND_OPTIONS)).toEqual(["bank", "mobile_money", "stablecoin"]);
  });

  it("groups live bank rails by country, skipping ones that aren't live", () => {
    const groups = destinationGroups(SEND_OPTIONS, "bank");
    expect(groups.map((g) => g.label)).toEqual(["China", "Kenya", "United Kingdom", "United States"]);
    expect(groups.find((g) => g.key === "KE")?.destinations.map((d) => d.name)).toEqual(["KCB Bank", "Equity Bank"]);
    expect(groups.find((g) => g.key === "KE")?.flagUrl).toBe("https://flagcdn.com/w40/ke.png");
    expect(groups.some((g) => g.key === "NG")).toBe(false);
  });

  it("asks for each rail's own fields, never an ID number", () => {
    expect(destinationFields(SEND_OPTIONS.destinations.find((d) => d.id === "dst_us_bank_ach")).map((f) => f.key)).toEqual([
      "routing_number",
      "account_type",
    ]);
    expect(destinationFields(SEND_OPTIONS.destinations.find((d) => d.id === "dst_gb_bank_fps")).map((f) => f.key)).toEqual([
      "sort_code",
    ]);
    expect(destinationFields(SEND_OPTIONS.destinations.find((d) => d.id === "dst_cn_bank_wire")).map((f) => f.key)).toEqual([
      "swift_bic",
    ]);
  });
});

describe("account display and normalizing", () => {
  const mpesa = SEND_OPTIONS.destinations.find((d) => d.method === "mobile_money" && d.country === "KE")!;
  const bank = SEND_OPTIONS.destinations.find((d) => d.method === "bank")!;

  it("turns national-format mobile numbers into E.164 and leaves banks alone", () => {
    expect(accountForDestination("0110 919 165", mpesa)).toBe("+254110919165");
    expect(accountForDestination("+254 110 919 165", mpesa)).toBe("+254110919165");
    expect(accountForDestination(" 0012345678 ", bank)).toBe("0012345678");
    expect(accountForDestination("0712345678", null)).toBe("0712345678");
  });

  it("groups phone numbers after the country code", () => {
    expect(formatAccount("+254110919165", "mobile_money", "KE")).toBe("+254 110 919 165");
    expect(formatAccount("+233245550192", "mobile_money", "GH")).toBe("+233 245 550 192");
    expect(formatAccount("1100224417", "bank", "KE")).toBe("1100224417");
  });

  it("labels saved bank details and drops ID fields", () => {
    expect(detailLines({ swift_bic: "KCBLKENX", account_type: "checking", identification_number: "x" })).toEqual([
      { key: "account_type", label: "Account type", value: "Checking" },
      { key: "swift_bic", label: "SWIFT / BIC", value: "KCBLKENX" },
    ]);
    expect(detailLines(null)).toEqual([]);
  });
});
