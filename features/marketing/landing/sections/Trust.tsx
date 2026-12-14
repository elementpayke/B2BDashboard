import { cn } from "@/lib/utils";
import styles from "../landing.module.css";

/* Ported value-for-value from the Mboka site design (mboka-site/preview/index.html). */
export function Trust() {
  return (
<section className={styles.trust_85} id="trust" aria-labelledby="trust-h">
<h2 className={styles.trust_86} id="trust-h">Why businesses trust Mboka</h2>
<ul className={styles["trustrow"]}>
<li><span className={cn(styles["trustrow-ic"], styles.trust_87)} aria-hidden="true"><svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l8 5H4z" /></svg></span>
<div className={styles["trustrow-t"]}><b>Regulated partners</b><span>Funds held with licensed partner institutions.</span></div></li>
<li><span className={cn(styles["trustrow-ic"], styles.trust_88)} aria-hidden="true"><svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" /><path d="m9 12 2 2 4-4" /></svg></span>
<div className={styles["trustrow-t"]}><b>Verified businesses only</b><span>Every company and director passes KYB before money moves.</span></div></li>
<li><span className={cn(styles["trustrow-ic"], styles.trust_89)} aria-hidden="true"><svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" /><path d="M14 8H8M16 12H8M13 16H8" /></svg></span>
<div className={styles["trustrow-t"]}><b>Fees before you confirm</b><span>Rate locked for 30 seconds, fee on its own line.</span></div></li>
<li><span className={cn(styles["trustrow-ic"], styles.trust_90)} aria-hidden="true"><svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx={6} cy={19} r={3} /><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" /><circle cx={18} cy={5} r={3} /></svg></span>
<div className={styles["trustrow-t"]}><b>Every payment traceable</b><span>Your reference and a live status on every payout.</span></div></li></ul></section>
  );
}
