import type { useKybWizard } from "@/lib/hooks/useKybWizard";
import type { KybReviewFindings } from "@/lib/services/kyb";

/** What KybFlow reads from useKybWizard (a fake of this drives stories and tests). */
export type KybWizardView = Pick<
  ReturnType<typeof useKybWizard>,
  | "step"
  | "draft"
  | "patchDraft"
  | "patchAssociate"
  | "setUboCount"
  | "error"
  | "busy"
  | "docRows"
  | "setDocumentFile"
  | "uploadDocumentRow"
  | "openDocument"
  | "replaceDocumentRow"
  | "docsComplete"
  | "docsUploading"
  | "submitted"
  | "submitOutcome"
  | "registeredPostalRequired"
  | "nextStep"
  | "backStep"
  | "saveProgress"
  | "resumeVersion"
  | "serverFieldErrors"
>;

export type KybFlowProps = {
  wizard: KybWizardView;
  onClose: () => void;
  /**
   * Set when compliance sent the verification back (status rejected): the
   * reviewer's note and failed checks are shown while the business fixes them.
   */
  changesRequested?: { notes?: string | null; findings?: KybReviewFindings | null } | null;
  /** Open on a later screen of the wizard's current step (stories, deep links). */
  initialScreen?: "business" | "activity" | "address" | "owners" | "documents" | "review";
};
