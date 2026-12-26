import {
  apiDownloadBlob,
  apiEnvelope,
  apiUpload,
  type RequestOptions,
} from "@/lib/apiClient";
import { isValidIsoCountryCode } from "@/lib/data/isoCountries";
import { newIdempotencyKey } from "@/lib/services/orders";
import { parseKybError } from "./kybErrors";
import { businessNameProblem, cleanPhone, identifierProblem, phoneProblem, websiteProblem } from "./kybFieldQuality";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** E.164 as the backend checks it: + then 8–15 digits, first digit non-zero. */
const E164_RE = /^\+[1-9]\d{7,14}$/;
const NAME_RE = /^[\p{L}][\p{L}\s'.-]{0,78}$/u;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Normalize common DOB inputs to YYYY-MM-DD, or null if unparseable. */
export function normalizeDateOfBirth(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  let y: number, m: number, d: number;
  const iso = value.match(ISO_DATE_RE);
  if (iso) {
    y = Number(iso[1]);
    m = Number(iso[2]);
    d = Number(iso[3]);
  } else {
    const slash = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    if (!slash) return null;
    // Prefer DD/MM/YYYY (common outside US); calendar check rejects impossible dates.
    d = Number(slash[1]);
    m = Number(slash[2]);
    y = Number(slash[3]);
  }
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function ageYearsUtc(isoDate: string, now = new Date()): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  let age = now.getUTCFullYear() - y;
  const month = now.getUTCMonth() + 1;
  const day = now.getUTCDate();
  if (month < m || (month === m && day < d)) age -= 1;
  return age;
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}


/** One readable line for a failed KYB request (see parseKybError for field-level detail). */
export function formatKybServiceError(err: unknown): string {
  return parseKybError(err).message;
}

export type KybStatus = "pending" | "submitted" | "approved" | "rejected" | "expired";

export type BusinessType =
  | "SoleTrader"
  | "LimitedCompany"
  | "LimitedLiabilityCompany"
  | "Partnership"
  | "NonProfit"
  | "Other";

export type EmployeeRange = "1-10" | "11-50" | "51-200" | "201-1000" | "1000+";
export type AnnualRevenueRange = "LessThan100k" | "100kTo1M" | "1MTo10M" | "MoreThan10M";
export type SourceOfFunds = "Revenue" | "Investment" | "Loans" | "Grants" | "Other";

export type BusinessAddress = {
  street: string;
  street2?: string | null;
  city: string;
  /** Required on registered_address (vault / partner customers requirements). */
  post_code?: string | null;
  state?: string | null;
  country: string;
};

export type AssociateIdentity = {
  issuing_country: string;
  id_type: "Passport" | "NationalIDCard" | "DrivingLicense" | "ResidencePermit";
  id_number: string;
  issued_date?: string | null;
  expiry_date?: string | null;
};

export type AssociateInput = {
  id: string;
  relationship_types: ("UBO" | "Representative" | "Director" | "Shareholder")[];
  full_name: { first_name: string; last_name: string };
  date_of_birth: string;
  email?: string | null;
  phone_number?: string | null;
  tax_residence_country?: string | null;
  /** Nigeria Bank Verification Number — required when tax_residence_country is NG. */
  bvn?: string | null;
  /** Nigeria National Identity Number — required when tax_residence_country is NG. */
  nin?: string | null;
  residential_address?: BusinessAddress | null;
  identities?: AssociateIdentity[];
  ubo?: { ownership_percentage: number } | null;
};

export type KybProfileInput = {
  legal_name?: string | null;
  registration_number?: string | null;
  country?: string | null;
  tax_id?: string | null;
  business_type?: BusinessType | null;
  industry?: string | null;
  website?: string | null;
  estimated_employees?: EmployeeRange | null;
  annual_revenue_range?: AnnualRevenueRange | null;
  source_of_funds?: SourceOfFunds | null;
  incorporation_date?: string | null;
  registered_address?: BusinessAddress | null;
  associates?: AssociateInput[] | null;
};

export type KybReviewFindingItem = {
  key: string;
  label?: string;
  result: "pass" | "fail";
  reason?: string | null;
};

export type KybReviewFindings = {
  items: KybReviewFindingItem[];
  summary?: string | null;
};

export type KybProfile = KybProfileInput & {
  business_id?: number;
  kyb_status?: KybStatus;
  submitted_at?: string | null;
  reviewed_at?: string | null;
  reviewer_notes?: string | null;
  review_findings?: KybReviewFindings | null;
  registered_address?: BusinessAddress | null;
  associates?: AssociateInput[] | null;
};

export type KybSummary = { profile: KybProfile | null };

export type KybRequiredDocument = {
  type: string;
  category: "business" | "shareholder";
  label: string;
  description?: string;
  help_text?: string;
  requires_associate_ref_id: boolean;
  issuing_country_required: boolean;
  uploaded: boolean;
  uploaded_doc_id?: number | null;
};

export type KybDocumentRequirements = {
  provider: "customer_vault" | "international_ramp";
  corridor: string | null;
  business_documents: KybRequiredDocument[];
  shareholder_documents: KybRequiredDocument[];
  required_fields?: string[];
  conditional_fields?: Record<string, unknown>[];
  package_notes?: string | null;
  /** From GET /partner/customers/requirements via Mboka (e.g. registered_address). */
  field_shapes?: Record<string, unknown> | null;
  disclaimer: string | null;
};

/** True when vault field_shapes mark registered postal required (default: required). */
export function isRegisteredPostalRequired(
  requirements?: KybDocumentRequirements | null,
): boolean {
  const shapes = requirements?.field_shapes;
  if (!shapes || typeof shapes !== "object") return true;
  const addr = shapes.registered_address;
  if (!addr || typeof addr !== "object") return true;
  const postal = (addr as Record<string, unknown>).postal_code;
  if (postal == null) return true;
  const text = String(postal).toLowerCase();
  return !text.includes("optional");
}

export type KybInitiateResult = {
  provider: "customer_vault" | "international_ramp" | "noah";
  kyb_status: KybStatus;
  document_requirements: KybDocumentRequirements | null;
};

export type KybDocument = {
  id: number;
  document_type: string;
  provider_document_type: string;
  label?: string;
  issuing_country?: string | null;
  associate_ref_id?: string | null;
  is_active: boolean;
  downloadable?: boolean;
  content_path?: string | null;
};

export type KybDocumentList = { documents: KybDocument[] };

export type KybStatusResult = {
  kyb_status: KybStatus;
  profile_exists: boolean;
  submitted_at?: string | null;
  reviewed_at?: string | null;
  reviewer_notes?: string | null;
  review_findings?: KybReviewFindings | null;
};

/** Keep only pass/fail checklist items from KYB profile payload. */
export function normalizeKybReviewFindings(
  raw: unknown,
): KybReviewFindings | null {
  if (!raw || typeof raw !== "object") return null;
  const itemsIn = (raw as { items?: unknown }).items;
  if (!Array.isArray(itemsIn)) return null;
  const items: KybReviewFindingItem[] = [];
  for (const entry of itemsIn) {
    if (!entry || typeof entry !== "object") continue;
    const key = String((entry as { key?: unknown }).key || "").trim();
    const result = String((entry as { result?: unknown }).result || "")
      .trim()
      .toLowerCase();
    if (!key || (result !== "pass" && result !== "fail")) continue;
    const label = (entry as { label?: unknown }).label;
    const reason = (entry as { reason?: unknown }).reason;
    items.push({
      key,
      label: typeof label === "string" && label.trim() ? label.trim() : key,
      result,
      reason: typeof reason === "string" && reason.trim() ? reason.trim() : null,
    });
  }
  return items.length ? { items } : null;
}

export type KybShareholderList = { shareholders: Record<string, unknown>[] };

export const BUSINESS_TYPE_OPTIONS: { value: BusinessType; label: string }[] = [
  { value: "SoleTrader", label: "Sole trader" },
  { value: "LimitedCompany", label: "Limited company" },
  { value: "LimitedLiabilityCompany", label: "LLC" },
  { value: "Partnership", label: "Partnership" },
  { value: "NonProfit", label: "Non-profit" },
  { value: "Other", label: "Other" },
];

export const EMPLOYEE_RANGE_OPTIONS: { value: EmployeeRange; label: string }[] = [
  { value: "1-10", label: "1–10" },
  { value: "11-50", label: "11–50" },
  { value: "51-200", label: "51–200" },
  { value: "201-1000", label: "201–1,000" },
  { value: "1000+", label: "1,000+" },
];

export const REVENUE_RANGE_OPTIONS: { value: AnnualRevenueRange; label: string }[] = [
  { value: "LessThan100k", label: "Under $100k" },
  { value: "100kTo1M", label: "$100k – $1M" },
  { value: "1MTo10M", label: "$1M – $10M" },
  { value: "MoreThan10M", label: "Over $10M" },
];

export const SOURCE_OF_FUNDS_OPTIONS: { value: SourceOfFunds; label: string }[] = [
  { value: "Revenue", label: "Revenue" },
  { value: "Investment", label: "Investment" },
  { value: "Loans", label: "Loans" },
  { value: "Grants", label: "Grants" },
  { value: "Other", label: "Other" },
];

export type KybTierDisplay = { label: string; color: string; soft: string };

const KYB_TIER_DISPLAY: Record<KybStatus, KybTierDisplay> = {
  approved: { label: "Verified", color: "var(--indigo-text)", soft: "var(--indigo-tint)" },
  submitted: { label: "In review", color: "var(--amber)", soft: "var(--amber-tint)" },
  rejected: { label: "Action needed", color: "var(--red)", soft: "var(--red-tint)" },
  expired: { label: "Expired", color: "var(--red)", soft: "var(--red-tint)" },
  /** Vault `incomplete` maps to pending — profile/docs may still be open. */
  pending: { label: "Not submitted", color: "var(--muted)", soft: "var(--surface2)" },
};

export type KybStatusPresentation = KybTierDisplay & {
  headline: string;
};

const KYB_STATUS_PRESENTATION: Record<KybStatus, KybStatusPresentation> = {
  approved: {
    ...KYB_TIER_DISPLAY.approved,
    headline: "Business verified",
  },
  submitted: {
    ...KYB_TIER_DISPLAY.submitted,
    headline: "Verification in review",
  },
  rejected: {
    ...KYB_TIER_DISPLAY.rejected,
    headline: "More information needed",
  },
  expired: {
    ...KYB_TIER_DISPLAY.expired,
    headline: "Verification expired",
  },
  pending: {
    ...KYB_TIER_DISPLAY.pending,
    headline: "Submit business verification",
  },
};

export function kybStatusPresentation(
  status: string | null | undefined,
): KybStatusPresentation {
  if (status == null || status === "") {
    return {
      label: "…",
      color: "var(--muted)",
      soft: "var(--surface2)",
      headline: "Business verification",
    };
  }
  return (
    KYB_STATUS_PRESENTATION[(status as KybStatus) || "pending"] ??
    KYB_STATUS_PRESENTATION.pending
  );
}

/** Human labels for Mboka / vault document type keys. */
export const KYB_DOCUMENT_TYPE_LABELS: Record<string, string> = {
  certificate_of_incorporation: "Certificate of incorporation",
  memorandum_of_association: "Memorandum of association",
  proof_of_address: "Proof of business address",
  identity: "Photo ID",
  address: "Proof of home address",
  power_of_attorney: "Power of attorney",
  corporate_structure: "Corporate structure",
  director_structure: "Director structure",
  bank_statement: "Bank statement",
  tax_registration: "Tax registration",
  passport_front: "Passport (front)",
  passport_back: "Passport (back)",
  national_id_front: "National ID (front)",
  national_id_back: "National ID (back)",
  drivers_license_front: "Driver's license (front)",
  drivers_license_back: "Driver's license (back)",
  other: "Other document",
};

export const KYB_DOCUMENT_TYPE_HELP: Record<string, string> = {
  certificate_of_incorporation:
    "The certificate you got when the business was registered.",
  memorandum_of_association:
    "Your memorandum and articles of association, bylaws or operating agreement.",
  proof_of_address:
    "A utility bill or bank letter showing the business address, from the last 3 months.",
  identity: "A passport, national ID or driver’s licence. Make sure all four corners are visible.",
  address: "A utility bill or bank statement showing their home address, from the last 3 months.",
};

export function labelForDocumentType(type: string): string {
  const key = type.trim().toLowerCase();
  return KYB_DOCUMENT_TYPE_LABELS[key] ?? key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function helpForDocumentType(type: string, fallback?: string | null): string {
  const key = type.trim().toLowerCase();
  return (fallback && fallback.trim()) || KYB_DOCUMENT_TYPE_HELP[key] || `Upload a clear PDF, JPEG, or PNG for ${labelForDocumentType(key).toLowerCase()}.`;
}

export function kybTierDisplay(status: string | null | undefined): KybTierDisplay {
  return KYB_TIER_DISPLAY[(status as KybStatus) || "pending"] ?? KYB_TIER_DISPLAY.pending;
}

export function isKybApproved(status: string | null | undefined): boolean {
  return status === "approved";
}

/** Profile/docs still open — vault `incomplete` → Mboka `pending`. */
export function isKybInProgress(status: string | null | undefined): boolean {
  return status === "pending";
}

export function isStatusOnlyKybSummary(
  summary: { profile?: Record<string, unknown> | null } | null | undefined,
): boolean {
  const profile = summary?.profile;
  if (!profile || typeof profile !== "object") return false;
  const keys = Object.keys(profile).filter((k) => profile[k] != null && profile[k] !== "");
  return keys.length > 0 && keys.every((k) => k === "kyb_status");
}

/** Merge bootstrap/login status stubs into a full /auth/me KYB summary without wiping fields. */
export function mergeKybSummaryCache(
  previous: { profile?: Record<string, unknown> | null } | null | undefined,
  incoming: { profile?: Record<string, unknown> | null } | null | undefined,
): { profile?: Record<string, unknown> | null } | null {
  if (incoming == null) return previous ?? null;
  if (!previous?.profile) return incoming;
  if (isStatusOnlyKybSummary(incoming)) {
    const status = incoming.profile?.kyb_status;
    return {
      profile: {
        ...previous.profile,
        ...(status != null ? { kyb_status: status } : {}),
      },
    };
  }
  return incoming;
}

/** Final submit done — vault `pending_review` → Mboka `submitted`. */
export function isKybInReview(status: string | null | undefined): boolean {
  return status === "submitted";
}

export function canOpenKybWizard(status: string | null | undefined): boolean {
  return status === "pending" || status === "rejected" || status === "expired";
}

export function describeKybStatus(status: string | null | undefined): string {
  return kybTierDisplay(status).label;
}

/** Longer user-facing copy for the verification screen / banners. */
export function describeKybStatusDetail(
  status: string | null | undefined,
  reviewerNotes?: string | null,
): string {
  if (status == null || status === "") {
    return "Checking your verification status…";
  }
  switch (status) {
    case "approved":
      return "Compliance approved your business. Accounts and transfers are unlocked.";
    case "submitted":
      return "You already submitted once. Compliance is reviewing your package — hang tight.";
    case "rejected":
      return reviewerNotes?.trim()
        ? "Compliance couldn’t approve this package yet. Review their notes below, update what’s missing, then resubmit."
        : "Compliance couldn’t approve this package yet. Update the requested details and resubmit.";
    case "expired":
      return "Your previous verification session expired. Start again with fresh documents.";
    case "pending":
    default:
      return "One submission covers your business profile, beneficial owner, and required documents.";
  }
}

/** Fresh Idempotency-Key for KYB initiate / submit / document mutations. */
export function newKybIdempotencyKey(): string {
  return newIdempotencyKey();
}

function idempotencyHeaders(key?: string): RequestOptions | undefined {
  return key ? { headers: { "Idempotency-Key": key } } : undefined;
}

export type InferWizardStartStepInput = {
  profile?: KybProfile | Record<string, unknown> | null;
  business?: { legal_name?: string | null; country?: string; registration_number?: string | null } | null;
  hasDocumentRequirements?: boolean;
  hasUploadedDocuments?: boolean;
};

/**
 * Restore wizard step from an existing pending profile.
 * Address+associates → 2; known requirements / uploaded docs → 3.
 * Legal name / registration often live on the business row, not the KYB profile.
 */
export function inferWizardStartStep(input: InferWizardStartStepInput): 1 | 2 | 3 {
  const profile = input.profile as KybProfile | null | undefined;
  if (!profile && !input.business) return 1;

  const legalName =
    String(profile?.legal_name || input.business?.legal_name || "").trim();
  const registration =
    String(profile?.registration_number || input.business?.registration_number || "").trim();
  const hasBusinessBasics = !!(legalName && registration && profile?.business_type);
  // Business details and activity are both step 1; resume there until activity is saved too.
  const hasActivity = !!(
    String(profile?.industry || "").trim() &&
    String(profile?.website || "").trim() &&
    profile?.source_of_funds
  );
  if (!hasBusinessBasics || !hasActivity) return 1;

  const addr = profile?.registered_address;
  const hasAddress = !!(addr && String(addr.street || "").trim() && String(addr.city || "").trim());
  const associates = profile?.associates ?? [];
  const hasAssociates =
    Array.isArray(associates) &&
    associates.some((a) => String(a?.full_name?.first_name || "").trim());

  if (!hasAddress || !hasAssociates) return 2;

  if (input.hasDocumentRequirements || input.hasUploadedDocuments) return 3;
  return 2;
}

/** Stable UUID v4-ish id for a new associate row. */
export function newAssociateId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `assoc-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export type KybWizardAssociateDraft = {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  email: string;
  phoneNumber: string;
  ownershipPercentage: string;
  country: string;
  street: string;
  street2: string;
  city: string;
  postCode: string;
  state: string;
  /** Government ID for vault officers[].identity_document */
  idType: AssociateIdentity["id_type"] | "";
  idNumber: string;
  /** Required when tax residence / nationality is NG (vault officers[].bvn). */
  bvn: string;
  /** Required when tax residence / nationality is NG (vault officers[].nin). */
  nin: string;
};

export type KybWizardProfileDraft = {
  legalName: string;
  registrationNumber: string;
  country: string;
  taxId: string;
  incorporationDate: string;
  businessType: BusinessType | "";
  industry: string;
  website: string;
  estimatedEmployees: EmployeeRange | "";
  annualRevenueRange: AnnualRevenueRange | "";
  sourceOfFunds: SourceOfFunds | "";
  street: string;
  street2: string;
  city: string;
  postCode: string;
  state: string;
  addressCountry: string;
  /** Required when UBO ownership sums to less than 100%. */
  ownershipRemainderNote: string;
  associates: KybWizardAssociateDraft[];
  /** Step 4 attestation — must be true before submit. */
  attestedAccurate: boolean;
};

/** Compliance: UBO = ≥25% ownership. Cap the wizard at a practical count. */
export const KYB_MIN_UBO_OWNERSHIP = 25;
export const KYB_MAX_UBOS = 5;
/**
 * Vercel serverless proxy (`/api/mboka`) hard-caps request bodies at 4.5 MB
 * (`FUNCTION_PAYLOAD_TOO_LARGE`). Keep under that with headroom for multipart
 * framing. Mboka/R2 still allow 10 MB once uploads bypass this hop.
 */
export const KYB_MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
export const KYB_ALLOWED_DOCUMENT_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
]);

export function emptyAssociateDraft(defaultCountry = "KE"): KybWizardAssociateDraft {
  return {
    id: newAssociateId(),
    firstName: "",
    lastName: "",
    dateOfBirth: "",
    email: "",
    phoneNumber: "",
    ownershipPercentage: "",
    country: defaultCountry,
    street: "",
    street2: "",
    city: "",
    postCode: "",
    state: "",
    idType: "",
    idNumber: "",
    bvn: "",
    nin: "",
  };
}

export function emptyKybWizardDraft(defaultCountry = "KE"): KybWizardProfileDraft {
  return {
    legalName: "",
    registrationNumber: "",
    country: defaultCountry,
    taxId: "",
    incorporationDate: "",
    businessType: "",
    industry: "",
    website: "",
    estimatedEmployees: "",
    annualRevenueRange: "",
    sourceOfFunds: "",
    street: "",
    street2: "",
    city: "",
    postCode: "",
    state: "",
    addressCountry: defaultCountry,
    ownershipRemainderNote: "",
    associates: [emptyAssociateDraft(defaultCountry)],
    attestedAccurate: false,
  };
}

/** Grow/shrink the associates list when the user picks UBO count. */
export function resizeAssociates(
  associates: KybWizardAssociateDraft[],
  count: number,
  defaultCountry: string,
): KybWizardAssociateDraft[] {
  const n = Math.max(1, Math.min(KYB_MAX_UBOS, Math.floor(count) || 1));
  if (associates.length === n) return associates;
  if (associates.length > n) return associates.slice(0, n);
  const next = [...associates];
  while (next.length < n) {
    next.push(emptyAssociateDraft(defaultCountry));
  }
  return next;
}

export function profileDraftFromSummary(
  summary: KybSummary | null | undefined,
  business?: { legal_name?: string | null; country?: string; registration_number?: string | null } | null,
): KybWizardProfileDraft {
  const draft = emptyKybWizardDraft(business?.country || "KE");
  const profile = summary?.profile;
  if (!profile) {
    if (business?.legal_name) draft.legalName = business.legal_name;
    if (business?.registration_number) draft.registrationNumber = business.registration_number;
    if (business?.country) draft.country = business.country;
    return draft;
  }
  draft.legalName = (profile.legal_name as string) || business?.legal_name || "";
  draft.registrationNumber = (profile.registration_number as string) || business?.registration_number || "";
  draft.country = (profile.country as string) || business?.country || draft.country;
  draft.taxId = (profile.tax_id as string) || "";
  draft.incorporationDate = (profile.incorporation_date as string) || "";
  draft.businessType = (profile.business_type as BusinessType) || "";
  draft.industry = (profile.industry as string) || "";
  draft.website = (profile.website as string) || "";
  draft.estimatedEmployees = (profile.estimated_employees as EmployeeRange) || "";
  draft.annualRevenueRange = (profile.annual_revenue_range as AnnualRevenueRange) || "";
  draft.sourceOfFunds = (profile.source_of_funds as SourceOfFunds) || "";
  const addr = profile.registered_address as BusinessAddress | null | undefined;
  if (addr) {
    draft.street = addr.street || "";
    draft.street2 = addr.street2 || "";
    draft.city = addr.city || "";
    draft.postCode = addr.post_code || "";
    draft.state = addr.state || "";
    draft.addressCountry = addr.country || draft.addressCountry;
  }
  const associates = (profile.associates as AssociateInput[] | null | undefined) ?? [];
  if (associates.length > 0) {
    draft.associates = associates.slice(0, KYB_MAX_UBOS).map((a) => {
      const ra = a.residential_address;
      const identity = Array.isArray(a.identities) && a.identities[0] ? a.identities[0] : null;
      return {
        id: a.id || newAssociateId(),
        firstName: a.full_name?.first_name || "",
        lastName: a.full_name?.last_name || "",
        dateOfBirth: a.date_of_birth || "",
        email: a.email || "",
        phoneNumber: a.phone_number || "",
        ownershipPercentage: a.ubo?.ownership_percentage != null ? String(a.ubo.ownership_percentage) : "",
        country: a.tax_residence_country || ra?.country || draft.country,
        street: ra?.street || "",
        street2: ra?.street2 || "",
        city: ra?.city || "",
        postCode: ra?.post_code || "",
        state: ra?.state || "",
        idType: (identity?.id_type as KybWizardAssociateDraft["idType"]) || "",
        idNumber: identity?.id_number || "",
        bvn: a.bvn || "",
        nin: a.nin || "",
      };
    });
  }
  return draft;
}

export function validateBusinessStep(draft: KybWizardProfileDraft): string | null {
  if (!draft.legalName.trim() || draft.legalName.trim().length < 2) {
    return "Legal business name is required.";
  }
  const nameProblem = businessNameProblem(draft.legalName);
  if (nameProblem) return nameProblem;
  if (!draft.registrationNumber.trim()) return "Registration number is required.";
  const regProblem = identifierProblem(draft.registrationNumber, "registration number");
  if (regProblem) return regProblem;
  if (draft.taxId.trim()) {
    const taxProblem = identifierProblem(draft.taxId, "tax ID");
    if (taxProblem) return taxProblem;
  }
  if (!isValidIsoCountryCode(draft.country)) {
    return "Select a valid business country from the list.";
  }
  if (draft.country.trim().toUpperCase() === "US" && !draft.taxId.trim()) {
    return "Tax ID (EIN) is required for US-incorporated businesses.";
  }
  const incorporationDate = normalizeDateOfBirth(draft.incorporationDate);
  if (!incorporationDate) {
    return "Incorporation date is required (use the date picker).";
  }
  const incorpYear = Number(incorporationDate.slice(0, 4));
  const thisYear = new Date().getUTCFullYear();
  if (incorpYear < 1900 || incorpYear > thisYear) {
    return "Incorporation date year looks invalid.";
  }
  if (!draft.businessType) return "Choose a business type.";
  if (!draft.industry.trim()) return "Industry is required.";
  if (!draft.website.trim()) {
    return "A real business website is required (https://…).";
  }
  if (!isValidHttpUrl(draft.website) || !draft.website.trim().toLowerCase().startsWith("https://")) {
    return "Website must be a valid URL starting with https://";
  }
  const siteProblem = websiteProblem(draft.website);
  if (siteProblem) return siteProblem;
  if (!draft.sourceOfFunds) return "Select source of funds.";
  return null;
}

export function validateAddressUboStep(
  draft: KybWizardProfileDraft,
  requirements?: KybDocumentRequirements | null,
): string | null {
  if (!draft.street.trim() || draft.street.trim().length < 3) {
    return "Street address is required.";
  }
  if (!draft.city.trim()) return "City is required.";
  if (/^(kenya|nigeria|uganda|ghana|tanzania|south africa)$/i.test(draft.city.trim())) {
    return "City looks like a country name — enter the city (e.g. Nairobi), not the country.";
  }
  if (isRegisteredPostalRequired(requirements) && !draft.postCode.trim()) {
    return "Registered address post code is required.";
  }
  if (!isValidIsoCountryCode(draft.addressCountry)) {
    return "Select a valid address country from the list.";
  }
  if (!draft.associates.length) {
    return "At least one beneficial owner (25%+) is required.";
  }
  if (draft.associates.length > KYB_MAX_UBOS) {
    return `You can list up to ${KYB_MAX_UBOS} beneficial owners.`;
  }

  let ownershipSum = 0;
  for (let i = 0; i < draft.associates.length; i += 1) {
    const associate = draft.associates[i];
    const who =
      draft.associates.length === 1 ? "beneficial owner" : `beneficial owner ${i + 1}`;
    if (!NAME_RE.test(associate.firstName.trim())) {
      return `Enter a valid first name for ${who} (letters only).`;
    }
    if (!NAME_RE.test(associate.lastName.trim())) {
      return `Enter a valid last name for ${who} (letters only).`;
    }
    const dob = normalizeDateOfBirth(associate.dateOfBirth);
    if (!dob) {
      return `Date of birth for ${who} must be a valid calendar date (use the date picker).`;
    }
    const age = ageYearsUtc(dob);
    if (age < 18) return `${who[0].toUpperCase()}${who.slice(1)} must be at least 18 years old.`;
    if (age > 120) return `Check the date of birth for ${who}.`;
    if (!associate.email.trim() || !EMAIL_RE.test(associate.email.trim())) {
      return `A valid email is required for ${who}.`;
    }
    if (!associate.phoneNumber.trim() || !E164_RE.test(cleanPhone(associate.phoneNumber))) {
      return `Phone for ${who} must be E.164 format, e.g. +254700000000.`;
    }
    const ownership = Number(associate.ownershipPercentage);
    if (
      !Number.isFinite(ownership) ||
      ownership < KYB_MIN_UBO_OWNERSHIP ||
      ownership > 100
    ) {
      return `Ownership for ${who} must be a number from ${KYB_MIN_UBO_OWNERSHIP} to 100 (decimals allowed, e.g. 51.5).`;
    }
    ownershipSum += ownership;
    const taxCountry = (associate.country || draft.addressCountry).trim().toUpperCase();
    if (!isValidIsoCountryCode(taxCountry)) {
      return `Select a valid tax residence country for ${who}.`;
    }
    if (!associate.street.trim() || associate.street.trim().length < 3) {
      return `Residential street address is required for ${who}.`;
    }
    if (!associate.city.trim()) {
      return `Residential city is required for ${who}.`;
    }
    if (!associate.idType) {
      return `Select a government ID type for ${who} (passport, national ID, or license).`;
    }
    if (!associate.idNumber.trim() || associate.idNumber.trim().length < 4) {
      return `Enter a valid government ID number for ${who}.`;
    }
    const idProblem = identifierProblem(associate.idNumber, "ID number");
    if (idProblem) return `${idProblem.replace(/\.$/, "")} for ${who}.`;
    if (taxCountry === "NG") {
      const bvn = associate.bvn.replace(/\D/g, "");
      const nin = associate.nin.replace(/\D/g, "");
      if (bvn.length !== 11) {
        return `BVN for ${who} must be 11 digits (required for Nigeria).`;
      }
      if (nin.length !== 11) {
        return `NIN for ${who} must be 11 digits (required for Nigeria).`;
      }
    }
  }
  // Round to avoid float noise (e.g. 51.5 + 48.5).
  ownershipSum = Math.round(ownershipSum * 100) / 100;
  if (ownershipSum > 100) {
    return `Ownership percentages add up to ${ownershipSum}% — total cannot exceed 100%.`;
  }
  if (ownershipSum < 100 && !draft.ownershipRemainderNote.trim()) {
    return `Ownership adds up to ${ownershipSum}%. Explain who holds the remaining ${Math.round((100 - ownershipSum) * 100) / 100}% (e.g. persons under 25%, a trust, or corporate owners).`;
  }
  return null;
}

export function validateSubmitStep(draft: KybWizardProfileDraft): string | null {
  if (!draft.attestedAccurate) {
    return "Confirm the attestation before submitting for review.";
  }
  return null;
}

export function validateProfileDraft(
  draft: KybWizardProfileDraft,
  requirements?: KybDocumentRequirements | null,
): string | null {
  return validateBusinessStep(draft) ?? validateAddressUboStep(draft, requirements);
}

/** The screens of the KYB flow that collect profile fields. */
export type KybFormSection = "business" | "activity" | "address" | "owners";

/**
 * Field → message for one screen, so the UI can show each error under its
 * own field. Keys are draft field names; owner fields are `owners.<i>.<field>`.
 * Mirrors validateBusinessStep / validateAddressUboStep (an empty result for
 * every section means those pass too — kyb.test.ts checks this).
 */
export type KybFieldErrors = Record<string, string>;

export function kybFieldErrors(
  draft: KybWizardProfileDraft,
  section: KybFormSection,
  requirements?: KybDocumentRequirements | null,
  now = new Date(),
): KybFieldErrors {
  const e: KybFieldErrors = {};
  if (section === "business") {
    if (draft.legalName.trim().length < 2) e.legalName = "Enter your business’s legal name.";
    else {
      const p = businessNameProblem(draft.legalName);
      if (p) e.legalName = p;
    }
    if (!draft.registrationNumber.trim()) e.registrationNumber = "Enter your registration number.";
    else {
      const p = identifierProblem(draft.registrationNumber, "registration number");
      if (p) e.registrationNumber = p;
    }
    if (draft.taxId.trim()) {
      const p = identifierProblem(draft.taxId, "tax ID");
      if (p) e.taxId = p;
    }
    if (!isValidIsoCountryCode(draft.country)) e.country = "Choose a country.";
    const inc = normalizeDateOfBirth(draft.incorporationDate);
    if (!inc) {
      e.incorporationDate = draft.incorporationDate.trim()
        ? "Enter a real date."
        : "Enter the date your business was registered.";
    } else {
      const year = Number(inc.slice(0, 4));
      if (year < 1900 || year > now.getUTCFullYear()) e.incorporationDate = "Enter a date that isn’t in the future.";
    }
    if (!draft.businessType) e.businessType = "Choose a business type.";
    if (draft.country.trim().toUpperCase() === "US" && !draft.taxId.trim()) {
      e.taxId = "Enter your EIN. It’s required for US businesses.";
    }
  }
  if (section === "activity") {
    if (!draft.industry.trim()) e.industry = "Tell us what your business does.";
    const site = draft.website.trim();
    if (!site) e.website = "Enter your business website.";
    else if (!isValidHttpUrl(site) || !site.toLowerCase().startsWith("https://")) {
      e.website = "Enter a full address that starts with https://";
    } else {
      const p = websiteProblem(site);
      if (p) e.website = p;
    }
    if (!draft.sourceOfFunds) e.sourceOfFunds = "Choose where your money comes from.";
  }
  if (section === "address") {
    if (draft.street.trim().length < 3) e.street = "Enter the street address.";
    const city = draft.city.trim();
    if (!city) e.city = "Enter the city.";
    else if (/^(kenya|nigeria|uganda|ghana|tanzania|south africa)$/i.test(city)) {
      e.city = "That’s a country. Enter the city, for example Nairobi.";
    }
    if (isRegisteredPostalRequired(requirements) && !draft.postCode.trim()) e.postCode = "Enter the postal code.";
    if (!isValidIsoCountryCode(draft.addressCountry)) e.addressCountry = "Choose a country.";
  }
  if (section === "owners") {
    let sum = 0;
    draft.associates.forEach((a, i) => {
      const k = (f: string) => `owners.${i}.${f}`;
      if (!NAME_RE.test(a.firstName.trim())) e[k("firstName")] = "Enter a first name (letters only).";
      if (!NAME_RE.test(a.lastName.trim())) e[k("lastName")] = "Enter a last name (letters only).";
      const dob = normalizeDateOfBirth(a.dateOfBirth);
      if (!dob) e[k("dateOfBirth")] = a.dateOfBirth.trim() ? "Enter a real date." : "Enter their date of birth.";
      else {
        const age = ageYearsUtc(dob, now);
        if (age < 18) e[k("dateOfBirth")] = "Owners must be 18 or older.";
        else if (age > 120) e[k("dateOfBirth")] = "Check the year.";
      }
      if (!EMAIL_RE.test(a.email.trim())) e[k("email")] = "Enter a valid email address.";
      const phone = phoneProblem(a.phoneNumber);
      if (phone) e[k("phoneNumber")] = phone;
      const own = Number(a.ownershipPercentage);
      if (!a.ownershipPercentage.trim() || !Number.isFinite(own) || own < KYB_MIN_UBO_OWNERSHIP || own > 100) {
        e[k("ownershipPercentage")] = `Enter a number from ${KYB_MIN_UBO_OWNERSHIP} to 100.`;
      } else sum += own;
      const tax = (a.country || draft.addressCountry).trim().toUpperCase();
      if (!isValidIsoCountryCode(tax)) e[k("country")] = "Choose a country.";
      if (!a.idType) e[k("idType")] = "Choose an ID type.";
      if (a.idNumber.trim().length < 4) e[k("idNumber")] = "Enter the ID number.";
      else {
        const p = identifierProblem(a.idNumber, "ID number");
        if (p) e[k("idNumber")] = p;
      }
      if (tax === "NG") {
        if (a.bvn.replace(/\D/g, "").length !== 11) e[k("bvn")] = "BVN is 11 digits.";
        if (a.nin.replace(/\D/g, "").length !== 11) e[k("nin")] = "NIN is 11 digits.";
      }
      if (a.street.trim().length < 3) e[k("street")] = "Enter their street address.";
      if (!a.city.trim()) e[k("city")] = "Enter their city.";
    });
    sum = Math.round(sum * 100) / 100;
    if (sum > 100) e.ownershipTotal = `Ownership adds up to ${sum}%. It can’t be more than 100%.`;
    const allValid = !draft.associates.some((_, i) => e[`owners.${i}.ownershipPercentage`]);
    if (allValid && sum < 100 && !draft.ownershipRemainderNote.trim()) {
      e.ownershipRemainderNote = "Tell us who owns the rest.";
    }
  }
  return e;
}

/** Sum of the owners' valid ownership percentages, rounded to 2 dp. */
export function kybOwnershipTotal(draft: KybWizardProfileDraft): number {
  const sum = draft.associates.reduce((s, a) => {
    const n = Number(a.ownershipPercentage);
    return s + (Number.isFinite(n) && a.ownershipPercentage.trim() ? n : 0);
  }, 0);
  return Math.round(sum * 100) / 100;
}

export function validateKybDocumentFile(file: File): string | null {
  if (file.size <= 0) return "Uploaded file is empty.";
  if (file.size > KYB_MAX_DOCUMENT_BYTES) {
    return "This file is over 4 MB. Compress it or scan at a lower resolution, then try again.";
  }
  const type = (file.type || "").toLowerCase();
  const name = file.name.toLowerCase();
  const okType =
    KYB_ALLOWED_DOCUMENT_TYPES.has(type) ||
    name.endsWith(".pdf") ||
    name.endsWith(".jpg") ||
    name.endsWith(".jpeg") ||
    name.endsWith(".png");
  if (!okType) {
    return "Use a PDF, JPEG, or PNG file.";
  }
  return null;
}

export function buildProfilePayload(draft: KybWizardProfileDraft): KybProfileInput {
  const registered_address: BusinessAddress = {
    street: draft.street.trim(),
    street2: draft.street2.trim() || undefined,
    city: draft.city.trim(),
    post_code: draft.postCode.trim(),
    state: draft.state.trim() || undefined,
    country: draft.addressCountry.trim().toUpperCase(),
  };
  const associates: AssociateInput[] = draft.associates.map((associate, index) => {
    const dob = normalizeDateOfBirth(associate.dateOfBirth) || associate.dateOfBirth.trim();
    const taxCountry = (associate.country || draft.addressCountry).trim().toUpperCase();
    // First UBO is also the primary Representative / control contact for vault docs.
    const relationship_types: AssociateInput["relationship_types"] =
      index === 0 ? ["UBO", "Representative", "Director"] : ["UBO"];
    const bvn = associate.bvn.replace(/\D/g, "");
    const nin = associate.nin.replace(/\D/g, "");
    return {
      id: associate.id,
      relationship_types,
      full_name: {
        first_name: associate.firstName.trim(),
        last_name: associate.lastName.trim(),
      },
      date_of_birth: dob,
      email: associate.email.trim() || undefined,
      phone_number: cleanPhone(associate.phoneNumber) || undefined,
      tax_residence_country: taxCountry,
      ...(taxCountry === "NG" && bvn ? { bvn } : {}),
      ...(taxCountry === "NG" && nin ? { nin } : {}),
      residential_address: {
        // The backend's owner address (AssociateAddressIn) has no street2 and drops
        // unknown fields, so the apartment / building line goes on the street line.
        street: [associate.street.trim(), associate.street2.trim()].filter(Boolean).join(", ").slice(0, 200),
        city: associate.city.trim(),
        post_code: associate.postCode.trim() || undefined,
        state: associate.state.trim() || undefined,
        country: taxCountry,
      },
      identities:
        associate.idType && associate.idNumber.trim()
          ? [
              {
                issuing_country: taxCountry,
                id_type: associate.idType,
                id_number: associate.idNumber.trim(),
              },
            ]
          : undefined,
      ubo: { ownership_percentage: Number(associate.ownershipPercentage) },
    };
  });
  const incorporationDate =
    normalizeDateOfBirth(draft.incorporationDate) || draft.incorporationDate.trim();
  return {
    legal_name: draft.legalName.trim(),
    registration_number: draft.registrationNumber.trim(),
    country: draft.country.trim().toUpperCase(),
    tax_id: draft.taxId.trim() || undefined,
    incorporation_date: incorporationDate || undefined,
    business_type: draft.businessType || undefined,
    industry: draft.industry.trim() || undefined,
    website: draft.website.trim() || undefined,
    estimated_employees: draft.estimatedEmployees || undefined,
    annual_revenue_range: draft.annualRevenueRange || undefined,
    source_of_funds: draft.sourceOfFunds || undefined,
    registered_address,
    associates,
  };
}

/** Wizard screens whose answers are saved to the backend as soon as the user continues. */
export type KybSaveSection = "business" | "activity" | "address";

/**
 * The fields one screen collected, as a partial profile for POST (create) or
 * PATCH (update) /businesses/{id}/kyb/profile. Both accept any subset of
 * fields, and PATCH only changes what is sent, so progress is kept across
 * reloads and devices without waiting for the owners step. Owners are never
 * included here: the backend replaces the whole owners list on every save.
 */
export function buildSectionPayload(
  draft: KybWizardProfileDraft,
  section: KybSaveSection,
): Partial<KybProfileInput> {
  const full = buildProfilePayload(draft);
  if (section === "business") {
    return {
      legal_name: full.legal_name,
      registration_number: full.registration_number,
      country: full.country,
      tax_id: full.tax_id,
      incorporation_date: full.incorporation_date,
      business_type: full.business_type,
    };
  }
  if (section === "activity") {
    return {
      industry: full.industry,
      website: full.website,
      estimated_employees: full.estimated_employees,
      annual_revenue_range: full.annual_revenue_range,
      source_of_funds: full.source_of_funds,
    };
  }
  return { registered_address: full.registered_address };
}

export function buildShareholderPayload(associate: KybWizardAssociateDraft): Record<string, unknown> {
  return {
    firstName: associate.firstName.trim(),
    lastName: associate.lastName.trim(),
    birthDate: normalizeDateOfBirth(associate.dateOfBirth) || associate.dateOfBirth.trim(),
    email: associate.email.trim() || undefined,
    phoneNumber: associate.phoneNumber.trim() || undefined,
    ownershipPercentage: Number(associate.ownershipPercentage),
  };
}

export function buildUploadFormData(input: {
  file: File;
  documentType: string;
  issuingCountry?: string;
  associateRefId?: string;
}): FormData {
  const form = new FormData();
  form.set("file", input.file);
  form.set("document_type", input.documentType);
  if (input.issuingCountry) form.set("issuing_country", input.issuingCountry);
  if (input.associateRefId) form.set("associate_ref_id", input.associateRefId);
  return form;
}

function businessPath(businessId: number, suffix: string): string {
  return `/businesses/${businessId}/kyb${suffix}`;
}

export const kybApi = {
  summary: (businessId: number) => apiEnvelope<KybSummary>("GET", businessPath(businessId, "")),
  status: (businessId: number) => apiEnvelope<KybStatusResult>("GET", businessPath(businessId, "/status")),
  /** Sync status from the upstream vault / verifier after submit. */
  pollVerifierStatus: (businessId: number) =>
    apiEnvelope<KybStatusResult>("POST", businessPath(businessId, "/status/poll"), {}),
  createProfile: (businessId: number, payload: KybProfileInput) =>
    apiEnvelope<KybProfile>("POST", businessPath(businessId, "/profile"), payload),
  patchProfile: (businessId: number, payload: Partial<KybProfileInput>) =>
    apiEnvelope<KybProfile>("PATCH", businessPath(businessId, "/profile"), payload),
  upsertAddress: (businessId: number, payload: BusinessAddress) =>
    apiEnvelope<BusinessAddress & { id: number }>("PUT", businessPath(businessId, "/address"), payload),
  initiate: (businessId: number, idempotencyKey?: string) =>
    apiEnvelope<KybInitiateResult>(
      "POST",
      businessPath(businessId, "/initiate"),
      { provider: "customer_vault" },
      idempotencyHeaders(idempotencyKey),
    ),
  documentRequirements: (businessId: number, corridor?: string) => {
    const qs = corridor ? `?corridor=${encodeURIComponent(corridor)}` : "";
    return apiEnvelope<KybDocumentRequirements>(
      "GET",
      `/businesses/${businessId}/kyb/document-requirements${qs}`,
    );
  },
  listDocuments: (businessId: number) =>
    apiEnvelope<KybDocumentList>("GET", businessPath(businessId, "/documents")),
  uploadDocument: (businessId: number, formData: FormData) =>
    apiUpload<KybDocument>("POST", businessPath(businessId, "/documents"), formData),
  /** Stream submitted document bytes (view / download). */
  downloadDocument: async (businessId: number, docId: number) => {
    const { blob, filename } = await apiDownloadBlob(
      businessPath(businessId, `/documents/${docId}/content`),
    );
    return { blob, filename };
  },
  openDocument: async (businessId: number, docId: number, mode: "view" | "download" = "view") => {
    const { blob, filename } = await kybApi.downloadDocument(businessId, docId);
    const url = URL.createObjectURL(blob);
    if (mode === "download") {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename || `kyb-document-${docId}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
  submitDocument: (businessId: number, docId: number, idempotencyKey?: string) =>
    apiEnvelope<unknown>(
      "POST",
      businessPath(businessId, "/documents/submit"),
      { doc_id: docId },
      idempotencyHeaders(idempotencyKey),
    ),
  deleteDocument: (businessId: number, docId: number) =>
    apiEnvelope<unknown>("DELETE", businessPath(businessId, `/documents/${docId}`)),
  listShareholders: (businessId: number) =>
    apiEnvelope<KybShareholderList>("GET", businessPath(businessId, "/shareholders")),
  addShareholder: (businessId: number, shareholder: Record<string, unknown>) =>
    apiEnvelope<unknown>("POST", businessPath(businessId, "/shareholders"), { shareholder }),
  submitShareholderDocument: (businessId: number, docId: number, shareholderId: string) =>
    apiEnvelope<unknown>("POST", businessPath(businessId, "/shareholders/documents"), {
      doc_id: docId,
      shareholder_id: shareholderId,
    }),
  submitForReview: (businessId: number, idempotencyKey?: string) =>
    apiEnvelope<unknown>(
      "POST",
      businessPath(businessId, "/submit"),
      {},
      idempotencyHeaders(idempotencyKey),
    ),
};
