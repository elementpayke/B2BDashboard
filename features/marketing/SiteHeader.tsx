"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { HEADER_LOGIN_HREF, HEADER_MENUS, HEADER_SIGNUP_HREF, HEADER_TALK_HREF } from "./content/headerNav";
import s from "./SiteHeader.module.css";
import { ThemeToggle } from "./ThemeToggle";

function Caret() {
  return (
    <svg className={s.car} width={12} height={12} viewBox="0 0 12 12" aria-hidden>
      <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BrandMark() {
  return (
    <svg width={32} height={32} viewBox="0 0 44 44" fill="none" aria-hidden>
      <rect width={44} height={44} rx={11} fill="var(--color-primary)" />
      <path d="M17.8 17.8H35.1V35.1H17.8Z" fill="var(--indigo-on)" fillOpacity={0.45} />
      <path d="M8.9 8.9H26.3V17.8L20.1 26.3H8.9Z" fill="var(--indigo-on)" />
    </svg>
  );
}

/**
 * Public site header — the Mboka site design's header (logo, Solutions /
 * Products / Resources dropdowns, Login, "Talk to us", and a full-screen
 * menu below 900px). Dropdowns open on hover and keyboard focus, as drawn.
 */
export function SiteHeader() {
  const mobRef = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  // Close the mobile menu after navigating and on Escape.
  useEffect(() => {
    mobRef.current?.removeAttribute("open");
  }, [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobRef.current?.open) {
        mobRef.current.removeAttribute("open");
        mobRef.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const closeMobile = () => mobRef.current?.removeAttribute("open");

  return (
    <header data-slot="site-header" className={s.hd}>
      <div className={s.w}>
        <Link className={s.brand} href="/" aria-label="Mboka home">
          <BrandMark />
          <span>MBOKA</span>
        </Link>

        <nav className={`${s.nav} ${s.dOnly}`} aria-label="Main">
          <ul className={s.menu}>
            {HEADER_MENUS.map((menu) => (
              <li key={menu.label} className={s.mi}>
                <button className={s.mt} type="button" aria-haspopup="true">
                  {menu.label}
                  <Caret />
                </button>
                <div className={s.mm}>
                  {menu.groups.map((group, gi) => (
                    <div key={group.heading ?? gi} className={s.mg}>
                      {group.heading ? <span className={s.mh}>{group.heading}</span> : null}
                      <ul>
                        {group.links.map((link) => (
                          <li key={link.label}>
                            <Link href={link.href}>
                              <b>{link.label}</b>
                              <span>{link.description}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </nav>

        <div className={s.hdR}>
          <ThemeToggle className={`${s.iconBtn} ${s.themeBtn}`} />
          <Link className={`${s.loginBtn} ${s.dOnly}`} href={HEADER_LOGIN_HREF}>
            Log in
          </Link>
          <Link className={`${s.login} ${s.dOnly}`} href={HEADER_TALK_HREF}>
            Talk to us
          </Link>
          <Link className={`${s.btnInk} ${s.dOnly}`} href={HEADER_SIGNUP_HREF}>
            Open an account
          </Link>
          {/* Phones: returning users get a one-tap Log in; "Talk to us" stays in the hero and menu. */}
          <Link className={`${s.btnInk} ${s.mOnly}`} href={HEADER_LOGIN_HREF}>
            Log in
          </Link>
          <details ref={mobRef} className={`${s.mob} ${s.mOnly}`}>
            <summary className={s.iconBtn} aria-label="Menu">
              ≡
            </summary>
            <nav className={s.mobP} aria-label="Mobile">
              {HEADER_MENUS.map((menu) => (
                <div key={menu.label} className={s.mobG}>
                  <span className={s.mobT}>{menu.label}</span>
                  <ul>
                    {menu.groups
                      .flatMap((g) => g.links)
                      .map((link) => (
                        <li key={link.label}>
                          <Link href={link.href} onClick={closeMobile}>
                            {link.label}
                          </Link>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
              <div className={s.mobG}>
                <Link className={s.mobT} href={HEADER_SIGNUP_HREF} onClick={closeMobile}>
                  Open an account
                </Link>
              </div>
              <div className={s.mobG}>
                <Link className={s.mobT} href={HEADER_TALK_HREF} onClick={closeMobile}>
                  Talk to us
                </Link>
              </div>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
