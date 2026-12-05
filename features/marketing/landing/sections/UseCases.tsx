import { SiteLink } from "../SiteLink";
import styles from "../landing.module.css";

/* Ported value-for-value from the Mboka site design (mboka-site/preview/index.html). */
export function UseCases() {
  return (
<section className={styles.howItWorks_221} id="use-cases" aria-labelledby="use-cases-h">{" "}<div className={styles.howItWorks_222} data-reveal="1"><span className={styles.howItWorks_223}>Use cases</span>
<h2 className={styles.howItWorks_224} id="use-cases-h">Built for businesses that move money across borders.</h2></div>{" "}<div className={styles.useCases_233}>{" "}<article className={styles.useCases_234} data-reveal="1"><span className={styles.howItWorks_227} aria-hidden="true">↗</span>
<h3 className={styles.howItWorks_228}>Importers and exporters</h3>
<p className={styles.howItWorks_229}><b className={styles.useCases_235}>Problem:</b>{" Paying overseas suppliers means slow wires and unclear FX costs."}</p>
<p className={styles.howItWorks_229}><b className={styles.useCases_235}>With Mboka:</b>{" Hold USD, EUR or GBP, convert at a locked quote and pay suppliers from the same account."}</p>
<div className={styles.capabilities_155}><SiteLink className={styles.useCases_236} href="/payments">Learn more<span className={styles["sr"]}>about Importers and exporters</span>{" "}<span aria-hidden="true">→</span></SiteLink></div></article><article className={styles.useCases_234} data-reveal="1"><span className={styles.useCases_237} aria-hidden="true">▭</span>
<h3 className={styles.howItWorks_228}>Agencies and e-commerce</h3>
<p className={styles.howItWorks_229}><b className={styles.useCases_235}>Problem:</b>{" Local cards get declined on ad platforms and SaaS tools."}</p>
<p className={styles.howItWorks_229}><b className={styles.useCases_235}>With Mboka:</b>{" Issue a USD virtual card per client or ad account, each with its own limit."}</p>
<div className={styles.capabilities_155}><SiteLink className={styles.useCases_236} href="/virtual-cards">Learn more<span className={styles["sr"]}>about Agencies and e-commerce</span>{" "}<span aria-hidden="true">→</span></SiteLink></div></article><article className={styles.useCases_234} data-reveal="1"><span className={styles.useCases_238} aria-hidden="true">⋮</span>
<h3 className={styles.howItWorks_228}>Payroll and contractors</h3>
<p className={styles.howItWorks_229}><b className={styles.useCases_235}>Problem:</b>{" Paying people in several countries means several providers and manual transfers."}</p>
<p className={styles.howItWorks_229}><b className={styles.useCases_235}>With Mboka:</b>{" Upload one file and pay mobile money and bank accounts across 20 African markets in one batch."}</p>
<div className={styles.capabilities_155}><SiteLink className={styles.useCases_236} href="/bulk-payouts">Learn more<span className={styles["sr"]}>about Payroll and contractors</span>{" "}<span aria-hidden="true">→</span></SiteLink></div></article><article className={styles.useCases_234} data-reveal="1"><span className={styles.useCases_239} aria-hidden="true">{"{ }"}</span>
<h3 className={styles.howItWorks_228}>Platforms and marketplaces</h3>
<p className={styles.howItWorks_229}><b className={styles.useCases_235}>Problem:</b>{" You collect from buyers and pay sellers in many markets."}</p>
<p className={styles.howItWorks_229}><b className={styles.useCases_235}>With Mboka:</b></p>
<div className={styles.capabilities_155}><SiteLink className={styles.useCases_236} href="/payments">Learn more<span className={styles["sr"]}>about Platforms and marketplaces</span>{" "}<span aria-hidden="true">→</span></SiteLink></div></article>{" "}</div>{" "}</section>
  );
}
