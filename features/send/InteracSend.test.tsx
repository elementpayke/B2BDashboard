// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/apiClient";
import InteracSend from "./InteracSend";

const api = vi.hoisted(() => ({
  options: vi.fn(),
  quote: vi.fn(),
  confirm: vi.fn(),
  get: vi.fn(),
}));
vi.mock("@/lib/services/unifiedSends", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/unifiedSends")>();
  return { ...real, unifiedSendsApi: { ...real.unifiedSendsApi, ...api } };
});

afterEach(() => vi.clearAllMocks());

const OPTIONS = {
  methods: [{ key: "interac", label: "Interac e-Transfer", status: "live" }],
  destinations: [
    {
      id: "dst_ca_interac_email",
      method: "interac",
      country: "CA",
      currency: "CAD",
      name: "Interac e-Transfer",
      account_field: { type: "email", label: "Recipient's email" },
      limits: { currency: "CAD", max: "25000.00" },
      status: "live",
      source_account_ids: ["acc_cad"],
    },
  ],
  sources: [{ account_id: "acc_cad", label: "CAD account", currency: "CAD", available: "30000.00" }],
};

const money = (value: string) => ({ value, currency: "CAD" });
const QUOTE = {
  quote_id: "qt_1",
  send_amount: money("250.00"),
  fee: money("1.50"),
  total_debit: money("251.50"),
  receive_amount: money("250.00"),
  route_summary: "CAD",
  expires_at: "2099-01-01T00:00:00Z",
  expires_in_seconds: 60,
  reference_delivered: false,
  binding: true,
};
const SEND = {
  ...QUOTE,
  send_id: "snd_1",
  status: "delivered",
  timeline: [],
  recipient_name: "Jane Tremblay",
  recipient_account_masked: "j•••@example.ca",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

function renderIt() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props = { onBack: vi.fn(), onClose: vi.fn(), onViewTransactions: vi.fn() };
  render(
    <QueryClientProvider client={client}>
      <InteracSend {...props} />
    </QueryClientProvider>,
  );
  return props;
}

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

function fillDetails() {
  type(/full name/, "Jane Tremblay");
  type(/Recipient’s email/, "jane@example.ca");
  type(/Security question/, "Favourite breakfast topping?");
  type(/^Answer/, "maple");
  type(/Street address/, "100 King St W");
  type(/^City/, "Toronto");
  type(/Postal code/, "M5X 1A9");
}

describe("InteracSend", () => {
  it("shows a loading state, then the form", async () => {
    api.options.mockResolvedValue(OPTIONS);
    renderIt();
    expect(screen.getByRole("status", { name: "Loading Interac" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Who gets it?" })).toBeInTheDocument();
  });

  it("asks for a CAD account when there is none", async () => {
    api.options.mockResolvedValue({
      ...OPTIONS,
      destinations: [],
      methods: [{ key: "interac", label: "Interac", status: "unavailable" }],
    });
    const props = renderIt();
    expect(await screen.findByText("You need a CAD account")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Choose another method" }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it("shows an error with retry when options fail", async () => {
    api.options.mockRejectedValueOnce(new ApiRequestError("Service down", 503)).mockResolvedValue(OPTIONS);
    renderIt();
    expect(await screen.findByText("Couldn’t load Interac")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Who gets it?" })).toBeInTheDocument();
  });

  it("validates, quotes, confirms with an Idempotency-Key and shows the status", async () => {
    api.options.mockResolvedValue(OPTIONS);
    api.quote.mockResolvedValue(QUOTE);
    api.confirm.mockResolvedValue({ ...SEND, status: "processing" });
    api.get.mockResolvedValue(SEND);
    const props = renderIt();
    await screen.findByRole("heading", { name: "Who gets it?" });

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Enter the recipient’s full name.")).toBeInTheDocument();

    fillDetails();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { name: "How much?" })).toBeInTheDocument();

    type(/Amount \(CAD\)/, "25000.01");
    expect(screen.getByText(/up to 25,000.00 CAD per transfer/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();

    type(/Amount \(CAD\)/, "250");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("heading", { name: "Check and send" })).toBeInTheDocument();
    expect(api.quote.mock.calls[0][0].recipient.details.security_answer).toBe("maple");
    // The answer is never shown back.
    expect(screen.queryByText("maple")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(api.confirm).toHaveBeenCalled());
    const [quoteId, key] = api.confirm.mock.calls[0];
    expect(quoteId).toBe("qt_1");
    expect(String(key).length).toBeGreaterThanOrEqual(8);

    expect(await screen.findByRole("heading", { name: "Interac e-Transfer sent" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Sent");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(props.onClose).toHaveBeenCalled();
  });

  it("puts a backend field error on that field", async () => {
    api.options.mockResolvedValue(OPTIONS);
    api.quote.mockRejectedValue(
      new ApiRequestError("Bad answer", 400, {
        error: { code: "invalid_recipient", message: "Keep the answer shorter.", field: "recipient.details.security_answer" },
      }),
    );
    renderIt();
    await screen.findByRole("heading", { name: "Who gets it?" });
    fillDetails();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    type(/Amount \(CAD\)/, "10");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Keep the answer shorter.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Who gets it?" })).toBeInTheDocument();
  });

  it("shows a failed send with the backend's reason", async () => {
    api.options.mockResolvedValue(OPTIONS);
    api.quote.mockResolvedValue(QUOTE);
    api.confirm.mockResolvedValue({ ...SEND, status: "processing" });
    api.get.mockResolvedValue({
      ...SEND,
      status: "failed",
      failure: { code: "unknown", message: "The recipient's bank declined it.", retryable: false, fix: "contact_support" },
    });
    renderIt();
    await screen.findByRole("heading", { name: "Who gets it?" });
    fillDetails();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    type(/Amount \(CAD\)/, "250");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Send" }));
    expect(await screen.findByRole("heading", { name: "Payment not sent" })).toBeInTheDocument();
    expect(screen.getByText("The recipient's bank declined it.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Not sent");
  });
});
