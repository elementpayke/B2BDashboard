"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { copyText } from "@/lib/clipboard";
import { isOpenAmount, shareText, whatsappHref, type PaymentLink } from "@/lib/services/paymentLinks";
import { Amount } from "@/components/ui/Amount";
import { CopyLinkButton } from "./CopyLinkButton";
import LinkQr from "./LinkQr";

const host = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return "mboka.finance";
  }
};

/** The link with every way to send it: copy, WhatsApp, a QR code, or the device's share sheet. */
export default function ShareBlock({ link, preview = false }: { link: PaymentLink; preview?: boolean }) {
  const [qr, setQr] = useState(false);
  const [shared, setShared] = useState<"idle" | "copied" | "failed">("idle");

  const share = async () => {
    const data = { title: link.title, text: link.title, url: link.url };
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share(data);
        return;
      } catch {
        // Closed the sheet or sharing isn't allowed here: fall back to copying.
      }
    }
    setShared((await copyText(shareText(link))) ? "copied" : "failed");
  };

  return (
    <div data-slot="share-block" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <span className="text-lead font-semibold leading-snug">Link</span>
        <div className="flex min-h-12 items-center gap-2 rounded-md border border-input bg-input-background pl-3.5 pr-1.5">
          <span className="min-w-0 flex-1 truncate font-mono text-body">{link.url}</span>
          <CopyLinkButton url={link.url} label="Copy" variant="ghost" size="sm" className="min-h-11" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Button asChild variant="secondary" className="px-2">
          <a href={whatsappHref(link)} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        </Button>
        <Button variant="secondary" className="px-2" aria-expanded={qr} onClick={() => setQr((on) => !on)}>
          QR code
        </Button>
        <Button variant="secondary" className="px-2" onClick={share}>
          <span aria-live="polite">{shared === "copied" ? "Copied" : shared === "failed" ? "Try again" : "Share"}</span>
        </Button>
      </div>
      {qr ? (
        <div className="flex flex-col items-center gap-2">
          <LinkQr url={link.url} />
          <p className="text-caption text-subtle-foreground">Customers scan this to open the link.</p>
        </div>
      ) : null}
      {preview ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-lead font-semibold leading-snug">Preview in chat</span>
          <div className="rounded-md border border-border bg-muted px-3 py-2.5">
            <span className="block text-body-lg font-bold">
              {isOpenAmount(link) ? (
                "Pay with Mboka"
              ) : (
                <>
                  Pay <Amount value={link.amount} currency={link.currency} size="sm" />
                </>
              )}
            </span>
            <span className="block text-body text-muted-foreground">
              {link.title} · {host(link.url)}
            </span>
          </div>
          <p className="text-body text-muted-foreground">Bank details and wallet addresses never appear in the preview.</p>
        </div>
      ) : null}
    </div>
  );
}
