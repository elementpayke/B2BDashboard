/** @vitest-environment jsdom */

import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import {
  DASHBOARD_ROUTES,
  accountKeyForSegment,
  accountPathSegment,
  pathForRoute,
  pathForScreen,
  routeForPath,
  routeForSegments,
  screenForPath,
  screenForSegments,
} from "./dashboardRoutes";
import { useDashboardUrlSync } from "./useDashboardUrlSync";
import { DASHBOARD_NAV_ITEMS } from "./navConfig";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("dashboard route map", () => {
  it("gives every sidebar item a URL", () => {
    for (const item of DASHBOARD_NAV_ITEMS) {
      expect(pathForScreen(item.key), item.key).not.toBeNull();
    }
  });

  it("round-trips path ↔ screen, tolerating a trailing slash", () => {
    for (const [screen, path] of Object.entries(DASHBOARD_ROUTES)) {
      expect(screenForPath(path)).toBe(screen);
      expect(screenForPath(`${path}/`)).toBe(screen);
    }
  });

  it("maps catch-all segments and rejects unknown ones (→ 404)", () => {
    expect(screenForSegments(undefined)).toBe("home");
    expect(screenForSegments([])).toBe("home");
    expect(screenForSegments(["accounts"])).toBe("wallets");
    expect(screenForSegments(["developers"])).toBe("developer");
    expect(screenForSegments(["recipients"])).toBe("recipients");
    expect(screenForSegments(["nope"])).toBeNull();
    expect(screenForSegments(["transactions", "extra"])).toBeNull();
  });

  it("stays server-safe — the server page calls it, so no \"use client\"", () => {
    const src = readFileSync(join(process.cwd(), "lib/navigation/dashboardRoutes.ts"), "utf8");
    expect(src).not.toMatch(/^["']use client["']/m);
  });

  it("does not route money flows", () => {
    expect(pathForScreen("accountDetail")).toBeNull();
    expect(pathForScreen("send")).toBeNull();
    expect(pathForRoute("send", "fiat:abc")).toBeNull();
  });
});

describe("account detail URLs (M-11)", () => {
  const uuid = "7f3c2a10-1b2c-4d5e-8f90-123456789abc";

  it("maps an account key to /dashboard/accounts/<kind>-<id> and back", () => {
    expect(pathForRoute("accountDetail", `fiat:${uuid}`)).toBe(`/dashboard/accounts/fiat-${uuid}`);
    expect(pathForRoute("accountDetail", "stablecoin:acc_9")).toBe("/dashboard/accounts/stablecoin-acc_9");
    expect(routeForPath(`/dashboard/accounts/fiat-${uuid}`)).toEqual({
      screen: "accountDetail",
      selectedAcctKey: `fiat:${uuid}`,
    });
    expect(routeForPath("/dashboard/accounts/stablecoin-acc_9/")).toEqual({
      screen: "accountDetail",
      selectedAcctKey: "stablecoin:acc_9",
    });
    expect(routeForPath("/dashboard/accounts")).toEqual({ screen: "wallets" });
  });

  it("has no URL for accountDetail without an account", () => {
    expect(pathForRoute("accountDetail", "")).toBeNull();
    expect(pathForRoute("accountDetail", null)).toBeNull();
    expect(accountPathSegment("nonsense")).toBeNull();
  });

  it("parses catch-all segments, 404ing malformed ones", () => {
    expect(routeForSegments(["accounts", `fiat-${uuid}`])).toEqual({
      screen: "accountDetail",
      selectedAcctKey: `fiat:${uuid}`,
    });
    // Legacy `fiat:USD`-style keys still resolve (first account in that currency).
    expect(routeForSegments(["accounts", "fiat%3AUSD"])).toEqual({
      screen: "accountDetail",
      selectedAcctKey: "fiat:USD",
    });
    expect(routeForSegments(["accounts"])).toEqual({ screen: "wallets" });
    expect(routeForSegments(["transactions"])).toEqual({ screen: "transactions" });
    expect(routeForSegments(["accounts", "bogus"])).toBeNull();
    expect(routeForSegments(["accounts", "fiat-"])).toBeNull();
    expect(routeForSegments(["accounts", "fiat-x", "extra"])).toBeNull();
    expect(routeForSegments(["accounts", "%E0%A4%A"])).toBeNull();
    expect(accountKeyForSegment("stablecoin-abc")).toBe("stablecoin:abc");
  });
});

describe("useDashboardUrlSync", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  let setScreen: (s: string) => void = () => {};
  let setAcct: (k: string) => void = () => {};
  function Harness({
    initial,
    initialAcct = "",
    onNavigate,
  }: {
    initial: string;
    initialAcct?: string;
    onNavigate?: (s: string, acct?: string) => void;
  }) {
    const [screen, set] = useState(initial);
    const [acct, setA] = useState(initialAcct);
    setScreen = set;
    setAcct = setA;
    useDashboardUrlSync(
      screen,
      (route) => {
        onNavigate?.(route.screen, route.selectedAcctKey);
        set(route.screen);
        if (route.selectedAcctKey) setA(route.selectedAcctKey);
      },
      screen === "accountDetail" ? acct : null,
    );
    return (
      <p data-testid="screen">
        {screen}
        {acct ? `@${acct}` : ""}
      </p>
    );
  }

  it("pushes a history entry per screen change and keeps other query params", () => {
    window.history.replaceState(null, "", "/dashboard?theme=dark");
    const push = vi.spyOn(window.history, "pushState");
    render(<Harness initial="home" />);
    expect(push).not.toHaveBeenCalled();

    act(() => setScreen("transactions"));
    expect(window.location.pathname).toBe("/dashboard/transactions");
    expect(window.location.search).toBe("?theme=dark");
    expect(push).toHaveBeenCalledTimes(1);

    act(() => setScreen("accountDetail")); // no account selected → URL unchanged
    expect(window.location.pathname).toBe("/dashboard/transactions");
    push.mockRestore();
  });

  it("gives an open account its own URL and returns to /dashboard/accounts on leaving", () => {
    window.history.replaceState(null, "", "/dashboard/accounts");
    const push = vi.spyOn(window.history, "pushState");
    render(<Harness initial="wallets" />);
    act(() => {
      setAcct("fiat:acc-1");
      setScreen("accountDetail");
    });
    expect(window.location.pathname).toBe("/dashboard/accounts/fiat-acc-1");
    act(() => setAcct("stablecoin:acc-2"));
    expect(window.location.pathname).toBe("/dashboard/accounts/stablecoin-acc-2");
    act(() => setScreen("wallets"));
    expect(window.location.pathname).toBe("/dashboard/accounts");
    expect(push).toHaveBeenCalledTimes(3);
    push.mockRestore();
  });

  it("opens the account when Back lands on an account URL", () => {
    window.history.replaceState(null, "", "/dashboard/accounts");
    const onNavigate = vi.fn();
    const { getByTestId } = render(<Harness initial="wallets" onNavigate={onNavigate} />);
    act(() => {
      window.history.replaceState(null, "", "/dashboard/accounts/fiat-acc-7");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(onNavigate).toHaveBeenCalledWith("accountDetail", "fiat:acc-7");
    expect(getByTestId("screen")).toHaveTextContent("accountDetail@fiat:acc-7");
  });

  it("keeps a deep-linked account URL on first render", () => {
    window.history.replaceState(null, "", "/dashboard/accounts/fiat-acc-3");
    render(<Harness initial="accountDetail" initialAcct="fiat:acc-3" />);
    expect(window.location.pathname).toBe("/dashboard/accounts/fiat-acc-3");
  });

  it("normalises legacy ?screen= links with replaceState", () => {
    window.history.replaceState(null, "", "/dashboard?screen=reports");
    const push = vi.spyOn(window.history, "pushState");
    render(<Harness initial="reports" />);
    expect(window.location.pathname + window.location.search).toBe("/dashboard/reports");
    expect(push).not.toHaveBeenCalled();
    push.mockRestore();
  });

  it("follows Back/Forward", () => {
    window.history.replaceState(null, "", "/dashboard/cards");
    const onNavigate = vi.fn();
    const { getByTestId } = render(<Harness initial="cards" onNavigate={onNavigate} />);
    act(() => {
      window.history.replaceState(null, "", "/dashboard/team");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(onNavigate).toHaveBeenCalledWith("team", undefined);
    expect(getByTestId("screen")).toHaveTextContent("team");
  });
});
