import * as React from "react";
import { emptyKybWizardDraft, resizeAssociates, type KybWizardProfileDraft } from "@/lib/services/kyb";
import type { DocumentUploadState } from "@/lib/hooks/useKybWizard";
import type { KybWizardView } from "./types";

const noop = () => {};

export function filledDraft(): KybWizardProfileDraft {
  const d = emptyKybWizardDraft("KE");
  return {
    ...d,
    legalName: "Savanna Logistics Ltd",
    registrationNumber: "PVT-AB12CD3",
    incorporationDate: "2019-03-14",
    businessType: "LimitedCompany",
    taxId: "P051234567X",
    industry: "Logistics",
    website: "https://savanna.example",
    estimatedEmployees: "11-50",
    annualRevenueRange: "100kTo1M",
    sourceOfFunds: "Revenue",
    street: "Mombasa Road, Block C",
    city: "Nairobi",
    postCode: "00100",
    state: "Nairobi County",
    addressCountry: "KE",
    associates: [
      {
        ...d.associates[0],
        id: "owner-1",
        firstName: "Amina",
        lastName: "Otieno",
        dateOfBirth: "1986-07-02",
        email: "amina@savanna.example",
        phoneNumber: "+254712345678",
        ownershipPercentage: "100",
        street: "Riverside Drive 14",
        city: "Nairobi",
        idType: "NationalIDCard",
        idNumber: "23456789",
      },
    ],
  };
}

export function docRows(state: "empty" | "partial" | "done" = "partial"): DocumentUploadState[] {
  const base = (requirementType: string, label: string, helpText: string, category: "business" | "shareholder"): DocumentUploadState => ({
    requirementType,
    label,
    description: label,
    helpText,
    category,
    associateRefId: category === "shareholder" ? "owner-1" : undefined,
    issuingCountryRequired: category === "shareholder",
    file: null,
    uploadedDocId: null,
    downloadable: false,
    submitted: false,
    uploading: false,
    error: "",
  });
  const rows = [
    base("certificate_of_incorporation", "Certificate of incorporation", "The certificate you got when the business was registered.", "business"),
    base("memorandum_of_association", "Memorandum of association", "Your memorandum and articles of association, bylaws or operating agreement.", "business"),
    base("proof_of_address", "Proof of business address", "A utility bill or bank letter showing the business address, from the last 3 months.", "business"),
    base("identity", "Photo ID", "A passport, national ID or driver’s licence. Make sure all four corners are visible.", "shareholder"),
    base("address", "Proof of home address", "A utility bill or bank statement showing their home address, from the last 3 months.", "shareholder"),
  ];
  if (state === "empty") return rows;
  if (state === "done") return rows.map((r, i) => ({ ...r, submitted: true, uploadedDocId: i + 1, downloadable: true }));
  return rows.map((r, i) =>
    i === 0
      ? { ...r, submitted: true, uploadedDocId: 1, downloadable: true }
      : i === 1
        ? { ...r, uploading: true, file: new File(["x"], "memorandum.pdf") }
        : i === 2
          ? { ...r, file: new File(["x"], "kplc-bill.jpg"), error: "This file is over 4 MB. Compress it or scan at a lower resolution, then try again." }
          : r,
  );
}

export function fakeWizard(over: Partial<KybWizardView> = {}): KybWizardView {
  return {
    step: 1,
    draft: emptyKybWizardDraft("KE"),
    patchDraft: noop,
    patchAssociate: noop,
    setUboCount: noop,
    error: "",
    busy: false,
    docRows: [],
    setDocumentFile: noop,
    uploadDocumentRow: async () => true,
    openDocument: async () => {},
    replaceDocumentRow: async () => true,
    docsComplete: false,
    docsUploading: false,
    submitted: false,
    submitOutcome: "submitted",
    registeredPostalRequired: true,
    nextStep: async () => {},
    backStep: noop,
    saveProgress: async () => true,
    resumeVersion: 0,
    serverFieldErrors: {},
    ...over,
  };
}

/**
 * A working in-memory wizard for stories: edits stick, Continue/Back move
 * between steps, and picked files "upload" after a short delay. Rows that
 * start out uploading finish the same way, so nothing stays stuck.
 */
export function useFakeWizard(initial: Partial<KybWizardView> & { keepLoading?: boolean } = {}): KybWizardView {
  const { keepLoading, ...over } = initial;
  const base = fakeWizard(over);
  const [step, setStep] = React.useState(base.step);
  const [draft, setDraft] = React.useState(base.draft);
  const [submitted, setSubmitted] = React.useState(base.submitted);
  const [error, setError] = React.useState(base.error);
  const [rows, setRows] = React.useState(base.docRows);

  const finishUpload = React.useCallback((index: number, file: File) => {
    setRows((rs) => rs.map((r, i) => (i === index ? { ...r, file, uploading: true, error: "", submitted: false } : r)));
    window.setTimeout(() => {
      setRows((rs) =>
        rs.map((r, i) =>
          i === index ? { ...r, uploading: false, submitted: true, uploadedDocId: 100 + i, downloadable: true } : r,
        ),
      );
    }, 900);
  }, []);

  // Rows that start mid-upload complete shortly after mount.
  React.useEffect(() => {
    rows.forEach((r, i) => {
      if (r.uploading && r.file) finishUpload(i, r.file);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount only
  }, []);

  // Arriving at documents with no checklist: "load" one (unless the story wants loading/failure).
  React.useEffect(() => {
    if (step !== 3 || rows.length || keepLoading || error) return;
    const t = window.setTimeout(() => setRows(docRows("empty")), 600);
    return () => window.clearTimeout(t);
  }, [step, rows.length, keepLoading, error]);

  return {
    ...base,
    step,
    draft,
    submitted,
    error,
    docRows: rows,
    docsComplete: rows.length > 0 && rows.every((r) => r.submitted),
    docsUploading: rows.some((r) => r.uploading),
    patchDraft: (patch) => setDraft((d) => ({ ...d, ...patch })),
    patchAssociate: (i, patch) =>
      setDraft((d) => ({ ...d, associates: d.associates.map((a, j) => (j === i ? { ...a, ...patch } : a)) })),
    setUboCount: (n) =>
      setDraft((d) => ({
        ...d,
        associates: resizeAssociates(d.associates, n, d.addressCountry || d.country || "KE"),
      })),
    setDocumentFile: (i, file) => {
      if (file) finishUpload(i, file);
    },
    uploadDocumentRow: async (i, file) => {
      const f = file ?? rows[i]?.file;
      if (f) finishUpload(i, f);
      return true;
    },
    replaceDocumentRow: async (i) => {
      setRows((rs) => rs.map((r, j) => (j === i ? { ...r, file: null, uploadedDocId: null, submitted: false, error: "" } : r)));
      return true;
    },
    nextStep: async () => {
      setError("");
      if (step === 4) setSubmitted(true);
      else setStep((s) => (s + 1) as KybWizardView["step"]);
    },
    backStep: () => {
      setError("");
      setStep((s) => Math.max(1, s - 1) as KybWizardView["step"]);
    },
  };
}
