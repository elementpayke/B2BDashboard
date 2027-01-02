/** @vitest-environment jsdom */

import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pollVerifierStatus = vi.fn();
const submitForReview = vi.fn();
const initiate = vi.fn();
const summary = vi.fn();
const patchProfile = vi.fn();
const createProfile = vi.fn();
const upsertAddress = vi.fn();
const documentRequirements = vi.fn();
const listDocuments = vi.fn();
const uploadDocument = vi.fn();
const submitDocument = vi.fn();
const deleteDocument = vi.fn();

vi.mock("@/lib/services/kyb", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/services/kyb")>();
  return {
    ...actual,
    kybApi: {
      ...actual.kybApi,
      pollVerifierStatus: (...args: unknown[]) => pollVerifierStatus(...args),
      submitForReview: (...args: unknown[]) => submitForReview(...args),
      initiate: (...args: unknown[]) => initiate(...args),
      summary: (...args: unknown[]) => summary(...args),
      patchProfile: (...args: unknown[]) => patchProfile(...args),
      createProfile: (...args: unknown[]) => createProfile(...args),
      upsertAddress: (...args: unknown[]) => upsertAddress(...args),
      documentRequirements: (...args: unknown[]) => documentRequirements(...args),
      listDocuments: (...args: unknown[]) => listDocuments(...args),
      uploadDocument: (...args: unknown[]) => uploadDocument(...args),
      submitDocument: (...args: unknown[]) => submitDocument(...args),
      deleteDocument: (...args: unknown[]) => deleteDocument(...args),
      listShareholders: vi.fn().mockResolvedValue({ shareholders: [] }),
      addShareholder: vi.fn(),
      submitShareholderDocument: vi.fn(),
      status: vi.fn(),
    },
  };
});

import { useKybWizard } from "./useKybWizard";
import { loadLocalKybDraft, saveLocalKybDraft } from "@/lib/services/kybDraftStore";
import { profileDraftFromSummary } from "@/lib/services/kyb";
import { ApiRequestError } from "@/lib/apiClient";

const completePendingProfile = {
  kyb_status: "pending",
  legal_name: "Acme",
  registration_number: "R1",
  business_type: "LimitedCompany",
  industry: "Fintech",
  website: "https://acme.example",
  incorporation_date: "2020-01-15",
  estimated_employees: "1-10",
  annual_revenue_range: "100kTo1M",
  source_of_funds: "Revenue",
  country: "KE",
  registered_address: {
    street: "1 Main",
    city: "Nairobi",
    post_code: "00100",
    country: "KE",
  },
  associates: [
    {
      id: "a1",
      relationship_types: ["UBO", "Representative", "Director"],
      full_name: { first_name: "Jane", last_name: "Doe" },
      date_of_birth: "1985-03-15",
      email: "jane@example.com",
      phone_number: "+254700000000",
      tax_residence_country: "KE",
      residential_address: {
        street: "12 Owner Road",
        city: "Nairobi",
        post_code: "00100",
        country: "KE",
      },
      identities: [
        {
          issuing_country: "KE",
          id_type: "Passport",
          id_number: "A1234567",
        },
      ],
      ubo: { ownership_percentage: 100 },
    },
  ],
};

function emptyRequirements() {
  return {
    provider: "customer_vault" as const,
    corridor: "KE",
    business_documents: [] as const,
    shareholder_documents: [] as const,
    disclaimer: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  pollVerifierStatus.mockResolvedValue({ kyb_status: "submitted", profile_exists: true });
  submitForReview.mockResolvedValue({});
  deleteDocument.mockResolvedValue({});
  listDocuments.mockResolvedValue({ documents: [] });
  documentRequirements.mockResolvedValue(emptyRequirements());
  initiate.mockResolvedValue({
    provider: "customer_vault",
    kyb_status: "pending",
    document_requirements: null,
  });
  summary.mockResolvedValue({ profile: completePendingProfile });
  patchProfile.mockResolvedValue({});
  upsertAddress.mockResolvedValue({});
});

describe("useKybWizard restore + submit poll", () => {
  it("restores to step 2 when pending profile has address and associates but no docs", async () => {
    const { result } = renderHook(() =>
      useKybWizard({
        businessId: 1,
        enabled: true,
        kybSummary: { profile: completePendingProfile },
        business: { legal_name: "Acme", country: "KE", registration_number: "R1" },
      }),
    );

    await waitFor(() => {
      expect(result.current.step).toBe(2);
    });
    expect(listDocuments).toHaveBeenCalledWith(1);
    expect(documentRequirements).toHaveBeenCalled();
    expect(result.current.draft.legalName).toBe("Acme");
    expect(result.current.draft.city).toBe("Nairobi");
  });

  it("restores to step 3 with shareholder rows marked submitted from uploaded flags", async () => {
    listDocuments.mockResolvedValue({
      documents: [{ id: 9, document_type: "identity", provider_document_type: "identity", is_active: true }],
    });
    documentRequirements.mockResolvedValue({
      provider: "customer_vault",
      corridor: "KE",
      business_documents: [
        {
          type: "certificate_of_incorporation",
          category: "business",
          label: "Certificate",
          requires_associate_ref_id: false,
          issuing_country_required: false,
          uploaded: true,
        },
      ],
      shareholder_documents: [
        {
          type: "identity",
          category: "shareholder",
          label: "Officer ID",
          requires_associate_ref_id: true,
          issuing_country_required: true,
          uploaded: true,
        },
      ],
      disclaimer: null,
    });

    const { result } = renderHook(() =>
      useKybWizard({
        businessId: 2,
        enabled: true,
        kybSummary: { profile: completePendingProfile },
        business: { legal_name: "Acme", country: "KE", registration_number: "R1" },
      }),
    );

    await waitFor(() => {
      expect(result.current.step).toBe(3);
    });
    expect(result.current.docsComplete).toBe(true);
    expect(result.current.docRows.every((r) => r.submitted)).toBe(true);
    expect(result.current.docRows.some((r) => r.category === "shareholder" && r.submitted)).toBe(
      true,
    );
  });

  it("gives each director their own officer document rows", async () => {
    const twoDirectors = {
      ...completePendingProfile,
      associates: [
        completePendingProfile.associates[0],
        {
          ...completePendingProfile.associates[0],
          id: "a2",
          full_name: { first_name: "John", last_name: "Roe" },
        },
      ],
    };
    summary.mockResolvedValue({ profile: twoDirectors });
    // Only director 2 has uploaded; the type-level `uploaded` flag must not mark director 1.
    listDocuments.mockResolvedValue({
      documents: [
        { id: 9, provider_document_type: "identity", associate_ref_id: "a2", is_active: true },
      ],
    });
    documentRequirements.mockResolvedValue({
      ...emptyRequirements(),
      shareholder_documents: [
        {
          type: "identity",
          category: "shareholder",
          label: "Officer ID",
          requires_associate_ref_id: true,
          issuing_country_required: true,
          uploaded: true,
        },
      ],
    });

    const { result } = renderHook(() =>
      useKybWizard({
        businessId: 3,
        enabled: true,
        kybSummary: { profile: twoDirectors },
        business: { legal_name: "Acme", country: "KE", registration_number: "R1" },
      }),
    );

    await waitFor(() => {
      expect(result.current.docRows).toHaveLength(2);
    });
    expect(result.current.docRows.map((r) => [r.associateRefId, r.label, r.submitted])).toEqual([
      ["a1", "Jane Doe — Officer ID", false],
      ["a2", "John Roe — Officer ID", true],
    ]);
  });

  it("does not wipe step when reopening the same business mid-flow", async () => {
    summary.mockResolvedValue({ profile: { kyb_status: "pending", legal_name: "Acme" } });
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useKybWizard({
          businessId: 1,
          enabled,
          kybSummary: { profile: { kyb_status: "pending", legal_name: "Acme" } },
          business: { legal_name: "Acme", country: "KE" },
        }),
      { initialProps: { enabled: true } },
    );

    await waitFor(() => expect(result.current.step).toBe(1));

    act(() => {
      result.current.patchDraft({ legalName: "Edited Name" });
    });
    rerender({ enabled: false });
    rerender({ enabled: true });

    expect(result.current.draft.legalName).toBe("Edited Name");
    expect(result.current.step).toBe(1);
  });

  it("reloads saved profile fields from GET …/kyb on open", async () => {
    summary.mockResolvedValue({
      profile: {
        ...completePendingProfile,
        business_type: "LimitedCompany",
        industry: "Fintech",
        estimated_employees: "1-10",
        annual_revenue_range: "100kTo1M",
        source_of_funds: "Revenue",
      },
    });

    const { result } = renderHook(() =>
      useKybWizard({
        businessId: 7,
        enabled: true,
        // Status-only stub like bootstrap used to leave in auth-me cache.
        kybSummary: { profile: { kyb_status: "pending" } },
        business: {
          legal_name: "element",
          country: "KE",
          registration_number: "PV123456",
        },
      }),
    );

    await waitFor(() => {
      expect(summary).toHaveBeenCalledWith(7);
      expect(result.current.draft.businessType).toBe("LimitedCompany");
      expect(result.current.draft.industry).toBe("Fintech");
      expect(result.current.draft.estimatedEmployees).toBe("1-10");
      expect(result.current.step).toBe(2);
    });
  });

  it("polls verifier status after submitForReview succeeds", async () => {
    const onSubmitted = vi.fn();
    // Walk the wizard from step 2 to submit with one already-uploaded document.
    documentRequirements.mockResolvedValue({
      provider: "customer_vault",
      corridor: "KE",
      business_documents: [
        {
          type: "certificate_of_incorporation",
          category: "business",
          label: "Certificate of incorporation",
          requires_associate_ref_id: false,
          issuing_country_required: false,
          uploaded: true,
        },
      ],
      shareholder_documents: [],
      disclaimer: null,
    });

    const { result } = renderHook(() =>
      useKybWizard({
        businessId: 5,
        enabled: true,
        kybSummary: { profile: completePendingProfile },
        business: { legal_name: "Acme", country: "KE", registration_number: "R1" },
        onSubmitted,
      }),
    );

    // Init sees uploaded flag → step 3 with docs already complete.
    await waitFor(() => expect(result.current.step).toBe(3));
    expect(result.current.docsComplete).toBe(true);
    await act(async () => {
      await result.current.nextStep();
    });
    await waitFor(() => expect(result.current.step).toBe(4));
    act(() => {
      result.current.patchDraft({ attestedAccurate: true });
    });
    await act(async () => {
      await result.current.nextStep();
    });

    await waitFor(() => {
      expect(submitForReview).toHaveBeenCalled();
      expect(pollVerifierStatus).toHaveBeenCalledWith(5);
      expect(onSubmitted).toHaveBeenCalled();
      expect(result.current.submitted).toBe(true);
    });
  });

  it("surfaces 422 missing[] on submit failure", async () => {
    submitForReview.mockRejectedValue(
      new ApiRequestError("Incomplete", 422, { missing: ["identity", "tax_id"] }),
    );
    documentRequirements.mockResolvedValue({
      provider: "customer_vault",
      corridor: null,
      business_documents: [
        {
          type: "identity",
          category: "business",
          label: "Identity",
          requires_associate_ref_id: false,
          issuing_country_required: false,
          uploaded: true,
        },
      ],
      shareholder_documents: [],
      disclaimer: null,
    });

    const { result } = renderHook(() =>
      useKybWizard({
        businessId: 3,
        enabled: true,
        kybSummary: { profile: completePendingProfile },
        business: { legal_name: "Acme", country: "KE", registration_number: "R1" },
      }),
    );

    await waitFor(() => expect(result.current.step).toBe(3));
    await act(async () => {
      await result.current.nextStep();
    });
    await waitFor(() => expect(result.current.step).toBe(4));
    act(() => {
      result.current.patchDraft({ attestedAccurate: true });
    });
    await act(async () => {
      await result.current.nextStep();
    });

    await waitFor(() => {
      // The missing document is pointed at its card (and the wizard goes back to Documents),
      // the missing field at its input.
      expect(result.current.error).toBe("Tax ID: This is required. One document still needs to be uploaded.");
      expect(result.current.serverFieldErrors).toEqual({ taxId: "This is required." });
      expect(result.current.step).toBe(3);
      expect(result.current.docRows.find((r) => r.requirementType === "identity")?.error).toMatch(/Compliance needs this document/);
      expect(result.current.submitted).toBe(false);
    });
  });

  it("auto-uploads when a file is selected", async () => {
    uploadDocument.mockResolvedValue({
      id: 11,
      document_type: "certificate_of_incorporation",
      provider_document_type: "certificate_of_incorporation",
      is_active: true,
      downloadable: true,
    });
    submitDocument.mockResolvedValue({});
    documentRequirements.mockResolvedValue({
      provider: "customer_vault",
      corridor: "KE",
      business_documents: [
        {
          type: "certificate_of_incorporation",
          category: "business",
          label: "Certificate",
          requires_associate_ref_id: false,
          issuing_country_required: false,
          uploaded: false,
        },
      ],
      shareholder_documents: [],
      disclaimer: null,
    });

    const { result } = renderHook(() =>
      useKybWizard({
        businessId: 9,
        enabled: true,
        kybSummary: { profile: completePendingProfile },
        business: { legal_name: "Acme", country: "KE", registration_number: "R1" },
      }),
    );

    await waitFor(() => expect(result.current.step).toBe(2));
    await act(async () => {
      await result.current.nextStep();
    });
    await waitFor(() => expect(result.current.step).toBe(3));
    expect(initiate).toHaveBeenCalledWith(9, expect.any(String));

    const file = new File(["%PDF"], "cert.pdf", { type: "application/pdf" });
    await act(async () => {
      result.current.setDocumentFile(0, file);
    });
    await waitFor(() => {
      expect(uploadDocument).toHaveBeenCalled();
      expect(submitDocument).not.toHaveBeenCalled();
      expect(result.current.docRows[0]?.submitted).toBe(true);
      expect(result.current.docRows[0]?.downloadable).toBe(true);
    });

    await act(async () => {
      await result.current.nextStep();
    });
    await waitFor(() => expect(result.current.step).toBe(4));
  });

  it("resets after reject so Fix and resubmit is editable again", async () => {
    documentRequirements.mockResolvedValue({
      provider: "customer_vault",
      corridor: "KE",
      business_documents: [
        {
          type: "certificate_of_incorporation",
          category: "business",
          label: "Certificate",
          requires_associate_ref_id: false,
          issuing_country_required: false,
          uploaded: true,
          uploaded_doc_id: 1,
        },
      ],
      shareholder_documents: [],
      disclaimer: null,
    });
    listDocuments.mockResolvedValue({
      documents: [
        {
          id: 1,
          document_type: "certificate_of_incorporation",
          provider_document_type: "certificate_of_incorporation",
          is_active: true,
          downloadable: true,
        },
      ],
    });

    const { result, rerender } = renderHook(
      ({ status }: { status: string }) =>
        useKybWizard({
          businessId: 11,
          enabled: true,
          kybStatus: status,
          kybSummary: { profile: { ...completePendingProfile, kyb_status: status } },
          business: { legal_name: "Acme", country: "KE", registration_number: "R1" },
        }),
      { initialProps: { status: "pending" } },
    );

    await waitFor(() => expect(result.current.step).toBe(3));
    await act(async () => {
      await result.current.nextStep();
    });
    await waitFor(() => expect(result.current.step).toBe(4));
    act(() => {
      result.current.patchDraft({ attestedAccurate: true });
    });
    await act(async () => {
      await result.current.nextStep();
    });
    await waitFor(() => expect(result.current.submitted).toBe(true));

    rerender({ status: "rejected" });
    await waitFor(() => expect(result.current.submitted).toBe(false));
    expect(result.current.step).not.toBe(4);
  });

  it("preserves uploaded doc rows when revisiting documents after going back", async () => {
    listDocuments.mockResolvedValue({
      documents: [
        {
          id: 42,
          document_type: "certificate_of_incorporation",
          provider_document_type: "certificate_of_incorporation",
          is_active: true,
          downloadable: true,
        },
      ],
    });
    documentRequirements.mockResolvedValue({
      provider: "customer_vault",
      corridor: "KE",
      business_documents: [
        {
          type: "certificate_of_incorporation",
          category: "business",
          label: "Certificate",
          requires_associate_ref_id: false,
          issuing_country_required: false,
          uploaded: true,
          uploaded_doc_id: 42,
        },
      ],
      shareholder_documents: [],
      disclaimer: null,
    });

    const { result } = renderHook(() =>
      useKybWizard({
        businessId: 12,
        enabled: true,
        kybSummary: { profile: completePendingProfile },
        business: { legal_name: "Acme", country: "KE", registration_number: "R1" },
      }),
    );

    await waitFor(() => expect(result.current.step).toBe(3));
    expect(result.current.docRows[0]?.uploadedDocId).toBe(42);
    expect(result.current.docRows[0]?.downloadable).toBe(true);

    await act(async () => {
      await result.current.nextStep();
    });
    await waitFor(() => expect(result.current.step).toBe(4));
    act(() => {
      result.current.backStep();
    });
    await waitFor(() => expect(result.current.step).toBe(3));
    expect(result.current.docRows[0]?.uploadedDocId).toBe(42);
    expect(result.current.docRows[0]?.submitted).toBe(true);

    act(() => {
      result.current.backStep();
    });
    await waitFor(() => expect(result.current.step).toBe(2));
    await act(async () => {
      await result.current.nextStep();
    });
    await waitFor(() => expect(result.current.step).toBe(3));
    expect(result.current.docRows[0]?.uploadedDocId).toBe(42);
    expect(result.current.docRows[0]?.downloadable).toBe(true);
  });

  it("replace deletes the prior document then clears the row", async () => {
    listDocuments.mockResolvedValue({
      documents: [
        {
          id: 7,
          document_type: "certificate_of_incorporation",
          provider_document_type: "certificate_of_incorporation",
          is_active: true,
          downloadable: true,
        },
      ],
    });
    documentRequirements.mockResolvedValue({
      provider: "customer_vault",
      corridor: "KE",
      business_documents: [
        {
          type: "certificate_of_incorporation",
          category: "business",
          label: "Certificate",
          requires_associate_ref_id: false,
          issuing_country_required: false,
          uploaded: true,
          uploaded_doc_id: 7,
        },
      ],
      shareholder_documents: [],
      disclaimer: null,
    });

    const { result } = renderHook(() =>
      useKybWizard({
        businessId: 13,
        enabled: true,
        kybSummary: { profile: completePendingProfile },
        business: { legal_name: "Acme", country: "KE", registration_number: "R1" },
      }),
    );

    await waitFor(() => expect(result.current.docRows[0]?.uploadedDocId).toBe(7));
    await act(async () => {
      await result.current.replaceDocumentRow(0);
    });
    expect(deleteDocument).toHaveBeenCalledWith(13, 7);
    expect(result.current.docRows[0]?.uploadedDocId).toBeNull();
    expect(result.current.docRows[0]?.submitted).toBe(false);
  });
});

describe("useKybWizard keeps progress across reloads", () => {
  const business = { legal_name: "Acme", country: "KE", registration_number: "R1" };

  it("creates the profile from the first screen's answers when none exists yet", async () => {
    summary.mockResolvedValue({ profile: null });
    createProfile.mockResolvedValue({});
    const { result } = renderHook(() => useKybWizard({ businessId: 3, enabled: true, kybSummary: null, business }));
    await waitFor(() => expect(summary).toHaveBeenCalled());
    act(() => {
      result.current.patchDraft({ businessType: "LimitedCompany", incorporationDate: "2020-01-15" });
    });
    let ok = false;
    await act(async () => {
      ok = await result.current.saveProgress("business");
    });
    expect(ok).toBe(true);
    expect(createProfile).toHaveBeenCalledTimes(1);
    const [, body] = createProfile.mock.calls[0];
    expect(body).toMatchObject({ legal_name: "Acme", registration_number: "R1", business_type: "LimitedCompany", incorporation_date: "2020-01-15" });
    expect(body).not.toHaveProperty("associates");
    expect(body).not.toHaveProperty("registered_address");
  });

  it("patches only the address when the address screen is saved", async () => {
    const { result } = renderHook(() =>
      useKybWizard({ businessId: 1, enabled: true, kybSummary: { profile: completePendingProfile }, business }),
    );
    await waitFor(() => expect(result.current.resumeVersion).toBeGreaterThan(0));
    await act(async () => {
      await result.current.saveProgress("address");
    });
    const [, body] = patchProfile.mock.calls.at(-1)!;
    expect(Object.keys(body)).toEqual(["registered_address"]);
    expect(body.registered_address).toMatchObject({ street: "1 Main", city: "Nairobi", country: "KE" });
  });

  it("saves activity before leaving step 1", async () => {
    const { result } = renderHook(() =>
      useKybWizard({ businessId: 1, enabled: true, kybSummary: { profile: completePendingProfile }, business }),
    );
    await waitFor(() => expect(result.current.resumeVersion).toBeGreaterThan(0));
    act(() => {
      result.current.backStep();
    });
    await act(async () => {
      await result.current.nextStep();
    });
    expect(patchProfile).toHaveBeenCalledWith(1, expect.objectContaining({ industry: "Fintech", source_of_funds: "Revenue" }));
    expect(result.current.step).toBe(2);
  });

  it("stays put and shows the backend's message when a save fails", async () => {
    patchProfile.mockRejectedValue(new ApiRequestError("Registration number 'R1' is already registered to another business.", 409));
    const { result } = renderHook(() =>
      useKybWizard({ businessId: 1, enabled: true, kybSummary: { profile: completePendingProfile }, business }),
    );
    await waitFor(() => expect(result.current.resumeVersion).toBeGreaterThan(0));
    let ok = true;
    await act(async () => {
      ok = await result.current.saveProgress("business");
    });
    expect(ok).toBe(false);
    expect(result.current.error).toMatch(/already registered/);
  });

  it("puts the backend's field reasons on the fields, and clears one when it's edited", async () => {
    patchProfile.mockRejectedValueOnce(
      new ApiRequestError("Validation error", 422, {
        errors: [{ loc: "body.website", msg: "Value error, Website must be a full URL, e.g. https://company.com." }],
      }),
    );
    const { result } = renderHook(() =>
      useKybWizard({ businessId: 1, enabled: true, kybSummary: { profile: completePendingProfile }, business }),
    );
    await waitFor(() => expect(result.current.resumeVersion).toBeGreaterThan(0));
    await act(async () => {
      await result.current.saveProgress("activity");
    });
    expect(result.current.error).toBe("Website: Website must be a full URL, e.g. https://company.com.");
    expect(result.current.serverFieldErrors).toEqual({ website: "Website must be a full URL, e.g. https://company.com." });
    act(() => {
      result.current.patchDraft({ website: "https://acme.co.ke" });
    });
    expect(result.current.serverFieldErrors).toEqual({});
  });

  it("restores answers typed before a reload, without storing ID numbers", async () => {
    const saved = profileDraftFromSummary({ profile: completePendingProfile as never }, business);
    saveLocalKybDraft(1, {
      ...saved,
      industry: "Freight forwarding",
      associates: [{ ...saved.associates[0], firstName: "Janet", idNumber: "SHOULD-NOT-STORE" }],
    });
    expect(window.sessionStorage.getItem("mboka:kyb-draft:1")).not.toContain("SHOULD-NOT-STORE");

    const { result } = renderHook(() =>
      useKybWizard({ businessId: 1, enabled: true, kybSummary: { profile: completePendingProfile }, business }),
    );
    await waitFor(() => expect(result.current.resumeVersion).toBeGreaterThan(0));
    expect(result.current.draft.industry).toBe("Freight forwarding");
    expect(result.current.draft.associates[0].firstName).toBe("Janet");
    // The ID number comes back from the backend, never from the browser copy.
    expect(result.current.draft.associates[0].idNumber).toBe("A1234567");
  });

  it("forgets the browser copy once submitted", async () => {
    const { result } = renderHook(() =>
      useKybWizard({ businessId: 1, enabled: true, kybSummary: { profile: completePendingProfile }, business }),
    );
    await waitFor(() => expect(result.current.resumeVersion).toBeGreaterThan(0));
    await waitFor(() => expect(loadLocalKybDraft(1)).not.toBeNull());
    act(() => {
      result.current.patchDraft({ attestedAccurate: true });
    });
    // Jump to the submit step: restore lands on 2, so move through docs quickly.
    await act(async () => {
      await result.current.nextStep(); // 2 → 3 (saves profile, prepares docs)
    });
    await act(async () => {
      await result.current.nextStep(); // 3 → 4 (no documents required here)
    });
    await act(async () => {
      await result.current.nextStep(); // submit
    });
    expect(submitForReview).toHaveBeenCalled();
    expect(result.current.submitted).toBe(true);
    expect(loadLocalKybDraft(1)).toBeNull();
  });
});
