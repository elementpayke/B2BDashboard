"use client";

import { GlyphTile, LogoTile } from "@/components/patterns/flow";
import { isWalletTransfer } from "@/lib/services/paymentLinks";

// Phosphor duotone paths (MIT), the same glyphs the deposit flow uses.
const PHONE = {
  back: "M184,24H72A16,16,0,0,0,56,40V216a16,16,0,0,0,16,16H184a16,16,0,0,0,16-16V40A16,16,0,0,0,184,24Z",
  front:
    "M184,16H72A24,24,0,0,0,48,40V216a24,24,0,0,0,24,24H184a24,24,0,0,0,24-24V40A24,24,0,0,0,184,16Zm8,200a8,8,0,0,1-8,8H72a8,8,0,0,1-8-8V40a8,8,0,0,1,8-8H184a8,8,0,0,1,8,8ZM140,60a12,12,0,1,1-12-12A12,12,0,0,1,140,60Z",
};
const BANK = {
  back: "M232,96H24L128,32Z",
  front:
    "M24,104H48v64H32a8,8,0,0,0,0,16H224a8,8,0,0,0,0-16H208V104h24a8,8,0,0,0,4.19-14.81l-104-64a8,8,0,0,0-8.38,0l-104,64A8,8,0,0,0,24,104Zm40,0H96v64H64Zm80,0v64H112V104Zm48,64H160V104h32ZM128,41.39,203.74,88H52.26ZM248,208a8,8,0,0,1-8,8H16a8,8,0,0,1,0-16H240A8,8,0,0,1,248,208Z",
};
const COIN = {
  back: "M128,32a96,96,0,1,0,96,96A96,96,0,0,0,128,32Z",
  front:
    "M128,24A104,104,0,1,0,232,128,104,104,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88,88,0,0,1,128,216Zm0-136a48,48,0,1,0,48,48A48,48,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Z",
};

/** Decorative tile for a way to pay. The method is always named beside it. */
export default function MethodMark({ method, currency, small }: { method: string; currency?: string | null; small?: boolean }) {
  if (method === "interac") return <LogoTile src="/brand/methods/interac.png" small={small} />;
  if (method === "mpesa") return <LogoTile src="/brand/methods/mpesa.png" small={small} />;
  if (small) return null;
  if (method === "momo") return <GlyphTile {...PHONE} />;
  if (method === "crypto" || isWalletTransfer(method, currency)) return <GlyphTile {...COIN} />;
  return <GlyphTile {...BANK} />;
}
