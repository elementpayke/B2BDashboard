import { describe, expect, it } from "vitest";
import {
  EMPTY_INTERAC_FORM,
  INTERAC_DESTINATION_ID,
  interacAmountError,
  interacAvailability,
  interacFieldFromApi,
  interacFormErrors,
  interacMax,
  interacMethodStatus,
  interacQuoteRequest,
  interacStatusBadge,
  type InteracForm,
} from "./interacSend";
import type { SendDestination, SendOptions } from "./unifiedSends";

const interac: SendDestination = {
  id: INTERAC_DESTINATION_ID,
  method: "interac",
  country: "CA",
  currency: "CAD",
  name: "Interac e-Transfer",
  account_field: { type: "email", label: "Recipient's email" },
  limits: { currency: "CAD", max: "25000.00" },
  status: "live",
  source_account_ids: ["acc_cad"],
  required_fields: ["security_question", "security_answer"],
};

function options(over: Partial<SendOptions> = {}): SendOptions {
  return {
    methods: [{ key: "interac", label: "Interac e-Transfer", status: "live" }],
    destinations: [interac],
    sources: [
      { account_id: "acc_cad", label: "CAD account", currency: "CAD", available: "500.00" },
      { account_id: "acc_usd", label: "USD account", currency: "USD", available: "900.00" },
    ],
    ...over,
  };
}

const form: InteracForm = {
  name: "Jane Tremblay",
  email: "jane@example.ca",
  question: "Favourite breakfast topping?",
  answer: "maple",
  street: "100 King St W",
  city: "Toronto",
  postalCode: "M5X 1A9",
};

describe("interacAvailability", () => {
  it("is live with only the CAD accounts the destination names", () => {
    const got = interacAvailability(options());
    expect(got.state).toBe("live");
    if (got.state === "live") expect(got.sources.map((s) => s.account_id)).toEqual(["acc_cad"]);
  });

  it("asks for a CAD account when the backend lists Interac as unavailable", () => {
    const got = interacAvailability(
      options({ destinations: [], methods: [{ key: "interac", label: "Interac", status: "unavailable" }] }),
    );
    expect(got).toEqual({ state: "no_cad_account" });
    expect(interacMethodStatus(options({ destinations: [] }), false)).toEqual({
      status: "unavailable",
      reason: "Needs a CAD account. Open one under Accounts.",
    });
  });

  it("fails closed with no options and while loading", () => {
    expect(interacAvailability(null)).toEqual({ state: "unavailable" });
    expect(interacMethodStatus(undefined, true)).toEqual({ status: "loading" });
    expect(interacMethodStatus(options(), false)).toEqual({ status: "live" });
  });

  it("treats an older backend that still says coming soon as unavailable", () => {
    const got = interacAvailability(
      options({ destinations: [], methods: [{ key: "interac", label: "Interac", status: "coming_soon" }] }),
    );
    expect(got).toEqual({ state: "unavailable" });
  });
});

describe("form and amount checks", () => {
  it("needs every field and a real email", () => {
    expect(Object.keys(interacFormErrors(EMPTY_INTERAC_FORM))).toEqual([
      "name",
      "email",
      "question",
      "answer",
      "street",
      "city",
      "postalCode",
    ]);
    expect(interacFormErrors(form)).toEqual({});
    expect(interacFormErrors({ ...form, email: "jane@" }).email).toBe("Enter a valid email address.");
    expect(interacFormErrors({ ...form, answer: "x".repeat(129) }).answer).toMatch(/128 characters/);
    expect(interacFormErrors({ ...form, answer: "breakfast" }).answer).toBe("Don’t put the answer in the question.");
  });

  it("caps an Interac transfer at CAD 25,000 and the available balance", () => {
    expect(interacMax(interac)).toBe("25000.00");
    expect(interacMax(null)).toBe("25000");
    expect(interacAmountError("", "25000", "500")).toBeNull();
    expect(interacAmountError("abc", "25000", "500")).toBe("Enter an amount like 250.00.");
    expect(interacAmountError("25000.01", "25000", "90000")).toMatch(/up to 25,000.00 CAD per transfer/);
    expect(interacAmountError("600", "25000", "500")).toBe("That’s more than this account has available.");
    expect(interacAmountError("250.50", "25000", null)).toBeNull();
  });
});

describe("quote request", () => {
  it("sends the email as the account and the Q&A and address as details", () => {
    expect(
      interacQuoteRequest({ ...form, email: " jane@example.ca " }, { sourceAccountId: "acc_cad", amount: "250", reference: " " }),
    ).toEqual({
      destination_id: "dst_ca_interac_email",
      source_account_id: "acc_cad",
      amount: "250",
      amount_currency: "CAD",
      recipient: {
        name: "Jane Tremblay",
        account: "jane@example.ca",
        details: {
          security_question: "Favourite breakfast topping?",
          security_answer: "maple",
          beneficiary_address_line_1: "100 King St W",
          beneficiary_city: "Toronto",
          beneficiary_postal_code: "M5X 1A9",
        },
      },
    });
  });

  it("maps backend error fields back to the form", () => {
    expect(interacFieldFromApi("recipient.details.security_answer")).toBe("answer");
    expect(interacFieldFromApi("recipient.account")).toBe("email");
    expect(interacFieldFromApi("amount")).toBe("amount");
    expect(interacFieldFromApi("source_account_id")).toBeNull();
  });
});

describe("status badge", () => {
  it("labels every status in words, never colour alone", () => {
    expect(interacStatusBadge("delivered")).toEqual({ label: "Sent", tone: "success" });
    expect(interacStatusBadge("failed")).toEqual({ label: "Not sent", tone: "danger" });
    expect(interacStatusBadge("processing")).toEqual({ label: "Processing", tone: "warning" });
    expect(interacStatusBadge("sending").label).toBe("Sending");
    expect(interacStatusBadge("refunded").label).toBe("Refunded");
  });
});
