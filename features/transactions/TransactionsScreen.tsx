"use client";

import * as React from "react";
import ActivityList, { type ActivityItem } from "@/components/ui/ActivityList";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { SearchBox } from "@/components/patterns/flow";
import { cn } from "@/lib/utils";

export type TxFilterChip = {
  key: string;
  label: string;
  select: () => void;
  active: boolean;
};

export type TxDateRange = "all" | "7d" | "30d";
export type TxView = "payments" | "batches";

export type TransactionsScreenProps = {
  txFilters: TxFilterChip[];
  filteredTransactions: ActivityItem[];
  /** Shown by the list when there are no rows: loading, error or no-match copy. */
  emptyLabel: string;
  pageNumber: number;
  pageCount: number;
  total: number;
  hasNext: boolean;
  hasPrev: boolean;
  onNextPage: () => void;
  onPrevPage: () => void;
  isFetching?: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  currency: string;
  currencyOptions: string[];
  onCurrencyChange: (value: string) => void;
  dateRange: TxDateRange;
  onDateRangeChange: (value: TxDateRange) => void;
  /** Local filters are on: rows come from the latest 50 and paging is hidden. */
  usesLatestFifty?: boolean;
  /**
   * Payments / Batches switch, shown only when bulk payouts are enabled.
   * In the "batches" view `content` replaces the transaction list.
   */
  batches?: {
    view: TxView;
    onViewChange: (view: TxView) => void;
    content: React.ReactNode;
  };
};

/** Pill toggle used for the status filters and the Payments / Batches switch. */
function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      size="sm"
      variant="secondary"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "min-h-11 shrink-0 font-body text-dense",
        active
          ? "border-transparent bg-accent text-accent-foreground hover:bg-accent"
          : "text-muted-foreground",
      )}
    >
      {children}
    </Button>
  );
}

const SELECT_CLASS = cn(
  "h-11 w-full cursor-pointer rounded-md border border-input bg-input-background px-3 text-body-lg text-foreground",
  "outline-none transition-[border-color,box-shadow] duration-150 ease-standard",
  "focus-visible:border-ring focus-visible:shadow-focus",
);

function AdvancedFilters({
  currency,
  currencyOptions,
  onCurrencyChange,
  dateRange,
  onDateRangeChange,
}: Pick<
  TransactionsScreenProps,
  "currency" | "currencyOptions" | "onCurrencyChange" | "dateRange" | "onDateRangeChange"
>) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field label="Currency">
        <select
          value={currency}
          onChange={(event) => onCurrencyChange(event.target.value)}
          className={SELECT_CLASS}
        >
          <option value="all">All currencies</option>
          {currencyOptions.map((code) => (
            <option value={code} key={code}>
              {code}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Date">
        <select
          value={dateRange}
          onChange={(event) => onDateRangeChange(event.target.value as TxDateRange)}
          className={SELECT_CLASS}
        >
          <option value="all">Any time</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
        </select>
      </Field>
    </div>
  );
}

/**
 * Transactions screen: search, status chips, currency/date filters (inline on
 * desktop, a sheet on mobile), the activity list and pager. Data, filtering
 * and paging state stay in the dashboard shell — the same rows feed Home and
 * the transaction detail modal.
 */
export default function TransactionsScreen({
  txFilters,
  filteredTransactions,
  emptyLabel,
  pageNumber,
  pageCount,
  total,
  hasNext,
  hasPrev,
  onNextPage,
  onPrevPage,
  isFetching = false,
  search,
  onSearchChange,
  currency,
  currencyOptions,
  onCurrencyChange,
  dateRange,
  onDateRangeChange,
  usesLatestFifty = false,
  batches,
}: TransactionsScreenProps) {
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const showPagination = !usesLatestFifty && (total > 0 || hasPrev);
  const showBatches = batches?.view === "batches";
  const advancedProps = { currency, currencyOptions, onCurrencyChange, dateRange, onDateRangeChange };

  return (
    <div data-slot="transactions-screen" className="flex flex-col gap-3.5">
      {batches ? (
        <div
          role="group"
          aria-label="Switch between payments and disbursement batches"
          className="flex gap-2 overflow-x-auto pt-0.5 pb-1"
        >
          <FilterChip active={!showBatches} onClick={() => batches.onViewChange("payments")}>
            Payments
          </FilterChip>
          <FilterChip active={showBatches} onClick={() => batches.onViewChange("batches")}>
            Batches
          </FilterChip>
        </div>
      ) : null}

      {showBatches ? (
        batches.content
      ) : (
        <div data-screen-label="Transactions" className="flex flex-col gap-3.5">
          <div className="flex items-center gap-2.5">
            <div className="min-w-0 flex-1">
              <SearchBox
                label="Search transactions"
                placeholder="Search ID, amount, currency…"
                value={search}
                onChange={onSearchChange}
              />
            </div>
            <div className="hidden desktop:block">
              <AdvancedFilters {...advancedProps} />
            </div>
            <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
              <DialogTrigger asChild>
                <Button variant="secondary" className="min-h-14 rounded-xl text-body desktop:hidden">
                  Filters
                </Button>
              </DialogTrigger>
              <DialogContent title="Filter activity" description="Transactions" hideDescription>
                <AdvancedFilters {...advancedProps} />
              </DialogContent>
            </Dialog>
          </div>

          <div
            role="group"
            aria-label="Filter transactions by status"
            className="flex gap-2 overflow-x-auto pt-0.5 pb-1"
          >
            {txFilters.map((tf) => (
              <FilterChip key={tf.key} active={tf.active} onClick={tf.select}>
                {tf.label}
              </FilterChip>
            ))}
          </div>

          {usesLatestFifty ? (
            <p role="note" className="-mt-1 text-caption leading-relaxed text-muted-foreground">
              Showing matches in the latest 50 transactions. Clear search, direction, currency,
              and date filters to browse the full history.
            </p>
          ) : null}

          <ActivityList
            title="Transactions"
            items={filteredTransactions}
            columns="transactions"
            emptyLabel={emptyLabel}
            showHeader={false}
          />

          {showPagination ? (
            <nav
              aria-label="Transaction pages"
              className="flex flex-wrap items-center justify-between gap-3 px-0.5 pt-1"
            >
              <span aria-live="polite" className="text-dense font-semibold text-muted-foreground">
                Page {pageNumber} of {pageCount}
                {total > 0 ? ` · ${total} total` : ""}
                {isFetching ? <span className="font-bold text-warning-text"> · Updating…</span> : null}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  className="min-h-11"
                  onClick={onPrevPage}
                  disabled={!hasPrev}
                  aria-label="Previous page"
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant={hasNext ? "primary" : "secondary"}
                  className="min-h-11"
                  onClick={onNextPage}
                  disabled={!hasNext}
                  aria-label="Next page"
                >
                  Next
                </Button>
              </div>
            </nav>
          ) : null}
        </div>
      )}
    </div>
  );
}
