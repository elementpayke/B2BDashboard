import styles from "../landing.module.css";

/* Ported value-for-value from the Mboka site design (mboka-site/preview/index.html). */
export function OtcDesk() {
  return (
<section className={styles.howItWorks_221} id="otc" aria-labelledby="otc-h">{" "}<article className={styles.otcDesk_268} data-reveal="1">{" "}<div className={styles.otcDesk_269} aria-hidden="true" />{" "}<div className={styles.otcDesk_270}>{" "}<span className={styles.capabilities_98}>OTC desk</span>{" "}<h2 className={styles.otcDesk_271} id="otc-h">Large FX trades at a firm price.</h2>{" "}<p className={styles.otcDesk_272}>For tickets above the desk minimum, request a quote that is held for the full amount. Or work the order over time, or set a limit rate and let it fill when the market gets there.</p>{" "}<ul className={styles.otcDesk_273}>
<li className={styles.capabilities_126}><span className={styles.otcDesk_274} aria-hidden="true" />
<div><b className={styles.capabilities_205}>Request for quote</b>
<p className={styles.otcDesk_275}>A firm rate held for the full ticket.</p></div></li>
<li className={styles.capabilities_126}><span className={styles.otcDesk_274} aria-hidden="true" />
<div><b className={styles.capabilities_205}>TWAP</b>
<p className={styles.otcDesk_275}>Split a large order into slices across a time window.</p></div></li>
<li className={styles.capabilities_126}><span className={styles.otcDesk_274} aria-hidden="true" />
<div><b className={styles.capabilities_205}>Limit orders</b>
<p className={styles.otcDesk_275}>Fills at your rate or better. Good till cancelled.</p></div></li></ul>{" "}<p className={styles.otcDesk_276}>Desk minimum:</p>{" "}</div>{" "}<div className={styles.otcDesk_277}>{" "}<div className={styles.otcDesk_278}><b className={styles.capabilities_104}>Quote · USD → KES</b><span className={styles.otcDesk_279}>Sample</span></div>{" "}<div className={styles.otcDesk_280}>
<div className={styles.otcDesk_281}>1 USD =</div>
<div className={styles.otcDesk_282}>128.41</div>
<div className={styles.otcDesk_283}>KES · held for the full ticket</div></div>{" "}<div className={styles.otcDesk_284}><span className={styles.otcDesk_285}>You deliver</span><b className={styles.otcDesk_286}>250,000.00 USD</b></div>
<div className={styles.otcDesk_284}><span className={styles.otcDesk_285}>You receive</span><b className={styles.otcDesk_286}>32,102,500 KES</b></div>
<div className={styles.otcDesk_284}><span className={styles.otcDesk_285}>Settlement</span><b className={styles.otcDesk_286}>Same day</b></div>{" "}</div>{" "}</article>{" "}</section>
  );
}
