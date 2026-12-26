/**
 * Brand backdrop for the auth screens: a dot grid, accent blocks in the
 * corners, two dotted routes around the card and stablecoins travelling them.
 * Decorative and desktop only; the coins sit still for reduced-motion users.
 */
const ROUTE_TOP = "M250 300 C 420 180, 860 180, 1030 300";
const ROUTE_BOTTOM = "M250 560 C 420 690, 860 690, 1030 560";
const ROUTE_BOTTOM_REVERSED = "M1030 560 C 860 690, 420 690, 250 560";

function TravellingCoin({
  label,
  route,
  dur,
  begin,
  chipClass,
  textClass,
}: {
  label: string;
  route: string;
  dur: string;
  begin?: string;
  chipClass: string;
  textClass: string;
}) {
  return (
    <g className="motion-reduce:hidden">
      <rect x="-24" y="-10" width="48" height="20" rx="10" className={chipClass} />
      <text y="4" textAnchor="middle" fontSize="10" fontWeight="500" className={`font-mono ${textClass}`}>
        {label}
      </text>
      <animateMotion dur={dur} begin={begin} repeatCount="indefinite" path={route} />
      <animate
        attributeName="opacity"
        values="0;1;1;0"
        keyTimes="0;0.12;0.88;1"
        dur={dur}
        begin={begin}
        repeatCount="indefinite"
      />
    </g>
  );
}

export function AuthBackdrop() {
  return (
    <svg
      aria-hidden
      data-slot="auth-backdrop"
      viewBox="0 0 1280 832"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 hidden size-full desktop:block"
    >
      <defs>
        <pattern id="mbdots" width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.1" fillOpacity="0.07" className="fill-foreground" />
        </pattern>
      </defs>
      <rect width="1280" height="832" fill="url(#mbdots)" />

      <path d="M-60 -60H200V120L120 200H-60Z" className="fill-brand-marigold" />
      <path d="M1060 640H1340V900H1000V700Z" className="fill-brand-mint" />
      <path d="M1120 -40H1320V160H1120Z" fillOpacity="0.55" className="fill-brand-lavender" />
      <path d="M-40 700H120V860H-40Z" fillOpacity="0.7" className="fill-brand-coral" />

      <g fill="none" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="3 7" className="stroke-primary">
        <path d={ROUTE_TOP} />
        <path d={ROUTE_BOTTOM} />
      </g>

      <TravellingCoin
        label="USDC"
        route={ROUTE_TOP}
        dur="7s"
        chipClass="fill-primary"
        textClass="fill-primary-foreground"
      />
      <TravellingCoin
        label="USDT"
        route={ROUTE_BOTTOM_REVERSED}
        dur="8s"
        begin="-3s"
        chipClass="fill-brand-ink"
        textClass="fill-brand-white"
      />
    </svg>
  );
}
