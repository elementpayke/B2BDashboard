import { cn } from "@/lib/utils";
import { SiteLink } from "../SiteLink";
import styles from "../landing.module.css";

/* Ported value-for-value from the Mboka site design (mboka-site/preview/index.html). */
export function SiteFooter() {
  return (
<footer className={styles["ft"]}>
<div className={styles["w"]}>
<div className={styles["cols"]}>
<div className={styles.compare_288}><SiteLink className={styles["brand"]} href="/"><svg className={styles.hero_26} width={26} height={26} viewBox="0 0 44 44" fill="none" aria-hidden="true"><rect width={44} height={44} rx={11} fill="var(--indigo)" /><path d="M17.8 17.8H35.1V35.1H17.8Z" fill="var(--indigo-on)" fillOpacity="0.45" /><path d="M8.9 8.9H26.3V17.8L20.1 26.3H8.9Z" fill="var(--indigo-on)" /></svg><span>MBOKA</span></SiteLink><a className={styles.footer_343} href="https://www.elementpay.net" target="_blank" rel="noopener noreferrer">A product of ElementPay</a>
<div className={styles.footer_344} data-ft="2" dir="ltr"><a className={styles.footer_345} href="tel:+254720752314">+254 720 752 314</a><span className={styles.capabilities_128}><b className={styles.footer_346}>Nairobi</b><span>One Africa Place, 5th Floor<br />Waiyaki Way, Nairobi, Kenya</span></span><span className={styles.capabilities_128}><b className={styles.footer_346}>Wilmington</b><span>ElementPay Inc., 1007 N Orange St<br />4th Floor, Ste 1382<br />Wilmington, DE 19801, USA</span></span></div></div>{" "}<nav aria-label="Products">
<h2>Products</h2>
<ul>
<li><SiteLink href="/business-accounts">Business accounts</SiteLink></li>
<li><SiteLink href="/payments">Payments</SiteLink></li>
<li><SiteLink href="/bulk-payouts">Bulk payouts</SiteLink></li>
<li><SiteLink href="/virtual-cards">Virtual cards</SiteLink></li>
<li><SiteLink href="/stablecoins">Stablecoins</SiteLink></li>
<li><SiteLink href="/pricing">Pricing</SiteLink></li></ul></nav>{" "}<nav aria-label="Coverage">
<h2>Coverage</h2>
<ul>
<li><SiteLink href="/send-money-to-kenya">Send money to Kenya</SiteLink></li>
<li><SiteLink href="/send-money-to-nigeria">Send money to Nigeria</SiteLink></li>
<li><SiteLink href="/send-money-to-south-africa">Send money to South Africa</SiteLink></li>
<li><SiteLink href="/send-money-to-uganda">Send money to Uganda</SiteLink></li>
<li><SiteLink href="/send-money-to-tanzania">Send money to Tanzania</SiteLink></li>
<li><SiteLink href="/send-money-to-rwanda">Send money to Rwanda</SiteLink></li>
<li><SiteLink href="/send-money-to-zambia">Send money to Zambia</SiteLink></li>
<li><SiteLink href="/coverage">All 30+ countries →</SiteLink></li>
<li><SiteLink href="/exchange-rates">Exchange rates</SiteLink></li></ul></nav>{" "}<nav aria-label="Popular">
<h2>Popular</h2>
<ul>
<li><SiteLink href="/business-accounts">Business account in Kenya</SiteLink></li>
<li><SiteLink href="/business-bank-account-nigeria">Business account in Nigeria</SiteLink></li>
<li><SiteLink href="/virtual-dollar-card-nigeria">Virtual dollar card</SiteLink></li>
<li><SiteLink href="/usdt-to-mpesa">USDT to M-Pesa</SiteLink></li>
<li><SiteLink href="/pay-contractors-in-kenya">Pay contractors in Kenya</SiteLink></li>
<li><SiteLink href="/mboka-vs-payoneer">Mboka vs Payoneer</SiteLink></li>
<li><SiteLink href="/fr/paiements-senegal">Paiements zone CFA</SiteLink></li></ul></nav>{" "}<nav aria-label="Resources">
<h2>Resources</h2>
<ul>
<li><SiteLink href="/blog">Blog</SiteLink></li>
<li><SiteLink href="/glossary">Glossary</SiteLink></li>
<li><SiteLink href="/help">Help centre</SiteLink></li></ul></nav>{" "}<nav aria-label="Company">
<h2>Company</h2>
<ul>
<li><SiteLink href="/about">About</SiteLink></li>
<li><SiteLink href="/security-and-compliance">Security and compliance</SiteLink></li>
<li><SiteLink href="/contact">Contact</SiteLink></li>
<li><a href="https://www.elementpay.net" target="_blank" rel="noopener noreferrer">ElementPay</a></li>
<li><a href="https://www.elementpay.net/terms-and-conditions" target="_blank" rel="noopener noreferrer">Terms</a></li>
<li><a href="https://www.elementpay.net/privacy-policy" target="_blank" rel="noopener noreferrer">Privacy</a></li></ul></nav>{" "}</div>
<p className={cn(styles["base"], styles.footer_347)}>Mboka is a product of ElementPay, a financial technology company, not a bank. Banking services are provided by licensed partner institutions. Services are subject to business verification and local regulation. Rates shown are indicative. © 2026 Mboka</p></div></footer>
  );
}
