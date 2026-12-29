// @vitest-environment jsdom

import { StrictMode } from "react";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Turnstile from "./Turnstile";

vi.mock("next/script", () => ({ default: () => null }));

function installTurnstileApi() {
  const live = new Set<string>();
  let next = 0;
  const api = {
    render: vi.fn((container: HTMLElement, _options: { callback: (token: string) => void }) => {
      const id = `w${next++}`;
      live.add(id);
      container.setAttribute("data-widget", id);
      return id;
    }),
    remove: vi.fn((id: string) => {
      live.delete(id);
    }),
    reset: vi.fn(),
  };
  window.turnstile = api;
  return { api, live };
}

describe("Turnstile", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    delete window.turnstile;
  });
  afterEach(() => {
    vi.useRealTimers();
    delete window.turnstile;
  });

  it("resets the widget and clears the spent token when resetKey changes", () => {
    const { api } = installTurnstileApi();
    const onToken = vi.fn();
    const { rerender } = render(<Turnstile siteKey="site" onToken={onToken} resetKey={0} />);
    act(() => vi.runAllTimers());
    onToken.mockClear();

    rerender(<Turnstile siteKey="site" onToken={onToken} resetKey={1} />);
    expect(api.reset).toHaveBeenCalledWith("w0");
    expect(onToken).toHaveBeenCalledWith(null);
  });

  it("does not reset on the first render", () => {
    const { api } = installTurnstileApi();
    render(<Turnstile siteKey="site" onToken={() => {}} resetKey={0} />);
    act(() => vi.runAllTimers());
    expect(api.reset).not.toHaveBeenCalled();
  });

  it("renders nothing without a site key", () => {
    const { api } = installTurnstileApi();
    const { container } = render(<Turnstile siteKey="" onToken={() => {}} />);
    expect(container.innerHTML).toBe("");
    expect(api.render).not.toHaveBeenCalled();
  });

  it("renders the widget on mount when the script is already loaded", () => {
    const { api, live } = installTurnstileApi();
    render(<Turnstile siteKey="site" onToken={() => {}} />);
    act(() => vi.runAllTimers());
    expect(api.render).toHaveBeenCalledTimes(1);
    expect(live.size).toBe(1);
  });

  it("renders once and keeps one live widget through a Strict Mode double mount", () => {
    const { api, live } = installTurnstileApi();
    render(
      <StrictMode>
        <Turnstile siteKey="site" onToken={() => {}} />
      </StrictMode>,
    );
    act(() => vi.runAllTimers());
    expect(api.render).toHaveBeenCalledTimes(1);
    expect(live.size).toBe(1);
  });

  it("removes the widget and clears the token on unmount", () => {
    const { live } = installTurnstileApi();
    const onToken = vi.fn();
    const { unmount } = render(<Turnstile siteKey="site" onToken={onToken} />);
    act(() => vi.runAllTimers());
    expect(live.size).toBe(1);
    unmount();
    expect(live.size).toBe(0);
    expect(onToken).toHaveBeenLastCalledWith(null);
  });

  it("forwards the token from the widget callback", () => {
    const { api } = installTurnstileApi();
    const onToken = vi.fn();
    render(<Turnstile siteKey="site" onToken={onToken} />);
    act(() => vi.runAllTimers());
    api.render.mock.calls[0][1].callback("tok");
    expect(onToken).toHaveBeenLastCalledWith("tok");
  });
});
