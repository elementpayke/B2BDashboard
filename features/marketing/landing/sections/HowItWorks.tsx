import styles from "../landing.module.css";

/* Ported value-for-value from the Mboka site design (mboka-site/preview/index.html). */
export function HowItWorks() {
  return (
<section className={styles.howItWorks_221} id="how" aria-labelledby="how-h">{" "}<div className={styles.howItWorks_222} data-reveal="1"><span className={styles.howItWorks_223}>How it works</span>
<h2 className={styles.howItWorks_224} id="how-h">Open accounts in three steps.</h2></div>{" "}<ol className={styles.howItWorks_225}>{" "}<li className={styles.howItWorks_226} data-reveal="1"><span className={styles.howItWorks_227} aria-hidden="true">1</span>
<h3 className={styles.howItWorks_228}>Apply</h3>
<p className={styles.howItWorks_229}>Submit business details and KYB documents.</p></li>
<li className={styles.howItWorks_226} data-reveal="1"><span className={styles.howItWorks_230} aria-hidden="true">2</span>
<h3 className={styles.howItWorks_228}>Get accounts</h3>
<p className={styles.howItWorks_229}>Receive local account details per currency.</p></li>
<li className={styles.howItWorks_226} data-reveal="1"><span className={styles.howItWorks_231} aria-hidden="true">3</span>
<h3 className={styles.howItWorks_228}>Move money</h3>
<p className={styles.howItWorks_229}>Collect, convert, pay out, issue cards.</p></li>{" "}</ol>{" "}<p className={styles.howItWorks_232}>Typical onboarding time:</p>{" "}</section>
  );
}
