import { SiteLink } from "../SiteLink";
import styles from "../landing.module.css";

/* Ported value-for-value from the Mboka site design (mboka-site/preview/index.html). */
export function Security() {
  return (
<section className={styles.howItWorks_221} id="security" aria-labelledby="security-h">{" "}<div className={styles.howItWorks_222} data-reveal="1"><span className={styles.howItWorks_223}>Security and compliance</span>
<h2 className={styles.howItWorks_224} id="security-h">How we protect your money and data.</h2></div>{" "}<p className={styles.security_312} data-reveal="1"><b className={styles.useCases_235}>Licensing:</b></p>{" "}<div className={styles.useCases_233}>{" "}<article className={styles.useCases_234} data-reveal="1"><span className={styles.security_313} aria-hidden="true" />
<h3 className={styles.howItWorks_228}>How funds are held</h3>
<p className={styles.howItWorks_229}>Your money is held with regulated banking and payment partners, in accounts tied to your business.</p></article><article className={styles.useCases_234} data-reveal="1"><span className={styles.security_314} aria-hidden="true" />
<h3 className={styles.howItWorks_228}>KYB and AML</h3>
<p className={styles.howItWorks_229}>Every business and director is verified before money can move: certificate of incorporation, memorandum and articles, proof of business address, and ID plus proof of address for each director.</p></article><article className={styles.useCases_234} data-reveal="1"><span className={styles.security_315} aria-hidden="true" />
<h3 className={styles.howItWorks_228}>Data protection and MFA</h3>
<p className={styles.howItWorks_229}>All data is encrypted.</p></article><article className={styles.useCases_234} data-reveal="1"><span className={styles.security_316} aria-hidden="true" />
<h3 className={styles.howItWorks_228}>Audit trail and roles</h3>
<p className={styles.howItWorks_229}>Give each team member a role with its own permissions. Every action is logged with who did it and when.</p></article>{" "}</div>{" "}<ul className={styles.security_317}>
<li><a className={styles.useCases_236} href="https://www.elementpay.net/privacy-policy" target="_blank" rel="noopener noreferrer">{"Privacy "}<span aria-hidden="true">→</span></a></li>
<li><a className={styles.useCases_236} href="https://www.elementpay.net/terms-and-conditions" target="_blank" rel="noopener noreferrer">{"Terms "}<span aria-hidden="true">→</span></a></li>
<li><SiteLink className={styles.useCases_236} href="/security-and-compliance">{"Compliance "}<span aria-hidden="true">→</span></SiteLink></li></ul>{" "}</section>
  );
}
