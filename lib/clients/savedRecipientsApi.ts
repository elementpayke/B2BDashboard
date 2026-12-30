"use client";

/**
 * Browser client for saved recipients ("Pay again").
 *
 * Backed by Mboka's `/v1/recipients` API through the authenticated mboka
 * client, so saved recipients live in the backend database, scoped to the
 * caller's business — no dashboard-side store or extra env vars. The list
 * only carries masked accounts; `revealSavedRecipient` fetches the full
 * account for the one row the user picks. A transport failure is surfaced
 * to the UI.
 */

import { mboka, type MbokaSchema } from "@/lib/api/mboka";
import {
  formatSavedRecipientSummary,
  SAVEABLE_DETAIL_KEYS,
  type RailType,
  type SavedRecipient,
} from "@/lib/services/savedRecipients";
import type { SendDestination, SendOptions } from "@/lib/services/unifiedSends";

export type { RailType, SavedRecipient };
export type SavedRecipientRail = RailType;

type RecipientOut = MbokaSchema<"RecipientOut">;
type RecipientRouteOut = MbokaSchema<"RecipientRouteOut">;
type RecipientCreateIn = MbokaSchema<"RecipientCreateIn">;

/** What a send destination says about a saved route (rail, country, provider …). */
type RouteShape = Pick<
  SavedRecipient,
  "railType" | "countryCode" | "currency" | "provider" | "network"
>;

const RAIL_BY_METHOD: Record<string, RailType> = {
  bank: "bank",
  mobile_money: "mobile",
  stablecoin: "crypto",
};

function shapeFromDestination(d: SendDestination): RouteShape | null {
  const railType = RAIL_BY_METHOD[d.method];
  if (!railType) return null;
  return {
    railType,
    countryCode: d.country ? d.country.toUpperCase() : null,
    currency: d.currency ? d.currency.toUpperCase() : null,
    provider: railType === "crypto" ? null : d.name,
    network: railType === "crypto" ? (d.network ?? null) : null,
  };
}

/**
 * Best effort when the send options are not loaded: read the destination id
 * (`dst_ke_bank_kcb`, `dst_ke_mobile_money_m_pesa`, `dst_usdt_polygon`). Interac
 * (`dst_ca_interac_email`) and internal transfers are not Pay again rows.
 */
export function shapeFromDestinationId(destinationId: string): RouteShape | null {
  const parts = destinationId.toLowerCase().split("_");
  if (parts[0] !== "dst" || parts.length < 3) return null;
  const fiat = (railType: RailType): RouteShape => ({
    railType,
    // `dst_intl_bank_…` (SWIFT, ACH …) has no single country.
    countryCode: parts[1] === "intl" ? null : parts[1].toUpperCase(),
    currency: null,
    provider: null,
    network: null,
  });
  if (parts[2] === "bank") return fiat("bank");
  if (parts[2] === "mobile" && parts[3] === "money") return fiat("mobile");
  if (parts.length === 3) {
    return {
      railType: "crypto",
      countryCode: null,
      currency: parts[1].toUpperCase(),
      provider: null,
      network: parts[2],
    };
  }
  return null;
}

function routeRow(
  recipient: Pick<RecipientOut, "id" | "name">,
  route: RecipientRouteOut,
  destinations: Map<string, SendDestination>,
): SavedRecipient | null {
  const destination = destinations.get(route.destination_id);
  const shape = destination
    ? shapeFromDestination(destination)
    : shapeFromDestinationId(route.destination_id);
  // Interac and internal transfers have their own flows, not Pay again.
  if (!shape) return null;
  const at = route.last_sent?.at ?? "";
  return {
    id: route.route_id,
    recipientId: recipient.id,
    routeId: route.route_id,
    destinationId: route.destination_id,
    label: recipient.name,
    accountNumber: route.account_masked,
    ...shape,
    createdAt: at,
    updatedAt: at,
  };
}

/** Flatten Mboka recipients (one person, several routes) into Pay again rows. */
export function savedRecipientsFromApi(
  recipients: RecipientOut[],
  options?: SendOptions | null,
): SavedRecipient[] {
  const destinations = new Map((options?.destinations ?? []).map((d) => [d.id, d]));
  const rows: SavedRecipient[] = [];
  for (const recipient of recipients) {
    for (const route of recipient.routes) {
      const row = routeRow(recipient, route, destinations);
      if (row) rows.push(row);
    }
  }
  return rows;
}

/**
 * Saved recipients for the signed-in business. `loadOptions` supplies the
 * send options (to name each route's provider); without them the rail and
 * country are read from the destination id.
 */
export async function listSavedRecipients(
  loadOptions?: () => Promise<SendOptions | null | undefined>,
): Promise<SavedRecipient[]> {
  const [data, options] = await Promise.all([
    mboka.get("/v1/recipients"),
    loadOptions ? loadOptions().catch(() => null) : Promise.resolve(null),
  ]);
  return savedRecipientsFromApi(data?.recipients ?? [], options);
}

/** The full account and rail details for one saved row, to fill the send form. */
export async function revealSavedRecipient(row: SavedRecipient): Promise<SavedRecipient> {
  if (!row.recipientId || !row.routeId) return row;
  const data = await mboka.get("/v1/recipients/{recipient_id}", {
    path: { recipient_id: row.recipientId },
  });
  const route = data?.routes.find((r) => r.route_id === row.routeId);
  if (!data || !route?.account) {
    throw new Error("That saved recipient is no longer available.");
  }
  const details = Object.fromEntries(
    Object.entries(route.details ?? {}).filter(([key]) => SAVEABLE_DETAIL_KEYS.has(key)),
  );
  const full: SavedRecipient = { ...row, label: data.name, accountNumber: route.account };
  if (Object.keys(details).length > 0) full.details = details;
  else delete full.details;
  return full;
}

export type SaveRecipientInput = {
  name: string;
  account: string;
  /** Mboka send destination this account is paid on. */
  destinationId: string;
  /** Add the route to this existing recipient instead of creating another. */
  recipientId?: string;
  details?: Record<string, string>;
};

/** Save a recipient (or another route for one) in Mboka; returns its rows. */
export async function createSavedRecipient(input: SaveRecipientInput): Promise<SavedRecipient[]> {
  const body: RecipientCreateIn = {
    name: input.name.trim(),
    account: input.account.trim(),
    destination_id: input.destinationId,
    // Send's "save for next time" may save an account another recipient has.
    on_duplicate: "allow",
  };
  if (input.recipientId) body.recipient_id = input.recipientId;
  // Only rail extras are kept, so an ID number is never sent.
  const details = Object.fromEntries(
    Object.entries(input.details ?? {}).filter(
      ([key, value]) => SAVEABLE_DETAIL_KEYS.has(key) && String(value ?? "").trim(),
    ),
  );
  if (Object.keys(details).length > 0) body.details = details;
  const created = await mboka.post("/v1/recipients", { body });
  return created ? savedRecipientsFromApi([created]) : [];
}

export async function deleteSavedRecipient(recipientId: string): Promise<void> {
  await mboka.delete("/v1/recipients/{recipient_id}", { path: { recipient_id: recipientId } });
}

export function formatSavedRecipientSubtitle(r: SavedRecipient): string {
  return formatSavedRecipientSummary(r);
}
