import { cn } from "@/lib/utils";
import { SiteLink } from "../SiteLink";
import styles from "../landing.module.css";

/* Ported value-for-value from the Mboka site design (mboka-site/preview/index.html). */
export function MobileCta() {
  return (
<div className={styles["mcta"]} id="mobile-cta" aria-hidden="true"><SiteLink className={cn(styles["btn"], styles.mcta_348)} href="/signup">Open an account</SiteLink><SiteLink className={styles.mcta_349} href="/login">Log in</SiteLink></div>
  );
}
