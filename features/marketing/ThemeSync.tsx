"use client";

import { useEffect } from "react";

/**
 * Public pages have no theme toggle: follow the visitor's OS setting by
 * mirroring prefers-color-scheme onto <html data-theme>, which the token
 * CSS (app/tokens.generated.css) keys dark mode on.
 */
export function ThemeSync() {
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const theme = mq.matches ? "dark" : "light";
      root.dataset.theme = theme;
      // Native chrome (scrollbars, form controls) follows the theme too.
      root.style.colorScheme = theme;
    };
    apply();
    mq.addEventListener("change", apply);
    return () => {
      mq.removeEventListener("change", apply);
      delete root.dataset.theme;
      root.style.removeProperty("color-scheme");
    };
  }, []);
  return null;
}
