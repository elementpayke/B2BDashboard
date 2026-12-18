/**
 * Contract test: the KYB payloads the dashboard sends must match the Mboka
 * backend's own request schemas (lib/api/openapi.json, refreshed with
 * `npm run api:spec`). Pydantic ignores unknown fields, so a misnamed field
 * isn't a 422; it's silently lost. This test fails on unknown or missing
 * fields, wrong types, and values outside the documented enums and lengths.
 */
import { describe, expect, it } from "vitest";
import spec from "@/lib/api/openapi.json";
import {
  BUSINESS_TYPE_OPTIONS,
  EMPLOYEE_RANGE_OPTIONS,
  REVENUE_RANGE_OPTIONS,
  SOURCE_OF_FUNDS_OPTIONS,
  buildProfilePayload,
  buildSectionPayload,
  emptyKybWizardDraft,
  type KybWizardProfileDraft,
} from "./kyb";

type Schema = {
  $ref?: string;
  type?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  anyOf?: Schema[];
  enum?: unknown[];
  maxLength?: number;
  minLength?: number;
};

const schemas = (spec as unknown as { components: { schemas: Record<string, Schema> } }).components.schemas;

function resolve(s: Schema): Schema {
  if (s.$ref) return resolve(schemas[s.$ref.split("/").pop()!]);
  return s;
}

/** Problems found validating `value` against `schema`, each prefixed by its path. */
function check(value: unknown, schema: Schema, path: string): string[] {
  const s = resolve(schema);
  if (s.anyOf) {
    const results = s.anyOf.map((alt) => check(value, alt, path));
    return results.some((r) => r.length === 0) ? [] : results.sort((a, b) => a.length - b.length)[0];
  }
  if (value === null) return s.type === "null" ? [] : [`${path}: null not allowed`];
  if (s.type === "null") return [`${path}: expected null`];
  if (s.enum && !s.enum.includes(value)) return [`${path}: ${JSON.stringify(value)} not in ${JSON.stringify(s.enum)}`];
  switch (s.type) {
    case "object": {
      if (typeof value !== "object" || Array.isArray(value)) return [`${path}: expected object`];
      const obj = value as Record<string, unknown>;
      const props = s.properties ?? {};
      const out: string[] = [];
      for (const key of s.required ?? []) if (obj[key] === undefined) out.push(`${path}.${key}: required`);
      for (const [key, v] of Object.entries(obj)) {
        if (v === undefined) continue;
        if (!props[key]) out.push(`${path}.${key}: not in the backend schema (would be dropped)`);
        else out.push(...check(v, props[key], `${path}.${key}`));
      }
      return out;
    }
    case "array":
      if (!Array.isArray(value)) return [`${path}: expected array`];
      return value.flatMap((v, i) => check(v, s.items ?? {}, `${path}[${i}]`));
    case "string":
      if (typeof value !== "string") return [`${path}: expected string`];
      if (s.maxLength != null && value.length > s.maxLength) return [`${path}: longer than ${s.maxLength}`];
      if (s.minLength != null && value.length < s.minLength) return [`${path}: shorter than ${s.minLength}`];
      return [];
    case "number":
    case "integer":
      return typeof value === "number" && Number.isFinite(value) ? [] : [`${path}: expected number`];
    case "boolean":
      return typeof value === "boolean" ? [] : [`${path}: expected boolean`];
    default:
      return [];
  }
}

/** JSON round-trip, as the HTTP client sends it (drops undefined). */
const wire = (v: unknown) => JSON.parse(JSON.stringify(v));

function fullDraft(): KybWizardProfileDraft {
  const d = emptyKybWizardDraft("KE");
  return {
    ...d,
    legalName: "Savanna Logistics Ltd",
    registrationNumber: "PVT-AB12CD3",
    taxId: "P051234567X",
    incorporationDate: "2019-03-14",
    businessType: "LimitedCompany",
    industry: "Logistics",
    website: "https://savanna.example",
    estimatedEmployees: "11-50",
    annualRevenueRange: "100kTo1M",
    sourceOfFunds: "Revenue",
    street: "Mombasa Road, Block C",
    street2: "Floor 3",
    city: "Nairobi",
    postCode: "00100",
    state: "Nairobi County",
    addressCountry: "KE",
    ownershipRemainderNote: "",
    attestedAccurate: true,
    associates: [
      {
        ...d.associates[0],
        id: "11111111-1111-4111-8111-111111111111",
        firstName: "Amina",
        lastName: "Otieno",
        dateOfBirth: "1986-07-02",
        email: "amina@savanna.example",
        phoneNumber: "+254712345678",
        ownershipPercentage: "60",
        country: "KE",
        street: "Riverside Drive 14",
        street2: "Apartment 5B",
        city: "Nairobi",
        postCode: "00100",
        state: "Nairobi",
        idType: "NationalIDCard",
        idNumber: "23456789",
      },
      {
        ...d.associates[0],
        id: "22222222-2222-4222-8222-222222222222",
        firstName: "Chidi",
        lastName: "Okeke",
        dateOfBirth: "1990-01-20",
        email: "chidi@savanna.example",
        phoneNumber: "+2348012345678",
        ownershipPercentage: "40",
        country: "NG",
        street: "12 Admiralty Way",
        street2: "",
        city: "Lagos",
        postCode: "",
        state: "",
        idType: "Passport",
        idNumber: "A12345678",
        bvn: "12345678901",
        nin: "10987654321",
      },
    ],
  };
}

describe("KYB payloads match the backend schema (openapi.json)", () => {
  it("the spec snapshot has the KYB request schemas", () => {
    for (const name of ["KybProfileIn", "KybProfilePatch", "BusinessAddressIn", "AssociateIn", "AssociateAddressIn"]) {
      expect(schemas[name], name).toBeTruthy();
    }
  });

  it("the checker itself catches unknown, missing and mistyped fields", () => {
    const body = wire(buildProfilePayload(fullDraft()));
    const ref = { $ref: "#/components/schemas/KybProfileIn" };
    expect(check({ ...body, made_up_field: "x" }, ref, "p").join()).toMatch(/made_up_field: not in the backend schema/);
    const noName = { ...body.associates[0], full_name: { first_name: "A" } };
    expect(check({ ...body, associates: [noName] }, ref, "p").join()).toMatch(/last_name: required/);
    const badPct = { ...body.associates[0], ubo: { ownership_percentage: "60" } };
    expect(check({ ...body, associates: [badPct] }, ref, "p").join()).toMatch(/ownership_percentage: expected number/);
    const withStreet2 = { ...body.associates[0], residential_address: { ...body.associates[0].residential_address, street2: "x" } };
    expect(check({ ...body, associates: [withStreet2] }, ref, "p").join()).toMatch(/street2: not in the backend schema/);
  });

  it("a full profile (two owners, one in Nigeria) is valid for create (POST) and update (PATCH)", () => {
    const body = wire(buildProfilePayload(fullDraft()));
    expect(check(body, { $ref: "#/components/schemas/KybProfileIn" }, "profile")).toEqual([]);
    expect(check(body, { $ref: "#/components/schemas/KybProfilePatch" }, "profile")).toEqual([]);
  });

  it("the registered address is valid for the address upsert", () => {
    const body = wire(buildProfilePayload(fullDraft()));
    expect(check(body.registered_address, { $ref: "#/components/schemas/BusinessAddressIn" }, "address")).toEqual([]);
  });

  it("keeps the owner's apartment line (the backend's owner address has no street2)", () => {
    const body = wire(buildProfilePayload(fullDraft()));
    expect(body.associates[0].residential_address.street).toBe("Riverside Drive 14, Apartment 5B");
    expect(body.associates[0].residential_address.street2).toBeUndefined();
  });

  it("is still valid with every optional field left empty", () => {
    const d = fullDraft();
    d.taxId = "";
    d.estimatedEmployees = "";
    d.annualRevenueRange = "";
    d.street2 = "";
    d.state = "";
    d.associates = [{ ...d.associates[0], ownershipPercentage: "100", street2: "", postCode: "", state: "", email: "" }];
    const body = wire(buildProfilePayload(d));
    expect(body.estimated_employees).toBeUndefined();
    expect(body.annual_revenue_range).toBeUndefined();
    expect(check(body, { $ref: "#/components/schemas/KybProfileIn" }, "profile")).toEqual([]);
  });

  it("each screen's partial save is valid for create (POST) and update (PATCH), and never sends owners", () => {
    for (const section of ["business", "activity", "address"] as const) {
      const body = wire(buildSectionPayload(fullDraft(), section));
      expect(Object.keys(body).length, section).toBeGreaterThan(0);
      expect(body.associates, section).toBeUndefined();
      expect(check(body, { $ref: "#/components/schemas/KybProfileIn" }, section), section).toEqual([]);
      expect(check(body, { $ref: "#/components/schemas/KybProfilePatch" }, section), section).toEqual([]);
    }
  });

  it("every option the UI offers is a value the backend accepts", () => {
    for (const [field, options] of [
      ["business_type", BUSINESS_TYPE_OPTIONS],
      ["estimated_employees", EMPLOYEE_RANGE_OPTIONS],
      ["annual_revenue_range", REVENUE_RANGE_OPTIONS],
      ["source_of_funds", SOURCE_OF_FUNDS_OPTIONS],
    ] as const) {
      for (const o of options) {
        const d = fullDraft();
        const key = {
          business_type: "businessType",
          estimated_employees: "estimatedEmployees",
          annual_revenue_range: "annualRevenueRange",
          source_of_funds: "sourceOfFunds",
        }[field] as keyof KybWizardProfileDraft;
        (d as Record<string, unknown>)[key] = o.value;
        const body = wire(buildProfilePayload(d));
        expect(check(body, { $ref: "#/components/schemas/KybProfileIn" }, "profile"), `${field}=${o.value}`).toEqual([]);
      }
    }
  });
});
