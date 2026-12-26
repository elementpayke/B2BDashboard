"use client";

import React from "react";
import StatusBadge from "./StatusBadge";
import type { ActivitySort, ActivitySortKey } from "./activitySort";

const TRANSACTION_COLUMNS: { key: ActivitySortKey; label: string; alignEnd?: boolean }[] = [
  { key: "payment", label: "Payment" },
  { key: "type", label: "Type" },
  { key: "amount", label: "Amount", alignEnd: true },
  { key: "status", label: "Status" },
  { key: "date", label: "Date" },
];

export type ActivityItem = {
  id?: string | number;
  client: string;
  type: string;
  amount: string;
  amountColor?: string;
  statusLabel: string;
  statusIcon?: string;
  statusColor: string;
  statusSoft: string;
  dateLabel?: string;
  flagUrl?: string | null;
  openDetail?: () => void;
  /** Optional secondary line for mobile cards (e.g. date/ref) */
  meta?: string;
  /**
   * Already-formatted fee, sitting under the amount — "1.50 KES", "No fee",
   * or "Not reported". Resolved by the caller through `feeDisclosureText` so
   * a zero reads as free rather than blank, and an absent figure never
   * implies one. Undefined renders nothing, for lists with no fee concept.
   */
  feeLabel?: string | null;
};

type Props = {
  title: string;
  items: ActivityItem[];
  onViewAll?: () => void;
  /** Link label next to the section title. Default matches the redesign handoff. */
  viewAllLabel?: string;
  /** When true, always use card layout (for narrow embeds) */
  forceCards?: boolean;
  emptyLabel?: string;
  columns?: "activity" | "transactions";
  /** Hide the panel title row (e.g. when the screen shell already titles the page) */
  showHeader?: boolean;
  /**
   * Transactions columns only: makes the table head sortable. Items must
   * already be in this order — the list renders, the caller sorts.
   */
  sort?: ActivitySort;
  onSortChange?: (key: ActivitySortKey) => void;
};

/**
 * Responsive transaction/activity list:
 * - Desktop/tablet (≥640): table-style rows
 * - Mobile (<640): stacked cards with essential fields
 */
export default function ActivityList({
  title,
  items,
  onViewAll,
  viewAllLabel = "View all →",
  forceCards = false,
  emptyLabel = "No activity yet",
  columns = "activity",
  showHeader = true,
  sort,
  onSortChange,
}: Props) {
  return (
    <section className="ep-panel ep-activity" aria-label={title}>
      {showHeader ? (
        <div className="ep-activity__header">
          <h2 className="ep-activity__title">{title}</h2>
          {onViewAll ? (
            <button type="button" onClick={onViewAll} className="ep-link-btn">
              {viewAllLabel}
            </button>
          ) : null}
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="ep-activity__empty">{emptyLabel}</div>
      ) : (
        <>
          {!forceCards && columns === "transactions" && sort && onSortChange ? (
            // A header-only table: aria-sort needs columnheader cells in a row.
            <div role="table" aria-label={`Sort ${title.toLowerCase()}`}>
              <div className="ep-activity__table-head" role="row">
                {TRANSACTION_COLUMNS.map((col) => {
                  const active = sort.key === col.key;
                  return (
                    <div
                      key={col.key}
                      role="columnheader"
                      aria-sort={
                        active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"
                      }
                      className={col.alignEnd ? "ep-align-end" : undefined}
                    >
                      <button
                        type="button"
                        className={`ep-activity__sort${active ? " ep-activity__sort--active" : ""}`}
                        onClick={() => onSortChange(col.key)}
                      >
                        {col.label}
                        <span className="ep-activity__sort-icon" aria-hidden>
                          {active ? (sort.direction === "asc" ? "↑" : "↓") : "↕"}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : !forceCards && columns === "transactions" ? (
            <div className="ep-activity__table-head" aria-hidden>
              <span>Payment</span>
              <span>Type</span>
              <span className="ep-align-end">Amount</span>
              <span>Status</span>
              <span>Date</span>
            </div>
          ) : null}

          <ul className={`ep-activity__list${forceCards ? " ep-activity__list--cards" : ""}`}>
            {items.map((tx, i) => {
              const key = tx.id != null ? String(tx.id) : `${tx.client}-${tx.amount}-${i}`;
              return (
                <li key={key}>
                  <button
                    type="button"
                    className="ep-activity__row"
                    onClick={tx.openDetail}
                    disabled={!tx.openDetail}
                    aria-label={[
                      tx.client,
                      tx.type,
                      tx.amount,
                      tx.feeLabel ? `fee ${tx.feeLabel}` : null,
                      tx.statusLabel,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  >
                    <div className="ep-activity__card">
                      <div className="ep-activity__card-top">
                        <div className="ep-activity__party">
                          {tx.flagUrl ? (
                            <span
                              className="ep-flag"
                              style={{ backgroundImage: `url(${tx.flagUrl})` }}
                              aria-hidden
                            />
                          ) : null}
                          <div className="ep-activity__party-text">
                            <span className="ep-activity__client">{tx.client}</span>
                            {tx.meta ? (
                              <span className="ep-activity__meta">{tx.meta}</span>
                            ) : null}
                          </div>
                        </div>
                        <span className="ep-activity__amount-stack">
                          <span
                            className="ep-mono ep-activity__amount"
                            style={{ color: tx.amountColor || "var(--ink)" }}
                          >
                            {tx.amount}
                          </span>
                          {tx.feeLabel ? (
                            <span className="ep-activity__fee">
                              <span className="ep-activity__sr">Fee: </span>
                              {tx.feeLabel}
                            </span>
                          ) : null}
                        </span>
                      </div>
                      <div className="ep-activity__card-bottom">
                        <span className="ep-activity__type">{tx.type}</span>
                        <StatusBadge
                          label={tx.statusLabel}
                          icon={tx.statusIcon}
                          color={tx.statusColor}
                          soft={tx.statusSoft}
                        />
                      </div>
                    </div>

                    <div className="ep-activity__desktop">
                      <div className="ep-activity__party">
                        {tx.flagUrl ? (
                          <span
                            className="ep-flag"
                            style={{ backgroundImage: `url(${tx.flagUrl})` }}
                            aria-hidden
                          />
                        ) : null}
                        <div className="ep-activity__party-text">
                          <span className="ep-activity__client">{tx.client}</span>
                          {tx.meta ? (
                            <span className="ep-activity__meta">{tx.meta}</span>
                          ) : null}
                        </div>
                      </div>
                      <span className="ep-activity__type">{tx.type}</span>
                      <span className="ep-activity__amount-stack ep-align-end">
                        <span
                          className="ep-mono ep-activity__amount"
                          style={{ color: tx.amountColor || "var(--ink)" }}
                        >
                          {tx.amount}
                        </span>
                        {tx.feeLabel ? (
                          <span className="ep-activity__fee">
                            <span className="ep-activity__sr">Fee: </span>
                            {tx.feeLabel}
                          </span>
                        ) : null}
                      </span>
                      <StatusBadge
                        label={tx.statusLabel}
                        icon={tx.statusIcon}
                        color={tx.statusColor}
                        soft={tx.statusSoft}
                      />
                      <span className="ep-activity__date">{tx.dateLabel || "—"}</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
