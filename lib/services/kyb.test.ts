import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/apiClient", () => ({
  apiEnvelope: vi.fn(),
  apiUpload: vi.fn(),
  ApiRequestError: class ApiRequestError extends Error {
    status: number;
    data: unknown;
    constructor(message: string, status: number, data: unknown = null) {
      super(message);
      this.name = "ApiRequestError";
      this.status = status;
      this.data = data;
    }
  },
}));

import { ApiRequestError, apiEnvelope } from "@/lib/apiClient";
import {
  buildProfilePayload,
  buildShareholderPayload,
  buildUploadFormData,
  canOpenKybWizard,
  describeKybStatus,
  describeKybStatusDetail,
  emptyAssociateDraft,
  emptyKybWizardDraft,
  formatKybServiceError,
  inferWizardStartStep,
  isKybApproved,
  isKybInProgress,
  isKybInReview,
  isRegisteredPostalRequired,
  isStatusOnlyKybSummary,
  mergeKybSummaryCache,
  normalizeKybReviewFindings,
  kybApi,
  kybStatusPresentation,
  kybTierDisplay,
  labelForDocumentType,
  newKybIdempotencyKey,
  normalizeDateOfBirth,
  profileDraftFromSummary,
  resizeAssociates,
  validateAddressUboStep,
  validateBusinessStep,
  validateKybDocumentFile,
  validateProfileDraft,
  validateSubmitStep,
  type KybWizardProfileDraft,
  kybFieldErrors,
  kybOwnershipTotal,
} from "./kyb";

beforeEach(() => {
  vi.clearAllMocks();
});

function validDraft(): KybWizardProfileDraft {
  const draft = emptyKybWizardDraft("KE");
  draft.legalName = "ElementPay Ltd";
  draft.registrationNumber = "BN123456";
  draft.incorporationDate = "2020-01-15";
  draft.businessType = "LimitedCompany";
  draft.industry = "Fintech";
  draft.website = "https://elementpay.example";
  draft.estimatedEmployees = "1-10";
  draft.annualRevenueRange = "100kTo1M";
  draft.sourceOfFunds = "Revenue";
  draft.street = "1 Finance Street";
  draft.city = "Nairobi";
  draft.postCode = "00100";
  draft.associates[0].firstName = "Jane";
  draft.associates[0].lastName = "Doe";
  draft.associates[0].dateOfBirth = "1985-03-15";
  draft.associates[0].email = "jane@example.com";
  draft.associates[0].phoneNumber = "+254700000000";
  draft.associates[0].ownershipPercentage = "60";
  draft.associates[0].street = "12 Owner Road";
  draft.associates[0].city = "Nairobi";
  draft.associates[0].postCode = "00100";
  draft.associates[0].idType = "Passport";
  draft.associates[0].idNumber = "A1234567";
  draft.ownershipRemainderNote = "Remaining 40% held by minority shareholders under 25% each";
  draft.attestedAccurate = true;
  return draft;
}

describe("normalizeKybReviewFindings", () => {
  it("keeps only pass/fail items", () => {
    const out = normalizeKybReviewFindings({
      items: [
        { key: "identity", label: "Photo ID", result: "fail", reason: "Blurry" },
        { key: "address", result: "pass" },
        { key: "bad", result: "maybe" },
      ],
    });
    expect(out?.items).toEqual([
      { key: "identity", label: "Photo ID", result: "fail", reason: "Blurry" },
      { key: "address", label: "address", result: "pass", reason: null },
    ]);
    expect(normalizeKybReviewFindings(null)).toBeNull();
  });
});

describe("kyb status helpers", () => {
  it("maps known statuses to clear feedback labels", () => {
    expect(describeKybStatus("approved")).toBe("Verified");
    expect(describeKybStatus("submitted")).toBe("In review");
    expect(kybTierDisplay("rejected").label).toBe("Action needed");
    expect(describeKybStatus("pending")).toBe("Not submitted");
  });

  it("treats only approved as cleared for money actions", () => {
    expect(isKybApproved("approved")).toBe(true);
    expect(isKybApproved("submitted")).toBe(false);
    expect(isKybApproved("pending")).toBe(false);
  });

  it("treats pending as in-progress (profile/docs still open)", () => {
    expect(isKybInProgress("pending")).toBe(true);
    expect(isKybInProgress("submitted")).toBe(false);
    expect(isKybInProgress("approved")).toBe(false);
    expect(isKybInProgress(undefined)).toBe(false);
  });

  it("treats submitted as in-review", () => {
    expect(isKybInReview("submitted")).toBe(true);
    expect(isKybInReview("pending")).toBe(false);
    expect(isKybInReview("approved")).toBe(false);
  });

  it("allows the wizard for pending, rejected, and expired", () => {
    expect(canOpenKybWizard("pending")).toBe(true);
    expect(canOpenKybWizard("rejected")).toBe(true);
    expect(canOpenKybWizard("expired")).toBe(true);
    expect(canOpenKybWizard("submitted")).toBe(false);
    expect(canOpenKybWizard("approved")).toBe(false);
  });

  it("does not treat unknown/loading status as pending for the wizard", () => {
    expect(canOpenKybWizard(undefined)).toBe(false);
    expect(canOpenKybWizard(null)).toBe(false);
    expect(isKybApproved(undefined)).toBe(false);
  });

  it("explains each status clearly for the verification screen", () => {
    expect(kybStatusPresentation("approved").headline).toMatch(/verified/i);
    expect(describeKybStatusDetail("submitted")).toMatch(/already submitted/i);
    expect(describeKybStatusDetail("rejected", "Need MoA")).toMatch(/notes/i);
    expect(describeKybStatusDetail("pending")).toMatch(/One submission/i);
  });
});

describe("validateProfileDraft", () => {
  it("accepts a minimally complete draft", () => {
    expect(validateProfileDraft(validDraft())).toBeNull();
  });

  it("requires core business and UBO fields", () => {
    const draft = validDraft();
    draft.legalName = "";
    expect(validateProfileDraft(draft)).toMatch(/legal business name/i);
  });

  it("rejects unknown country codes", () => {
    const draft = validDraft();
    draft.country = "XX";
    expect(validateBusinessStep(draft)).toMatch(/valid business country/i);
  });

  it("rejects city values that are country names", () => {
    const draft = validDraft();
    draft.city = "Kenya";
    expect(validateAddressUboStep(draft)).toMatch(/city looks like a country/i);
  });

  it("requires E.164 phone and adult DOB", () => {
    const draft = validDraft();
    draft.associates[0].phoneNumber = "0700000000";
    expect(validateAddressUboStep(draft)).toMatch(/E\.164/i);
    draft.associates[0].phoneNumber = "+254700000000";
    draft.associates[0].dateOfBirth = "2015-01-01";
    expect(validateAddressUboStep(draft)).toMatch(/18/);
  });

  it("requires a real https website", () => {
    const draft = validDraft();
    draft.website = "";
    expect(validateBusinessStep(draft)).toMatch(/website/i);
    draft.website = "http://insecure.example";
    expect(validateBusinessStep(draft)).toMatch(/https/i);
    draft.website = "https://acme.example";
    expect(validateBusinessStep(draft)).toBeNull();
  });

  it("rejects a malformed website when provided", () => {
    const draft = validDraft();
    draft.website = "not-a-url";
    expect(validateBusinessStep(draft)).toMatch(/website/i);
  });

  it("requires tax_id (EIN) when country is US", () => {
    const draft = validDraft();
    draft.country = "US";
    draft.taxId = "";
    expect(validateBusinessStep(draft)).toMatch(/tax id|ein/i);
    draft.taxId = "84-2617391";
    expect(validateBusinessStep(draft)).toBeNull();
  });

  it("requires each UBO to own at least 25%", () => {
    const draft = validDraft();
    draft.associates[0].ownershipPercentage = "10";
    expect(validateAddressUboStep(draft)).toMatch(/25/);
  });

  it("accepts decimal ownership percentages that sum to 100%", () => {
    const draft = validDraft();
    draft.associates = resizeAssociates(draft.associates, 2, "NG");
    draft.associates[0].ownershipPercentage = "51.5";
    draft.associates[0].country = "NG";
    draft.associates[0].bvn = "22123456789";
    draft.associates[0].nin = "12345678901";
    draft.associates[0].street = "12 Owner Road";
    draft.associates[0].city = "Lagos";
    draft.associates[0].idType = "Passport";
    draft.associates[0].idNumber = "A1234567";
    draft.associates[1] = {
      ...emptyAssociateDraft("NG"),
      firstName: "John",
      lastName: "Smith",
      dateOfBirth: "1980-01-01",
      email: "john@example.com",
      phoneNumber: "+2348012345678",
      ownershipPercentage: "48.5",
      country: "NG",
      street: "14 Owner Road",
      city: "Lagos",
      idType: "Passport",
      idNumber: "B7654321",
      bvn: "22987654321",
      nin: "10987654321",
    };
    draft.ownershipRemainderNote = "";
    expect(validateAddressUboStep(draft)).toBeNull();
  });

  it("requires registered post code but allows empty officer post codes", () => {
    const draft = validDraft();
    draft.postCode = "";
    expect(validateAddressUboStep(draft)).toMatch(/post code/i);
    draft.postCode = "00100";
    draft.associates[0].postCode = "";
    expect(validateAddressUboStep(draft)).toBeNull();
  });

  it("requires BVN and NIN when tax residence is NG", () => {
    const draft = validDraft();
    draft.associates[0].country = "NG";
    draft.associates[0].bvn = "";
    draft.associates[0].nin = "";
    expect(validateAddressUboStep(draft)).toMatch(/BVN/i);
    draft.associates[0].bvn = "22123456789";
    expect(validateAddressUboStep(draft)).toMatch(/NIN/i);
    draft.associates[0].nin = "12345678901";
    expect(validateAddressUboStep(draft)).toBeNull();
  });

  it("rejects ownership totals over 100%", () => {
    const draft = validDraft();
    draft.associates = resizeAssociates(draft.associates, 2, "KE");
    draft.associates[0].ownershipPercentage = "60";
    draft.associates[1] = {
      ...emptyAssociateDraft("KE"),
      firstName: "John",
      lastName: "Smith",
      dateOfBirth: "1980-01-01",
      email: "john@example.com",
      phoneNumber: "+254711111111",
      ownershipPercentage: "50",
      country: "KE",
      street: "5 Side Street",
      city: "Nairobi",
      postCode: "00200",
      idType: "NationalIDCard",
      idNumber: "29384756",
    };
    expect(validateAddressUboStep(draft)).toMatch(/100%/);
  });

  it("accepts multiple complete UBOs when ownership sums to ≤100%", () => {
    const draft = validDraft();
    draft.associates = resizeAssociates(draft.associates, 2, "KE");
    draft.associates[0].ownershipPercentage = "40";
    draft.associates[0].street = "12 Owner Road";
    draft.associates[0].city = "Nairobi";
    draft.associates[0].postCode = "00100";
    draft.associates[1] = {
      ...emptyAssociateDraft("KE"),
      firstName: "John",
      lastName: "Smith",
      dateOfBirth: "1980-01-01",
      email: "john@example.com",
      phoneNumber: "+254711111111",
      ownershipPercentage: "35",
      country: "KE",
      street: "5 Side Street",
      city: "Nairobi",
      postCode: "00200",
      idType: "Passport",
      idNumber: "B9876543",
    };
    draft.ownershipRemainderNote = "Remaining 25% held by a family trust";
    expect(validateAddressUboStep(draft)).toBeNull();
  });

  it("requires a government ID for each UBO", () => {
    const draft = validDraft();
    draft.associates[0].idType = "";
    draft.associates[0].idNumber = "";
    expect(validateAddressUboStep(draft)).toMatch(/government ID/i);
  });

  it("requires a remainder note when UBO ownership is under 100%", () => {
    const draft = validDraft();
    draft.ownershipRemainderNote = "";
    expect(validateAddressUboStep(draft)).toMatch(/remaining/i);
  });

  it("requires residential address for each UBO", () => {
    const draft = validDraft();
    draft.associates[0].street = "";
    expect(validateAddressUboStep(draft)).toMatch(/residential street/i);
  });

  it("requires attestation before submit", () => {
    const draft = validDraft();
    draft.attestedAccurate = false;
    expect(validateSubmitStep(draft)).toMatch(/attestation/i);
  });

  it("rejects oversized or unsupported document files", () => {
    const big = new File([new Uint8Array(11 * 1024 * 1024)], "big.pdf", { type: "application/pdf" });
    expect(validateKybDocumentFile(big)).toMatch(/4 MB/i);
    const bad = new File(["x"], "notes.txt", { type: "text/plain" });
    expect(validateKybDocumentFile(bad)).toMatch(/PDF|JPEG|PNG/i);
  });

  it("doesn't require employees or revenue (optional in the API)", () => {
    const draft = validDraft();
    draft.estimatedEmployees = "";
    draft.annualRevenueRange = "";
    expect(validateBusinessStep(draft)).toBeNull();
    expect(kybFieldErrors(draft, "activity")).toEqual({});
  });

  it("accepts financials when present as known enum values", () => {
    const draft = validDraft();
    draft.estimatedEmployees = "11-50";
    draft.annualRevenueRange = "1MTo10M";
    draft.sourceOfFunds = "Investment";
    expect(validateBusinessStep(draft)).toBeNull();
  });
});

describe("normalizeDateOfBirth", () => {
  it("accepts ISO and DD/MM/YYYY", () => {
    expect(normalizeDateOfBirth("2002-02-01")).toBe("2002-02-01");
    expect(normalizeDateOfBirth("01/02/2002")).toBe("2002-02-01");
  });
});

describe("formatKybServiceError", () => {
  it("maps aggregator 502 to a user-friendly message", () => {
    expect(
      formatKybServiceError(
        new ApiRequestError("Aggregator returned 502 for /internal/partner/enrollments/kyb", 502),
      ),
    ).toMatch(/temporarily unavailable/i);
  });

  it("surfaces 422 missing[] fields from submit", () => {
    expect(
      formatKybServiceError(
        new ApiRequestError("Incomplete package", 422, { missing: ["website", "tax_id", "identity"] }),
      ),
    ).toBe("Fix 2 fields: Website, Tax ID. Still missing: identity.");
  });
});

describe("labelForDocumentType", () => {
  it("maps vault document categories to readable labels", () => {
    expect(labelForDocumentType("certificate_of_incorporation")).toMatch(/certificate of incorporation/i);
    expect(labelForDocumentType("memorandum_of_association")).toMatch(/memorandum/i);
    expect(labelForDocumentType("proof_of_address")).toBe("Proof of business address");
    expect(labelForDocumentType("identity")).toMatch(/officer|id/i);
    expect(labelForDocumentType("address")).toMatch(/address/i);
  });
});

describe("mergeKybSummaryCache", () => {
  it("detects status-only stubs", () => {
    expect(isStatusOnlyKybSummary({ profile: { kyb_status: "pending" } })).toBe(true);
    expect(
      isStatusOnlyKybSummary({
        profile: { kyb_status: "pending", industry: "Fintech" },
      }),
    ).toBe(false);
  });

  it("preserves full profile fields when merging a bootstrap status stub", () => {
    const merged = mergeKybSummaryCache(
      {
        profile: {
          kyb_status: "pending",
          business_type: "LimitedCompany",
          industry: "Fintech",
          estimated_employees: "1-10",
        },
      },
      { profile: { kyb_status: "submitted" } },
    );
    expect(merged?.profile?.business_type).toBe("LimitedCompany");
    expect(merged?.profile?.industry).toBe("Fintech");
    expect(merged?.profile?.kyb_status).toBe("submitted");
  });
});

describe("inferWizardStartStep", () => {
  it("starts at step 1 with no profile", () => {
    expect(inferWizardStartStep({ profile: null })).toBe(1);
  });

  it("stays on step 1 until activity is saved too (business details and activity share it)", () => {
    const profile = {
      legal_name: "Acme",
      registration_number: "R1",
      business_type: "LimitedCompany" as const,
      registered_address: { street: "Main", city: "Lagos", post_code: "100001", country: "NG" },
    };
    expect(inferWizardStartStep({ profile })).toBe(1);
    expect(
      inferWizardStartStep({ profile: { ...profile, industry: "Logistics", website: "https://acme.example", source_of_funds: "Revenue" as const } }),
    ).toBe(2);
  });

  it("uses business legal name / registration when profile omits them", () => {
    expect(
      inferWizardStartStep({
        profile: {
          business_type: "LimitedCompany",
          industry: "Logistics",
          website: "https://acme.example",
          source_of_funds: "Revenue",
          registered_address: { street: "Main", city: "Lagos", post_code: "100001", country: "NG" },
          associates: [
            {
              id: "a1",
              relationship_types: ["UBO"],
              full_name: { first_name: "Sam", last_name: "Lee" },
              date_of_birth: "1990-01-01",
            },
          ],
        },
        business: { legal_name: "Acme", registration_number: "R1", country: "NG" },
      }),
    ).toBe(2);
  });

  it("starts at step 2 when address and associates exist but docs are unknown", () => {
    expect(
      inferWizardStartStep({
        profile: {
          legal_name: "Acme",
          registration_number: "R1",
          business_type: "LimitedCompany",
          industry: "Logistics",
          website: "https://acme.example",
          source_of_funds: "Revenue",
          registered_address: { street: "Main", city: "Lagos", post_code: "100001", country: "NG" },
          associates: [
            {
              id: "a1",
              relationship_types: ["UBO"],
              full_name: { first_name: "Sam", last_name: "Lee" },
              date_of_birth: "1990-01-01",
            },
          ],
        },
      }),
    ).toBe(2);
  });

  it("starts at step 3 when requirements or docs are already known", () => {
    expect(
      inferWizardStartStep({
        profile: {
          legal_name: "Acme",
          registration_number: "R1",
          business_type: "LimitedCompany",
          industry: "Logistics",
          website: "https://acme.example",
          source_of_funds: "Revenue",
          registered_address: { street: "Main", city: "Lagos", post_code: "100001", country: "NG" },
          associates: [
            {
              id: "a1",
              relationship_types: ["UBO"],
              full_name: { first_name: "Sam", last_name: "Lee" },
              date_of_birth: "1990-01-01",
            },
          ],
        },
        hasDocumentRequirements: true,
      }),
    ).toBe(3);
    expect(
      inferWizardStartStep({
        profile: {
          legal_name: "Acme",
          registration_number: "R1",
          business_type: "LimitedCompany",
          industry: "Logistics",
          website: "https://acme.example",
          source_of_funds: "Revenue",
          registered_address: { street: "Main", city: "Lagos", post_code: "100001", country: "NG" },
          associates: [
            {
              id: "a1",
              relationship_types: ["UBO"],
              full_name: { first_name: "Sam", last_name: "Lee" },
              date_of_birth: "1990-01-01",
            },
          ],
        },
        hasUploadedDocuments: true,
      }),
    ).toBe(3);
  });
});

describe("newKybIdempotencyKey", () => {
  it("returns a non-empty unique key", () => {
    expect(newKybIdempotencyKey().length).toBeGreaterThan(0);
    expect(newKybIdempotencyKey()).not.toBe(newKybIdempotencyKey());
  });
});

describe("kybApi poll and idempotency", () => {
  it("pollVerifierStatus POSTs to …/kyb/status/poll", async () => {
    const mocked = vi.mocked(apiEnvelope);
    mocked.mockResolvedValue({ kyb_status: "submitted", profile_exists: true } as never);

    await kybApi.pollVerifierStatus(42);

    expect(mocked).toHaveBeenCalledWith("POST", "/businesses/42/kyb/status/poll", {});
  });

  it("status GETs the cached …/kyb/status endpoint", async () => {
    const mocked = vi.mocked(apiEnvelope);
    mocked.mockResolvedValue({ kyb_status: "pending", profile_exists: true } as never);

    await kybApi.status(7);

    expect(mocked).toHaveBeenCalledWith("GET", "/businesses/7/kyb/status");
  });

  it("passes Idempotency-Key on initiate and submit when provided", async () => {
    const mocked = vi.mocked(apiEnvelope);
    mocked.mockResolvedValue({} as never);

    await kybApi.initiate(9, "kyb-init-1");
    await kybApi.submitForReview(9, "kyb-submit-1");

    expect(mocked.mock.calls[0][3]).toEqual({ headers: { "Idempotency-Key": "kyb-init-1" } });
    expect(mocked.mock.calls[1][3]).toEqual({ headers: { "Idempotency-Key": "kyb-submit-1" } });
  });
});

describe("isRegisteredPostalRequired", () => {
  it("defaults to required when field_shapes are absent", () => {
    expect(isRegisteredPostalRequired(null)).toBe(true);
    expect(isRegisteredPostalRequired({ provider: "customer_vault", corridor: null, business_documents: [], shareholder_documents: [], disclaimer: null })).toBe(true);
  });

  it("reads registered_address.postal_code from field_shapes", () => {
    expect(
      isRegisteredPostalRequired({
        provider: "customer_vault",
        corridor: "KE",
        business_documents: [],
        shareholder_documents: [],
        disclaimer: null,
        field_shapes: {
          registered_address: { postal_code: "string", state: "optional string" },
        },
      }),
    ).toBe(true);
    expect(
      isRegisteredPostalRequired({
        provider: "customer_vault",
        corridor: "KE",
        business_documents: [],
        shareholder_documents: [],
        disclaimer: null,
        field_shapes: {
          registered_address: { postal_code: "optional string" },
        },
      }),
    ).toBe(false);
  });
});

describe("buildProfilePayload", () => {
  it("maps the wizard draft to Mboka KybProfileIn shape", () => {
    const payload = buildProfilePayload(validDraft());
    expect(payload.legal_name).toBe("ElementPay Ltd");
    expect(payload.country).toBe("KE");
    expect(payload.incorporation_date).toBe("2020-01-15");
    expect(payload.registered_address?.city).toBe("Nairobi");
    expect(payload.registered_address?.post_code).toBe("00100");
    expect(payload.associates?.[0].relationship_types).toContain("UBO");
    expect(payload.associates?.[0].relationship_types).toContain("Representative");
    expect(payload.associates?.[0].relationship_types).toContain("Director");
    expect(payload.associates?.[0].ubo?.ownership_percentage).toBe(60);
    expect(payload.associates?.[0].identities?.[0]).toEqual({
      issuing_country: "KE",
      id_type: "Passport",
      id_number: "A1234567",
    });
  });

  it("includes BVN and NIN for Nigerian associates", () => {
    const draft = validDraft();
    draft.associates[0].country = "NG";
    draft.associates[0].bvn = "22123456789";
    draft.associates[0].nin = "12345678901";
    const payload = buildProfilePayload(draft);
    expect(payload.associates?.[0].bvn).toBe("22123456789");
    expect(payload.associates?.[0].nin).toBe("12345678901");
    expect(payload.associates?.[0].tax_residence_country).toBe("NG");
  });

  it("marks only the first UBO as Representative and Director when multiple owners exist", () => {
    const draft = validDraft();
    draft.associates = resizeAssociates(draft.associates, 2, "KE");
    draft.associates[0].ownershipPercentage = "40";
    draft.associates[0].street = "12 Owner Road";
    draft.associates[0].city = "Nairobi";
    draft.associates[0].postCode = "00100";
    draft.associates[1] = {
      ...emptyAssociateDraft("KE"),
      firstName: "John",
      lastName: "Smith",
      dateOfBirth: "1980-01-01",
      email: "john@example.com",
      phoneNumber: "+254711111111",
      ownershipPercentage: "35",
      country: "KE",
      street: "5 Side Street",
      city: "Nairobi",
      postCode: "00200",
      idType: "Passport",
      idNumber: "B9876543",
    };
    const payload = buildProfilePayload(draft);
    expect(payload.associates).toHaveLength(2);
    expect(payload.associates?.[0].relationship_types).toEqual(["UBO", "Representative", "Director"]);
    expect(payload.associates?.[1].relationship_types).toEqual(["UBO"]);
    expect(payload.associates?.[0].residential_address?.city).toBe("Nairobi");
  });
});

describe("resizeAssociates", () => {
  it("grows and shrinks while preserving existing owners", () => {
    const one = [emptyAssociateDraft("KE")];
    one[0].firstName = "Jane";
    const two = resizeAssociates(one, 2, "KE");
    expect(two).toHaveLength(2);
    expect(two[0].firstName).toBe("Jane");
    expect(resizeAssociates(two, 1, "KE")).toHaveLength(1);
  });
});

describe("incorporation date validation", () => {
  it("requires an incorporation date for vault KYB", () => {
    const draft = validDraft();
    draft.incorporationDate = "";
    expect(validateBusinessStep(draft)).toMatch(/incorporation date/i);
  });
});

describe("buildShareholderPayload", () => {
  it("uses camelCase keys expected by the aggregator pass-through", () => {
    const associate = validDraft().associates[0];
    expect(buildShareholderPayload(associate)).toEqual({
      firstName: "Jane",
      lastName: "Doe",
      birthDate: "1985-03-15",
      email: "jane@example.com",
      phoneNumber: "+254700000000",
      ownershipPercentage: 60,
    });
  });
});

describe("buildUploadFormData", () => {
  it("sets multipart fields for KYB document upload", () => {
    const file = new File(["x"], "coi.pdf", { type: "application/pdf" });
    const form = buildUploadFormData({
      file,
      documentType: "certificate_of_incorporation",
      issuingCountry: "KE",
    });
    expect(form.get("document_type")).toBe("certificate_of_incorporation");
    expect(form.get("issuing_country")).toBe("KE");
    expect(form.get("file")).toBe(file);
  });
});

describe("profileDraftFromSummary", () => {
  it("prefills from an existing KYB profile", () => {
    const draft = profileDraftFromSummary(
      {
        profile: {
          legal_name: "Acme",
          registration_number: "R1",
          country: "NG",
          business_type: "Partnership",
          registered_address: {
            street: "Main",
            city: "Lagos",
            post_code: "100001",
            country: "NG",
          },
          associates: [
            {
              id: "a1",
              relationship_types: ["UBO"],
              full_name: { first_name: "Sam", last_name: "Lee" },
              date_of_birth: "1990-01-01",
              ubo: { ownership_percentage: 100 },
            },
          ],
        },
      },
      { legal_name: "Fallback", country: "KE" },
    );
    expect(draft.legalName).toBe("Acme");
    expect(draft.city).toBe("Lagos");
    expect(draft.associates[0].firstName).toBe("Sam");
  });
});

describe("kybFieldErrors", () => {
  const sections = ["business", "activity", "address", "owners"] as const;

  it("returns no errors for a complete draft, matching the step validators", () => {
    const draft = validDraft();
    for (const s of sections) expect(kybFieldErrors(draft, s)).toEqual({});
    expect(validateProfileDraft(draft)).toBeNull();
  });

  it("puts each problem on its own field", () => {
    const draft = validDraft();
    draft.legalName = "";
    draft.businessType = "";
    expect(Object.keys(kybFieldErrors(draft, "business")).sort()).toEqual(["businessType", "legalName"]);
  });

  it("keys owner errors by index", () => {
    const draft = validDraft();
    draft.associates[0].phoneNumber = "0700000000";
    draft.associates[0].dateOfBirth = "2015-01-01";
    const e = kybFieldErrors(draft, "owners");
    expect(e["owners.0.phoneNumber"]).toMatch(/country code/);
    expect(e["owners.0.dateOfBirth"]).toMatch(/18/);
  });

  it("asks who owns the rest when owners total under 100%", () => {
    const draft = validDraft();
    draft.associates[0].ownershipPercentage = "60";
    draft.ownershipRemainderNote = "";
    expect(kybFieldErrors(draft, "owners").ownershipRemainderNote).toBeTruthy();
    expect(kybOwnershipTotal(draft)).toBe(60);
  });

  it("flags a total over 100%", () => {
    const draft = validDraft();
    draft.associates[0].ownershipPercentage = "80";
    draft.associates.push({ ...draft.associates[0], id: "b", ownershipPercentage: "30" });
    expect(kybFieldErrors(draft, "owners").ownershipTotal).toMatch(/110%/);
  });

  it("agrees with the step validators on single-field failures", () => {
    const breakers: [(d: ReturnType<typeof validDraft>) => void, (typeof sections)[number]][] = [
      [(d) => (d.website = "http://x.example"), "activity"],
      [(d) => (d.city = "Kenya"), "address"],
      [(d) => (d.country = "XX"), "business"],
      [(d) => (d.associates[0].idNumber = ""), "owners"],
    ];
    for (const [breakIt, section] of breakers) {
      const d = validDraft();
      breakIt(d);
      expect(Object.keys(kybFieldErrors(d, section)).length).toBeGreaterThan(0);
      expect(validateProfileDraft(d)).not.toBeNull();
    }
  });
});
