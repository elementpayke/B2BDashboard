# Saved recipients (beneficiaries)

The Send money **"Pay again"** list and the **"Save to recipients for next
time"** tick box on the recipient step.

## Where they live

Saved recipients are stored by Mboka (`/v1/recipients`), in the backend
database, scoped to the signed-in business. The dashboard calls the API through
the authenticated mboka client (`/api/mboka/...` proxy, session cookies). There
is **no dashboard-side store** and **no env var** to set: no Vercel KV, no
`.data/` file, no encryption key on the dashboard. Account numbers are
encrypted at rest by Mboka.

(The old Next.js route `/api/saved-recipients` and
`lib/server/savedRecipientsStore.ts` were removed: on Vercel without KV and an
encryption key they lost or refused every save — M-13.)

## Mboka API

| Method | Path | Body | Success `data` |
|---|---|---|---|
| `GET` | `/v1/recipients` | — | `{ recipients: RecipientOut[] }` — masked accounts only, most-sent first |
| `GET` | `/v1/recipients/{id}` | — | `RecipientDetailOut` — each route's full `account` + `details` (needs `money:write`) |
| `POST` | `/v1/recipients` | `{ name, destination_id, account, recipient_id?, details? }` | `RecipientOut` (`201`) |
| `DELETE` | `/v1/recipients/{id}` | — | `{ id, deleted: true }` |

One recipient (a person) has several **routes** (their bank, their M-PESA …).
Each route is a send `destination_id` + account. Saving the same account on the
same destination twice returns the existing route. Passing `recipient_id` adds
a route to an existing person. Another business's id is `404`.

`details` keeps rail extras (SWIFT/BIC, routing number, ID type …). An ID
number (`identification_number`) is never stored; the sender types it again.

## Dashboard mapping (`lib/clients/savedRecipientsApi.ts`)

`listSavedRecipients` flattens recipients into one `SavedRecipient` row per
route and reads the route's destination from `/v1/sends/options`:

| `SavedRecipient` | From |
|---|---|
| `id`, `routeId` | `route.route_id` |
| `recipientId` | `recipient.id` |
| `label` | `recipient.name` |
| `accountNumber` | `route.account_masked` (list), full `account` after `revealSavedRecipient` |
| `railType` | destination `method`: `bank` → bank, `mobile_money` → mobile, `stablecoin` → crypto (Interac / internal are left out) |
| `countryCode`, `currency` | destination `country`, `currency` |
| `provider` | destination `name` (fiat) |
| `network` | destination `network` (crypto) |
| `updatedAt` | `route.last_sent.at` |

Without the send options the rail, country and asset are read from the
destination id (`dst_ke_mobile_money_m_pesa`, `dst_usdt_polygon`).

Saving (`createSavedRecipient`) resolves the send destination the user picked
(`findPayoutDestination` / `findWalletDestination`, or the bank-rail payout
destination) and reuses the `recipient_id` of a saved person with the same
name, so a second route does not create a duplicate person.
