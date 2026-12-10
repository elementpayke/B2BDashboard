/**
 * Light / dark mode for the public site. The visitor's choice (header toggle)
 * is kept in localStorage; with no choice the site follows the OS setting.
 * The theme is written to <html data-theme>, which the token CSS keys on.
 */
export type SiteTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "mboka-site-theme";
export const THEME_CHANGE_EVENT = "mboka-site-theme-change";

export function storedTheme(): SiteTheme | null {
  try {
    const v = window.localStorage.getItem(THEME_STORAGE_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

export function systemTheme(): SiteTheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(theme: SiteTheme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

export function chooseTheme(theme: SiteTheme) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private mode / blocked storage: the choice lasts for this page only.
  }
  applyTheme(theme);
  window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: theme }));
}

/**
 * Top-level app routes that are not the public site (they manage their own
 * look). The before-paint script leaves these alone. theme.test.ts checks this
 * list against the folders in app/ so a new route has to be classified.
 */
export const NON_SITE_ROUTES = [
  "api",
  "dashboard",
  "dev",
  "forgot-password",
  "login",
  "mfa",
  "mockup",
  "nipishe",
  "reset-password",
  "signup",
  "team",
  "verify-email",
] as const;

/**
 * Runs before first paint on public pages (root layout, next/script
 * beforeInteractive) so a dark-mode visitor never sees a light flash.
 * Static string, no user input.
 */
export const THEME_INIT_SCRIPT = `(function(){try{if(/^\\/(${NON_SITE_ROUTES.join("|")})(\\/|$)/.test(location.pathname))return;var t=localStorage.getItem(${JSON.stringify("mboka-site-theme")});if(t!=="light"&&t!=="dark"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}var r=document.documentElement;r.dataset.theme=t;r.style.colorScheme=t}catch(e){}})();`;
