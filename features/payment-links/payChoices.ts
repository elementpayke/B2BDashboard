/**
 * Turns a payer country's methods into the named options the pay page lists:
 * "M-Pesa", "Airtel Money", "Bank transfer" — never a generic "Mobile money"
 * beside the network it stands for.
 */
import {
  COLLECT_BANK_METHOD,
  COLLECT_METHOD,
  isCollect,
  isWalletTransfer,
  methodLabel,
  methodPayerHint,
  needsEmail,
  needsPhone,
  normalizeAmountInput,
  payerErrors,
  type CollectNetwork,
  type PayOption,
} from "@/lib/services/paymentLinks";
import { formatAmount } from "@/components/ui/Amount";
import { mobileNumberError } from "@/lib/services/phone";

export type PayChoice = {
  /** Stable id for React keys and selection. */
  key: string;
  method: string;
  label: string;
  /** What the payer does, in a few words. */
  hint: string;
  /** How long it takes: "Instant", "Minutes", "1 to 2 days". */
  speed: string;
  /** Brand mark under /public/brand, when we have one. */
  logo: string | null;
  /** Mobile money channel for `momo` (Tanzania's networks). */
  channel?: string;
  /** Collection network the payer picked (the collect rail). */
  networkId?: string;
};

const NETWORK_LOGOS: [RegExp, string][] = [
  [/m-?pesa|safaricom|vodacom/i, "mpesa"],
  [/mtn/i, "mtn"],
  [/airtel/i, "airtel"],
  [/orange/i, "orange"],
  [/moov/i, "moov"],
  [/opay/i, "opay"],
  [/palmpay/i, "palmpay"],
  [/tigo|yas/i, "tigo"],
  [/vodafone/i, "vodafone"],
];

/** Brand mark for a mobile money network by its name; null when we have none. */
export function networkLogo(name: string): string | null {
  const hit = NETWORK_LOGOS.find(([pattern]) => pattern.test(name));
  return hit ? `/brand/mobile/${hit[1]}.svg` : null;
}

const TZ_CHANNELS: [string, string][] = [
  ["TZ-AIRTEL-C2B", "Airtel Money"],
  ["TZ-TIGO-C2B", "Tigo Pesa"],
  ["TZ-HALOTEL-C2B", "Halopesa"],
];

const PROMPT = "Prompt on your phone";

function speedOf(method: string, currency: string): string {
  if (method === "bank_transfer") return isWalletTransfer(method, currency) ? "Minutes" : "1 to 2 days";
  if (method === COLLECT_BANK_METHOD) return "1 to 2 days";
  if (method === "interac" || method === "crypto") return "Minutes";
  return "Instant";
}

/** A few words that fit beside the name on a phone. */
function hintOf(method: string, currency: string): string {
  if (method === "mpesa") return PROMPT;
  if (method === "bank_transfer") return isWalletTransfer(method, currency) ? "From your own wallet" : "From your banking app";
  if (method === "open_banking") return "Approve in your banking app";
  if (method === "interac") return "Approve in your bank";
  if (method === "crypto") return "USDC on a secure checkout";
  return methodPayerHint(method, currency);
}

/**
 * The options for one payer country.
 *
 * `momoNetworks` are the live collection networks for the country (null while
 * loading). `hasBanks` says whether bank collection has any bank to offer.
 */
export function payChoices(option: PayOption, momoNetworks: CollectNetwork[] | null, hasBanks: boolean | null): PayChoice[] {
  const currency = option.currency;
  const out: PayChoice[] = [];
  for (const method of option.methods) {
    if (method === "momo") {
      if (currency === "TZS") {
        for (const [channel, label] of TZ_CHANNELS) {
          out.push({ key: `momo:${channel}`, method, channel, label, hint: PROMPT, speed: "Instant", logo: networkLogo(label) });
        }
        continue;
      }
      // In Kenya this rail is Safaricom too: one "M-Pesa" row, not two.
      if (option.methods.includes("mpesa")) continue;
      out.push({ key: "momo", method, label: "M-Pesa", hint: PROMPT, speed: "Instant", logo: "/brand/methods/mpesa.png" });
      continue;
    }
    if (method === COLLECT_METHOD) {
      for (const network of momoNetworks ?? []) {
        out.push({
          key: `${method}:${network.id}`,
          method,
          networkId: network.id,
          label: network.name,
          hint: PROMPT,
          speed: "Instant",
          logo: networkLogo(network.name),
        });
      }
      continue;
    }
    if (method === COLLECT_BANK_METHOD) {
      if (hasBanks) out.push({ key: method, method, label: "Bank transfer", hint: "From your banking app", speed: "1 to 2 days", logo: null });
      continue;
    }
    out.push({
      key: method,
      method,
      label: methodLabel(method, currency),
      hint: hintOf(method, currency),
      speed: speedOf(method, currency),
      logo: method === "interac" ? "/brand/methods/interac.png" : method === "mpesa" ? "/brand/methods/mpesa.png" : null,
    });
  }
  return out;
}

// --- what each way to pay asks the payer for -----------------------------------

export type DetailNeeds = {
  /** A phone number: the one that gets the prompt, or the payer's contact number for a bank payment. */
  phone: boolean;
  /** The method itself needs an email. Where it doesn't, the payer may still give one for a receipt. */
  email: boolean;
  /** The payer's bank, picked from the country's list. */
  bank: boolean;
  /** First and last name, as on the payer's ID. */
  fullName: boolean;
};

export function detailNeeds(choice: PayChoice, currency: string): DetailNeeds {
  const collect = isCollect(choice.method);
  return {
    phone: needsPhone(choice.method) || collect,
    email: needsEmail(choice.method, currency),
    bank: choice.method === COLLECT_BANK_METHOD,
    fullName: collect,
  };
}

export type DetailErrors = { name?: string; email?: string; phone?: string; bank?: string };

/** Problems with the payer's details, checked before anything is sent. */
export function detailErrors(input: {
  needs: DetailNeeds;
  /** Calling code of the payer's country, digits only. */
  dialCode?: string;
  name: string;
  email: string;
  /** E.164, as <PhoneInput> reports it. */
  phone: string;
  bank: string;
}): DetailErrors {
  const { needs } = input;
  const errors: DetailErrors = {};
  const words = input.name.trim().split(/\s+/).filter(Boolean).length;
  if (needs.fullName ? words < 2 : words < 1) errors.name = needs.fullName ? "Enter your first and last name." : "Enter your name.";
  // Optional where the method doesn't need it, but a typed address must still be one we can send to.
  if (needs.email || input.email.trim()) {
    const email = payerErrors({ name: "x", email: input.email }).email;
    if (email) errors.email = email;
  }
  if (needs.bank && !input.bank) errors.bank = "Choose your bank.";
  if (needs.phone) {
    const digits = input.phone.replace(/\D/g, "");
    if (!digits) errors.phone = needs.bank ? "Enter your phone number." : "Enter the number that will pay.";
    else {
      const problem = input.dialCode ? mobileNumberError(input.phone, input.dialCode) : digits.length < 8 || digits.length > 15 ? "Check the number." : null;
      if (problem) errors.phone = problem;
    }
  }
  return errors;
}

const plain = (value: string) => formatAmount(value) ?? value;

/** A typed amount checked against the link's limits; null when it is fine. */
export function amountError(raw: string, limits: { min: string | null; max: string | null; currency: string }): string | null {
  const typed = normalizeAmountInput(raw);
  if (!typed || Number(typed) <= 0) return "Enter an amount like 25.00.";
  if (limits.min && Number(typed) < Number(limits.min)) return `The least you can pay is ${plain(limits.min)} ${limits.currency}.`;
  if (limits.max && Number(typed) > Number(limits.max)) return `The most you can pay is ${plain(limits.max)} ${limits.currency}.`;
  return null;
}

/** Two money strings that mean the same amount. */
export const sameMoney = (a: string | null | undefined, b: string | null | undefined) =>
  a != null && b != null && Number.isFinite(Number(a)) && Number(a) === Number(b);
