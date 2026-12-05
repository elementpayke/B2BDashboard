import { supportWhatsAppHref } from "@/lib/support/contacts";

const CHANNELS = [
  { label: "Book a call", detail: "30 minutes with the team", href: "https://cal.com/elementpay/30min" },
  {
    label: "Send an email",
    detail: "support@mboka.finance",
    href: "mailto:support@mboka.finance?subject=Mboka%20%E2%80%94%20business%20inquiry",
  },
  {
    label: "WhatsApp us",
    detail: "+254 720 752 314",
    href: supportWhatsAppHref("Hi Mboka — I'd like to talk about getting set up."),
  },
];

/**
 * Stands in for the design's contact form, which posted to an /api/contact
 * endpoint this app doesn't have: the same channels the landing page offers,
 * so the page never shows a form that can't be sent.
 */
export function ContactChannels() {
  return (
    <ul data-slot="contact-channels" className="flex list-none flex-col gap-3 p-0">
      {CHANNELS.map((c) => (
        <li key={c.label}>
          <a
            href={c.href}
            target={c.href.startsWith("http") ? "_blank" : undefined}
            rel={c.href.startsWith("http") ? "noopener noreferrer" : undefined}
            className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-border bg-background px-5 py-3 text-foreground no-underline hover:border-primary focus-visible:shadow-focus focus-visible:outline-none"
          >
            <span className="flex flex-col">
              <span className="font-display text-body-lg font-bold">{c.label}</span>
              <span className="text-body text-muted-foreground">{c.detail}</span>
            </span>
            <span aria-hidden>→</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
