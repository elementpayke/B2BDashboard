"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

function qrColors() {
  const styles = getComputedStyle(document.documentElement);
  const dark = styles.getPropertyValue("--ink").trim() || "black";
  const light = styles.getPropertyValue("--bg").trim() || "white";
  return { dark, light };
}

export default function LinkQr({ url }: { url: string }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(url, {
      width: 176,
      margin: 3,
      errorCorrectionLevel: "M",
      color: qrColors(),
    })
      .then((next) => {
        if (!cancelled) setDataUrl(next);
      })
      .catch(() => {
        if (!cancelled) setDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!dataUrl) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- generated QR data URL, fixed size
    <img src={dataUrl} alt="QR code for this payment link" width={176} height={176} className="rounded-lg border border-border bg-card" />
  );
}
