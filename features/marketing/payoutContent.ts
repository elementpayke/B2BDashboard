import type { PayoutCountry } from "./coverage";
import type { FaqEntry } from "./jsonLd";

/** Copy for a payout-country page, derived only from live catalog data. */

function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Name providers when there are a few; count them when there are many (banks). */
const MAX_NAMED_PROVIDERS = 3;

function railPhrase(r: PayoutCountry["rails"][number]): string {
  const label = r.label.toLowerCase();
  if (r.options.length === 0) return label;
  if (r.options.length <= MAX_NAMED_PROVIDERS) return `${label} (${list(r.options)})`;
  return `${label} (${r.options.length} ${r.type === "bank" ? "banks" : "providers"})`;
}

export function railSummary(country: PayoutCountry): string {
  return list(country.rails.map(railPhrase));
}

export function payoutTitle(country: PayoutCountry): string {
  return `Send money to ${country.name} from your business account`;
}

export function payoutDescription(country: PayoutCountry): string {
  return `Pay suppliers, contractors and staff in ${country.name} in ${country.currency} by ${railSummary(country)} from one Mboka business account.`;
}

export function payoutQuickAnswer(country: PayoutCountry): string {
  return `Mboka lets businesses pay out to ${country.name} in ${country.currency} by ${railSummary(country)}, with the quote shown before each payment is sent.`;
}

export function payoutFaq(country: PayoutCountry): FaqEntry[] {
  const entries: FaqEntry[] = [
    {
      question: `How can a business send money to ${country.name}?`,
      answer: `Open a Mboka business account, add the recipient in ${country.name}, choose ${list(country.rails.map((r) => r.label.toLowerCase()))}, and confirm the quote. The payment is made in ${country.currency}.`,
    },
    {
      question: `How long do payouts to ${country.name} take?`,
      answer: list(country.rails.map((r) => `${r.label}: ${r.arrival.charAt(0).toLowerCase()}${r.arrival.slice(1)}`)) + ".",
    },
  ];
  if (country.collections.length > 0) {
    entries.push({
      question: `Can I also collect payments in ${country.name}?`,
      answer: `Yes. Mboka can collect from customers in ${country.name} by ${list(country.collections.map((r) => r.label.toLowerCase()))}.`,
    });
  }
  return entries;
}
