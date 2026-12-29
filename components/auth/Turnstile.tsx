"use client";

import { useCallback, useEffect, useRef } from "react";
import Script from "next/script";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js";

type TurnstileWidgetId = string;

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => TurnstileWidgetId;
  remove: (widgetId: TurnstileWidgetId) => void;
  reset: (widgetId: TurnstileWidgetId) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/**
 * Renders a Cloudflare Turnstile challenge and reports the resulting token
 * (or its loss, on expiry/error) to the caller. Mounting is skipped entirely
 * when `siteKey` is empty so local dev without Cloudflare keys isn't blocked
 * — pair with `lib/server/turnstile.ts`, which treats a missing secret key
 * the same way on the server side.
 *
 * The widget is rendered from two places: the mount effect (script already
 * loaded, e.g. after client-side navigation) and the script's `onReady`
 * (first load). Each mount owns its widget and removes it on cleanup, so a
 * remount — including React Strict Mode's dev double-mount — always ends up
 * with exactly one live widget, rendered only once into its container.
 */
export default function Turnstile({
  siteKey,
  onToken,
  resetKey,
}: {
  siteKey: string;
  onToken: (token: string | null) => void;
  /**
   * Bump this after a submit. Tokens are single-use: once the server has
   * verified one, a retry with the same token is refused. Changing the key
   * resets the widget so it issues a fresh token.
   */
  resetKey?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<TurnstileWidgetId | null>(null);
  const mountedRef = useRef(false);
  const onTokenRef = useRef(onToken);
  const resetKeyRef = useRef(resetKey);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (resetKeyRef.current === resetKey) return;
    resetKeyRef.current = resetKey;
    const widgetId = widgetIdRef.current;
    const api = window.turnstile;
    onTokenRef.current(null);
    if (widgetId && api) api.reset(widgetId);
  }, [resetKey]);

  const renderWidget = useCallback(() => {
    const container = containerRef.current;
    const api = window.turnstile;
    if (!mountedRef.current || !container || !api || widgetIdRef.current) return;
    widgetIdRef.current = api.render(container, {
      sitekey: siteKey,
      callback: (token) => onTokenRef.current(token),
      "expired-callback": () => onTokenRef.current(null),
      "error-callback": () => onTokenRef.current(null),
    });
  }, [siteKey]);

  useEffect(() => {
    if (!siteKey) return;
    mountedRef.current = true;
    // Defer one tick: Strict Mode's throwaway first mount then cancels the
    // timer instead of rendering and immediately removing a widget, which
    // leaves Turnstile's replacement iframe stuck without a token.
    const timer = window.setTimeout(renderWidget, 0);
    return () => {
      window.clearTimeout(timer);
      mountedRef.current = false;
      const widgetId = widgetIdRef.current;
      widgetIdRef.current = null;
      if (widgetId && window.turnstile) {
        window.turnstile.remove(widgetId);
      }
      onTokenRef.current(null);
    };
  }, [siteKey, renderWidget]);

  if (!siteKey) return null;

  return (
    <>
      <Script src={SCRIPT_SRC} strategy="afterInteractive" onReady={renderWidget} />
      <div ref={containerRef} />
    </>
  );
}
