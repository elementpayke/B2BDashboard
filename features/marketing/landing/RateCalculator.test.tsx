// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { dashboardApi } from "@/lib/services/dashboard";
import { RateCalculator } from "./RateCalculator";

vi.mock("@/lib/services/dashboard", () => ({ dashboardApi: { exchangeRates: vi.fn() } }));
const exchangeRates = vi.mocked(dashboardApi.exchangeRates);

function renderCalc() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RateCalculator />
    </QueryClientProvider>,
  );
}

describe("RateCalculator", () => {
  beforeEach(() => exchangeRates.mockReset());

  it("shows the live rate and converts the amount", async () => {
    exchangeRates.mockResolvedValue({ base: "USD", rates: { KES: 130, NGN: 1500 } });
    renderCalc();
    expect(await screen.findByText("130,000 KES")).toBeInTheDocument();
    expect(screen.getByText("1 USD = 130.00 KES")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "NGN" }));
    expect(screen.getByText("1,500,000 NGN")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "NGN" })).toHaveAttribute("aria-pressed", "true");
  });

  it("fails closed with — when the corridor has no live rate", async () => {
    exchangeRates.mockResolvedValue({ base: "USD", rates: { NGN: 1500 } });
    renderCalc();
    await waitFor(() => expect(exchangeRates).toHaveBeenCalled());
    expect(await screen.findByText("— KES")).toBeInTheDocument();
    expect(screen.getByText("1 USD = — KES")).toBeInTheDocument();
    expect(screen.queryByText(/128/)).not.toBeInTheDocument();
  });
});
