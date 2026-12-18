/**
 * Turn a failed KYB request into something a person can act on: the backend's
 * reason under the field it's about, and a summary line naming what to fix.
 *
 * The backend answers a bad body with 422 `{message: "Validation error",
 * data: {errors: [{loc: "body.website", msg: "Value error, Website must be…"}]}}`
 * (app/core/exception_handlers.py). `loc` is a dotted string on main and a list
 * on older builds; both are handled. Submit can also fail with
 * "… Missing: a, b" (a 422 message) or `data.missing: [...]`.
 */
import { ApiRequestError } from "@/lib/apiClient";
import type { KybFieldErrors } from "./kyb";

export type KybErrorScope = "profile" | "address" | "document" | "submit";

export type ParsedKybError = {
  /** One line for the notice above the buttons. */
  message: string;
  /** Draft field keys (as kybFieldErrors uses them) → the backend's reason. */
  fields: KybFieldErrors;
  /** Document types (requirementType) the backend says are missing or wrong. */
  documents: string[];
};

const BUSINESS: Record<string, string> = {
  legal_name: "legalName",
  registration_number: "registrationNumber",
  country: "country",
  tax_id: "taxId",
  incorporation_date: "incorporationDate",
  business_type: "businessType",
  industry: "industry",
  website: "website",
  estimated_employees: "estimatedEmployees",
  annual_revenue_range: "annualRevenueRange",
  source_of_funds: "sourceOfFunds",
};
const ADDRESS: Record<string, string> = {
  street: "street",
  street2: "street2",
  city: "city",
  post_code: "postCode",
  state: "state",
  country: "addressCountry",
};
const OWNER: Record<string, string> = {
  first_name: "firstName",
  last_name: "lastName",
  date_of_birth: "dateOfBirth",
  email: "email",
  phone_number: "phoneNumber",
  tax_residence_country: "country",
  bvn: "bvn",
  nin: "nin",
  ownership_percentage: "ownershipPercentage",
  id_number: "idNumber",
  id_type: "idType",
  issuing_country: "country",
};
const OWNER_ADDRESS: Record<string, string> = {
  street: "street",
  city: "city",
  post_code: "postCode",
  state: "state",
  country: "country",
};

/** Plain names for the summary line, by draft key (owner keys by their last part). */
const LABELS: Record<string, string> = {
  legalName: "Legal business name",
  registrationNumber: "Registration number",
  country: "Country",
  taxId: "Tax ID",
  incorporationDate: "Date of incorporation",
  businessType: "Business type",
  industry: "Industry",
  website: "Website",
  estimatedEmployees: "Number of employees",
  annualRevenueRange: "Annual revenue",
  sourceOfFunds: "Source of funds",
  street: "Street address",
  street2: "Building, floor or suite",
  city: "City",
  postCode: "Postal code",
  state: "State or county",
  addressCountry: "Country",
  firstName: "First name",
  lastName: "Last name",
  dateOfBirth: "Date of birth",
  email: "Email",
  phoneNumber: "Phone number",
  bvn: "BVN",
  nin: "NIN",
  ownershipPercentage: "Ownership",
  idNumber: "ID number",
  idType: "ID type",
};

export function labelForKybField(key: string): string {
  const owner = key.match(/^owners\.(\d+)\.(.+)$/);
  if (owner) return `Owner ${Number(owner[1]) + 1}: ${(LABELS[owner[2]] ?? owner[2]).toLowerCase()}`;
  return LABELS[key] ?? key;
}

/** Backend path ("registered_address.city", "associates.0.full_name.first_name") → draft key. */
export function kybFieldForPath(path: string[], scope: KybErrorScope = "profile"): string | null {
  const p = path.filter((s) => s !== "body" && s !== "query" && s !== "path");
  if (!p.length) return null;
  if (scope === "address") return ADDRESS[p[p.length - 1]] ?? null;
  if (p[0] === "registered_address") return ADDRESS[p[p.length - 1]] ?? null;
  if (p[0] === "associates" && /^\d+$/.test(p[1] ?? "")) {
    const i = p[1];
    const last = p[p.length - 1];
    if (p[2] === "residential_address") return OWNER_ADDRESS[last] ? `owners.${i}.${OWNER_ADDRESS[last]}` : null;
    if (p[2] === "ubo" || p[2] === "full_name" || p[2] === "identities") return OWNER[last] ? `owners.${i}.${OWNER[last]}` : null;
    return OWNER[p[2]] ? `owners.${i}.${OWNER[p[2]]}` : null;
  }
  return BUSINESS[p[0]] ?? null;
}

/** "Value error, Website must be a full URL…" → "Website must be a full URL…" */
export function cleanBackendMessage(msg: string): string {
  let m = msg.replace(/^(value error|assertion failed),\s*/i, "").trim();
  if (/^field required$/i.test(m)) m = "This is required.";
  if (!m) return "This isn’t valid.";
  m = m[0].toUpperCase() + m.slice(1);
  return /[.!?]$/.test(m) ? m : `${m}.`;
}

function locParts(loc: unknown): string[] {
  if (Array.isArray(loc)) return loc.map(String);
  if (typeof loc === "string") return loc.split(".");
  return [];
}

function missingItems(err: ApiRequestError): string[] {
  const data = err.data as { missing?: unknown } | null;
  if (data && Array.isArray(data.missing)) return data.missing.map(String).filter(Boolean);
  const m = err.message.match(/Missing:\s*(.+)$/i);
  return m ? m[1].split(/\s*,\s*/).map((s) => s.replace(/\.$/, "").trim()).filter(Boolean) : [];
}

const norm = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, "_");

/**
 * @param documentTypes requirementTypes currently on the checklist, so a
 *   "missing" item can be matched to a document card.
 */
export function parseKybError(
  err: unknown,
  opts: { scope?: KybErrorScope; documentTypes?: string[] } = {},
): ParsedKybError {
  const scope = opts.scope ?? "profile";
  const fields: KybFieldErrors = {};
  const documents: string[] = [];

  if (!(err instanceof ApiRequestError)) {
    const message = err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.";
    return { message, fields, documents };
  }

  if (err.status === 502 || /aggregator returned 502/i.test(err.message)) {
    return {
      message: "The verification service is temporarily unavailable. Your details are saved. Try again in a few minutes.",
      fields,
      documents,
    };
  }
  if (err.status >= 500) {
    return { message: "Something went wrong on our side. Your details are saved. Try again shortly.", fields, documents };
  }
  if (err.status === 413) {
    return { message: "This file is too large. Upload a file under 4 MB.", fields, documents };
  }

  const unmatched: string[] = [];
  const stillMissing: string[] = [];

  // Field-level reasons from a 422 body validation.
  const list = (err.data as { errors?: unknown } | null)?.errors;
  if (Array.isArray(list)) {
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const { loc, msg } = item as { loc?: unknown; msg?: unknown };
      const text = cleanBackendMessage(String(msg ?? ""));
      const key = kybFieldForPath(locParts(loc), scope);
      if (key && !fields[key]) fields[key] = text;
      else if (!key) unmatched.push(text);
    }
  }

  // "Missing: …" on submit: documents to their cards, fields to their inputs.
  const docTypes = (opts.documentTypes ?? []).map((t) => [norm(t), t] as const);
  for (const raw of missingItems(err)) {
    const n = norm(raw);
    const doc = docTypes.find(([t]) => n === t || n.endsWith(`.${t}`) || n.endsWith(`_${t}`) || n.includes(t));
    if (doc) {
      if (!documents.includes(doc[1])) documents.push(doc[1]);
      continue;
    }
    const key = kybFieldForPath(raw.split("."), scope);
    if (key) fields[key] ??= "This is required.";
    else stillMissing.push(raw.replace(/_/g, " "));
  }

  // A registration number already used by another business (409 from the backend).
  if (err.status === 409 && /registration number/i.test(err.message)) {
    fields.registrationNumber = "This registration number is already registered to another business. Check it, or contact support if it’s yours.";
  }

  const keys = Object.keys(fields);
  const parts: string[] = [];
  if (keys.length === 1) parts.push(`${labelForKybField(keys[0])}: ${fields[keys[0]]}`);
  else if (keys.length > 1) parts.push(`Fix ${keys.length} fields: ${keys.map(labelForKybField).join(", ")}.`);
  if (documents.length) {
    parts.push(documents.length === 1 ? "One document still needs to be uploaded." : `${documents.length} documents still need to be uploaded.`);
  }
  if (stillMissing.length) parts.push(`Still missing: ${stillMissing.join(", ")}.`);
  if (unmatched.length) parts.push(unmatched.join(" "));

  const generic = /^(validation error|request error)$/i.test(err.message.trim());
  const message = parts.length
    ? parts.join(" ")
    : generic
      ? "Some details weren’t accepted. Check your answers and try again."
      : err.message.replace(/\s*Missing:.*$/i, "").trim() || "Something went wrong. Please try again.";
  return { message, fields, documents };
}
