/**
 * Interac e-Transfer send: pure helpers for features/send/InteracSend.
 *
 * Backend: Mboka unified sends (`/v1/sends/*`) with destination
 * `dst_ca_interac_email`, paid only from a CAD account. Nuvion caps an
 * Interac payout at CAD 25,000 per transfer
 * (https://docs.nuvion.co/api-reference/transfers); the backend sends that as
 * `limits.max` on the destination, and the constant here is only the fallback.
 *
 * The security answer is write-only: it goes out once in the quote request
 * and is never read back (the backend stores it encrypted and never returns it).
 */
import type { SendDestination, SendOptions, SendQuoteRequest, SendSource, UnifiedSend } from "./unifiedSends";

export const INTERAC_DESTINATION_ID = "dst_ca_interac_email";
export const INTERAC_METHOD = "interac";
/** Nuvion: CAD 25,000 per Interac transfer. Used when the backend sends no limit. */
export const INTERAC_MAX_CAD = "25000";
/** Limits the aggregator enforces on the payout preview. Nuvion states none. */
export const INTERAC_QUESTION_MAX = 256;
export const INTERAC_ANSWER_MAX = 128;

export type InteracForm = {
  name: string;
  email: string;
  question: string;
  answer: string;
  street: string;
  city: string;
  postalCode: string;
};

export type InteracField = keyof InteracForm;

export const EMPTY_INTERAC_FORM: InteracForm = {
  name: "",
  email: "",
  question: "",
  answer: "",
  street: "",
  city: "",
  postalCode: "",
};

export type InteracAvailability =
  | { state: "live"; destination: SendDestination; sources: SendSource[] }
  | { state: "no_cad_account" }
  | { state: "unavailable" };

/** Whether Interac can be used, from `/v1/sends/options`. Fails closed. */
export function interacAvailability(options: SendOptions | null | undefined): InteracAvailability {
  if (!options) return { state: "unavailable" };
  const destination = options.destinations.find(
    (d) => d.id === INTERAC_DESTINATION_ID && d.method === INTERAC_METHOD,
  );
  const method = options.methods.find((m) => m.key === INTERAC_METHOD);
  if (!destination || destination.status !== "live") {
    // The backend lists the method as unavailable when there is no CAD account.
    return method?.status === "coming_soon" ? { state: "unavailable" } : { state: "no_cad_account" };
  }
  const ids = destination.source_account_ids ?? [];
  const sources = options.sources.filter(
    (s) => s.currency.toUpperCase() === "CAD" && (ids.length === 0 || ids.includes(s.account_id)),
  );
  if (sources.length === 0) return { state: "no_cad_account" };
  return { state: "live", destination, sources };
}

/** Status of the Interac row on the "Where is the money going?" list. */
export function interacMethodStatus(
  options: SendOptions | null | undefined,
  loading: boolean,
): { status: "live" | "unavailable" | "loading"; reason?: string } {
  if (loading && !options) return { status: "loading" };
  const found = interacAvailability(options);
  if (found.state === "live") return { status: "live" };
  if (found.state === "no_cad_account") {
    return { status: "unavailable", reason: "Needs a CAD account. Open one under Accounts." };
  }
  return { status: "unavailable", reason: "Not available right now." };
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** First problem per field, in form order. Empty when the form can be sent. */
export function interacFormErrors(form: InteracForm): Partial<Record<InteracField, string>> {
  const errors: Partial<Record<InteracField, string>> = {};
  const t = (v: string) => v.trim();
  if (!t(form.name)) errors.name = "Enter the recipient’s full name.";
  if (!t(form.email)) errors.email = "Enter the recipient’s email.";
  else if (!EMAIL.test(t(form.email))) errors.email = "Enter a valid email address.";
  if (!t(form.question)) errors.question = "Enter a security question.";
  else if (t(form.question).length > INTERAC_QUESTION_MAX)
    errors.question = `Keep the question to ${INTERAC_QUESTION_MAX} characters or fewer.`;
  if (!t(form.answer)) errors.answer = "Enter the answer.";
  else if (t(form.answer).length > INTERAC_ANSWER_MAX)
    errors.answer = `Keep the answer to ${INTERAC_ANSWER_MAX} characters or fewer.`;
  else if (t(form.question) && t(form.question).toLowerCase().includes(t(form.answer).toLowerCase()))
    errors.answer = "Don’t put the answer in the question.";
  if (!t(form.street)) errors.street = "Enter the street address.";
  if (!t(form.city)) errors.city = "Enter the city.";
  if (!t(form.postalCode)) errors.postalCode = "Enter the postal code.";
  return errors;
}

/** Largest amount allowed: the destination's limit, else the documented cap. */
export function interacMax(destination: SendDestination | null | undefined): string {
  const max = destination?.limits?.currency?.toUpperCase() === "CAD" ? destination.limits.max : null;
  return max && Number(max) > 0 ? max : INTERAC_MAX_CAD;
}

/** Amount problem, or null. `available` is the CAD balance (null when unknown). */
export function interacAmountError(
  amount: string,
  max: string,
  available: string | null | undefined,
): string | null {
  const text = amount.trim();
  if (!text) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(text) || Number(text) <= 0) return "Enter an amount like 250.00.";
  if (Number(text) > Number(max)) {
    return `Interac sends up to ${Number(max).toLocaleString("en-US", { minimumFractionDigits: 2 })} CAD per transfer. Split a larger payment into several.`;
  }
  if (available != null && available !== "" && Number(text) > Number(available)) {
    return "That’s more than this account has available.";
  }
  return null;
}

/** The `POST /v1/sends/quote` body. Only place the answer is sent. */
export function interacQuoteRequest(
  form: InteracForm,
  input: { sourceAccountId: string; amount: string; reference?: string },
): SendQuoteRequest {
  const reference = input.reference?.trim();
  return {
    destination_id: INTERAC_DESTINATION_ID,
    source_account_id: input.sourceAccountId,
    amount: input.amount.trim(),
    amount_currency: "CAD",
    recipient: {
      name: form.name.trim(),
      account: form.email.trim(),
      details: {
        security_question: form.question.trim(),
        security_answer: form.answer.trim(),
        beneficiary_address_line_1: form.street.trim(),
        beneficiary_city: form.city.trim(),
        beneficiary_postal_code: form.postalCode.trim(),
      },
    },
    ...(reference ? { reference } : {}),
  };
}

/** Form field a backend error points at (`recipient.details.security_answer` → answer). */
export function interacFieldFromApi(field: string | null | undefined): InteracField | "amount" | null {
  switch (field) {
    case "recipient.name":
      return "name";
    case "recipient.account":
      return "email";
    case "recipient.details.security_question":
      return "question";
    case "recipient.details.security_answer":
      return "answer";
    case "recipient.details.beneficiary_address_line_1":
      return "street";
    case "recipient.details.beneficiary_city":
      return "city";
    case "recipient.details.beneficiary_postal_code":
      return "postalCode";
    case "amount":
      return "amount";
    default:
      return null;
  }
}

export type BadgeTone = "neutral" | "brand" | "success" | "warning" | "danger";

/** One label + tone per send status for `<Badge>`. */
export function interacStatusBadge(status: UnifiedSend["status"] | "sending"): { label: string; tone: BadgeTone } {
  switch (status) {
    case "delivered":
      return { label: "Sent", tone: "success" };
    case "failed":
      return { label: "Not sent", tone: "danger" };
    case "refunded":
      return { label: "Refunded", tone: "neutral" };
    case "processing":
      return { label: "Processing", tone: "warning" };
    default:
      return { label: "Sending", tone: "warning" };
  }
}
