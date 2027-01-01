// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CreateInvoiceModal from "./CreateInvoiceModal";

const invoiceApi = vi.hoisted(() => ({ createDraft: vi.fn(), issue: vi.fn() }));
const recipients = vi.hoisted(() => ({ list: vi.fn() }));

vi.mock("@/lib/services/invoices", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/lib/services/invoices")>();
  return {
    ...mod,
    invoicesApi: {
      ...mod.invoicesApi,
      nextId: vi.fn().mockResolvedValue({ next_invoice_number: "inv-2026-0099" }),
      create: vi.fn(),
      createDraft: invoiceApi.createDraft,
      issue: invoiceApi.issue,
    },
  };
});

vi.mock("@/lib/services/recipients", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/lib/services/recipients")>();
  return { ...mod, recipientsApi: { ...mod.recipientsApi, list: recipients.list } };
});

vi.mock("@/lib/services/invoiceBranding", () => ({
  invoiceBrandingApi: {
    get: vi.fn().mockResolvedValue({ issuer_name: null, address_lines: [], logo_data_url: null }),
  },
}));

const customer = {
  id: "cust-1",
  businessId: 1,
  name: "Joseph Thuku",
  email: "j@example.com",
  country: "KE",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function renderModal(onSaveCustomer = vi.fn(), customers = [customer]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <CreateInvoiceModal
        customers={customers}
        onRefreshCustomers={vi.fn()}
        onSaveCustomer={onSaveCustomer}
        onClose={vi.fn()}
        onCreated={vi.fn()}
      />
    </QueryClientProvider>,
  );
}

function completeStep1() {
  const billTo = screen.getByText("Bill to").parentElement?.querySelector("select");
  if (!billTo) throw new Error("customer select missing");
  fireEvent.change(billTo, { target: { value: "cust-1" } });
  fireEvent.change(screen.getByPlaceholderText("Item name"), { target: { value: "Software development" } });
  fireEvent.change(screen.getByPlaceholderText("Unit price"), { target: { value: "1000" } });
  fireEvent.click(screen.getByRole("button", { name: "+ Add item" }));
  fireEvent.click(screen.getByRole("button", { name: "Continue to settlement" }));
}

describe("CreateInvoiceModal layout", () => {
  it("steps straight to a Stellar USDC settlement banner — no method or settlement picker", () => {
    renderModal();
    completeStep1();

    expect(screen.getByText("Stellar · USDC")).toBeTruthy();
    expect(screen.getByText(/M-Pesa, bank transfer, and USDT are on the roadmap/)).toBeTruthy();
    expect(document.querySelector(".ep-invoices-method-card")).toBeNull();
    expect(document.querySelector(".ep-invoices-settlement-card")).toBeNull();
  });

  it("shows review pay rows without merging label and detail", () => {
    renderModal();
    completeStep1();
    fireEvent.click(screen.getByRole("button", { name: "Review invoice" }));

    const row = screen.getByText("USDC").closest(".ep-invoices-preview-pay-row");
    expect(row).toBeTruthy();
    expect(row?.querySelector(".ep-invoices-muted")?.textContent).toMatch(/Stellar/);
    expect(screen.getByText("Settles to your USDC account on Stellar")).toBeTruthy();
  });
});

function addItemAndReview() {
  fireEvent.change(screen.getByPlaceholderText("Item name"), { target: { value: "Consulting" } });
  fireEvent.change(screen.getByPlaceholderText("Unit price"), { target: { value: "500" } });
  fireEvent.click(screen.getByRole("button", { name: "+ Add item" }));
  fireEvent.click(screen.getByRole("button", { name: "Continue to settlement" }));
  fireEvent.click(screen.getByRole("button", { name: "Review invoice" }));
  fireEvent.click(screen.getByRole("button", { name: "Create and send" }));
}

describe("CreateInvoiceModal — recipients", () => {
  it("bills a saved recipient: fills the client and sends recipient_id", async () => {
    recipients.list.mockResolvedValue({
      recipients: [
        {
          id: "rcp_acme",
          name: "Acme Logistics Ltd",
          email: "accounts@acme.example",
          phone: "+254700000000",
          type: "business",
          status: "active",
          source: "manual",
          send_count: 0,
          routes: [],
        },
      ],
      counts: { all: 1, individual: 0, business: 1, blocked: 0 },
    });
    invoiceApi.createDraft.mockResolvedValue({ id: 7 });
    invoiceApi.issue.mockResolvedValue({ invoice_number: "inv-1", payload: { amount: "500" } });
    renderModal();
    fireEvent.click(screen.getByRole("button", { name: "Choose from recipients" }));
    const picker = await screen.findByLabelText("Choose from recipients");
    fireEvent.change(picker, { target: { value: "rcp_acme" } });
    expect(screen.getByText("Billing Acme Logistics Ltd")).toBeTruthy();
    expect(recipients.list).toHaveBeenCalledWith({ status: "active" });
    addItemAndReview();
    await waitFor(() => expect(invoiceApi.createDraft).toHaveBeenCalled());
    const payload = invoiceApi.createDraft.mock.calls.at(-1)![1];
    expect(payload).toMatchObject({
      client_name: "Acme Logistics Ltd",
      client_email: "accounts@acme.example",
      client_phone: "+254700000000",
      recipient_id: "rcp_acme",
    });
    expect(payload.save_client_as_recipient).toBeUndefined();
  });

  it("saves a newly typed client to Recipients when asked", async () => {
    invoiceApi.createDraft.mockResolvedValue({ id: 8 });
    invoiceApi.issue.mockResolvedValue({ invoice_number: "inv-2", payload: { amount: "500" } });
    const created = { ...customer, id: "cust-new", name: "New Client", email: "new@example.com" };
    const onSaveCustomer = vi.fn().mockResolvedValue(created);
    // The parent refreshes its customer list after a save; here it already has the new one.
    renderModal(onSaveCustomer, [customer, created]);
    fireEvent.click(screen.getByRole("button", { name: "+ Add customer" }));
    fireEvent.change(screen.getByPlaceholderText("Full name"), { target: { value: "New Client" } });
    fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: "new@example.com" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Save this client to Recipients" }));
    fireEvent.click(screen.getByRole("button", { name: "Save customer" }));
    await waitFor(() => expect(onSaveCustomer).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByPlaceholderText("Full name")).toBeNull());
    addItemAndReview();
    await waitFor(() => expect(invoiceApi.createDraft).toHaveBeenCalled());
    expect(invoiceApi.createDraft.mock.calls.at(-1)![1]).toMatchObject({
      client_name: "New Client",
      save_client_as_recipient: true,
    });
  });
});
