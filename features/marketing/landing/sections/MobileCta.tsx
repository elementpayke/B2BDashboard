import { cn } from "@/lib/utils";
import { SiteLink } from "../SiteLink";
import styles from "../landing.module.css";

/* Ported value-for-value from the Mboka site design (mboka-site/preview/index.html). */
export function MobileCta() {
  return (
<div className={styles["mcta"]} id="mobile-cta" aria-hidden="true"><SiteLink className={cn(styles["btn"], styles.mcta_348)} href="/contact">Talk to us</SiteLink><a className={styles.mcta_349} href="https://cal.com/elementpay/30min" target="_blank" rel="noopener noreferrer">Book a call</a></div>
  );
}
