"use client";

import { useEffect } from "react";
import { applyTheme, storedTheme, systemTheme } from "./theme";

/**
 * Keeps <html data-theme> in step with the visitor's choice (ThemeToggle),
 * falling back to the OS setting, and follows OS changes while no choice is
 * stored. The root layout's beforeInteractive script (THEME_INIT_SCRIPT) makes the first paint right.
 */
export function ThemeSync() {
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => applyTheme(storedTheme() ?? systemTheme());
    sync();
    mq.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      delete root.dataset.theme;
      root.style.removeProperty("color-scheme");
    };
  }, []);
  return null;
}
