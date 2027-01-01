/**
 * Dashboard-side copy of Mboka's signup/login abuse denylist.
 *
 * Nginx sees the BFF address, not the browser, so a denylisted client can
 * still reach Mboka unless this server refuses the request first. Gmail,
 * Yahoo, Outlook and ordinary company domains stay allowed.
 */

const BUILTIN_BLOCKED_IPS = new Set([
  "45.194.35.8",
  "84.234.96.32",
  "102.244.78.57",
  "103.100.176.214",
  "103.100.176.220",
  "111.249.64.125",
  "114.245.53.106",
  "114.245.227.51",
  "116.99.232.57",
  "121.169.46.116",
  "155.254.122.131",
  "155.254.122.141",
  "176.111.37.5",
]);

const NEVER_BLOCK_IPS = new Set(["127.0.0.1", "::1", "3.82.15.203"]);

const THROWAWAY_EMAIL_DOMAINS = new Set([
  "8alias.com",
  "anonaddy.com",
  "anonaddy.me",
  "cubscoin.com",
  "dralias.com",
  "example.com",
  "example.net",
  "example.org",
  "excipientnetwork.com",
  "gudri.com",
  "silomails.com",
  "simplelogin.co",
  "simplelogin.com",
  "simplelogin.fr",
  "temporarmail.edu.pl",
]);

function extraBlockedIps(): Set<string> {
  const raw = process.env.AUTH_BLOCKED_IPS || "";
  const extra = new Set<string>();
  for (const part of raw.split(",")) {
    const ip = part.trim();
    if (ip) extra.add(ip);
  }
  return extra;
}

export function isBlockedClientIp(ip: string | null | undefined): boolean {
  if (!ip) return false;
  const canonical = ip.trim();
  if (!canonical || NEVER_BLOCK_IPS.has(canonical)) return false;
  return BUILTIN_BLOCKED_IPS.has(canonical) || extraBlockedIps().has(canonical);
}

function domainOf(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0 || at === trimmed.length - 1) return null;
  return trimmed.slice(at + 1);
}

export function isThrowawayEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const domain = domainOf(email);
  if (!domain) return false;
  if (THROWAWAY_EMAIL_DOMAINS.has(domain)) return true;
  for (const blocked of THROWAWAY_EMAIL_DOMAINS) {
    if (domain.endsWith("." + blocked)) return true;
  }
  return false;
}

export function authDenylistRejection(opts: {
  ip: string | null | undefined;
  email?: string | null;
}): { status: number; message: string } | null {
  if (isBlockedClientIp(opts.ip)) {
    return { status: 403, message: "Forbidden." };
  }
  if (opts.email && isThrowawayEmail(opts.email)) {
    return { status: 400, message: "Please sign up with a permanent email address you can receive mail at." };
  }
  return null;
}
