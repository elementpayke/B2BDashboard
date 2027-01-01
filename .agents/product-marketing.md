# Product Marketing Context

Single source for Mboka positioning. Marketing copy, metadata, structured data and
llms.txt should agree with this file. Format follows the `product-marketing` skill
(coreyhaines31/marketingskills). Last updated: 2026-12-14.

Items marked **[confirm]** are founder statements or gaps not yet verified in code or
with evidence. Do not turn them into published claims with numbers until confirmed.

## Product Overview

- **Name:** Mboka (site: www.mboka.finance). A product of ElementPay.
- **Category:** Global + local business account. Not a bank: ElementPay is a financial
  technology company and accounts are held with licensed partner institutions.
- **One-liner:** Local and global business accounts for operating companies: collect in
  KES, NGN and other emerging-market currencies like a local business, hold USD, EUR and
  GBP, pay teams and suppliers, and run software and ad spend on USD virtual cards.
- **Canonical definition (use verbatim for "What is Mboka?"):**
  "Mboka is a business account for operating companies. It gives a verified business
  local accounts in KES, NGN and other emerging-market currencies in its own name, with
  no local company needed, alongside USD, EUR and GBP accounts, USD virtual cards, and
  payouts to mobile money and bank accounts in 30+ countries. Mboka is a product of
  ElementPay, a financial technology company, not a bank."
- **What it includes:**
  - Accounts in 30 currencies. Local bank details today: USD, EUR, GBP, CAD, AED, MXN,
    KES, NGN, GHS (source: Mboka-Backend `app/services/deposit_accounts/supported_rails.py`).
    Other currencies are held as balances without local bank details.
  - No local entity needed for local-currency accounts (founder-confirmed 2026-12-14).
  - USD virtual cards for software and ad spend.
  - Payouts to mobile money and bank accounts in 30+ countries; bulk payouts by file.
  - Conversion at a quote locked for 30 seconds, fee shown separately.
  - USDC / USDT balances and conversion to local currency.
- **Speed:** verification (KYB) is usually reviewed in 2 to 3 business days; account
  details are ready within minutes of approval (founder-confirmed 2026-12-14). Never
  write "open in minutes" without "once verified".
- **Pricing:** opening is free; monthly fee set per currency (e.g. $2 a month for USD) and charged by our banking partner; payouts 0.20%
  (min $0.50) plus 0.50% FX margin when currencies change. Source: site pricing/help copy.

## Target Audience

Real-economy operating companies. Buyers are founders, finance leads and operations
leads, not developers.

1. **Borderless businesses.** Remote-first companies, global agencies, e-commerce
   brands and distributed teams operating across several countries. They need local
   named accounts (KES, NGN…) without incorporating locally, to collect from local
   customers, pay local teams and vendors, hold USD/EUR/GBP, and pay for SaaS and ads.
2. **Emerging-market businesses.** Growing SMEs, importers and exporters, manufacturers
   and service exporters based in emerging markets (Kenya, Nigeria and wider Africa
   first). They need local + USD named accounts, dependable FX, a way to hold value in
   hard currency, and fast supplier payments abroad.
   - Latin America and South/Southeast Asia: **[confirm]** which countries are live
     before naming them in copy. Payout coverage today is African corridors.

## Personas

- **Founder / MD (economic buyer):** wants to start trading in a new market this month,
  not after a six-month subsidiary setup.
- **Finance lead (user, champion):** wants one place for balances, conversions,
  payouts and statements, with every fee visible before confirming.
- **Operations / payroll lead (user):** pays contractors, staff and suppliers on
  mobile money and bank rails and needs each payment traceable.

## Problems & Pain Points

- Opening a local bank account abroad means registering a local subsidiary: months of
  legal work and cost before the first payment is collected.
- Revenue earned in a local currency gets stuck in that country.
- FX is scarce or slow through local banks; rates and fees are unclear until after.
- Correspondent-bank (SWIFT) fees and delays on supplier payments.
- Cards issued by local banks get declined on global SaaS and ad platforms.
- Inflation erodes balances kept only in local currency.

## Competitive Landscape

Facts about competitors below are working assumptions. **[confirm]** each with a dated
source before it appears on a comparison page.

- **Direct (global business accounts):** Wise Business, Payoneer, Mercury, Brex.
  Assumed gap: strong USD/EUR/GBP, weak or no local named accounts in KES/NGN and no
  direct mobile-money payouts; Mercury and Brex need a US entity.
- **Regional (Africa-focused):** Grey, Geegpay (Raenest), Verto, Leatherback, Cleva,
  Chipper Cash. Assumed gap: freelancer-first or FX-first; fewer local collection
  accounts for foreign companies.
- **Status quo:** traditional commercial banks (need a local entity and branch visits),
  local PSPs (collect only, no account in your name), informal FX.

## Differentiation

- Local named accounts in emerging-market currencies **without a local company**.
- Local and global accounts, cards and payouts under one verification and one dashboard.
- Mobile-money payouts next to bank payouts.
- Fee and rate shown and locked before every confirmation.

## Objections

- "Are you a bank / is my money safe?" Funds are held with licensed partner
  institutions; every business is verified before money moves.
- "Is this legal without a local entity?" **[confirm]** the approved wording with
  compliance (who the account holder of record is, and any per-country limits).
- "How long until I can receive money?" Review in 2 to 3 business days, details in
  minutes after approval.
- **Anti-personas:** fintechs, wallets, banks, remittance operators and API buyers
  (send to ElementPay, https://www.elementpay.net); consumers / personal accounts.

## Switching Dynamics

- **Push:** a market launch blocked by entity setup; declined cards; trapped revenue.
- **Pull:** local account details this week; one dashboard.
- **Habit:** existing bank relationship; "we already use Wise/Payoneer for USD".
- **Anxiety:** regulatory comfort, safety of funds, unknown brand.

## Customer Language

**[confirm]** No verbatim customer quotes collected yet. Until then prefer plain
phrases buyers search for: "local bank account without registering a company",
"receive KES / naira payments from abroad", "pay suppliers in China", "USD account for
Kenyan / Nigerian business", "dollar card that works for ads".

Avoid: API, webhook, infrastructure, rails (as a selling point), on-ramp/off-ramp in
headlines, "CCTP"/bridge jargon (chain names only, see docs/api-contract.md).

## Brand Values

Clarity before commitment (fees shown first), verified businesses only, every payment
traceable, fail closed (never show a number we do not know).

## Brand Voice

Plain, specific, calm. Short sentences. Numbers over adjectives. Say "emerging
markets", not "Africa" or "the Global South", for positioning; keep real geography
(country names, regions, time zones) where it is a fact. See `design/BRAND.md`.

## Proof Points

**[confirm]** None verified yet. Needed: customer count or volume, 2 to 3 named case
studies, reviews (G2 / Trustpilot), names of licensed partner institutions that can be
published, any licences or registrations.

## Goals

- Rank for and be cited on "local [KES/NGN] business account without a local company"
  and "global business account for emerging-market companies".
- Primary conversion: **Open an account** (`/signup`). Secondary: Talk to us (`/contact`).
- Brand search: "Mboka" resolves to this product (see SITE_ALTERNATE_NAMES / SITE_SAME_AS
  in `features/marketing/site.ts`).

## Learnings

- 2026-12-14: A search for "mboka" returns songs, towns and the Lingala word. Brand
  needs qualifying phrases ("Mboka business account", "Mboka by ElementPay") and
  off-site profiles.
- 2026-12-14: Live site redirected apex → www while canonicals pointed at apex; fixed
  in code by setting SITE_URL to the www host.

## Changelog

- 2026-12-14: Created. Positioning moved to operating companies; fintech/API audience
  moved to ElementPay.
