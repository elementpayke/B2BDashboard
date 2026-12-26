// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicLink } from "@/lib/services/paymentLinks";
import PayPage from "./PayPage";

const api = vi.hoisted(() => ({ link: vi.fn(), start: vi.fn(), status: vi.fn() }));
vi.mock("@/lib/services/paymentLinks", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/paymentLinks")>();
  return { ...real, publicPayApi: { ...real.publicPayApi, ...api } };
});

const LINK_ID = "pl_abcdefghijklmnopqrstuvwx";
const PAY_ID = "plp_aaaaaaaaaaaaaaaaaaaaaaaa";

const EUR_LINK: PublicLink = {
  id: LINK_ID,
  businessName: "Acme Trading",
  title: "Invoice INV-0042",
  description: "Thanks for your order",
  amount: "250.00",
  currency: "EUR",
  status: "active",
  methods: ["open_banking"],
  amountMode: "fixed",
  minAmount: null,
  maxAmount: null,
  expiresAt: null,
  allowCrossCurrency: false,
  payCurrencies: [],
};
const CAD_LINK: PublicLink = { ...EUR_LINK, currency: "CAD", methods: ["interac"] };

function renderPage(props: Partial<Parameters<typeof PayPage>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PayPage linkId={LINK_ID} {...props} />
    </QueryClientProvider>,
  );
}

function fillPayer() {
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: " Jane Doe " } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "jane@example.com" } });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", `/pay/${LINK_ID}`);
});

describe("PayPage", () => {
  it("shows who is asking, for what and how much", async () => {
    api.link.mockResolvedValue(EUR_LINK);
    renderPage();
    expect(await screen.findByText("Invoice INV-0042")).toBeInTheDocument();
    expect(screen.getByText("Acme Trading")).toBeInTheDocument();
    expect(screen.getByText("Thanks for your order")).toBeInTheDocument();
    expect(screen.getByText("Pay by bank")).toBeInTheDocument();
  });

  it("fails closed when the link can't be loaded", async () => {
    api.link.mockRejectedValue(new Error("This payment link doesn't exist."));
    renderPage();
    expect(await screen.findByText("This payment link isn’t available")).toBeInTheDocument();
    expect(screen.getByText("This payment link doesn't exist.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Your name")).toBeNull();
  });

  it("doesn't take payments on a paused or paid link", async () => {
    api.link.mockResolvedValue({ ...EUR_LINK, status: "paused" });
    const { unmount } = renderPage();
    expect(await screen.findByText("This link isn’t taking payments right now")).toBeInTheDocument();
    expect(screen.queryByLabelText("Your name")).toBeNull();
    unmount();

    api.link.mockResolvedValue({ ...EUR_LINK, status: "paid" });
    renderPage();
    expect(await screen.findByText("This link has already been paid")).toBeInTheDocument();
  });

  it("validates the payer before starting", async () => {
    api.link.mockResolvedValue(EUR_LINK);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Continue to your bank" }));
    expect(await screen.findByText("Enter your name.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(api.start).not.toHaveBeenCalled();
  });

  it("hands an open banking payer to their bank through Mboka's redirect", async () => {
    api.link.mockResolvedValue(EUR_LINK);
    api.start.mockResolvedValue({ id: PAY_ID, method: "open_banking", status: "pending", next: "checkout" });
    const navigate = vi.fn();
    renderPage({ navigate });
    await screen.findByLabelText("Your name");
    fillPayer();
    fireEvent.click(screen.getByRole("button", { name: "Continue to your bank" }));
    await waitFor(() =>
      expect(api.start).toHaveBeenCalledWith(LINK_ID, {
        method: "open_banking",
        payer: { name: "Jane Doe", email: "jane@example.com" },
        country_code: "DE",
      }),
    );
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/api/pay/${LINK_ID}/payments/${PAY_ID}/checkout`));
  });

  it("frees the pay button when the payer comes back from their bank with Back", async () => {
    api.link.mockResolvedValue(EUR_LINK);
    api.start.mockResolvedValue({ id: PAY_ID, method: "open_banking", status: "pending", next: "checkout" });
    const navigate = vi.fn();
    renderPage({ navigate });
    await screen.findByLabelText("Your name");
    fillPayer();
    fireEvent.click(screen.getByRole("button", { name: "Continue to your bank" }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: /Continue to your bank/ })).toBeDisabled();

    const restored = new Event("pageshow");
    Object.defineProperty(restored, "persisted", { value: true });
    window.dispatchEvent(restored);
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue to your bank" })).toBeEnabled());
  });

  it("labels the bank country picker with a real label", async () => {
    api.link.mockResolvedValue(EUR_LINK);
    const { container } = renderPage();
    await screen.findByLabelText("Your name");
    const label = container.querySelector('label[for="pay-bank-country"]');
    expect(label).toHaveTextContent("Your bank’s country");
    expect(label).not.toHaveAttribute("aria-hidden");
  });

  it("tells an Interac payer to check their email and polls until paid", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    api.start.mockResolvedValue({ id: PAY_ID, method: "interac", status: "pending", next: "interac_email" });
    api.status.mockResolvedValue({ id: PAY_ID, method: "interac", status: "pending", next: "none" });
    renderPage();
    await screen.findByLabelText("Your name");
    fillPayer();
    fireEvent.click(screen.getByRole("button", { name: "Send me the Interac request" }));
    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(api.start.mock.calls[0]![1]).not.toHaveProperty("country_code");
    expect(window.location.search).toBe(`?payment=${PAY_ID}`);
    expect(api.status).toHaveBeenCalledWith(LINK_ID, PAY_ID);
  });

  it("shows the result when the payer comes back from their bank", async () => {
    api.link.mockResolvedValue(EUR_LINK);
    api.status.mockResolvedValue({ id: PAY_ID, method: "open_banking", status: "paid", next: "none" });
    renderPage({ paymentId: PAY_ID });
    expect(await screen.findByText("Payment received")).toBeInTheDocument();
    expect(screen.getByText(/Acme Trading has your payment/)).toBeInTheDocument();
  });

  it("lets the payer start again after a failed payment", async () => {
    api.link.mockResolvedValue(EUR_LINK);
    api.status.mockResolvedValue({ id: PAY_ID, method: "open_banking", status: "failed", next: "none" });
    renderPage({ paymentId: PAY_ID });
    fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
    expect(await screen.findByLabelText("Your name")).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("explains when the bank step couldn't open", async () => {
    api.link.mockResolvedValue(EUR_LINK);
    api.status.mockResolvedValue({ id: PAY_ID, method: "open_banking", status: "pending", next: "none" });
    renderPage({ paymentId: PAY_ID, bankUnavailable: true });
    expect(await screen.findByText("We couldn’t open your bank")).toBeInTheDocument();
  });
});
