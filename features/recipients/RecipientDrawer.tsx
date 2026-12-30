"use client";

import * as React from "react";
import { Notice } from "@/components/patterns/flow";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Menu, MenuItem } from "@/components/ui/Menu";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import {
  blockReasonLabel,
  countryLabel,
  defaultRoute,
  detailLines,
  eventText,
  formatAccount,
  formatDay,
  nameCheckView,
  routePlace,
  routeTitle,
  sourceLabel,
  type Recipient,
  type RecipientPermissions,
  type RecipientRoute,
} from "@/lib/services/recipients";
import type { SendDestination } from "@/lib/services/unifiedSends";
import { useRecipientActivity, useRecipientDetail, useRecipientHistory } from "./useRecipients";
import { Avatar, MethodMark, SectionTitle } from "./parts";

export type RecipientAction =
  | "send"
  | "edit"
  | "addMethod"
  | "block"
  | "unblock"
  | "delete";

export type MethodAction = "default" | "rename" | "replace" | "remove";

export type RecipientDrawerProps = {
  recipient: Recipient;
  permissions: RecipientPermissions;
  destinations: Map<string, SendDestination>;
  onClose: () => void;
  onAction: (action: RecipientAction, recipient: Recipient) => void;
  onMethodAction: (action: MethodAction, recipient: Recipient, route: RecipientRoute) => void;
  /** Opens Transactions. Hidden when not wired. */
  onViewTransactions?: () => void;
  /** Whether Send can be opened from here (wired by the shell). */
  canOpenSend: boolean;
};

/** Actions on a recipient's ⋯ menu, by permission and status. Shared with the list rows. */
export function recipientMenuActions(
  recipient: Recipient,
  permissions: RecipientPermissions,
  canOpenSend: boolean,
): { action: RecipientAction; label: string; destructive?: boolean }[] {
  const blocked = recipient.status === "blocked";
  const out: { action: RecipientAction; label: string; destructive?: boolean }[] = [];
  if (!blocked && canOpenSend && permissions.canSend && recipient.routes.length > 0) out.push({ action: "send", label: "Send money" });
  if (permissions.canManage) out.push({ action: "edit", label: "Edit details" });
  if (!blocked && permissions.canAdd) out.push({ action: "addMethod", label: "Add a way to pay" });
  if (permissions.canManage) {
    out.push(blocked ? { action: "unblock", label: "Unblock" } : { action: "block", label: "Block", destructive: true });
    out.push({ action: "delete", label: "Delete", destructive: true });
  }
  return out;
}

export default function RecipientDrawer({
  recipient: r,
  permissions,
  destinations,
  onClose,
  onAction,
  onMethodAction,
  onViewTransactions,
  canOpenSend,
}: RecipientDrawerProps) {
  const blocked = r.status === "blocked";
  // People who can send see full account numbers and bank details; viewers see them masked.
  const detail = useRecipientDetail(r.id, permissions.canSend);
  const fullById = new Map((detail.data?.routes ?? []).map((route) => [route.route_id, route]));
  const canSend = !blocked && canOpenSend && permissions.canSend && r.routes.length > 0;
  // Send / Unblock / Edit are buttons; the rest go in the ⋯ menu.
  const more = recipientMenuActions(r, permissions, canOpenSend).filter(
    (a) => a.action !== "send" && a.action !== "edit" && a.action !== "unblock",
  );
  const primary = blocked ? (permissions.canManage ? "unblock" : null) : canSend ? "send" : null;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        placement="side"
        title={r.name}
        description={[r.type === "business" ? "Business" : "Individual", sourceLabel(r.source)].join(" · ")}
      >
        <div data-slot="recipient-drawer" className="flex flex-col gap-6">
          <div className="flex items-center gap-3">
            <Avatar name={r.name} size="lg" />
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral" dot={false}>
                {r.type === "business" ? "Business" : "Individual"}
              </Badge>
              <Badge tone={blocked ? "danger" : "success"}>{blocked ? "Blocked" : "Active"}</Badge>
            </div>
          </div>

          {blocked ? (
            <Notice tone="danger" title={`Blocked${r.block?.at ? ` on ${formatDay(r.block.at)}` : ""}`}>
              <p>
                {blockReasonLabel(r.block?.reason)}. Payments to any of these accounts are refused, even if someone saves
                them again under another name.
              </p>
              {r.block?.note ? <p className="mt-1">Note: {r.block.note}</p> : null}
            </Notice>
          ) : null}

          {primary || permissions.canManage || more.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {primary === "send" ? <Button onClick={() => onAction("send", r)}>Send money</Button> : null}
              {primary === "unblock" ? <Button onClick={() => onAction("unblock", r)}>Unblock</Button> : null}
              {permissions.canManage ? (
                <Button variant="secondary" onClick={() => onAction("edit", r)}>
                  Edit details
                </Button>
              ) : null}
              {more.length > 0 ? (
                <Menu label={`More for ${r.name}`}>
                  {more.map((a) => (
                    <MenuItem key={a.action} tone={a.destructive ? "destructive" : "default"} onSelect={() => onAction(a.action, r)}>
                      {a.label}
                    </MenuItem>
                  ))}
                </Menu>
              ) : null}
            </div>
          ) : null}

          <section aria-labelledby="rcp-contact" className="flex flex-col gap-2">
            <SectionTitle id="rcp-contact">Contact</SectionTitle>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-body-lg">
              <ContactRow label="Nickname" value={r.nickname} />
              <ContactRow label="Email" value={r.email} />
              <ContactRow label="Phone" value={r.phone} mono />
              <ContactRow label="Country" value={countryLabel(r.country_code)} />
              {r.notes ? <ContactRow label="Notes" value={r.notes} /> : null}
            </dl>
          </section>

          <section aria-labelledby="rcp-methods" className="flex flex-col gap-2">
            <SectionTitle id="rcp-methods">Ways to pay · {r.routes.length}</SectionTitle>
            {r.routes.length === 0 ? (
              <p className="text-body-lg text-muted-foreground">No way to pay them yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {r.routes.map((route) => (
                  <MethodCard
                    key={route.route_id}
                    route={route}
                    full={fullById.get(route.route_id) ?? null}
                    fullLoading={permissions.canSend && detail.isLoading}
                    title={routeTitle(route, destinations)}
                    isDefault={defaultRoute(r.routes)?.route_id === route.route_id}
                    canManage={permissions.canManage}
                    onAction={(action) => onMethodAction(action, r, route)}
                  />
                ))}
              </ul>
            )}
            {!permissions.canSend && r.routes.length > 0 ? (
              <p className="text-body text-subtle-foreground">Only people who can send money see full account numbers.</p>
            ) : null}
            {!blocked && permissions.canAdd ? (
              <Button variant="secondary" className="self-start" onClick={() => onAction("addMethod", r)}>
                Add a way to pay
              </Button>
            ) : null}
          </section>

          <RecentPayments recipientId={r.id} onViewTransactions={onViewTransactions} />
          <History recipientId={r.id} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ContactRow({ label, value, mono }: { label: string; value: string | null | undefined; mono?: boolean }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 break-words text-foreground", mono && value && "font-mono")}>{value || "—"}</dd>
    </>
  );
}

const NAME_TONE = {
  success: "text-success-text",
  warning: "text-warning-text",
  danger: "text-destructive-text",
  neutral: "text-muted-foreground",
} as const;

function MethodCard({
  route,
  full,
  fullLoading,
  title,
  isDefault,
  canManage,
  onAction,
}: {
  route: RecipientRoute;
  /** Full account and saved bank details, for people who can send. */
  full: { account: string; details?: Record<string, string> | null } | null;
  fullLoading: boolean;
  title: string;
  isDefault: boolean;
  canManage: boolean;
  onAction: (action: MethodAction) => void;
}) {
  const place = routePlace(route);
  const check = nameCheckView(route);
  const account = full?.account ? formatAccount(full.account, route.method_type, route.country_code) : null;
  const lines = detailLines(full?.details);
  return (
    <li
      aria-label={`${title} ${route.account_masked}`}
      className={cn("flex items-start gap-3 rounded-xl border p-3.5", isDefault ? "border-primary" : "border-border")}
    >
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-pill bg-muted">
        <MethodMark route={route} size="md" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-display text-body-lg font-bold text-foreground">{title}</span>
          {place ? (
            <Badge tone="neutral" dot={false}>
              {place}
            </Badge>
          ) : null}
          {isDefault ? (
            <Badge tone="brand" dot={false}>
              Default
            </Badge>
          ) : null}
        </div>
        {route.label ? <span className="text-body text-muted-foreground">{route.label}</span> : null}
        {account ? (
          <span className="break-all font-mono text-body-lg text-foreground" data-testid="full-account">
            {account}
          </span>
        ) : fullLoading ? (
          <Skeleton className="h-5 w-40" />
        ) : (
          <span className="break-all font-mono text-body-lg text-foreground">{route.account_masked}</span>
        )}
        {lines.length > 0 ? (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-body">
            {lines.map((line) => (
              <React.Fragment key={line.key}>
                <dt className="text-muted-foreground">{line.label}</dt>
                <dd className="min-w-0 break-all font-mono text-foreground">{line.value}</dd>
              </React.Fragment>
            ))}
          </dl>
        ) : null}
        <span className={cn("text-body", NAME_TONE[check.tone])}>
          {check.text}
          {check.holder ? <span className="text-muted-foreground"> · {check.holder}</span> : null}
        </span>
        <span className="text-body text-subtle-foreground">
          {route.last_sent?.at ? `Last used ${formatDay(route.last_sent.at)}` : "Not used yet"}
        </span>
      </div>
      {canManage ? (
        <Menu label={`Options for ${title} ${route.account_masked}`}>
          {!isDefault ? <MenuItem onSelect={() => onAction("default")}>Make default</MenuItem> : null}
          <MenuItem onSelect={() => onAction("rename")}>Rename</MenuItem>
          <MenuItem onSelect={() => onAction("replace")}>Replace account details</MenuItem>
          <MenuItem tone="destructive" onSelect={() => onAction("remove")}>
            Remove
          </MenuItem>
        </Menu>
      ) : null}
    </li>
  );
}

function RecentPayments({ recipientId, onViewTransactions }: { recipientId: string; onViewTransactions?: () => void }) {
  const activity = useRecipientActivity(recipientId);
  return (
    <section aria-labelledby="rcp-payments" className="flex flex-col gap-2">
      <SectionTitle id="rcp-payments">Recent payments</SectionTitle>
      {activity.isPending ? (
        <div aria-busy="true" aria-label="Loading payments" className="flex flex-col gap-2">
          <Skeleton className="h-5" />
          <Skeleton className="h-5" />
        </div>
      ) : activity.isError ? (
        <EmptyState
          tone="error"
          className="py-4"
          title="Couldn’t load payments"
          action={
            <Button variant="secondary" size="sm" className="min-h-11" onClick={() => activity.refetch()}>
              Try again
            </Button>
          }
        />
      ) : activity.data.length === 0 ? (
        <p className="text-body-lg text-muted-foreground">No payments yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {activity.data.map((p) => (
            <li key={p.send_id} className="flex items-center justify-between gap-3 py-2 text-body-lg">
              <span className="min-w-0 truncate">
                {formatDay(p.at)}
                <span className="text-muted-foreground">
                  {" · "}
                  {[p.destination_name, p.account_masked].filter(Boolean).join(" ")}
                </span>
              </span>
              <Amount value={p.amount.value} currency={p.amount.currency} direction="out" size="sm" />
            </li>
          ))}
        </ul>
      )}
      {onViewTransactions ? (
        <Button variant="link" className="self-start" onClick={onViewTransactions}>
          See all in Transactions
        </Button>
      ) : null}
    </section>
  );
}

function History({ recipientId }: { recipientId: string }) {
  const history = useRecipientHistory(recipientId);
  return (
    <section aria-labelledby="rcp-history" className="flex flex-col gap-2">
      <SectionTitle id="rcp-history">History</SectionTitle>
      {history.isPending ? (
        <div aria-busy="true" aria-label="Loading history" className="flex flex-col gap-2">
          <Skeleton className="h-5" />
          <Skeleton className="h-5" />
        </div>
      ) : history.isError ? (
        <EmptyState
          tone="error"
          className="py-4"
          title="Couldn’t load history"
          action={
            <Button variant="secondary" size="sm" className="min-h-11" onClick={() => history.refetch()}>
              Try again
            </Button>
          }
        />
      ) : history.data.length === 0 ? (
        <p className="text-body-lg text-muted-foreground">No changes yet.</p>
      ) : (
        <ol className="flex flex-col gap-2 border-l-2 border-border pl-3">
          {history.data.map((e, i) => (
            <li key={`${e.at}-${i}`} className="text-body-lg">
              <span className="text-foreground">{eventText(e)}</span>
              <span className="block text-body text-muted-foreground">
                {[e.actor_name ? `by ${e.actor_name}` : null, formatDay(e.at)].filter(Boolean).join(" · ")}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
