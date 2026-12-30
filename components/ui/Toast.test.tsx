// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toast } from "./Toast";

describe("Toast", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("announces the outcome politely", () => {
    render(<Toast title="Card created" description="Google Ads ···· 4242" onDismiss={vi.fn()} />);
    const toast = screen.getByRole("status");
    expect(toast).toHaveTextContent("Card created");
    expect(toast).toHaveTextContent("Google Ads ···· 4242");
    expect(toast).toHaveAttribute("data-tone", "success");
  });

  it("dismisses itself after the duration", () => {
    const onDismiss = vi.fn();
    render(<Toast title="Card created" duration={4000} onDismiss={onDismiss} />);
    act(() => vi.advanceTimersByTime(3999));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("waits while hovered so it can be read", () => {
    const onDismiss = vi.fn();
    render(<Toast title="Card created" duration={4000} onDismiss={onDismiss} />);
    fireEvent.mouseEnter(screen.getByRole("status"));
    act(() => vi.advanceTimersByTime(10000));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.mouseLeave(screen.getByRole("status"));
    act(() => vi.advanceTimersByTime(4000));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("can be dismissed by hand", () => {
    const onDismiss = vi.fn();
    render(<Toast title="Card created" onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("uses an alert role for errors", () => {
    render(<Toast title="Couldn't create card" tone="error" onDismiss={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveAttribute("data-tone", "error");
  });

  it("offers one follow-up action, then dismisses", () => {
    const onDismiss = vi.fn();
    const undo = vi.fn();
    render(<Toast title="Jane deleted" action={{ label: "Undo", onClick: undo }} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
