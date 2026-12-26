import { JsonLd } from "../JsonLd";
import { SiteHeader } from "../SiteHeader";
import { ThemeSync } from "../ThemeSync";
import { HOME_FAQ_JSON_LD } from "./faqJsonLd";
import { LandingBehaviour } from "./LandingBehaviour";
import styles from "./landing.module.css";
import { Capabilities } from "./sections/Capabilities";
import { Compare } from "./sections/Compare";
import { Coverage } from "./sections/Coverage";
import { CurrencyMarquee } from "./sections/CurrencyMarquee";
import { Faq } from "./sections/Faq";
import { Hero } from "./sections/Hero";
import { HowItWorks } from "./sections/HowItWorks";
import { MobileCta } from "./sections/MobileCta";
import { OtcDesk } from "./sections/OtcDesk";
import { Pricing } from "./sections/Pricing";
import { Security } from "./sections/Security";
import { SiteFooter } from "./sections/SiteFooter";
import { TalkToUs } from "./sections/TalkToUs";
import { Trust } from "./sections/Trust";
import { UseCases } from "./sections/UseCases";

/**
 * The Mboka homepage, built from the Mboka site design
 * (mboka-site/preview/index.html) with its copy, flags, artwork and layout.
 * Server-rendered; LandingBehaviour and RateCalculator add the interactive
 * parts. Light or dark follows the header toggle / OS setting.
 */
export function SiteLanding() {
  return (
    // `landing-theme` scopes the homepage palette (design/tokens.json theme.landing-light /
    // landing-dark); <html data-theme> picks light or dark.
    <div data-screen-label="Landing" className={`landing-theme ${styles.root}`}>
      <ThemeSync />
      <JsonLd data={HOME_FAQ_JSON_LD} />
      <LandingBehaviour />
      <SiteHeader />
      <main id="main">
        <Hero />
        <CurrencyMarquee />
        <Trust />
        <Capabilities />
        <HowItWorks />
        <UseCases />
        <Coverage />
        <Pricing />
        <OtcDesk />
        <Compare />
        <Security />
        <Faq />
        <TalkToUs />
      </main>
      <SiteFooter />
      <MobileCta />
    </div>
  );
}
