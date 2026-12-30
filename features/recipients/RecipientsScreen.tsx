"use client";

import * as React from "react";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Menu, MenuItem } from "@/components/ui/Menu";
import { Skeleton } from "@/components/ui/Skeleton";
import { Toast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import {
  RECIPIENT_FILTERS,
  defaultRoute,
  destinationIndex,
  formatDay,
  lastPayment,
  recipientErrorMessage,
  routeTitle,
  type Recipient,
  type RecipientFilter,
  type RecipientPermissions,
  type RecipientRoute,
} from "@/lib/services/recipients";
import type { SendDestination } from "@/lib/services/unifiedSends";
import AddRecipientDialog from "./AddRecipientDialog";
import ImportDialog from "./ImportDialog";
import RecipientDrawer, { recipientMenuActions, type MethodAction, type RecipientAction } from "./RecipientDrawer";
import {
  BlockRecipientDialog,
  DeleteRecipientDialog,
  EditRecipientDialog,
  RemoveMethodDialog,
  RenameMethodDialog,
  ReplaceMethodDialog,
  UnblockRecipientDialog,
} from "./RecipientDialogs";
import { Avatar, MethodChip } from "./parts";
import { useRecipientList, useRestoreRecipient, useSendDestinations, useUpdateMethod } from "./useRecipients";

export type RecipientsScreenProps = {
  permissions: RecipientPermissions;
  /** The signed-in user has 2FA on: ask for the code up front on unblock and replace. */
  mfaEnabled?: boolean;
  /** Opens Send with this recipient's method filled in. Undefined hides "Send money". */
  onSendMoney?: (recipient: Recipient, route: RecipientRoute) => void;
  onViewTransactions?: () => void;
};

type DialogState =
  | { kind: "add"; recipient?: Recipient }
  | { kind: "import" }
  | { kind: "edit" | "block" | "unblock" | "delete"; recipient: Recipient }
  | { kind: "rename" | "replace" | "remove"; recipient: Recipient; route: RecipientRoute }
  | null;

type ToastState = { title: string; tone?: "success" | "error"; undo?: Recipient } | null;

/**
 * Recipients: everyone the business pays, with search, filters, a detail
 * drawer and every management action. Owner-only actions are hidden for
 * other roles (the API still answers 403 if one slips through).
 */
export default function RecipientsScreen({ permissions, mfaEnabled, onSendMoney, onViewTransactions }: RecipientsScreenProps) {
  const [filter, setFilter] = React.useState<RecipientFilter>("all");
  const [search, setSearch] = React.useState("");
  const query = useDebounced(search);
  const list = useRecipientList(filter, query);
  const options = useSendDestinations();
  const destinations = React.useMemo(() => destinationIndex(options.data), [options.data]);
  const [openId, setOpenId] = React.useState<string | null>(null);
  // The drawer keeps the last copy it saw, so it doesn't vanish while a filter reloads.
  const [openCopy, setOpenCopy] = React.useState<Recipient | null>(null);
  const [dialog, setDialog] = React.useState<DialogState>(null);
  const [toast, setToast] = React.useState<ToastState>(null);
  const restore = useRestoreRecipient();
  const setDefault = useUpdateMethod();

  const recipients = list.data?.recipients ?? [];
  // The list's copy when it has one; otherwise (filtered out, e.g. just
  // blocked under "All") the last copy an action returned.
  const fresh = openId ? recipients.find((r) => r.id === openId) : undefined;
  const open = openId ? (fresh ?? (openCopy?.id === openId ? openCopy : null)) : null;

  const openRecipient = (r: Recipient) => {
    setOpenCopy(r);
    setOpenId(r.id);
  };
  const closeDialog = () => setDialog(null);
  const done = (title: string, updated?: Recipient) => {
    setDialog(null);
    setToast({ title });
    if (updated) setOpenCopy(updated);
  };

  const onAction = (action: RecipientAction, r: Recipient) => {
    if (action === "send") {
      const route = defaultRoute(r.routes);
      if (route && onSendMoney) onSendMoney(r, route);
      return;
    }
    if (action === "addMethod") setDialog({ kind: "add", recipient: r });
    else setDialog({ kind: action, recipient: r });
  };

  const onMethodAction = (action: MethodAction, r: Recipient, route: RecipientRoute) => {
    if (action === "default") {
      setDefault.mutate(
        { recipientId: r.id, methodId: route.route_id, body: { is_default: true } },
        {
          onSuccess: (updated) => {
            setOpenCopy(updated);
            setToast({ title: "Default updated" });
          },
          onError: (err) => setToast({ title: recipientErrorMessage(err, "Couldn’t change the default."), tone: "error" }),
        },
      );
      return;
    }
    setDialog({ kind: action, recipient: r, route });
  };

  const undoDelete = (r: Recipient) => {
    restore.mutate(r.id, {
      onSuccess: (restored) => {
        setOpenCopy(restored);
        setToast({ title: `${r.name} restored` });
      },
      onError: (err) => setToast({ title: recipientErrorMessage(err, "Couldn’t restore them."), tone: "error" }),
    });
  };

  const counts = list.data?.counts;
  const searching = Boolean(search.trim());

  return (
    <div data-slot="recipients" className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 desktop:flex-row desktop:items-center desktop:justify-between">
        <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-md border border-input bg-input-background px-3.5 focus-within:border-ring focus-within:shadow-focus desktop:max-w-md">
          <span aria-hidden className="text-subtle-foreground">
            ⌕
          </span>
          <Input
            type="search"
            aria-label="Search recipients"
            placeholder="Search name, email, phone or last 4 digits"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 border-0 bg-transparent px-0 focus-visible:shadow-none"
          />
        </label>
        {permissions.canAdd ? (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setDialog({ kind: "import" })}>
              Import CSV
            </Button>
            <Button onClick={() => setDialog({ kind: "add" })}>Add recipient</Button>
          </div>
        ) : null}
      </div>

      <div role="group" aria-label="Filter recipients" className="flex max-w-full gap-1.5 overflow-x-auto pb-1">
        {RECIPIENT_FILTERS.map((f) => {
          const n = counts?.[f.value];
          return (
            <Button
              key={f.value}
              size="sm"
              variant="secondary"
              aria-pressed={filter === f.value}
              className={cn("min-h-11 shrink-0", filter === f.value && "border-primary bg-accent text-accent-foreground")}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
              {typeof n === "number" ? " " : null}
              {typeof n === "number" ? (
                <span className="rounded-pill bg-muted px-1.5 font-mono text-dense text-muted-foreground">{n}</span>
              ) : null}
            </Button>
          );
        })}
      </div>

      {list.isPending ? (
        <ListSkeleton />
      ) : list.isError ? (
        <EmptyState
          tone="error"
          title="We couldn’t load your recipients"
          description={recipientErrorMessage(list.error, "Try again in a moment.")}
          action={
            <Button variant="secondary" onClick={() => list.refetch()}>
              Try again
            </Button>
          }
        />
      ) : recipients.length === 0 ? (
        searching ? (
          <EmptyState title="No recipients match that search" description="Try a name, email, phone number or the last 4 digits of an account." />
        ) : filter === "blocked" ? (
          <EmptyState title="No blocked recipients" description="Blocked recipients can’t be paid from Send, Payouts or the API." />
        ) : filter !== "all" ? (
          <EmptyState title={`No ${filter === "business" ? "businesses" : "people"} yet`} />
        ) : (
          <EmptyState
            title="No recipients yet"
            description="People and businesses you pay are saved here, so you can pay them again in a few taps."
            action={permissions.canAdd ? <Button onClick={() => setDialog({ kind: "add" })}>Add your first recipient</Button> : undefined}
          />
        )
      ) : (
        <section aria-label="Recipients" className={cn("overflow-hidden rounded-2xl border border-border bg-card", list.isPlaceholderData && "opacity-60")}>
          <div
            aria-hidden
            className="hidden border-b border-border px-5 py-2.5 text-label font-bold uppercase tracking-label text-subtle-foreground desktop:grid desktop:grid-cols-12 desktop:gap-3"
          >
            <span className="col-span-4">Recipient</span>
            <span className="col-span-4">Ways to pay</span>
            <span className="col-span-2">Last payment</span>
            <span className="col-span-2">Status</span>
          </div>
          <ul>
            {recipients.map((r) => (
              <RecipientRow
                key={r.id}
                recipient={r}
                destinations={destinations}
                selected={r.id === openId}
                actions={recipientMenuActions(r, permissions, Boolean(onSendMoney))}
                onOpen={() => openRecipient(r)}
                onAction={(a) => onAction(a, r)}
              />
            ))}
          </ul>
        </section>
      )}

      {open ? (
        <RecipientDrawer
          recipient={open}
          permissions={permissions}
          destinations={destinations}
          canOpenSend={Boolean(onSendMoney)}
          onClose={() => setOpenId(null)}
          onAction={onAction}
          onMethodAction={onMethodAction}
          onViewTransactions={onViewTransactions}
        />
      ) : null}

      {dialog?.kind === "add" ? (
        <AddRecipientDialog
          existing={dialog.recipient ?? null}
          options={{ data: options.data, isPending: options.isPending, isError: options.isError, refetch: () => void options.refetch() }}
          onClose={closeDialog}
          onSaved={(r, message) => {
            done(message);
            if (!dialog.recipient) {
              // A new recipient shows under All, opened.
              setFilter("all");
              setSearch("");
            }
            openRecipient(r);
          }}
          onOpenRecipient={(id) => {
            setDialog(null);
            setFilter("all");
            setSearch("");
            setOpenCopy(null);
            setOpenId(id);
          }}
        />
      ) : null}
      {dialog?.kind === "import" ? <ImportDialog onClose={closeDialog} onDone={done} /> : null}
      {dialog?.kind === "edit" ? <EditRecipientDialog recipient={dialog.recipient} onClose={closeDialog} onDone={done} /> : null}
      {dialog?.kind === "block" ? <BlockRecipientDialog recipient={dialog.recipient} onClose={closeDialog} onDone={done} /> : null}
      {dialog?.kind === "unblock" ? (
        <UnblockRecipientDialog recipient={dialog.recipient} mfaEnabled={mfaEnabled} onClose={closeDialog} onDone={done} />
      ) : null}
      {dialog?.kind === "delete" ? (
        <DeleteRecipientDialog
          recipient={dialog.recipient}
          onClose={closeDialog}
          onDeleted={(r) => {
            setDialog(null);
            setOpenId(null);
            setToast({ title: `${r.name} deleted`, undo: r });
          }}
        />
      ) : null}
      {dialog?.kind === "rename" ? (
        <RenameMethodDialog
          recipient={dialog.recipient}
          route={dialog.route}
          title={routeTitle(dialog.route, destinations)}
          onClose={closeDialog}
          onDone={done}
        />
      ) : null}
      {dialog?.kind === "replace" ? (
        <ReplaceMethodDialog
          recipient={dialog.recipient}
          route={dialog.route}
          title={routeTitle(dialog.route, destinations)}
          destination={destinations.get(dialog.route.destination_id) ?? null}
          mfaEnabled={mfaEnabled}
          onClose={closeDialog}
          onDone={done}
        />
      ) : null}
      {dialog?.kind === "remove" ? (
        <RemoveMethodDialog
          recipient={dialog.recipient}
          route={dialog.route}
          title={routeTitle(dialog.route, destinations)}
          onClose={closeDialog}
          onDone={done}
        />
      ) : null}

      {toast ? (
        <Toast
          key={toast.title}
          title={toast.title}
          tone={toast.tone}
          duration={toast.undo ? 8000 : 4000}
          action={toast.undo ? { label: "Undo", onClick: () => undoDelete(toast.undo!) } : undefined}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}

/** Debounce the search box so each keystroke doesn't hit the API. */
function useDebounced(value: string, ms = 250): string {
  const [deferred, setDeferred] = React.useState(value);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setDeferred(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return deferred;
}

function RecipientRow({
  recipient: r,
  destinations,
  selected,
  actions,
  onOpen,
  onAction,
}: {
  recipient: Recipient;
  destinations: Map<string, SendDestination>;
  selected: boolean;
  actions: ReturnType<typeof recipientMenuActions>;
  onOpen: () => void;
  onAction: (action: RecipientAction) => void;
}) {
  const blocked = r.status === "blocked";
  const last = lastPayment(r);
  const contact = r.email || r.phone || (r.type === "business" ? "Business" : "Individual");
  const methods = r.routes.map((route) => ({ route, title: routeTitle(route, destinations) }));
  return (
    <li
      className={cn(
        "flex min-h-18 items-center gap-3 border-b border-border px-4 py-3 last:border-b-0 hover:bg-muted desktop:grid desktop:grid-cols-12 desktop:px-5",
        selected && "bg-accent",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-left outline-none focus-visible:shadow-focus desktop:col-span-4"
      >
        <Avatar name={r.name} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-title font-bold text-foreground">
            {r.name}
            {r.nickname ? <span className="font-normal text-subtle-foreground"> · {r.nickname}</span> : null}
          </span>
          <span className="truncate text-body text-muted-foreground desktop:hidden">
            {methods.length ? methods.map((m) => m.title).join(" · ") : "No way to pay yet"}
          </span>
          <span className="hidden truncate text-body text-muted-foreground desktop:block">{contact}</span>
        </span>
      </button>
      <span className="hidden min-w-0 flex-wrap gap-1.5 desktop:col-span-4 desktop:flex">
        {methods.length ? (
          methods.map((m) => <MethodChip key={m.route.route_id} route={m.route} title={m.title} />)
        ) : (
          <span className="text-body text-muted-foreground">No way to pay yet</span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5 desktop:col-span-2 desktop:items-start">
        {blocked ? (
          <span className="desktop:hidden">
            <Badge tone="danger">Blocked</Badge>
          </span>
        ) : last ? (
          <>
            <Amount value={last.amount.value} currency={last.amount.currency} size="sm" />
            <span className="text-caption text-muted-foreground">{formatDay(last.at)}</span>
          </>
        ) : (
          <span className="text-body text-muted-foreground">Not paid yet</span>
        )}
      </span>
      <span className="hidden items-center justify-between gap-2 desktop:col-span-2 desktop:flex">
        <Badge tone={blocked ? "danger" : "success"}>{blocked ? "Blocked" : "Active"}</Badge>
        {actions.length ? (
          <Menu label={`More for ${r.name}`}>
            {actions.map((a) => (
              <MenuItem key={a.action} tone={a.destructive ? "destructive" : "default"} onSelect={() => onAction(a.action)}>
                {a.label}
              </MenuItem>
            ))}
          </Menu>
        ) : null}
      </span>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card" aria-busy="true" aria-label="Loading recipients">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex min-h-18 items-center gap-3 border-b border-border px-5 py-3 last:border-b-0">
          <Skeleton className="size-10 rounded-pill" />
          <span className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-1/2 rounded-sm" />
            <Skeleton className="h-3 w-1/3 rounded-sm" />
          </span>
          <Skeleton className="h-5 w-24 rounded-sm" />
        </div>
      ))}
    </div>
  );
}
