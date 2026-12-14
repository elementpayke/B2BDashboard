import { cn } from "@/lib/utils";
import { flag } from "../flags";
import styles from "../landing.module.css";

/* Ported value-for-value from the Mboka site design (mboka-site/preview/index.html). */
export function CurrencyMarquee() {
  return (
<div className={styles.currencyMarquee_80}>{" "}<div className={styles.currencyMarquee_81}>{" "}<span className={styles.currencyMarquee_82}>Accounts in 30 currencies</span>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("us"))} data-flag="us" />USD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("eu"))} data-flag="eu" />EUR</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("gb"))} data-flag="gb" />GBP</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("za"))} data-flag="za" />ZAR</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ca"))} data-flag="ca" />CAD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ae"))} data-flag="ae" />AED</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ng"))} data-flag="ng" />NGN</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("gh"))} data-flag="gh" />GHS</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ke"))} data-flag="ke" />KES</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("tz"))} data-flag="tz" />TZS</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("au"))} data-flag="au" />AUD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("nz"))} data-flag="nz" />NZD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("jp"))} data-flag="jp" />JPY</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("cn"))} data-flag="cn" />CNY</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("hk"))} data-flag="hk" />HKD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("il"))} data-flag="il" />ILS</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("mx"))} data-flag="mx" />MXN</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("se"))} data-flag="se" />SEK</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ch"))} data-flag="ch" />CHF</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("no"))} data-flag="no" />NOK</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("dk"))} data-flag="dk" />DKK</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("sg"))} data-flag="sg" />SGD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("kr"))} data-flag="kr" />KRW</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("th"))} data-flag="th" />THB</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("hu"))} data-flag="hu" />HUF</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("pl"))} data-flag="pl" />PLN</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ro"))} data-flag="ro" />RON</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("cz"))} data-flag="cz" />CZK</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("sn"))} data-flag="sn" />XOF</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("cm"))} data-flag="cm" />XAF</div><span className={styles.currencyMarquee_82}>Accounts in 30 currencies</span>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("us"))} data-flag="us" />USD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("eu"))} data-flag="eu" />EUR</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("gb"))} data-flag="gb" />GBP</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("za"))} data-flag="za" />ZAR</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ca"))} data-flag="ca" />CAD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ae"))} data-flag="ae" />AED</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ng"))} data-flag="ng" />NGN</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("gh"))} data-flag="gh" />GHS</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ke"))} data-flag="ke" />KES</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("tz"))} data-flag="tz" />TZS</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("au"))} data-flag="au" />AUD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("nz"))} data-flag="nz" />NZD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("jp"))} data-flag="jp" />JPY</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("cn"))} data-flag="cn" />CNY</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("hk"))} data-flag="hk" />HKD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("il"))} data-flag="il" />ILS</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("mx"))} data-flag="mx" />MXN</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("se"))} data-flag="se" />SEK</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ch"))} data-flag="ch" />CHF</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("no"))} data-flag="no" />NOK</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("dk"))} data-flag="dk" />DKK</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("sg"))} data-flag="sg" />SGD</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("kr"))} data-flag="kr" />KRW</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("th"))} data-flag="th" />THB</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("hu"))} data-flag="hu" />HUF</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("pl"))} data-flag="pl" />PLN</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("ro"))} data-flag="ro" />RON</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("cz"))} data-flag="cz" />CZK</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("sn"))} data-flag="sn" />XOF</div>
<div className={styles.currencyMarquee_83}>
<div className={cn(styles.currencyMarquee_84, flag("cm"))} data-flag="cm" />XAF</div></div>{" "}</div>
  );
}
