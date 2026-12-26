"use client";

import CardBrandMark from "@/components/cards/CardBrandMark";
import MerchantMark from "@/components/money/MerchantMark";
import StatusBadge from "@/components/ui/StatusBadge";
import type { CardBrand } from "@/lib/services/cards";

export type CardSpendItem = {
  id: string;
  merchant: string;
  /** Enriched brand logo when the backend resolved one for this descriptor. */
  merchantLogoUrl?: string | null;
  meta: string;
  cardLast4: string;
  /** The issued card's name ("Ops card"), shown above the last four. */
  cardName?: string | null;
  /** Card network for the mark next to the last four, when known. */
  cardBrand?: CardBrand;
  /** Short merchant category ("AI tools", "Cloud & hosting"), when known. */
  category?: string | null;
  statusLabel: string;
  statusColor: string;
  statusSoft: string;
  amount: string;
  amountColor?: string;
  openDetail?: () => void;
};

type Props = {
  title?: string;
  items: CardSpendItem[];
  onViewAll?: () => void;
  emptyLabel?: string;
};

export default function CardSpendList({
  title = "Card spend",
  items,
  onViewAll,
  emptyLabel = "No card spend yet.",
}: Props) {
  return (
    <section className="ep-panel ep-card-spend" aria-label={title}>
      <div className="ep-card-spend__header">
        <h2 className="ep-card-spend__title">{title}</h2>
        {onViewAll ? (
          <button type="button" onClick={onViewAll} className="ep-link-btn">
            View all →
          </button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <div className="ep-card-spend__empty">{emptyLabel}</div>
      ) : (
        <ul className="ep-card-spend__list">
          {items.map((tx) => {
            return (
              <li key={tx.id}>
                <button
                  type="button"
                  className="ep-card-spend__row"
                  onClick={tx.openDetail}
                  disabled={!tx.openDetail}
                  aria-label={[
                    tx.merchant,
                    tx.meta,
                    tx.cardName,
                    tx.cardLast4,
                    tx.category,
                    tx.amount,
                    tx.statusLabel,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                >
                  <MerchantMark
                    name={tx.merchant}
                    logoUrl={tx.merchantLogoUrl}
                    className="ep-card-spend__avatar"
                  />
                  <div className="ep-card-spend__party">
                    <span className="ep-card-spend__merchant">{tx.merchant}</span>
                    <span className="ep-card-spend__meta">{tx.meta}</span>
                  </div>
                  {tx.cardLast4 ? (
                    <span className="ep-card-spend__last4">
                      {tx.cardBrand && tx.cardBrand !== "unknown" ? (
                        <CardBrandMark brand={tx.cardBrand} />
                      ) : (
                        <span className="ep-card-spend__card-glyph" aria-hidden />
                      )}
                      <span className="ep-card-spend__card-text">
                        {tx.cardName ? (
                          <span className="ep-card-spend__card-name">{tx.cardName}</span>
                        ) : null}
                        <span className="ep-card-spend__card-digits">{tx.cardLast4}</span>
                      </span>
                    </span>
                  ) : (
                    <span className="ep-card-spend__last4" aria-hidden />
                  )}
                  {tx.category ? (
                    <span className="ep-card-spend__category">{tx.category}</span>
                  ) : (
                    <span className="ep-card-spend__category" aria-hidden data-empty="true" />
                  )}
                  <StatusBadge
                    label={tx.statusLabel}
                    color={tx.statusColor}
                    soft={tx.statusSoft}
                  />
                  <span
                    className="ep-mono ep-card-spend__amount"
                    style={{ color: tx.amountColor || "var(--ink)" }}
                  >
                    {tx.amount}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
