"use client";

import { useState } from "react";
import {
  describeCardStatus,
  formatCardExpiry,
  isCardFrozenStatus,
  type IssuedCard,
} from "@/lib/services/cards";
import { DEFAULT_CARD_COLOR, type CardColor } from "@/lib/services/cardColors";
import CardFlipTile from "@/components/cards/CardFlipTile";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import type { BusinessAddress } from "@/lib/services/kyb";

export type CardBillingAddress = {
  line1: string;
  line2: string | null;
  copyText: string;
};

export function billingAddressFromKyb(
  address: BusinessAddress | null | undefined,
): CardBillingAddress | null {
  if (!address) return null;
  const street = String(address.street || "").trim();
  const city = String(address.city || "").trim();
  if (!street || !city) return null;
  const street2 = String(address.street2 || "").trim();
  const state = String(address.state || "").trim();
  const post = String(address.post_code || "").trim();
  const country = String(address.country || "").trim().toUpperCase();
  const cityLine = [city, state, post].filter(Boolean).join(", ");
  const line2 = [cityLine, country].filter(Boolean).join(" · ") || null;
  const copyText = [street, street2 || null, cityLine, country]
    .filter(Boolean)
    .join("\n");
  return {
    line1: street2 ? `${street}, ${street2}` : street,
    line2,
    copyText,
  };
}

function IconEye({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A10.5 10.5 0 0121 12c-.6 1-1.4 2-2.4 2.8M6.1 6.1C4.6 7.3 3.5 8.8 3 12c1.5 4.5 5.4 7 9 7 1.4 0 2.8-.3 4-.9"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function IconSnowflake() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 2v20M4.9 6.5l14.2 11M4.9 17.5l14.2-11M7 3.8l5 3.2 5-3.2M7 20.2l5-3.2 5 3.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconCopy() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect
        x="9"
        y="9"
        width="11"
        height="11"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M5 15V5a2 2 0 012-2h10"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconTrash() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type Props = {
  card: IssuedCard;
  cardholderName: string;
  accountLabel: string;
  balance: string;
  color?: CardColor;
  billing: CardBillingAddress | null;
  secrets: { number: string; cvv: string } | null;
  secretsBusy: boolean;
  secretsError: string;
  freezeBusy: boolean;
  freezeError: string;
  copiedField: string;
  onCopy: (fieldKey: string, value: string) => () => void;
  onToggleReveal: () => void;
  onToggleFreeze: () => void;
  /** Closes the card for good. Resolve on success; throw to keep the dialog open. */
  onDelete: () => Promise<void>;
  deleteBusy: boolean;
  deleteError: string;
};

export default function CardDetailModal({
  card,
  cardholderName,
  accountLabel,
  balance,
  color = DEFAULT_CARD_COLOR,
  billing,
  secrets,
  secretsBusy,
  secretsError,
  freezeBusy,
  freezeError,
  copiedField,
  onCopy,
  onToggleReveal,
  onToggleFreeze,
  onDelete,
  deleteBusy,
  deleteError,
}: Props) {
  const [flipped, setFlipped] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The busy label follows what was clicked: the card's status can flip
  // mid-request (optimistic patch / refetch), which used to show
  // "Unfreezing…" while freezing.
  const [freezeIntent, setFreezeIntent] = useState<"freeze" | "unfreeze">("freeze");
  const revealed = Boolean(secrets?.number && secrets?.cvv);
  const last4 = card.last_four || "";
  const isFrozen = isCardFrozenStatus(card.status);
  const statusLabel = describeCardStatus(card.status);
  const cardholderLabel = cardholderName || "—";
  const cardName =
    card.card_name?.trim() ||
    (last4 ? `Card ···· ${last4}` : "Virtual card");

  const flipCard = () => {
    if (secretsBusy) return;
    if (flipped) {
      setFlipped(false);
      if (revealed) onToggleReveal();
      return;
    }
    setFlipped(true);
    if (!revealed) onToggleReveal();
  };

  return (
    <div className="ep-cards__modal ep-cards__modal--detail">
      <CardFlipTile
        cardId={card.id}
        label={cardName}
        color={color}
        // A frozen face can't be tapped open, matching the Cards grid; the eye
        // button below still reveals details as it did before.
        status={isFrozen ? "frozen" : "active"}
        statusLabel={statusLabel}
        last4={last4}
        expiry={formatCardExpiry(card.expiration_month, card.expiration_year)}
        flipped={flipped}
        onFlip={flipCard}
        secrets={secrets}
        secretsBusy={secretsBusy}
        copiedField={copiedField}
        onCopy={onCopy}
      />

      {flipped ? <p className="ep-card-flip__hint">Tap a number to copy it</p> : null}

      <div className="ep-card-actions" role="group" aria-label="Card actions">
        <button
          type="button"
          className="ep-card-action"
          data-active={flipped || revealed ? "true" : "false"}
          onClick={flipCard}
          disabled={secretsBusy}
          aria-pressed={flipped}
        >
          <span className="ep-card-action__icon"><IconEye open={flipped || revealed} /></span>
          <span className="ep-card-action__label">
            {secretsBusy ? "Loading…" : flipped ? "Hide details" : "Show details"}
          </span>
        </button>
        <button
          type="button"
          className="ep-card-action"
          data-active={isFrozen ? "true" : "false"}
          onClick={() => {
            setFreezeIntent(isFrozen ? "unfreeze" : "freeze");
            onToggleFreeze();
          }}
          disabled={freezeBusy}
          aria-pressed={isFrozen}
        >
          <span className="ep-card-action__icon"><IconSnowflake /></span>
          <span className="ep-card-action__label">
            {freezeBusy
              ? freezeIntent === "freeze"
                ? "Freezing…"
                : "Unfreezing…"
              : isFrozen
                ? "Unfreeze"
                : "Freeze"}
          </span>
        </button>
        <button
          type="button"
          className="ep-card-action ep-card-action--danger"
          onClick={() => setConfirmDelete(true)}
          disabled={deleteBusy}
        >
          <span className="ep-card-action__icon"><IconTrash /></span>
          <span className="ep-card-action__label">Delete</span>
        </button>
      </div>

      {secretsError ? (
        <div className="ep-cards__note" role="alert" style={{ color: "var(--red)" }}>
          {secretsError}
        </div>
      ) : null}
      {freezeError ? (
        <div className="ep-cards__note" role="alert" style={{ color: "var(--red)" }}>
          {freezeError}
        </div>
      ) : null}

      <div className="ep-card-meta">
        <div className="ep-card-meta__row">
          <span>Available</span>
          <b>{balance || "—"}</b>
        </div>
        <div className="ep-card-meta__row">
          <span>Cardholder</span>
          <b>{cardholderLabel}</b>
        </div>
        <div className="ep-card-meta__row">
          <span>Account</span>
          <b>{accountLabel || "—"}</b>
        </div>
      </div>

      {billing ? (
        <div className="ep-card-billing">
          <div className="ep-card-billing__head">
            <span>Billing Address</span>
            <button
              type="button"
              className="ep-card-billing__copy"
              data-copied={copiedField === "card:billing" ? "true" : "false"}
              onClick={onCopy("card:billing", billing.copyText)}
              aria-label={
                copiedField === "card:billing"
                  ? "Billing address copied"
                  : "Copy billing address"
              }
            >
              <IconCopy />
            </button>
          </div>
          <p className="ep-card-billing__lines">
            {billing.line1}
            {billing.line2 ? (
              <>
                <br />
                {billing.line2}
              </>
            ) : null}
          </p>
        </div>
      ) : null}

      <Dialog open={confirmDelete} onOpenChange={(open) => (deleteBusy ? undefined : setConfirmDelete(open))}>
        <DialogContent
          layer="flow"
          size="sm"
          title="Delete this card?"
          description={`${cardName}${last4 ? ` ···· ${last4}` : ""} stops working right away and can’t be restored. Your USD balance stays in your account.`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={deleteBusy}>
                Keep card
              </Button>
              <Button
                variant="destructive"
                disabled={deleteBusy}
                onClick={async () => {
                  try {
                    await onDelete();
                    setConfirmDelete(false);
                  } catch {
                    // deleteError (from the parent) explains what went wrong.
                  }
                }}
              >
                {deleteBusy ? "Deleting…" : "Delete card"}
              </Button>
            </>
          }
        >
          {deleteError ? (
            <p role="alert" className="text-body text-destructive-text">{deleteError}</p>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
