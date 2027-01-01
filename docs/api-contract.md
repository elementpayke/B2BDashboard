# API contract — ElementPay B2B Dashboard ↔ Mboka Backend

This tracks which dashboard screens/flows are wired to the real Mboka backend
(`../Mboka-Backend`) versus which are still local simulations, and why. Keep
this updated when the contract changes — mirrors the format of
`mobile-app/docs/loop/api-contract.md`.

## Architecture

Tokens never reach the browser. `POST /api/auth/login` (and `/api/auth/me`,
`refresh`, etc.) are handled by our own Next.js Route Handlers
(`app/api/auth/*`, `app/api/mboka/[...path]`), which store the backend's
access/refresh JWTs as `httpOnly` cookies and inject `Authorization: Bearer
<token>` server-side on every proxied call, refreshing once on a 401. The
proxy also follows the backend's trailing-slash redirects (FastAPI's
`redirect_slashes`, e.g. `POST /api-keys` → `307` → `/api-keys/`) with a
hand-rolled single retry rather than fetch's built-in auto-follow, since
undici detaches the request's `ArrayBuffer` body on an auto-followed
redirect retry (verified live against the API-key-create and invoice-create
flows during e2e testing — see `lib/server/mbokaProxy.ts` and its test for
the exact failure mode). See
`lib/server/mbokaProxy.ts`.

## Typed client & spec snapshot

New integrations use the typed client in `lib/api/mboka.ts`:
`mboka.get("/v1/transactions/{transaction_id}", { path: { transaction_id } })`.
Paths, params, request bodies and the unwrapped envelope `data` type come from
`lib/api/generated/mboka.ts`, generated (`npm run api:gen`, openapi-typescript)
from `lib/api/openapi.json` — a snapshot of Mboka's FastAPI spec trimmed to the
proxy allowlist (`v1`, `api-keys`, `businesses`; never `webhooks`) by
`npm run api:spec`. Transport is the existing `apiEnvelope`, so the BFF proxy,
cookie auth, refresh-on-401 and error semantics are unchanged. CI fails if the
generated types don't match the committed snapshot.

Refresh the snapshot when the backend changes:
`npm run api:spec` (Mboka on :8000) or, without a server,
`(cd ../Mboka-Backend && myenv/bin/python -c "import json; from app.main import app; print(json.dumps(app.openapi()))") > /tmp/mboka-openapi.json && npm run api:spec -- --file /tmp/mboka-openapi.json`,
then `npm run api:gen`.

Snapshot taken from Mboka-Backend `4ac4647` (local branch `feat/account-fee-billing`, not yet on `main`): 169 dashboard-reachable paths.
About 40% of all backend operations declare no `response_model`; those return
`unknown` here and must be normalized (fail closed) in `lib/services`. Adding
response models upstream is the highest-leverage way to improve type coverage.

TanStack Query keys are built from `QK` (`lib/api/queryKeys.ts`); ESLint
rejects string-literal keys.

## Wired (real backend calls)

| Area | Endpoints | Notes |
|---|---|---|
| Auth | `POST /api/auth/{businesses/signup,businesses/login,verify-email,password/forgot,password/reset}`, `GET /api/auth/me`, `POST /api/auth/refresh` | Business (B2B) flows only. Signup is public at `/signup` (BFF `POST /api/auth/signup` → Mboka `POST /api/auth/nipishe/mpya`; old `/nipishe/mpya` links redirect). It returns null ids: Mboka creates the business and owner only when the email code is verified. `/forgot-password` and `/reset-password` call the dashboard BFF routes. Reset email/code are handed off via tab `sessionStorage` (never left in the URL); if Mboka email links still arrive with `?email=&code=`, the reset page migrates them into sessionStorage and immediately strips the query. Access/refresh tokens remain httpOnly cookies. |
| Dashboard (Home) | `GET /v1/bootstrap` (preferred); fallback `GET /v1/dashboard/summary` + `GET /v1/exchange-rates` + IBAN/entity account lists | **Bootstrap** returns identity, eligibility, treasury, FX, and flat fiat+stablecoin accounts with balances in one RTT. Legacy waterfall remains only if bootstrap fails. |
| Transactions | `GET /v1/transactions`, `GET /v1/transactions/{id}`, `GET /v1/orders` | Filter chips cover all 6 backend statuses (processing/completed/failed/refunded/canceled/frozen). The tx detail modal fetches by id (`GET /v1/transactions/{id}`), not by list index/position — see Order status lifecycle below. The dedicated Transactions screen's status filter + Prev/Next pagination are server-side via `GET /v1/orders?status=&limit=&offset=` — see Transaction history pagination below for why. Wire rows are normalized in `lib/services/transactions.ts` (`normalizeTransactionWire`) so optional Stellar fields (`tx_hash`, `crypto_network`, `memo`) and projected credit ids (`acr_…`) are kept when present and invalid rows fail closed. |
| Account credits (Stellar inbound) | `GET /v1/account-credits`, `GET /v1/account-credits/{id}` | Partner `account.credited` projections (e.g. Freighter/QR USDC top-ups observed against a business FinancialAccount). Mapped in `lib/services/accountCredits.ts` → dashboard `Transaction` via `mapAccountCreditToTransaction`. Required: id, amount, financial_account_id, observed_at. `tx_hash` / `memo` never invented when omitted. If the running Mboka env returns 404, UI surfaces must fail closed (no mock credits). On Stellar USDC account detail, these rows are now only used to enrich/link matching Horizon payments; the recent list itself is Horizon-backed. Horizon is read directly from the browser: a bare `STELLAR` network key resolves to testnet unless the build sets `NEXT_PUBLIC_STELLAR_NETWORK=public` (keep it equal to Mboka's `STELLAR_HORIZON_NETWORK`); a Horizon `404` (unfunded or unknown account) is an empty list, never retried. See Stellar inbound mapping notes below. |
| Order status lifecycle | `GET /v1/orders/{merchant_order_id}` | Post-accept, `lib/hooks/useOrderStatus.ts` polls with exponential backoff (2s → 30s cap) until the order reaches a terminal status (`completed`/`failed`/`refunded`/`canceled`) or freezes (`frozen`, needs manual review — not terminal, see `app/services/orders/status.py` `_ALLOWED_TRANSITIONS`). On terminal, it invalidates `["transactions"]`, `["transactions-page"]`, `["transaction", id]`, and `["dashboard-summary"]` so the rest of the app reflects the settled order without a manual refresh. Wired into the tx detail modal and the send-modal success step. |
| Reports | derived from `dashboard summary` + `transactions` | Volume-by-day and success-rate are computed client-side from fetched transactions, not hardcoded. |
| Invoices | `GET /v1/invoices/summary`, `GET/POST /v1/invoices/drafts`, `POST /v1/invoices`, `GET /v1/invoices`, `GET /v1/invoices/{id}`, `GET /v1/invoices/{id}/payments`, `POST /v1/invoices/{id}/payments/manual`, `POST /v1/invoices/{id}/pdf`, `POST /v1/invoices/{id}/send`, `POST /v1/invoices/{id}/send-reminder`, `POST /v1/invoices/{id}/cancel`, `POST /v1/invoices/{id}/duplicate`, `POST /v1/invoices/{id}/mark-paid` | Full handoff UI on the Invoices screen (list, detail, 3-step create, share sheet). **No hosted payment links** in the UI — customers pay via PDF instructions. Invoice customers (create-flow picker) are dashboard BFF-only: `GET/POST /api/invoice-customers`. **Stellar USDC** auto-reconciles on inbound credits; **USDT / M-Pesa / bank** show on the PDF and can be recorded via manual payment or mark-paid until automated matching ships. |
| Verification | `GET /api/auth/me` → `kyb_summary.profile.kyb_status`; full KYB wizard via `GET/POST/PATCH /api/businesses/{id}/kyb/*` | **Customer-vault semantics (partner `/partner/customers*` upstream):** requirements → profile → docs → `POST …/kyb/submit` → poll. Status stays **`pending`** through initiate/profile/docs (vault `incomplete`); only final submit flips to **`submitted`** (vault `pending_review` / “In review”). After submit, FE calls `POST …/kyb/status/poll` (sync from vault) and may use `GET …/kyb/status` for cached reads. Money CTAs and deposit-account creation stay gated until `kyb_status === "approved"`. Multipart uploads go through `/api/mboka/...`. **Save as you go:** each Continue in the wizard saves that screen with `POST …/kyb/profile` (first save) or `PATCH …/kyb/profile` (after), sending only that screen's fields (`buildSectionPayload`: business details, activity, or `registered_address`). Owners are saved only at the end of their step, because PATCH replaces the whole `associates` list. Unsaved typing on the current screen is kept in `sessionStorage` (`lib/services/kybDraftStore.ts`, this tab only, never ID numbers/BVN/NIN, cleared on submit and sign-out) and merged over the saved profile on reload. Owner `residential_address` has no `street2` in `AssociateAddressIn`, so the apartment line is appended to `street`. **Changes requested:** a `rejected` profile carries `reviewer_notes` and `review_findings.items[]` (`key`, `label`, `result` pass/fail, `reason`) from the partner webhook; the Verification page lists failed items and resubmits through the same `POST …/kyb/submit`. **Errors:** a 422 arrives as `{message: "Validation error", data: {errors: [{loc: "body.website", msg: "Value error, …"}]}}`; `lib/services/kybErrors.ts` (`parseKybError`) maps each `loc` to its wizard field, shows the backend's reason under that field, and takes the user to that screen. Submit's `Missing: …` items are matched to document cards (marked and reopened on Documents) or to fields. 409 on `registration_number` goes on that field; 5xx/502/413 get plain messages. The UI never shows a bare "Validation error". `lib/services/kybFieldQuality.ts` runs the backend's KYB junk-input checks (`app/utils/kyb/field_quality.py` on main: business name, identifiers, website domain, E.164 phone) in the browser first. `lib/services/kyb.contract.test.ts` checks every payload against `lib/api/openapi.json`. |
| Developer / API keys | `POST/GET/PATCH/DELETE /api-keys/*`, `POST /api-keys/{id}/revoke`, `POST /api-keys/{id}/rotate` | Keeps the original three-row design (secret key / webhook URL / webhook signing secret). The list endpoint (`ApiKeyListOut`) omits `webhook_url`/`webhook_secret`, so each key's detail is fetched via `GET /api-keys/{id}` to fill those rows. Full plaintext key exists only in the create/rotate response — that key's row auto-reveals with working Reveal/Copy; for every other key those two buttons render in place but disabled, with a title explaining the key is only shown once. |
| Ops liquidity | `GET /v1/liquidity/stellar` | Admin-gated developer panel for the current Stellar stable swap book. Shows pairs plus `refreshed_at`; no trading UI on the merchant nav. |
| Collect Fund (stablecoin) | `GET …/deposit-instructions` (entity account) + ready FinancialAccount rails | **USDC on Element EVM rails** process into Stellar USDC home (CCTP). **EURC/USDT on Stellar only** convert via Aquarius. Fund modal copy must not imply EURC on Base/EVM or instant cross-rail credit. Intermediate CCTP rows appear as `processing` on `GET /v1/transactions` (`cctp_*`). |
| Add Account → Bank Account | `POST /v1/iban/accounts` | Issues IBAN/bank deposit coordinates. A partner row that comes back `status: closed` is not a successful open (409, and the dashboard shows that error — closed rows are hidden from the account list, so a 201 would look like nothing happened). Backend accepts **EUR and USD only**; the design's other 9 currencies render disabled rather than failing after a click. The **Account Name** is sent as `account_name`. **Monthly fee consent:** while the modal is open, the fee figure and `fee_schedule_version` both come from `GET /v1/iban/accounts/eligibility` (the bootstrap eligibility block has no version; its figures are only shown until the live read lands). Unless the currency has a published `0.00` fee, Create stays disabled until that read has loaded (with or without a figure), and the fee box can only be ticked once it has; if the read fails, "We can't show this account's fee right now. Try again shortly." (with Try again) blocks submit, even when an older figure is cached. A tick counts only for what was shown: it is tied to (currency, fee amount, fee currency, `fee_schedule_version`) and drops if any of them changes (an identical refresh keeps it). Ticking the box sends `fee_acknowledged: true` and `fee_schedule_version` (dropped, never truncated, if over 64 chars). Same fields on the stablecoin open below. The box is never offered without a real figure. Errors: `409 account_fees_past_due` → "You have an unpaid account fee. Pay it to open new accounts." with a link to Account fees; `422 account_fee_ack_required` → eligibility is re-read; the box appears once a figure is available, otherwise the "can't show this account's fee" message blocks submit; `403 account_fee_ack_not_allowed` → only `money:write` roles (admin, finance, operator) can accept the fee. Both successful opens invalidate `QK.accountFees`. **Several accounts per currency:** eligibility (and the bootstrap eligibility block) carries `max_accounts_per_currency`, the banking provider's limit — absent or `1` means one per currency. A currency stays selectable in the modal until it holds that many open accounts (`fullFiatCurrencyCodes`, counted by account id). When the business already holds the currency the dashboard sends `additional: true`, which opens another account instead of returning the one held; the name is required, must differ from the other accounts in that currency, and is what tells them apart on cards and in pickers (`fiatAccountLabel`). `409` covers the limit being reached and a name already in use. Fiat accounts are selected by account id (`fiatAccountKey` / `findFiatAccountByKey`), never by currency. **Pending accounts:** `status: pending` means the account has no bank details: the banking provider generates them on request and charges for it, so nothing asks automatically. Once the account exists at the provider it carries `internal_account_number` (shown as the Mboka number); such an account (`isPendingButUsable`) reads "Open — no bank details yet", behaves like an active account for Send, Fund, Convert, Move and card funding; only being paid from a bank needs the bank details. The balance card shows `features/deposit/BankDetailsOffer` (one row: the Mboka number with copy, and **Generate bank details**) in place of the balance-history shell; it calls `POST /v1/iban/accounts/{id}/bank-details` once on the user's click; "Check again" afterwards only calls `…/sync`, which never generates. **Send to a Mboka number:** the Move modal (`BookTransferModal`) can send to another Mboka account: `GET /v1/iban/accounts/recipient?mboka_number=&currency=` returns `{account_id, currency, holder_name, is_own}` (every miss is the same 404; 20 lookups a minute), the holder's name is shown before and on the review step, and the returned `account_id` is the `destination_account_id` of the existing book-transfer preview/confirm. **Errors:** opening an account or generating bank details returns the backend's customer-ready message (what is missing, not available in the business's location, or the banking partner not responding with `503` and `data.code = provider_unavailable`); the dashboard shows `ApiRequestError.message` as it is. |
| Add Account → Stablecoin Account | `GET /v1/entities`, `POST /v1/entities/{id}/accounts` | Opens a partner FinancialAccount (`asset_type: stablecoin`). **USDC on Base, Polygon, and Stellar**; allowlisted Stellar-only stables currently include **USDT** and **EURC**. Ethereum renders disabled. One account per currency × network. Uses the first linked entity; fails closed with a clear message when none exist. `display_name` is sent from the Account name field. |
| Wallets screen — currency account list | `GET /v1/iban/accounts/eligibility`, `GET /v1/iban/accounts`, `GET /v1/entities` → `GET /v1/entities/{id}/accounts` | Eligibility is checked first so an unverified business sees a "Verification required" banner instead of a raw 400 from the list call (`list_accounts` requires KYB/KYC approval — see `app/controllers/deposit_accounts.py`). The IBAN list call only runs once eligibility confirms `eligible: true`. Cards merge fiat IBAN accounts with partner stablecoin accounts (USDC on Base, Polygon, and Stellar, including pending). **Balances** come from partner `balance.{available,current}` when present (fiat via IBAN list; USDC via entity accounts). |
| Wallets — Fund via Interac / open banking | `POST/GET …/payment-requests` | **CAD Interac** runs inside the Add money flow (`features/deposit/InteracFund.tsx`, `lib/hooks/usePaymentRequest.ts`): payer name = business legal name, payer email = signed-in user's email (editable), `client_ref` minted once per request and reused on retry, status polled via `[QK.paymentRequest, entityId, accountId, id]` with order-status backoff until `settled`/`failed`/`expired`/`cancelled`; on `settled` it invalidates deposit accounts, bootstrap, summary and transactions. Responses go through `normalizePaymentRequest` (`lib/services/paymentRequests.ts`; rows without id/status are dropped, never invented). **Status phases** (`paymentRequestPhase`): `awaiting_payer`/`processing`/`pending_settlement` → *Sent*, `settled` → *Paid*, `expired` → *Expired*, `failed`/`cancelled` → *Not paid* (Nuvion reports a declined or unanswered Interac request as `failed`). Expired and not-paid both offer a new request; a failed status check keeps the last status with a "couldn't check" note. **Recent requests** under the form: `GET …/payment-requests?limit=5` via `[QK.paymentRequests, entityId, accountId, limit]` with Skeleton / EmptyState (empty + fail-closed error); invalidated on create and on any terminal status. **Interac rules** (Nuvion Interac guide, re-enforced by Aggregator): amount 1.00–25,000.00 CAD; note 5–200 chars (empty → `Fund <account>`); the Aggregator folds disallowed characters in the note and payer name. **Freshness:** Mboka serves an open local row for at most 30s, then re-reads from the Aggregator, which asks Nuvion with `PATCH /funding-sessions/{id}` (no webhook fires for decline/expiry; the Aggregator also polls every 180s). **Emails:** Mboka emails the business (sent / paid / expired / not paid) in Mboka branding; Interac/Nuvion email the payer. EUR/GBP open banking still uses `FundPaymentRequestModal`. Never opens raw Nuvion hosts. |
| Add money — fiat accounts (USD/EUR/GBP…) | bootstrap `fiatAccounts` / `GET …/deposit-accounts`, `POST /v1/iban/accounts/{id}/sync` | Active and pending non-Interac fiat accounts are listed on the Add money account step. Choosing one asks how the money comes in: **Bank transfer** shows its own bank details (`buildDepositAccountDetailSections` + `resolveDepositDisclaimer`, `features/deposit/FiatAccountDetails.tsx`), each copyable; pending accounts say the details aren’t ready. **Mobile money / African bank** (EUR/USD/GBP when `planAfricanFundOrchestration(...).canRunAfricanOnRamp`) runs the OnRamp into the Polygon USDT account and background-converts into the fiat account (`openAfricanFundOnRamp({id, currency})`). **Open banking** (EUR/GBP with an entity) opens `FundPaymentRequestModal`. Opening one runs the same one-time instructions sync as the account-detail modal when `needsDepositInstructionsSync` is true. **Fund inside an account** opens this flow with that account chosen (`fundFromAccountTarget`): a stablecoin wallet starts at the method step, a CAD account with an entity goes to Interac, any other fiat account opens on that fiat method step. |
| Wallets — Move (book transfer) | `POST …/book-transfers/preview`, `POST …/book-transfers` | Same-currency VA→VA via Mboka. |
| Wallets — Bank payout | `GET …/payout-methods`, `POST …/payouts/preview|confirm` | Used by bulk payouts. Single sends from an account go through the global Send flow (`/v1/sends`). |
| Payouts (send to many) | `POST /v1/payouts/batches/preview\|confirm`, `GET …/accounts/{account_id}/payout-batches[/{id}]`, `POST …/{id}/sync`, `GET …/{id}/export?format=pdf\|csv`, `GET …/{id}/items/{item_id}/receipt` | On by default (`features/payouts`); `NEXT_PUBLIC_SEND_TO_MANY=0` switches it off. See Payouts mapping notes below. |
| Payment links | `GET/POST /v1/entities/{entity_id}/payment-links`, `GET/PATCH …/payment-links/{link_id}`; public (BFF only): `GET /api/public/v1/payment-links/{id}`, `POST …/{id}/estimate`, `POST …/{id}/quotes`, `POST …/{id}/payments`, `GET …/{id}/payments/{payment_id}[/checkout|/instructions]` | `features/payment-links` (Commerce → Payment links) and the public `/pay/{id}` page. See Payment links notes below. |
| Recipients | `GET/POST /v1/recipients`, `POST /v1/recipients/check`, `POST /v1/recipients/import`, `GET/PATCH/DELETE /v1/recipients/{id}`, `POST …/{id}/restore\|block\|unblock`, `POST …/{id}/methods`, `PATCH/DELETE …/{id}/methods/{method_id}`, `POST …/{id}/methods/{method_id}/replace`, `GET …/{id}/history`, `GET …/{id}/activity` | `features/recipients` (Money → Recipients, `/dashboard/recipients`), Send's Pay again picker and the invoice recipient picker. See Recipients notes below. |
| Send money ("by country" tab) | `POST /v1/orders/quote`, `POST /v1/orders/{quote_id}/accept`, `GET /v1/supported/catalog` | OffRamp payout flow. See mapping notes below. |
| Send money ("Stablecoin" tab) | `GET /v1/entities`, `GET /v1/entities/{id}/accounts`, `GET /v1/collect/cctp/supported-chains`, `POST /v1/accounts/{account_id}/sends/preview`, `POST /v1/accounts/{account_id}/sends` | Phase 4 account-native send. **USDC** sources from the Element Stellar home; dest chips are Collect-supported EVM chains + Stellar (`0x…` or `G…`). **USDT** remains same-chain Base/Polygon. Preview → confirm with **required** `Idempotency-Key`. No CCTP jargon in UI. See Account-send mapping notes below. |
| Add money (`features/deposit/DepositFlow.tsx`) — mobile money / bank | `POST /v1/orders/quote` (`order_type: OnRamp`), `POST /v1/orders/{quote_id}/accept` | Fiat-in top-up to the business treasury wallet. Shows `payment_instructions` after accept (momo STK prompt or bank coordinates). Reuses `GET /v1/supported/catalog` for OnRamp provider `networkId`, `useOrderStatus` for post-accept polling, and `Idempotency-Key` on quote. See OnRamp mapping notes below. |
| Convert (intra FX) | Ledger: `POST …/accounts/{id}/conversions/preview` → confirm → poll `GET …/conversions/{cvj_*}` when `route: bridged`. Stellar swaps: `POST /v1/stellar/swaps/quote\|confirm`. Legacy Phase-3 `POST /v1/conversions/quote` is **not** used for own-account Convert. | **Own-account Convert only** (credits another of the user’s accounts — not remittance OnRamp/OffRamp). Pair routing in `lib/services/convertRoutes.ts`: same-currency fiat → book transfer; **every** other cross-currency pair of owned accounts (any bank fiat ↔ USDC/USDT, fiat↔fiat, USDC↔USDT) → **ledger FX**; any Stellar USDC leg → **bridged ledger FX** (CCTP staging, minutes; poll `cvj_*`). Destinations are user-owned accounts. **Convertible currencies** = every fiat the customer can hold (Nuvion catalog incl. NGN/KES/TZS/ZAR, plus fiats opened on their entity) + USDC/USDT; no client-side list. A junk code → `422` + `data.supported` (live set), rendered by `describeLedgerConversionError`; a pair Nuvion won't price → `422 pair_not_supported`. **Stellar USDC → owned fiat**: preview ensures the internal Base USDC staging account (reused if it exists, created otherwise — the user never opens it), confirm starts `cvj_*`, CCTP mints to staging, ledger FX credits the held destination. Reverse for owned fiat → Stellar USDC. Fiat ↔ fiat is direct ledger FX, no staging. While staging is still opening → `409 bridge_account_pending` (show "setup in progress", retry). The user must already hold the destination account. UI copy says Convert / account names, never CCTP. OnRamp/OffRamp remain the external corridor paths. Min amount **1.00**. No user reference/narration required (confirm uses auto `idempotency_key`). **UI Settled / Converted only when confirm `status` is `completed`** — a direct FX that returns `pending` shows Converting (not Done); never invent `completed` when status is missing. |
| Cards | `GET/POST /v1/entities/{entity_id}/accounts/{account_id}/cards`, freeze/unfreeze, `DELETE …/cards/{card_id}`, `GET …/cards/{card_id}/transactions`, `GET …/card-transactions`, **SSE** `GET …/card-transactions/watch` | **Active fiat USD only**. The Cards page lists cards from **every** active fiat USD account (`resolveUsdFundingAccounts`, one `issued-cards` query per account); card actions use the card's own `entity_id`/`account_id`. Create card has a **Funded from** picker over those accounts (first = primary). Card spend list + live SSE still follow the primary USD account. `DELETE …/cards/{card_id}` removes a card that **failed to issue** (`status: failed`, no PAN): Mboka marks its mirror row `closed` (hidden from list); live cards get a validation error (closing those needs a partner call not exposed yet). Local-first spend on Mboka (lazy Aggregator backfill when empty). Live spend via SSE `card.transaction` / `card.status` (`useCardTransactionsLive`). PAN/CVV on create/credentials only. |
| Account fees | `GET /v1/billing/account-fees?months=6` (`QK.accountFees`) | `features/billing` (Workspace → Account fees, `/dashboard/billing`). See Account fees notes below. |
| Support / Help | `POST /v1/support/issues` | Help modal (sidebar + More sheet) shows public channels `info@elementpay.net` and WhatsApp `+254 720 752314`, plus an authenticated issue form. Mboka emails `SUPPORT_ADMIN_EMAILS` (env, comma-separated) with session context and Reply-To set to the customer. |
| Receive (fiat tab) | `GET /v1/iban/accounts` | Shows real IBAN/bank deposit coordinates from issued currency accounts (Track 3). No balances — coordinates only. |
| Receive (stablecoin tab) | `GET /v1/entities/{id}/accounts` (+ summary treasury for EVM) | Network chips: Base, Ethereum, Polygon, Solana, and **Stellar** (Stellar hidden for USDT). Stellar shows the ready entity USDC deposit address (`G…`) — never the EVM treasury `0x`. Missing Stellar wallet fails closed with a clear message. Ethereum/Solana have no custodial account rail; they still show the EVM treasury when present. |
| Public SEO pages (`/payouts`, `/payouts/[country]`, `sitemap.xml`, `llms.txt`, `llms-full.txt`) — `features/marketing/coverage.ts` | `GET /api/v1/supported/catalog` (server-side via `callMboka`, unauthenticated, revalidated daily) | Payout country pages are generated from enabled `offramp.countries` only (international bank currencies are covered by the static `/accounts/*` pages). Fails closed: a country page 5xx's when the catalog can't be read (crawlers retry instead of dropping the URL) and 404s once the catalog drops the corridor; listings (index, sitemap, llms.txt) render without payout entries instead of inventing them. Account pages (`/accounts/usd|eur|gbp|cad`) are static and only state what `depositAccounts.ts` / the Interac rows above support. |
| Public `/exchange-rates` page — `features/marketing/liveRates.ts`, `app/exchange-rates/page.tsx` | `GET /api/v1/exchange-rates` (server-side via `callMboka`, unauthenticated, revalidated hourly) | USD-base indicative rates (KES, NGN, GHS, UGX, TZS, ZAR, MWK per the backend route) replace the design's sample table and feed `ExchangeRateSpecification` JSON-LD. Fails closed: on any error or an empty/invalid payload the table shows `—` and the quick answer says live rates are unavailable — sample numbers are never shown. Same endpoint as the homepage calculator (client-side, `QK.landingExchangeRates`). |

## Limited or local-only surfaces

| Area | Why |
|---|---|
| Add money — **Stablecoin** (`features/deposit/StablecoinAddress.tsx`) | Address comes from the matching ready entity account (Stellar USDC = `G…`); EVM chips may show the dashboard-summary treasury. Network chips are Base / Polygon / Stellar only (`DEPOSIT_STABLECOIN_NETWORKS` — same creatable rails as Send). Mock `DEPOSIT_ADDRESSES` / Ethereum / Solana are not used. On allowlisted Stellar stables like USDT / EURC, the helper copy warns that inbound funds still credit as **USDC**. **Inbound visibility** is split by surface: Stellar USDC account detail reads recent on-chain wallet payments directly from Horizon (`/accounts/{G}/payments?order=desc&limit=&join=transactions`) and prefers ElementPay presentation only when a matching `tx_hash` already exists in `GET /v1/account-credits` / projected `GET /v1/transactions`. No client POST report-hash. If Horizon or Mboka credits are unavailable, fail closed (see Wired row + mapping notes). |
| Bulk-payout modal | When `STELLAR_BULK_PAYOUTS_ENABLED` is false we keep the local waitlist. When enabled, the modal submits real Stellar batch disbursements via `POST /v1/disbursements/stellar/preview` and `POST /v1/disbursements/stellar/confirm`, then shows the returned batch id + per-row statuses. **Send**, **Bulk**, and **Top up** entry points are KYB-gated like IBAN accounts until `kyb_status === "approved"`. |
| Team screen (+ invite modal) | **Wired** via `lib/services/team.ts` → `GET/POST/PATCH/DELETE /api/businesses/{id}/members…` and invite revoke/accept. Admins manage; other roles can view. Accept deep-link: `/team/accept?token=…`. |
| Cards — **Fund / Withdraw as prepaid load** | Partner docs: `amount` on issue is **not** a card wallet top-up. Cards spend the linked **USD** account balance. UI “Fund USD” opens the USD deposit fund flow instead of a fake card load. |

> Team is live against Mboka membership APIs (`lib/services/team.ts`).
> Cards issuing is live against active fiat USD (`lib/services/cards.ts`).
> Card spend/authorizations (including declined) load via `…/card-transactions` (`lib/services/cardTransactions.ts`). Sandbox lists may still be empty when the partner does not simulate spend.
> Card create / freeze / unfreeze / remove / credentials require `money:write` (viewers can list/read only).

## Account-send mapping notes (`lib/services/accountSends.ts`)

- Uses Phase 4 partner accounts — **not** the Privy treasury wallet on
  dashboard summary. Source accounts come from `GET /v1/entities` →
  `GET /v1/entities/{id}/accounts`, filtered to ready `stablecoin` rails:
  **USDC** prefers the Element Stellar home; **USDT** on Base / Polygon
  (`lib/services/entities.ts`). Stellar has no USDT send path.
- USDC dest chips come from `GET /v1/collect/cctp/supported-chains` (when
  present) plus Stellar (`lib/collect/sendDestChains.ts`). Preview always
  posts against the Stellar USDC home account id; `network` is the **dest**
  chain (`Base` / `Polygon` / `Ethereum` / `Optimism` / `Arbitrum` / `Stellar`).
  Aggregator bridges Stellar→EVM when `CCTP_STELLAR_TO_EVM_SEND_ENABLED` is on.
- Create Account → Stablecoin opens the same surface via
  `POST /v1/entities/{id}/accounts` with
  `{ asset_type: "stablecoin", currency: "USDC"|"USDT", network: "Base"|"Polygon"|"Stellar", display_name }`
  (`buildStablecoinOpenPayload` / `entitiesApi.openAccount`). USDT + Stellar is rejected in the UI.
- Preview: `POST /v1/accounts/{account_id}/sends/preview` with
  `{ to_address, amount, network }`. On EVM dests, `to_address` must be a
  20-byte `0x` EVM address (ENS / `.eth` rejected). On Stellar it must be a
  56-character `G…` public key. Min amount **1.00** (USDC or USDT). The dashboard does
  **not** rewrite a Stellar key as EVM.
- Confirm: `POST /v1/accounts/{account_id}/sends` with `{ preview_token }`
  and a required `Idempotency-Key` header (8–64 chars). The dashboard mints
  a fresh UUID per confirm attempt.
- Stellar account-sends are supported end-to-end for **USDC**: Mboka accepts `G…` +
  `network: Stellar`, and the aggregator pays Circle USDC on Horizon from the
  Element-custodial wallet (same path OffRamp auto-send uses). Destination must
  be funded on-network with a Circle USDC trustline.
- UI copy never says “CCTP”; Fund / Send show chain names only.
- If no ready Stellar USDC home exists for USDC send, the Stablecoin tab
  fails closed with a clear message rather than simulating a send.

## OnRamp (deposit) mapping notes (`lib/services/orders.ts`)

- UI: the full-screen Add money flow (`features/deposit/DepositFlow.tsx`) replaced `components/deposit/DepositModal.tsx`. Its steps (account → method → country → provider → amount → check and pay) drive the same DashboardApp deposit state and handlers; nothing about the wire calls changed.
- There is no OnRamp estimate endpoint, so the amount step shows limits only and says the fee and rate come on the next step. The quote (`POST /v1/orders/quote`) is fetched on Continue and is the first time figures are shown.
- Minimum deposit: Mboka requires every OnRamp to be worth at least 5 USD (`ONRAMP_MIN_DEPOSIT_USD`), in any currency. `GET /v1/supported/catalog` carries `min_deposit_usd` at the top level and `min_deposit` on each `onramp.countries[]` and `international_bank.currencies[]` row, and raises on-ramp provider `min_amount` to it. The amount step shows the higher of the provider minimum and `min_deposit` (`withMinDeposit`); when the receive side is locked it checks `min_deposit_usd` for dollar assets (`receiveMinDeposit`). Without these fields only provider limits apply. A smaller amount returns `422` with `data.code: "below_minimum_deposit"`, `field`, `min_amount`, `currency` and `min_amount_usd`; `minimum_deposit_unverified` means the amount could not be valued and the user should retry.
- After accept, the result screen maps `GET /v1/orders/{id}` status: `completed` → Money received; `failed`/`refunded`/`canceled`/`expired` → Not completed; anything else → waiting (mobile money: Check your phone). Bank rails show the accepted `payment_instructions` with the quoted fee.

- Always `order_type: "OnRamp"` (fiat in → crypto to the business treasury wallet).
- `local_amount` = the amount the user types in the deposit modal, in the corridor's fiat currency (not USD).
- `wallet_address` = `dashboard summary.totals.wallet_address` (same server-derived treasury wallet as Send's `refund_address`).
- `source.accountType`: `mobile` rail → `momo`, `bank` rail → `bank`. Same E.164 normalisation as OffRamp, applied to the payer's MoMo number only.
- `source.accountName` = the authenticated business's legal/display name from `GET /api/auth/me`.
- `source.networkId` comes from `GET /v1/supported/catalog` → `onramp.countries` (via `onRampProvidersForRail`) when the catalog has a match; omitted otherwise.
- After accept, `payment_instructions` is mapped to display rows via `buildPaymentInstructionRows()` — bank account/reference fields or momo "check your phone" UI, never raw JSON.
- Quote creation sends a fresh `Idempotency-Key` per attempt; accept reuses `quote_id` as the idempotency key (backend contract). Handles **401** (session refresh via proxy), **410** (re-quote), **409** (duplicate accept treated as success).

## Send-money mapping notes (`lib/services/orders.ts`)

- Always `order_type: "OffRamp"` (business wallet → recipient's fiat rail).
- `crypto_amount` = the amount the user types in the "Amount (USD)" field,
  treated 1:1 as USDC — a deliberate simplification, not a real FX quote
  until `POST /v1/orders/quote` returns one.
- `refund_address` = `dashboard summary.totals.wallet_address` (the
  business's custodial treasury wallet). **Server-derived** — the backend
  resolves it from the authenticated principal and the client never supplies
  it, since a caller-supplied refund address could redirect a failed payout.
  This field was missing from `GET /v1/dashboard/summary` until 2026-08-02,
  which made the Send flow fail closed on every attempt with "No treasury
  wallet is provisioned for this business yet".
- `destination.accountType`: `mobile` rail → `momo`, `bank` rail → `bank`.
  Any other rail type throws rather than guessing.
- `destination.accountNumber` is normalised to **E.164** for mobile rails via
  `toE164()`, using `COUNTRIES[].dialCode`. The corridor rejects local formats
  (`"Invalid phone number for this corridor", expected_dial_code: 254`), and
  the input's own placeholder is local (`0712 345 678`) — so before this every
  mobile-money payout failed. Bank account numbers are passed through
  untouched: they can legitimately start with `0`, and rewriting one would
  send money to a different account.
- `destination.networkId` (aggregator provider id) is now resolved from
  `GET /v1/supported/catalog` (`lib/services/catalog.ts`,
  `offRampProvidersForRail`/`networkIdForProvider`), for the country + rail
  type the user picked in the "by country" tab. When the catalog has a real,
  enabled provider list for that corridor
  (`data.offramp.countries[ISO]`, falling back to
  `data.international_bank.currencies[CCY]` for cross-border wire
  currencies like EUR/USD/GBP that aren't modeled as "countries" upstream),
  the send modal's provider chips render those real providers and the
  selected one's `id` is sent as `networkId`. When the catalog has no match
  yet for a corridor (not onboarded, still loading, or the aggregator is
  unreachable), the modal falls back to the existing hardcoded
  `COUNTRIES[].rails[].options` list and `networkId` is omitted, same as
  before — the aggregator then falls back to its own default provider for
  the rail. `refund_address` and mobile E.164 normalisation are unaffected.
- **410 quote expired** on `POST /orders/{quote_id}/accept`: the UI clears
  the stale quote, returns to the amount/recipient step, and shows "That
  quote expired. Press Review to get a fresh price, then try again." —
  pressing Review re-runs `POST /v1/orders/quote` with the same inputs
  rather than retrying `accept` on a dead `quote_id`
  (`isQuoteExpiredError` in `lib/services/orders.ts`).
- **409 already accepted** on `POST /orders/{quote_id}/accept` (e.g. a
  double-click): treated as a completed send rather than an error, since a
  duplicate accept means the order already exists
  (`isQuoteAlreadyAcceptedError`). The success screen falls back to its
  generic amount/recipient summary line since the 409 response doesn't
  carry the original accept payload.

## Unified sends (`lib/services/unifiedSends.ts`) — always on

Source: local checkout `../Mboka-Backend` (branch `feat/unified-sends`, `app/routes/unified_sends.py`, `app/schema/unified_sends.py`); types generated from its OpenAPI spec.

The Send composer prices and sends every method through one contract; there is no env flag (`NEXT_PUBLIC_UNIFIED_SENDS` is no longer read). Only when `GET /v1/sends/options` fails does it fall back to the order (`/v1/orders/quote` → accept) and account-send (`/v1/accounts/{id}/sends`) wiring described above and below.

**Send from an account page:** the Send button opens this composer with that account as the payer (`sendOrigin` / `sendAccountId`), kept through the method choice. When a send reaches a final status, balances and money views refresh once.

| Step | Call | Used for |
|------|------|----------|
| Destinations + balances | `GET /v1/sends/options` (cached 5 min, `QK.sendOptions`) | Resolving the picked provider / chain to a `destination_id` |
| Amount screen | `POST /v1/sends/estimate` (debounced 500 ms, `QK.sendEstimate`) | Indicative fee and total before any recipient is entered; labelled "(estimate)" |
| Review | `POST /v1/sends/quote` | Binding fee, rate, total debit, receive amount and expiry |
| Send | `POST /v1/sends` with `Idempotency-Key` | Returns at once in `sending`; one send per quote even on a double click |
| Status | `GET /v1/sends/{send_id}` (`QK.unifiedSend`) | Polled every 2 s for the first minute, then 5 s; 15 s while a provider refund is pending; stops on a final status |

Mapping rules:

- **Destination lookup** matches country + method + provider name against `options.destinations` and only accepts `status: "live"`. No match fails closed with a message; nothing is guessed.
- **Source** is the wallet the composer already selected (`source_account_id`), and the amount is sent in that wallet's currency.
- **Figures are never recomputed.** `total_debit`, `fee`, `receive_amount` and `rate` are shown as returned. `toOrderQuoteShape` / `toSendPreviewShape` only re-label them for the existing review screen.
- **Status**: `sending` and `processing` both show as processing; `delivered`, `failed` and `refunded` map one to one. `refunded` is its own state.
- **Failure copy** is `failure.message` from the backend. A confirmed refund shows `refund.amount`, which after a converted send is in the stablecoin it was converted into, not the original currency.
- **Errors**: every 4xx carries `data.error = {code, message, field, limit}`; `message` is shown as-is. `quote_expired` sends the user back to Review for a fresh price.
- **Request budget**: Mboka limits requests per peer per minute (`AUTH_FLOOD_GENERAL_PER_MINUTE`, default 60) and the BFF is one peer, so polling and the estimate debounce are deliberately no faster than the existing order tracker.
- **Empty responses fail closed**: every `unifiedSendsApi` call throws `ApiRequestError` (502) when the envelope has no `data`, so a missing quote is never treated as a price.

### Payout rails paid from a fiat balance (China, UK, US)

Source: Mboka-Backend PR [#410](https://github.com/elementpayHQ/Mboka-Backend/pull/410) (`app/services/send_routing/catalog.py`, `planner.py`, `legs.py`) and Aggregator PRs [#1536](https://github.com/elementpayHQ/element-pay-aggregator/pull/1536) / [#1540](https://github.com/elementpayHQ/element-pay-aggregator/pull/1540) (`payout-methods` rows). Africa is never paid over these rails (Mboka provider policy).

- **Rails** are the `options.destinations` with `source_account_ids` (`payoutRailDestinations`). For CNY: "China bank transfer" (wire), "CIPS" (when switched on), "Alipay" / "WeChat Pay" (when switched on) and "SWIFT". GBP adds "Faster Payments"; USD adds "RTP" and "Zelle".
- **Pay from** (`payoutRailSources`): the rail's own balance first, then the business's other fiat balances. Paying a CNY rail from USD is quoted by the backend as a ledger FX leg into the CNY account, then the payout; the picker labels those balances "converted to CNY". Stablecoin wallets cannot pay these rails.
- **Amount** (`payoutQuoteAmount`): sent as typed, in the rail's currency or the paying balance's (`amount_currency`); anything else asks for the rail's currency. Nothing is converted in the browser.
- **Limits** come from `destination.limits` (`destinationLimits`), which the Aggregator publishes per rail: CNY wire / CIPS 420 – 35,593,243 CNY, Zelle 1 – 100,000 USD.
- **Timing** (`payoutRailArrival`): wallets "Usually arrives the same day"; CNY bank transfers and SWIFT "Usually arrives in 1–3 business days".
- **Recipient fields** come from `required_fields` (`recipientExtraFields`) and go in `recipient.details`:
  - CNY rails need `identification_type` (picked from `L` business licence, `P` passport, `N` national ID, `D` driving licence, `T` tax ID), `identification_number` and `identification_issuing_country`. Type `L` also sends `beneficiary_type: "business"`, so the recipient is paid under its registered name.
  - Faster Payments needs `sort_code` (6 digits, sent without dashes) and an 8-digit account number.
  - Wallet rails (`account_field.type === "wallet_identifier"`) take an email or an international phone number in the account box; Zelle needs a US number (`+1` and 10 digits). The backend infers `wallet_identifier_type`.
- **Saved recipients** keep a rail's non-secret details (SWIFT/BIC, sort code, ID type …) encrypted at rest; the ID number is never saved (see `docs/saved-recipients.md`).
- **Fees**: CNY and Zelle rails have no ElementPay fee row yet, so the quote shows the provider's fee only until finance adds one.

### Interac e-Transfer send (`features/send/InteracSend.tsx`, `lib/services/interacSend.ts`)

Source: Mboka-Backend PR `feat/interac-send` (`app/services/send_routing/catalog.py`, `legs.py`), Aggregator `app/services/psp/nuvion/transfers/bank_payout.py`, Nuvion https://docs.nuvion.co/api-reference/transfers.

- **When it shows**: the "Interac" row on *Where is the money going?* is live only when `options.destinations` has `dst_ca_interac_email` with `status: "live"`. Mboka adds that destination only when the business has a ready CAD account, and `methods[interac]` is `unavailable` otherwise. With the flag off, the row stays *Coming soon*. With no CAD account it is disabled: "Needs a CAD account".
- **Steps** run inside the Send flow, with their own TanStack queries: recipient → amount → check and send → status. Loading uses `Skeleton`. A missing CAD account shows `EmptyState`. An options error shows `EmptyState` (`tone="error"`) with *Try again*. A status-read error shows `EmptyState` too, because the send was already submitted.
- **Recipient** (`POST /v1/sends/quote`): `recipient.name`, `recipient.account` = the payee's email, and `recipient.details = {security_question, security_answer, beneficiary_address_line_1, beneficiary_city, beneficiary_postal_code}`. The address is required because the Aggregator creates the Nuvion counterparty from it. Limits: question ≤ 256 and answer ≤ 128 characters, as the Aggregator enforces them (Nuvion documents none). The answer may not appear in the question.
- **Answer is write-only**: it is sent once in the quote request and never shown again. Mboka stores it encrypted with the account blob, never returns or logs it, and does not resend it on confirm, because the Aggregator's preview token seals it. The recipient shows as a masked email (`j•••@example.ca`).
- **Amount**: CAD only, from a CAD account (`source_account_ids`). The maximum is `limits.max` (CAD 25,000 per transfer per Nuvion; that is also the client fallback). The amount must not exceed the available balance. No minimum is documented. Every figure on review and status uses `<Amount>`.
- **Send**: `POST /v1/sends` with one `Idempotency-Key` per quote. It invalidates transactions, summary, bootstrap and send options. `quote_expired` returns to the amount step with a fresh-price note.
- **Status** `<Badge>`: `sending` → *Sending*, `processing` → *Processing*, `delivered` → *Sent*, `failed` → *Not sent*, `refunded` → *Refunded*. Failure copy is `failure.message`. Mboka emails the business `account.send.completed` or `account.send.failed` once per send.
- **Errors** with `field` go back to that input: `recipient.account` → email, `recipient.details.security_answer` → answer, `amount` → amount. Other errors show as a notice on the amount step.
- Not yet: saving Interac recipients. A saved route would hold only the email, and Q&A re-entry is not built.

Not wired yet: the SSE stream (`/v1/sends/{id}/events`) is not proxied by the BFF, and `POST /v1/sends` returns 503 `sends_unavailable` wherever `UNIFIED_SENDS_EXECUTION_ENABLED` is off on the backend.

## Payouts — send to many (`lib/services/sendToMany.ts`, `features/payouts/`) — on by default (`NEXT_PUBLIC_SEND_TO_MANY=0` is the kill switch)

Source: local checkout `../Mboka-Backend`, branch `feat/bulk-payouts-v2-main` (`app/controllers/payout_batches.py`, `app/schema/payout_batches.py`, `app/services/payouts/*`).

| Step | Call | Notes |
|------|------|-------|
| Price | `POST /v1/payouts/batches/preview` with `entity_id`, `account_id` (the account paid from), `rows[]`, `label`, `allow_partial: true`, `idempotency_key` | Rows: `recipient_name`, `amount`, `currency`, `reference`, and either `phone` + `country` + `network` (mobile money) or `destination` (wallet; `network` = chain for `0x…`). Returns per-row `status` (`ready`/`error` + plain-words `error`), `fee`, `debit`, `receive_amount`/`receive_currency`, `rate`, plus `totals` (`total_debit`, `total_fee`, `complete`, `covered`, `shortfall`) in the source currency and a 15-minute `preview_token`. Re-run on every account / amount change. |
| Send | `POST /v1/payouts/batches/confirm` with the `preview_token` | One idempotency key per payment (held across retries), so a retry or double click replays the same batch. Mboka re-checks the balance. |
| Track | `GET …/accounts/{account_id}/payout-batches?limit=50`, `GET …/payout-batches/{id}` | `QK.payoutRuns` / `QK.payoutRun`. A live run polls every 3 s; every 5th poll calls `POST …/{id}/sync` (read-only: mirrors settled payouts, never sends new ones). |
| Files | `GET …/{id}/export?format=pdf\|csv`, `GET …/{id}/items/{item_id}/receipt` | Downloaded via `apiDownloadBlob`; receipts can go to the device share sheet. |

- **Paying from**: every ready stablecoin and fiat account (`features/payouts/sources.ts`). USDC · Stellar is first and the default. USDC · Stellar runs the Stellar disbursement + mobile money order path; other accounts pay each row through unified sends and need `UNIFIED_SENDS_EXECUTION_ENABLED` on Mboka (otherwise preview says it isn't switched on yet).
- **Fail closed**: a total that can't be priced (`totals.complete: false`, e.g. Stellar path with the catalog down) shows `—` and the button reads "Send to N people", never `0.00`; a run that can't load shows an error state.
- **Statuses**: once no row is queued or sending, the run's status is derived from the row counts (`runStatus`), so a roll-up Mboka hasn't written yet never leaves a finished payment on Sending. Run `processing`→Sending, `completed`→Completed, `partially_failed`→Needs attention, `failed`→Failed. Row `pending`→Queued, `processing`→Sending, `completed`→Paid, `failed`→Failed with `failure_code` explained in plain words (`explainItemFailure`). `unconfirmed` means Mboka couldn't confirm a payout: it is never re-sent automatically.
- **Drafts**: unsent people are kept in `sessionStorage` per business (`features/payouts/draft.ts`); preview tokens are never stored.

## Payment links (`lib/services/paymentLinks.ts`, `features/payment-links/`, `lib/server/payLinkProxy.ts`)

Source: Mboka-Backend PR [#412](https://github.com/elementpayHQ/Mboka-Backend/pull/412) (`app/routes/payment_links.py`, `app/controllers/payment_links.py`, `app/schema/payment_links.py`, `docs/api/PAYMENT_LINKS.md`). Each payer attempt is a payment request on the business's own account, so money settles straight into it.

| Step | Call | Notes |
|------|------|-------|
| List / open | `GET /v1/entities/{entity_id}/payment-links[/{link_id}]` (`money:read`) | `QK.paymentLinks` / `QK.paymentLink`. Detail adds `payments[]` (`pending`/`paid`/`failed`/`expired`). `paid_count` / `paid_total` count settled payments only. |
| Create | `POST /v1/entities/{entity_id}/payment-links` (`money:write`) with `account_id`, `title`, `amount` (string, 2 dp; omitted when `amount_mode` is `open`), `kind`, `description`, `methods`, `amount_mode`, `min_amount`, `max_amount`, `expires_at`, `allow_cross_currency`, `pay_methods` (other held currencies → methods left on, e.g. `{"KES": ["mpesa"]}`) | The picker lists every owned account with its flag or coin mark; ready accounts with a live rail (`linkAccountChoices`) can be chosen. The merchant turns methods on per currency. Response `url` is `PAYMENT_LINK_BASE_URL/pay/{id}`. Mboka must commit the create or the next list / `/pay/{id}` load is a 404. |
| Pause / resume | `PATCH …/payment-links/{link_id}` with `status: active\|paused` | A paid one-time link can't be reopened. |
| Payer: country first | `pay_options[]` on the public link: `{country_code, currency, methods}`, one row per payer country (`country_code` null for stablecoins) | `/pay/{id}` reads `x-vercel-ip-country` / `cf-ipcountry` on the server and passes it as a hint; `startPayOption` picks that country when the link takes it, the only currency otherwise, or asks the payer to pick. `normalizePublicLink` builds the same list from `methods` + `pay_currencies` when the backend sends none. |
| Payer: paying from other African countries | `GET /api/pay/{id}/collect/networks?country_code=UG&method=momo_collect\|bank_collect`, `POST /api/pay/{id}/collect/quotes` (`method`, `country_code`, `network_id`, `phone` in E.164, `payer {name, email}`, `identity {dob, id_type, id_number, address, additional_id_number?}`, optional `amount` in the link currency), then `POST /api/pay/{id}/payments` with the method and the `quote_id` | On any link whose business holds a ready USDT·Polygon, USDC·Base or USDC·Solana account: the money settles there and, when that is not the link's account, is converted into it. `methodsForAccount(account, accounts)` mirrors the backend rule; the backend is the authority. `pay_options` carries one row per country (15) in its own currency, skipping countries the link already serves directly. Each network is listed by name on the pay page (`payChoices`); a bank is one "Bank transfer" row with the bank picked in the details step. The collection partner's fee is only known from the quote, so the page shows "Shown before you pay" until then and always asks the payer to confirm the exact amount. After starting, `next` is `ussd`, `instructions` or `checkout`. ID details are not stored anywhere. |
| Payer: fields and failures | `payer.email` is optional for `momo`, `mpesa` and wallet transfers; a failed payment may carry `failure_reason` (`cancelled`, `declined`, `insufficient_funds`, `wrong_pin`, `timed_out`) | `needsEmail` / `payerFormErrors` mirror the backend rule and the BFF drops an empty email. `failureView` turns the reason into copy; with none it shows the generic failure. |
| Payer: load | `GET /api/pay/{id}` → Mboka `GET /api/public/v1/payment-links/{id}` | Same-origin BFF (`app/api/pay/**`); the payer's IP is forwarded signed (`x-mboka-client-ip`) for Mboka's per-payer rate limit. `QK.publicPaymentLink`. |
| Payer: estimate | `POST /api/pay/{id}/estimate` with `method`, `pay_currency`, optional `country_code`, `amount`, `side` (`pay` when the payer typed their own currency, `receive` for the link's) → `{pay_amount, pay_currency, receive_amount, receive_currency, rate, fee, exact}` | Locks nothing. Called as the payer types (300 ms after they stop, `QK.publicLinkEstimate`) and once for a fixed-amount link paid in another currency. `fee` is null when only the collection partner can say; `rate` is null when nothing is converted. Not called when the payer pays in the link's own currency: the page checks the link's limits itself. |
| Payer: quote | `POST /api/pay/{id}/quotes` with `pay_currency`, `method`, optional `amount` (always in the link currency) | Called when the payer presses pay in another currency. If the locked `pay_amount` equals the estimate on the button the payment starts in the same press; otherwise the page shows the locked amount and asks again. An expired quote is replaced on the next press. |
| Payer: start | `POST /api/pay/{id}/payments` with `method`, `payer {name, email?, phone?, channel?}`, optional `country_code`, `amount`, `quote_id` | BFF checks same origin, caps the body at 4 KB and rebuilds it from known fields. Returns `next`: `checkout`, `interac_email`, `instructions`, `ussd`, or `none`. Phones are sent in E.164 (`+254712345678`) from `<PhoneInput>` with the payer country's code; Tanzania's network goes in `payer.channel`. |
| Payer: bank | `GET /api/pay/{id}/payments/{payment_id}/checkout` | Mboka answers 303 to the bank checkout (https, allow-listed host, fetched at redirect time, never in JSON); the BFF passes only an https `Location` on with `Referrer-Policy: no-referrer`, otherwise sends the payer back to `/pay/{id}?payment=…&bank=unavailable`. |
| Payer: status | `GET /api/pay/{id}/payments/{payment_id}` | `QK.publicLinkPayment`; polls 3 s → 15 s backoff while `pending`. |
| Payer: receipt | `payer.email` on `POST /api/pay/{id}/payments` (and on the collection quote) | Mboka emails the payer a receipt when the payment is paid, only if they gave an email. Methods that need an email (bank, Interac, collection) require it; mobile money and wallet transfers offer it as optional ("Email for your receipt"). The paid screen says where the receipt is going when this browser knows the address. The business gets its own short email from Mboka; nothing for the dashboard to call. |
| Payer: errors | Any `/api/pay/**` call | `payCall` throws `PayError {message, status, field}`. Mboka names the field in `data.field` (`phone`, `amount`) on a 400; the page reopens that step and shows the message under the field. Anything else shows as one alert above the pay button with what was typed kept. No answer at all reads "We couldn’t reach Mboka. Check your connection and try again."; a 429 reads "Too many tries. Wait a minute, then try again." |
| Payer: phone numbers | none | `lib/services/phone.ts` holds the length of a mobile number per calling code and `lib/services/orders.ts` (`localDigits`) the three countries whose leading 0 is part of the number (Côte d'Ivoire, Congo, Benin). They mirror `PHONE_RULES` in Mboka's `app/services/payment_links.py`; `PayPage.test.tsx` holds one number per country as people type it and the E.164 that must be sent. |

- **Fail closed**: an unreachable Mboka is a 502 "We couldn't load this payment…"; a paused/paid link, an inactive account or a business that can't move money is a 409 from Mboka and the page says the link isn't taking payments. Unknown shapes from the public endpoints throw (`normalizePublicLink` / `normalizePublicPayment`).
- **Copy**: methods show as "Pay by bank", "Interac e-Transfer", "Bank transfer", "Mobile money", "M-Pesa", "Crypto checkout" and "Wallet transfer" (a transfer into a stablecoin account); the processor is never named.
- **Invoices are unchanged**: the invoice UI still has no hosted payment links (`FORBIDDEN_INVOICE_UI_STRINGS`). A link payment doesn't reconcile an invoice, so link-from-invoice waits for invoice matching on Mboka.
- **Not on dev**: Mboka `dev` has no client-IP signing, so payer rate limits there key on the proxy address.

## Recipients (`lib/services/recipients.ts`, `features/recipients/`)

Everyone the business pays, each with one or more payment methods (`routes` on the wire). Types are `MbokaSchema<"RecipientOut" | "RecipientDetailOut" | …>`; hooks in `features/recipients/useRecipients.ts`. Errors carry `data.error = {code, message, field, limit}`: `message` is shown as-is next to the input `field` names (`account`, `details.<key>`, `name` …), or above the form when there is no field.

| UI | Endpoint | Notes |
|---|---|---|
| List, search, chips | `GET /v1/recipients?q=&status=&type=` (`QK.recipients`) | All/People/Businesses send `status=active` (+ `type`); Blocked sends `status=blocked`. Chip numbers come from `counts` and are left off when missing (never a made-up 0). Search is server-side, debounced 250 ms; previous rows stay while it loads. Error → `EmptyState` with Try again. |
| Drawer | list row (masked accounts only) + `GET …/{id}/activity?limit=5` (`QK.recipientActivity`) + `GET …/{id}/history` (`QK.recipientHistory`) | `GET /v1/recipients/{id}` needs `money:write`, so the drawer never depends on it; it is only read (via `revealSavedRecipient`) when Send fills the full account. Provider names come from `/v1/sends/options` (`QK.sendOptions`, shared with Send). |
| Name check | `name_check`, `holder_name` | Only `match` / `close` / `mismatch` with a `holder_name` get styling. `unchecked` / `unavailable` (everything today) read "Name can’t be checked for this account yet". Never a fake match. |
| Add recipient | `POST /v1/recipients/check` on account blur, then `POST /v1/recipients` | Step 1: type, name, email, phone ("Save without a payment method" posts a contact-only recipient). Step 2: method → country tile → provider → the destination's `required_fields` (via `recipientExtraFields`, minus secret ID fields) from live `/v1/sends/options` destinations. Always `source: "manual"`, `on_duplicate: "error"`. `check.duplicate` / 409 `account_already_saved` (`limit {recipient_id, name, route_id}`) → "Already saved as …" with Open; `check.blocked` / 400 `recipient_blocked` → "This account is blocked"; Save stays disabled for both. |
| Add a way to pay | `POST …/{id}/methods` (`make_default`, `on_duplicate: "error"`) | Same step 2 as above. |
| Edit details | `PATCH …/{id}` | Only changed fields; an emptied optional field is sent as `null`. |
| Make default / Rename | `PATCH …/{id}/methods/{method_id}` `{is_default: true}` / `{label}` | |
| Replace account details | `POST …/{id}/methods/{method_id}/replace` `{account, details, mfa_code}` | Fraud warning first. The code is asked up front when `/auth/me` says 2FA is on, or after a 403 `mfa_required` / `mfa_invalid` (its message shown under the code). |
| Remove method | `DELETE …/{id}/methods/{method_id}` | Confirms first. |
| Block / Unblock | `POST …/{id}/block` `{reason, note}` / `POST …/{id}/unblock` `{mfa_code}` | Reasons: `suspected_fraud`, `paid_in_error`, `no_longer_working_together`, `compliance`, `other`. Unblock handles 2FA like Replace. |
| Delete + Undo | `DELETE …/{id}`, then `POST …/{id}/restore` from the toast's Undo (8 s) | |
| Import CSV | `POST /v1/recipients/import` `{csv, dry_run: true}` then `{dry_run: false}` | Paste or upload (FileReader, ≤ 1 MB); per-row results with `status`, `message`, `field`; "Import N recipients" uses the dry run's `ok`. The template is generated client-side as a CSV Blob. |
| Permissions | `/auth/me` `role` | `recipientPermissions`: owners (`admin`) see every action; `finance` / `operator` can add recipients and methods and send; `viewer` / `developer` read only; a personal session (no business) owns its recipients. Hidden actions still fail closed: a bare 403 reads "Only an account owner can do this." |
| Send money | Send flow, `onSelectSavedRecipient` | The drawer opens Send on the recipient's default method (`preselectRecipient`). Pay again groups methods under each recipient. Blocked recipients never appear (the list hides them). Review shows "First payment to this account. Check the details with the recipient." when the quote's `new_recipient_account` is true. |
| Invoices | `DraftPayloadIn.recipient_id`, `save_client_as_recipient` | "Choose from recipients" fills client name, email and phone and sends `recipient_id`; a newly typed client can be saved with `save_client_as_recipient: true`. |

Every mutation invalidates `QK.recipients`, `QK.recipient` / `QK.recipientHistory` for that id, and `QK.savedRecipients` (the Send picker). Send's own "save for next time" still posts `on_duplicate: "allow"` (legacy behaviour).

## Account fees (`lib/services/accountFees.ts`, `features/billing/`)

Monthly maintenance fee per currency account (contract: Mboka-Backend `docs/api/ACCOUNT_FEES.md`, `AccountFeeBillingOut`). No subscription; transaction fees are separate and unchanged.

| UI | Endpoint | Notes |
|---|---|---|
| Account fees screen | `GET /v1/billing/account-fees?months=6` (`money:read`, business only) | `normalizeAccountFeeBilling` validates everything and throws `ApiRequestError` on an unknown `billing_mode`, non-boolean `past_due` / `billed`, missing lists/totals, non-decimal amounts or impossible day counts, so the screen shows an error, never zeros. Unknown line/month statuses are kept as "Status unknown". `account_id: null` rows keep the backend's `"<CCY> account"` name. Errors by `data.code` (`billingErrorKind`): 404 `account_fees_not_set_up` → "No account fees yet"; any 403 (`account_fees_forbidden` for individual sessions, or a plain `money:read` refusal) → no-access state; 502 `account_fees_unavailable`, any other 404 and anything else → error state with Try again. |
| Not billed | `billed: false` | "Account fees aren't being charged for your business yet." No estimate card (never a zero bill); past months still listed if any. |
| Explainer | `due_on`, else newest `history[].due_on` | Day of month the fee is taken ("on the 5th of the next month"); "early the next month" when the API gives no date. |
| Billing mode | `billing_mode` | `dry_run` → "These bills are previews. Nothing is charged yet."; `off` → "Account fees aren't being charged yet" (estimate still shown); `live` → no notice. |
| This month so far | `current.lines[]`, `current.totals` | Account, currency, monthly fee, days billed (`days_billable` of `days_in_period`), amount; totals per currency (`<Amount>`). |
| Past due | `past_due`, `due_on` | Destructive banner: new accounts and new cards are paused, sending/receiving/withdrawing still work, next attempt date. |
| Past months | `history[]` | One row per month: status badge (`all_charged` Paid, `some_failed` Some not taken, `past_due`, `not_collected` Not collected (neutral), `dry_run` Preview, `pending` Not taken yet), totals per currency as sent (waived and not-collected lines are already left out upstream), due date; expands to lines with their own status (`charged`, `waived`, `pending`, `failed`, `past_due`, `expired`, `dry_run`). The line badge shows the backend's `status_label` when sent (tone from our map; `expired` is neutral "Not collected"). |

Not wired yet: `POST /v1/terms/accept`, `GET /v1/terms/status` (account consent is recorded server-side from `fee_acknowledged` on the open). Backend in-app notifications link to `/dashboard/billing`.

## Stellar inbound account-credit mapping notes (`lib/services/accountCredits.ts`, `lib/services/transactions.ts`)

Freighter / SEP-0007 QR top-ups to the business entity `G…` are **address-only**
(no memo on send or QR). The dashboard does **not** observe Horizon for the
entity wallet and does **not** POST a client-side report-hash.

Mboka (watcher) is the source of truth for credits:

- `GET /v1/account-credits` (+ optional get-by-id) — fields consumed when
  present: `id` (`acr_…`), `tx_hash`, `amount`, `currency`,
  `financial_account_id`, `from`/`to` (or `from_address`/`to_address`),
  `observed_at`, `source`, optional `crypto_network`, optional `memo`.
- `GET /v1/transactions` may also project inbound credits into the same
  activity feed (`id` scheme `acr_…`; `direction: in`; same optional
  `tx_hash` / `crypto_network` / `memo` / `wallet_address`).

Dashboard mappers:

- `normalizeAccountCredit` / `mapAccountCreditToTransaction` — fail closed
  (drop the row) when id, amount, financial_account_id/`account_id`, or
  observed_at/`created_at` are missing or unparseable. Numeric credit ids
  become `acr_<n>` to match the transactions projection; GET-by-id strips
  that prefix for Mboka's int path. Never invent `tx_hash`, memo, or balances.
- `normalizeTransactionWire` — same fail-closed rule; maps `account_id` →
  `financial_account_id` and defaults `crypto_network` to `Stellar` when
  Mboka only sends `provider: "stellar"` / `acr_…` ids.
- `isInboundStellarDeposit` — true for inbound rows with Stellar
  `crypto_network`/`source`/`provider`, or `acr_…` + `tx_hash`.
- `recentActivityForFinancialAccount` — prefers `financial_account_id`, else
  matches `wallet_address` to the open G… when the feed lacks account ids.
- Transactions screen `listPage` merges `GET /v1/account-credits` onto the
  first page of all/completed (orders pagination still cannot include them).

Follow-up UI slices consume these types; they must not mock production
credits when the endpoint is absent.

## Transaction history filters & pagination (`lib/services/transactions.ts`, `lib/hooks/useTransactionsPage.ts`)

`GET /v1/transactions` accepts optional `status`, `q`, `direction`
(`in`/`out`), `currency` (ISO code), `since` (ISO-8601), `limit` (≤100) and
`offset`. Every filter runs on the server over the full history (Mboka
#448, M-03), so the screen has no "latest 50" mode: the status chips, the
Incoming/Outgoing chips, the currency and date filters and search all go
through `transactionsApi.listPage` → `useTransactionsPage`. Status buckets
match the row badge (M-12): `processing` is Pending (including card
holds), `failed` is Failed/Declined, and canceled or expired rows are
Canceled, not Failed. The Date filter sends local midnight N days ago so
the query key is stable all day. Page 1 of the unfiltered All view still
merges the unpaginated feed with Horizon-only wallet rows.

Payout rows may carry `payment.party_name` (the recipient, M-02). A failed
or canceled row whose fee was only quoted reads `fee_status: "not_charged"`
(shown as "6.00 USD not charged"); an inbound Stellar credit carries
`fee_amount: "0"` (shown as "No fee", M-01).

**One payment, one row** (Mboka `fix/activity-fold-send-legs`). Internal legs
are folded into the payment's row and listed under `legs` instead of
appearing as rows of their own:

- An OffRamp payout funded from a custodial stablecoin account is the order
  row only. The funding `StablecoinSend` (`snd_…`, "Payout to Polygon ·
  USDT") and the partner ledger line mirroring it (`aln_…`, "Stablecoin send
  154", ref `ep-send-off-…`) are not listed. On that row `amount_fiat` /
  `currency` are what left the account (e.g. 3.19 USDT), `fee_*` is the
  send fee, `destination_amount` / `destination_currency` what the
  recipient was paid (411.88 KES), and `status` is the order's (e.g.
  `refunded`). The list shows "Gets 411.88 KES"; the receipt shows
  "Recipient gets" and a "How it moved" list built from `legs`.
- A unified send (`snd_…`) is the row of its last leg, with `send_id`, the
  quote's amounts/fee/recipient and the send's terminal status.
- A standalone stablecoin send keeps its own row; only its ledger mirror is
  dropped. Totals and filters count each payment once.

Each `legs[]` item: `id`, `kind` (`stablecoin_send` | `order` |
`conversion` | `payout` | `book_transfer` …), `status`, `amount`,
`currency`, `fee_amount`, `fee_currency`, `network`, `tx_hash`,
`reference`, `amount_out`, `currency_out`, `created_at`. Order polls that
patch the caches (`patchTransactionCachesFromOrder`) keep a folded row's
amounts and legs and only move its status.

When the API rejects the new params (an older build), `listPage` falls back
to `GET /v1/orders` (`status`, `limit`, `offset`), mapped back into the
`Transaction` shape via `mapOrderToTransaction`.

`GET /v1/transactions/{id}` also returns `provider`, `psp_transaction_id`,
`order_type`, and a `payment` object when available (`party_name`,
`account_number`, `account_kind`, `method_type`, `network_name`) so the
detail modal and PDF receipt can show recipient/payer + M-Pesa/bank
account. New accepts snapshot that under `client_metadata.payment`; older
rows are backfilled from the linked quote's `raw_request` on detail fetch.
`mapOrderToTransaction` reads the same snapshot from
`Order.client_metadata.payment` for the Transactions list.

When Mboka projects inbound account credits into this feed, rows may use
string ids (`acr_…`) and optional `tx_hash`, `crypto_network`, and `memo`
(entity funding is address-only, so memo is usually null). The dashboard
normalizer keeps those fields when present and drops incomplete rows.

Account-ledger projections (`aln_…`, `source=account_ledger`) and Collect
CCTP rows may also include optional `fee_amount`, `fee_currency`, and
`fee_status`. `normalizeTransactionWire` keeps them when present; the tx
detail modal shows **Fee** (or **Circle fee** for Collect) only when
`fee_amount` is set — never invents a fee.

Home's "Recent activity", the Wallets/Cards "recent transactions" widgets,
and Reports (see below) intentionally keep using the original unpaginated
`transactionsApi.list()` — they already only ever showed the fetched page's
worth of data, so leaving them as-is doesn't change what they report, it
just doesn't extend pagination to surfaces that were never asking for it.
Reports' "don't invent" rule (see below) is unaffected: it still only
computes from the newest 50 rows, exactly as it did before this pagination
work, never from a status-filtered `/v1/orders` page.

## Order status lifecycle (`lib/hooks/useOrderStatus.ts`)

Backend docs (`ORDER_STATUS_WEBSOCKET.md`) recommend a WebSocket for live
order-status updates, but that socket authenticates via a raw JWT in the
query string (`?token=`). This app never puts a JWT in the browser — tokens
live in httpOnly cookies handled entirely by `lib/server/mbokaProxy.ts` — so
the socket is unreachable from client code without breaking that rule.
**Deliberately polling instead**, through the existing cookie-authenticated
proxy, with exponential backoff (2s → 30s cap) rather than a fixed interval.

`useOrderStatus(merchantOrderId)` polls `GET /v1/orders/{id}` and stops once
the order is terminal (`completed`/`failed`/`refunded`/`canceled`) or frozen
(needs manual review; not terminal — Mboka's own transition table allows a
frozen order to later resolve). On terminal it invalidates the transactions
list, that transaction's own detail query, and the dashboard summary.

## Convert mapping notes (`lib/services/convertRoutes.ts`, `ledgerConversions.ts`)

- **Convert ≠ OnRamp/OffRamp.** Own-account Convert always uses customer ledger
  FX (`POST …/accounts/{id}/conversions/preview` → confirm). Corridor top-ups
  and payouts stay on `orders/quote`. Legacy Phase-3 `POST /v1/conversions/quote`
  is not selected by Convert routing.
- Pair routing: same-currency fiat → book transfer; every other owned-account
  pair (any bank fiat ↔ USDC/USDT, fiat↔fiat, USDC↔USDT) → ledger FX; Stellar
  USDC leg → bridged ledger FX (`cvj_*`).
- Quotable currencies are whatever the customer holds (Nuvion catalog + USDC/
  USDT). Nuvion decides pair pricing; unquotable → `422 pair_not_supported`.
- Confirm uses an auto `idempotency_key` (from the preview token when omitted).
  That key is hashed into Nuvion `unique_reference` and **must stay unique per
  conversion** — never reuse or truncate distinct keys into the same reference.
  No user reference/narration field on Convert today; if one is added later it
  must not be the sole uniqueness key (append a unique suffix, or keep
  uniqueness on `idempotency_key` / `unique_reference` only).

## Africa → fiat VA fund (`/v1/funds/africa-to-fiat`)

- After African OnRamp accept while funding a EUR/USD/GBP VA, the dashboard
  registers `POST /v1/funds/africa-to-fiat` with the OnRamp order id, Polygon
  USDT (or USDC) intermediate account, and destination VA.
- Mboka continues in the background on OnRamp `completed`: wait for spendable
  stable balance (1–2 min), then Convert into the VA. Status is polled via
  `GET /v1/funds/{fro_…}` and also projected on `GET /v1/transactions` as a
  processing inbound row (`source=africa_fund_orchestration`).

## Gaps / follow-up tasks

> **Track 0 (UI extraction):** Send / Transactions / Wallets / Deposit modal
> UI was extracted from `DashboardApp.tsx` into domain modules under
> `components/{send,transactions,wallets,deposit}/` for parallel Mboka
> integration. Extraction-only — **no wiring change**.

> **Track 3 (Wallets / deposit accounts):** `components/wallets/**` now reads
> real deposit accounts (`GET /v1/iban/accounts/eligibility`, `GET /v1/iban/accounts`)
> instead of the `ACCOUNTS` mock, and the existing `POST /v1/iban/accounts`
> create flow is fully wired end to end (create → list invalidation), gated on
> eligibility. Pure display mappers (masking, status labels, detail-row
> selection) live in `lib/services/depositAccounts.ts` with Vitest coverage.
> Home hero aggregates those partner balances into one display-currency total
> (indicative FX, with a USD subtitle). Currency chips under the hero stay
> per-account in their native amounts.
> `components/deposit/ReceiveModal.tsx` shows real fiat IBAN coordinates from
> `GET /v1/iban/accounts` and stablecoin G… / 0x addresses from ready entity
> wallets (Stellar USDC never falls back to the EVM treasury).

1. **Team**: ~~add members APIs then wire FE~~ **Done** — Mboka
   `/api/businesses/{id}/members*` + invite accept/revoke; dashboard
   `lib/services/team.ts` + Team screen (admin manage, members view) and
   `/team/accept`.
2. **Cards**: ~~no data model exists~~ **Issuing + spend list wired** — virtual cards on active fiat USD via partner `…/cards` (`lib/services/cards.ts`); spend/authorizations via Mboka `…/card-transactions` and `…/cards/{id}/transactions` (`lib/services/cardTransactions.ts`). Card **funding** (acquiring charges) remain a follow-up; sandbox spend is often empty per partner docs.
3. **KYB wizard**: ~~build the real multi-step business-verification form~~ **Done (Track 5)** — `features/kyb/*` + `lib/hooks/useKybWizard.ts` + `lib/services/kyb.ts` drive `POST/PATCH …/kyb/profile`, `PUT …/kyb/address`, `POST …/kyb/initiate` (status remains **pending** until final submit), multipart `POST …/kyb/documents`, `POST …/documents/submit`, `POST …/shareholders`, `POST …/shareholders/documents`, `POST …/kyb/submit` → **submitted**, then `POST …/kyb/status/poll`. Upstream is partner **customer vault** (`/partner/customers*`); Mboka paths stay `/api/businesses/{id}/kyb/*`. Tier 3 institutional upgrade modal remains simulated.
4. **Send modal — Stablecoin tab**: ~~no backend endpoint for direct
   wallet-to-wallet transfers~~ **Done (Track 8)** — Phase 4
   `POST /v1/accounts/{id}/sends/preview` → confirm with required
   `Idempotency-Key` (`lib/services/accountSends.ts`). Opening partner
   FinancialAccounts is also wired: Add Account → Stablecoin calls
   `POST /v1/entities/{id}/accounts` (USDC on Base/Polygon/Stellar) via
   `lib/services/entities.ts`.
5. **Supported catalog**: ~~wire `GET /v1/supported/catalog` into the Send/
   Deposit modals' country+provider pickers instead of the hardcoded list,
   which would also unlock real `networkId` routing.~~ **Done for Send** —
   the "by country" tab's provider chips and `destination.networkId` are now
   catalog-driven (see mapping notes above), falling back to the hardcoded
   list for corridors the catalog doesn't cover. The **Deposit modal**'s
   country+provider pickers are still the hardcoded list — that flow is
   explicitly out of scope for this change (see `components/deposit/**`)
   and stays a follow-up.
6. **Dead code**: a few now-unreachable rendervals/handlers remain from the
   original all-mock prototype (e.g. `modalTitle`'s `cardDetail`/`newCard`/
   `fundCard` entries) — harmless, safe to prune in a follow-up pass.
7. **Recipient name check**: `/v1/recipients/check` always answers
   `name_check: "unavailable"` until a payout provider returns account-holder
   names. The UI shows a neutral line until then (see Recipients).
8. **Nuvion-backed local bank accounts**: eligibility-driven currency list,
   new local-rail identifier fields + monthly fee on `DepositAccountOut`,
   an account activity audit trail endpoint, and a per-account refresh/sync
   endpoint all shipped frontend-only, falling back to today's exact
   behavior until the backend contract lands. Open questions (webhook event
   list, fee sourcing, field-name consistency across rails, and more) need
   a backend-team decision first. Contract: `docs/nuvion-bank-accounts-contract.md`.
