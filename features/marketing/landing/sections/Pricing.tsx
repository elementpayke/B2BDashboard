import { cn } from "@/lib/utils";
import styles from "../landing.module.css";

/* Ported value-for-value from the Mboka site design (mboka-site/preview/index.html). */
export function Pricing() {
  return (
<section className={styles.howItWorks_221} id="pricing" aria-labelledby="pricing-h">{" "}<div className={styles.pricing_260}>{" "}<div className={styles.capabilities_156} data-reveal="1"><span className={styles.howItWorks_223}>Pricing</span>
<h2 className={styles.howItWorks_224} id="pricing-h">Clear pricing.</h2>
<p className={styles.coverage_240}>Transfer fees are shown on every quote before you pay. What you see on the review screen is what you pay.</p>{" "}<div className={styles.pricing_261}><a className={cn(styles["btn"], styles.pricing_262)} href="mailto:support@mboka.finance?subject=Pricing%20quote">Get a quote</a></div></div>{" "}<div className={styles.pricing_263} data-reveal="1">
<table className={styles.pricing_264}><caption className={styles["sr"]}>Mboka fees</caption>
<thead>
<tr><th className={styles.pricing_265} scope="col">Item</th><th className={styles.pricing_265} scope="col">Fee</th></tr></thead>
<tbody>
<tr><th className={styles.pricing_266} scope="row">Account opening</th><td className={styles.pricing_267}>Free</td></tr>
<tr><th className={styles.pricing_266} scope="row">Monthly fee</th><td className={styles.pricing_267}>Per currency account, e.g. $2 a month for USD, charged by our banking partner</td></tr>
<tr><th className={styles.pricing_266} scope="row">Local collections</th><td className={styles.pricing_267}>Free by local transfer and mobile money</td></tr>
<tr><th className={styles.pricing_266} scope="row">Payouts</th><td className={styles.pricing_267}>From 0.20% per payout</td></tr>
<tr><th className={styles.pricing_266} scope="row">Card issuing</th><td className={styles.pricing_267}>Free for virtual cards</td></tr>
<tr><th className={styles.pricing_266} scope="row">FX margin</th><td className={styles.pricing_267}>Built into the quoted rate, shown before you confirm</td></tr></tbody></table></div>{" "}</div>{" "}</section>
  );
}
