// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/apiClient";
import type { RecipientList, RecipientPermissions } from "@/lib/services/recipients";
import { ACME, ACTIVE, ACTIVITY, HISTORY, JANE, JANE_DETAIL, PETER, SEND_OPTIONS } from "./fixtures";
import RecipientsScreen from "./RecipientsScreen";

const api = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  restore: vi.fn(),
  block: vi.fn(),
  unblock: vi.fn(),
  addMethod: vi.fn(),
  updateMethod: vi.fn(),
  replaceMethod: vi.fn(),
  removeMethod: vi.fn(),
  history: vi.fn(),
  activity: vi.fn(),
  check: vi.fn(),
  importCsv: vi.fn(),
}));
const sends = vi.hoisted(() => ({ options: vi.fn() }));

vi.mock("@/lib/services/recipients", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/recipients")>();
  return { ...real, recipientsApi: api };
});
vi.mock("@/lib/services/unifiedSends", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/unifiedSends")>();
  return { ...real, unifiedSendsApi: { ...real.unifiedSendsApi, options: sends.options } };
});

const OWNER: RecipientPermissions = { canAdd: true, canManage: true, canSend: true };
const MEMBER: RecipientPermissions = { canAdd: true, canManage: false, canSend: true };
const VIEWER: RecipientPermissions = { canAdd: false, canManage: false, canSend: false };

const ACTIVE_LIST: RecipientList = {
  recipients: ACTIVE,
  counts: { all: 3, individual: 2, business: 1, blocked: 1 },
};
const BLOCKED_LIST: RecipientList = { recipients: [PETER], counts: ACTIVE_LIST.counts };

const apiError = (status: number, error: Record<string, unknown>) =>
  new ApiRequestError(String(error.message), status, { error });

function renderScreen(props: Partial<React.ComponentProps<typeof RecipientsScreen>> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RecipientsScreen permissions={OWNER} onSendMoney={vi.fn()} {...props} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.list.mockImplementation(async (params: { status: string }) => (params.status === "blocked" ? BLOCKED_LIST : ACTIVE_LIST));
  api.history.mockResolvedValue(HISTORY);
  api.activity.mockResolvedValue(ACTIVITY);
  api.get.mockImplementation(async (id: string) => (id === JANE_DETAIL.id ? JANE_DETAIL : Promise.reject(new Error("no detail"))));
  sends.options.mockResolvedValue(SEND_OPTIONS);
});

const rows = () => within(screen.getByRole("region", { name: "Recipients" }));
const list = async () => within(await screen.findByRole("region", { name: "Recipients" }));

async function openDrawer(name: RegExp) {
  fireEvent.click(await (await list()).findByRole("button", { name }));
  return screen.findByRole("dialog", { name: name });
}

describe("RecipientsScreen — list", () => {
  it("lists recipients with their payment methods and the filter counts", async () => {
    renderScreen();
    expect(await (await list()).findByRole("button", { name: /^Jane Wanjiku/ })).toBeInTheDocument();
    expect(rows().getByRole("button", { name: /^Acme Logistics Ltd/ })).toBeInTheDocument();
    expect(rows().getAllByText("No way to pay yet").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "All 3" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Blocked 1" })).toBeInTheDocument();
    expect(api.list).toHaveBeenCalledWith({ status: "active" });
  });

  it("filters by type and shows blocked recipients only under Blocked", async () => {
    renderScreen();
    await (await list()).findByRole("button", { name: /^Jane Wanjiku/ });
    fireEvent.click(screen.getByRole("button", { name: "Businesses 1" }));
    await waitFor(() => expect(api.list).toHaveBeenCalledWith({ status: "active", type: "business" }));
    fireEvent.click(screen.getByRole("button", { name: "Blocked 1" }));
    expect(await (await list()).findByRole("button", { name: /^Peter Otieno/ })).toBeInTheDocument();
    expect(api.list).toHaveBeenCalledWith({ status: "blocked" });
  });

  it("searches on the server after typing stops", async () => {
    renderScreen();
    await (await list()).findByRole("button", { name: /^Jane Wanjiku/ });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search recipients" }), { target: { value: "4417" } });
    await waitFor(() => expect(api.list).toHaveBeenCalledWith({ status: "active", q: "4417" }));
  });

  it("fails closed with a retry when the list can't load", async () => {
    api.list.mockRejectedValue(new ApiRequestError("Service unavailable", 503));
    renderScreen();
    expect(await screen.findByText("We couldn’t load your recipients")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("RecipientsScreen — drawer", () => {
  it("shows contact details, methods with a neutral name line, payments and history", async () => {
    renderScreen();
    const drawer = await openDrawer(/^Jane Wanjiku/);
    expect(within(drawer).getByText("jane.w@example.com")).toBeInTheDocument();
    const mpesa = within(drawer).getByRole("listitem", { name: /M-Pesa/ });
    expect(within(mpesa).getByText("Default")).toBeInTheDocument();
    expect(within(mpesa).getByText("Kenya · KES")).toBeInTheDocument();
    expect(within(mpesa).getByText("Name can’t be checked for this account yet")).toBeInTheDocument();
    expect(within(drawer).queryByText(/Name matches/)).toBeNull();
    expect(await within(drawer).findByText(/KCB Bank •••• 4417/)).toBeInTheDocument();
    expect(await within(drawer).findByText("Details changed · name")).toBeInTheDocument();
    expect(within(drawer).getByText("Saved from Send")).toBeInTheDocument();
    expect(within(drawer).getByText("by Mary K · 1 Nov 2026")).toBeInTheDocument();
  });

  it("shows full account numbers and bank details to people who can send", async () => {
    renderScreen();
    const drawer = await openDrawer(/^Jane Wanjiku/);
    const mpesa = within(drawer).getByRole("listitem", { name: /M-Pesa/ });
    expect(await within(mpesa).findByText("+254 712 345 678")).toBeInTheDocument();
    const kcb = within(drawer).getByRole("listitem", { name: /KCB Bank/ });
    expect(await within(kcb).findByText("1100224417")).toBeInTheDocument();
    expect(within(kcb).getByText("SWIFT / BIC")).toBeInTheDocument();
    expect(within(kcb).getByText("KCBLKENX")).toBeInTheDocument();
    expect(within(kcb).getByText("Bank code")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("rcp_jane");
  });

  it("keeps accounts masked for a viewer and never fetches them", async () => {
    renderScreen({ permissions: VIEWER });
    const drawer = await openDrawer(/^Jane Wanjiku/);
    expect(within(drawer).getByText("+254 7•• ••• 678")).toBeInTheDocument();
    expect(within(drawer).getByText("Only people who can send money see full account numbers.")).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it("shows match styling only when the provider returned a name", async () => {
    renderScreen();
    const drawer = await openDrawer(/^Acme Logistics Ltd/);
    const ach = within(drawer).getByRole("listitem", { name: /ACH/ });
    expect(within(ach).getByText("Name matches")).toHaveClass("text-success-text");
    expect(within(ach).getByText(/ACME LOGISTICS LIMITED/)).toBeInTheDocument();
  });

  it("opens Send with the default method", async () => {
    const onSendMoney = vi.fn();
    renderScreen({ onSendMoney });
    const drawer = await openDrawer(/^Jane Wanjiku/);
    fireEvent.click(within(drawer).getByRole("button", { name: "Send money" }));
    expect(onSendMoney).toHaveBeenCalledWith(JANE, JANE.routes[0]);
  });
});

describe("RecipientsScreen — add recipient", () => {
  async function toAccountStep() {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Add recipient" }));
    const dialog = await screen.findByRole("dialog", { name: "Add recipient" });
    fireEvent.change(within(dialog).getByLabelText("Full name"), { target: { value: "Mary Achieng" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Next: how to pay them" }));
    const step2 = await screen.findByRole("dialog", { name: "How do you pay Mary?" });
    fireEvent.click(await within(step2).findByRole("button", { name: /Bank account/ }));
    fireEvent.click(within(step2).getByRole("radio", { name: /Kenya/ }));
    fireEvent.change(within(step2).getByLabelText("Bank or transfer type"), { target: { value: "dst_ke_bank_kcb" } });
    return step2;
  }

  it("asks for the fields the country's rail needs", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Add recipient" }));
    const dialog = await screen.findByRole("dialog", { name: "Add recipient" });
    fireEvent.change(within(dialog).getByLabelText("Full name"), { target: { value: "Sam Lee" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Next: how to pay them" }));
    const step2 = await screen.findByRole("dialog", { name: "How do you pay Sam?" });
    fireEvent.click(await within(step2).findByRole("button", { name: /Bank account/ }));
    expect(within(step2).queryByRole("radio", { name: /Nigeria/ })).toBeNull(); // not live
    fireEvent.click(within(step2).getByRole("radio", { name: /United States/ }));
    expect(within(step2).getByLabelText("Routing number")).toBeInTheDocument();
    expect(within(step2).getByLabelText("Account type")).toBeInTheDocument();
    fireEvent.click(within(step2).getByRole("radio", { name: /United Kingdom/ }));
    expect(within(step2).getByLabelText("Sort code")).toBeInTheDocument();
    fireEvent.click(within(step2).getByRole("radio", { name: /China/ }));
    expect(within(step2).getByLabelText("SWIFT / BIC")).toBeInTheDocument();
    expect(within(step2).queryByLabelText(/ID number/)).toBeNull();
  });

  it("saves a new recipient with its first method", async () => {
    api.check.mockResolvedValue({
      valid: true,
      account_masked: "•••• 7788",
      name_check: "unavailable",
      blocked: null,
      duplicate: null,
    });
    api.create.mockResolvedValue({ ...JANE, id: "rcp_mary", name: "Mary Achieng", routes: [] });
    const step2 = await toAccountStep();
    const account = within(step2).getByLabelText("Account number");
    fireEvent.change(account, { target: { value: "1100227788" } });
    fireEvent.blur(account);
    expect(await within(step2).findByText("Name can’t be checked for this account yet")).toBeInTheDocument();
    fireEvent.click(within(step2).getByRole("button", { name: "Save recipient" }));
    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Mary Achieng",
          type: "individual",
          destination_id: "dst_ke_bank_kcb",
          account: "1100227788",
          source: "manual",
          on_duplicate: "error",
          country_code: "KE",
        }),
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Mary Achieng saved");
  });

  it("says when the account is already saved, and opens that recipient", async () => {
    api.check.mockResolvedValue({
      valid: true,
      account_masked: "•••• 4417",
      name_check: "unavailable",
      blocked: null,
      duplicate: { recipient_id: "rcp_jane", name: "Jane Wanjiku", route_id: "rte_jane_kcb" },
    });
    const step2 = await toAccountStep();
    const account = within(step2).getByLabelText("Account number");
    fireEvent.change(account, { target: { value: "0011224417" } });
    fireEvent.blur(account);
    expect(await within(step2).findByText("Already saved as Jane Wanjiku")).toBeInTheDocument();
    expect(within(step2).getByRole("button", { name: "Save recipient" })).toBeDisabled();
    fireEvent.click(within(step2).getByRole("button", { name: "Open Jane Wanjiku" }));
    expect(await screen.findByRole("dialog", { name: "Jane Wanjiku" })).toBeInTheDocument();
  });

  it("shows the server's duplicate answer (409) when the check didn't catch it", async () => {
    api.check.mockRejectedValue(new Error("offline"));
    api.create.mockRejectedValue(
      apiError(409, {
        code: "account_already_saved",
        message: "This account is already saved as Jane Wanjiku.",
        field: "account",
        limit: { recipient_id: "rcp_jane", name: "Jane Wanjiku", route_id: "rte_jane_kcb" },
      }),
    );
    const step2 = await toAccountStep();
    fireEvent.change(within(step2).getByLabelText("Account number"), { target: { value: "0011224417" } });
    fireEvent.click(within(step2).getByRole("button", { name: "Save recipient" }));
    expect(await within(step2).findByText("Already saved as Jane Wanjiku")).toBeInTheDocument();
  });

  it("refuses a blocked account and says who it was saved as", async () => {
    api.check.mockResolvedValue({
      valid: true,
      account_masked: "+254 7•• ••• 201",
      name_check: "unavailable",
      blocked: { recipient_name: "Peter Otieno", reason: "suspected_fraud", at: "2026-10-09T09:00:00Z" },
      duplicate: null,
    });
    const step2 = await toAccountStep();
    const account = within(step2).getByLabelText("Account number");
    fireEvent.change(account, { target: { value: "0712000201" } });
    fireEvent.blur(account);
    const notice = await within(step2).findByText("This account is blocked");
    expect(notice.parentElement).toHaveTextContent("Saved as Peter Otieno, blocked on 9 Oct 2026 for suspected fraud");
    expect(within(step2).getByRole("button", { name: "Save recipient" })).toBeDisabled();
  });

  it("saves a contact without a payment method", async () => {
    api.create.mockResolvedValue({ ...JANE, id: "rcp_kim", name: "Kim Otieno", routes: [] });
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Add recipient" }));
    const dialog = await screen.findByRole("dialog", { name: "Add recipient" });
    fireEvent.change(within(dialog).getByLabelText("Full name"), { target: { value: "Kim Otieno" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save without a payment method" }));
    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith(
        expect.not.objectContaining({ destination_id: expect.anything() }),
      ),
    );
    expect(api.create.mock.calls[0][0]).toMatchObject({ name: "Kim Otieno", source: "manual", on_duplicate: "error" });
  });
});

describe("RecipientsScreen — block, unblock, replace, delete", () => {
  it("blocks with a reason and a note", async () => {
    const user = userEvent.setup();
    api.block.mockResolvedValue({ ...JANE, status: "blocked", block: { reason: "paid_in_error", at: "2026-12-30T10:00:00Z" } });
    renderScreen();
    const drawer = await openDrawer(/^Jane Wanjiku/);
    await user.click(within(drawer).getByRole("button", { name: "More for Jane Wanjiku" }));
    await user.click(await screen.findByRole("menuitem", { name: "Block" }));
    const dialog = await screen.findByRole("dialog", { name: "Block Jane Wanjiku?" });
    expect(within(dialog).getByText(/their 2 saved accounts are refused/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "paid_in_error" } });
    fireEvent.change(within(dialog).getByLabelText(/Note/), { target: { value: "Wrong number" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Block recipient" }));
    await waitFor(() =>
      expect(api.block).toHaveBeenCalledWith("rcp_jane", { reason: "paid_in_error", note: "Wrong number" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Jane Wanjiku blocked");
  });

  it("asks for a 2FA code when unblocking needs one, showing the API's message", async () => {
    api.unblock
      .mockRejectedValueOnce(apiError(403, { code: "mfa_required", message: "Enter the 6-digit code from your authenticator app.", field: "mfa_code" }))
      .mockResolvedValueOnce({ ...PETER, status: "active", block: null });
    renderScreen();
    await (await list()).findByRole("button", { name: /^Jane Wanjiku/ });
    fireEvent.click(screen.getByRole("button", { name: "Blocked 1" }));
    const drawer = await openDrawer(/^Peter Otieno/);
    expect(within(drawer).getByText(/Suspected fraud\. Payments to any of these accounts are refused/)).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("button", { name: "Unblock" }));
    const dialog = await screen.findByRole("dialog", { name: "Unblock Peter Otieno?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Unblock" }));
    expect(await within(dialog).findByText("Enter the 6-digit code from your authenticator app.")).toBeInTheDocument();
    expect(api.unblock).toHaveBeenLastCalledWith("rcp_peter", null);
    fireEvent.paste(within(dialog).getByLabelText("Character 1 of 6"), { clipboardData: { getData: () => "123456" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Unblock" }));
    await waitFor(() => expect(api.unblock).toHaveBeenLastCalledWith("rcp_peter", "123456"));
    expect(await screen.findByRole("status")).toHaveTextContent("Peter Otieno unblocked");
  });

  it("replaces account details behind a fraud warning and a 2FA code", async () => {
    const user = userEvent.setup();
    api.replaceMethod.mockResolvedValue(JANE);
    renderScreen({ mfaEnabled: true });
    const drawer = await openDrawer(/^Jane Wanjiku/);
    await user.click(within(drawer).getByRole("button", { name: /Options for KCB Bank/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Replace account details" }));
    const dialog = await screen.findByRole("dialog", { name: "Replace KCB Bank account" });
    expect(within(dialog).getByText("Check this change with Jane directly")).toBeInTheDocument();
    expect(await within(dialog).findByTestId("current-account")).toHaveTextContent("1100224417");
    expect(within(dialog).getByText("KCBLKENX")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("New account number"), { target: { value: "9988776655" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Replace" }));
    expect(await within(dialog).findByText("Enter the 6-digit code.")).toBeInTheDocument();
    expect(api.replaceMethod).not.toHaveBeenCalled();
    fireEvent.paste(within(dialog).getByLabelText("Character 1 of 6"), { clipboardData: { getData: () => "654321" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Replace" }));
    await waitFor(() =>
      expect(api.replaceMethod).toHaveBeenCalledWith("rcp_jane", "rte_jane_kcb", {
        account: "9988776655",
        // KCB asks for no extra fields; the backend keeps the saved SWIFT and bank code.
        details: null,
        mfa_code: "654321",
      }),
    );
  });

  it("saves a national-format phone as E.164 and refuses the number already saved", async () => {
    const user = userEvent.setup();
    api.replaceMethod.mockResolvedValue(JANE);
    renderScreen();
    const drawer = await openDrawer(/^Jane Wanjiku/);
    await user.click(within(drawer).getByRole("button", { name: /Options for M-Pesa/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Replace account details" }));
    const dialog = await screen.findByRole("dialog", { name: /Replace M-Pesa account/ });
    expect(await within(dialog).findByTestId("current-account")).toHaveTextContent("+254 712 345 678");
    const box = within(dialog).getByRole("textbox", { name: /New/ });
    fireEvent.change(box, { target: { value: "0712 345 678" } });
    expect(within(dialog).getByText("Will be saved as +254 712 345 678")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Replace" }));
    expect(await within(dialog).findByText("That’s the account already saved. Enter the new one.")).toBeInTheDocument();
    expect(api.replaceMethod).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: "0110919165" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Replace" }));
    await waitFor(() =>
      expect(api.replaceMethod).toHaveBeenCalledWith("rcp_jane", "rte_jane_mpesa", {
        account: "+254110919165",
        details: null,
        mfa_code: null,
      }),
    );
  });

  it("deletes, then brings the recipient back with Undo", async () => {
    const user = userEvent.setup();
    api.remove.mockResolvedValue(undefined);
    api.restore.mockResolvedValue(ACME);
    renderScreen();
    await (await list()).findByRole("button", { name: /^Acme Logistics Ltd/ });
    await user.click(rows().getByRole("button", { name: "More for Acme Logistics Ltd" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Acme Logistics Ltd?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith("rcp_acme"));
    expect(await screen.findByRole("status")).toHaveTextContent("Acme Logistics Ltd deleted");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(api.restore).toHaveBeenCalledWith("rcp_acme"));
  });

  it("explains a 403 when an action slips through without permission", async () => {
    const user = userEvent.setup();
    api.update.mockRejectedValue(new ApiRequestError("Forbidden", 403));
    renderScreen();
    const drawer = await openDrawer(/^Jane Wanjiku/);
    await user.click(within(drawer).getByRole("button", { name: "Edit details" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit details" });
    fireEvent.change(within(dialog).getByLabelText(/Nickname/), { target: { value: "Jay" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(await within(dialog).findByText("Only an account owner can do this.")).toBeInTheDocument();
    expect(api.update).toHaveBeenCalledWith("rcp_jane", { nickname: "Jay" });
  });
});

describe("RecipientsScreen — permissions", () => {
  it("hides owner-only actions from a member, who can still add", async () => {
    const user = userEvent.setup();
    renderScreen({ permissions: MEMBER });
    expect(await screen.findByRole("button", { name: "Add recipient" })).toBeInTheDocument();
    const drawer = await openDrawer(/^Jane Wanjiku/);
    expect(within(drawer).queryByRole("button", { name: "Edit details" })).toBeNull();
    expect(within(drawer).queryByRole("button", { name: /Options for/ })).toBeNull();
    await user.click(within(drawer).getByRole("button", { name: "More for Jane Wanjiku" }));
    expect(await screen.findByRole("menuitem", { name: "Add a way to pay" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Block" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Delete" })).toBeNull();
  });

  it("keeps a viewer read-only", async () => {
    renderScreen({ permissions: VIEWER });
    await (await list()).findByRole("button", { name: /^Jane Wanjiku/ });
    expect(screen.queryByRole("button", { name: "Add recipient" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Import CSV" })).toBeNull();
    expect(rows().queryByRole("button", { name: /More for/ })).toBeNull();
    const drawer = await openDrawer(/^Jane Wanjiku/);
    expect(within(drawer).queryByRole("button", { name: "Send money" })).toBeNull();
    expect(within(drawer).queryByRole("button", { name: "Add a way to pay" })).toBeNull();
  });
});

describe("RecipientsScreen — CSV import", () => {
  it("checks the rows first, then imports the ones that passed", async () => {
    api.importCsv
      .mockResolvedValueOnce({
        dry_run: true,
        total: 2,
        ok: 1,
        errors: 1,
        rows: [
          { row: 1, status: "ok", name: "Jane Wanjiku" },
          { row: 2, status: "error", name: "Bad Row", message: "Unknown destination.", field: "destination_id" },
        ],
      })
      .mockResolvedValueOnce({
        dry_run: false,
        total: 2,
        ok: 1,
        errors: 1,
        rows: [
          { row: 1, status: "created", name: "Jane Wanjiku", recipient_id: "rcp_new" },
          { row: 2, status: "error", name: "Bad Row", message: "Unknown destination.", field: "destination_id" },
        ],
      });
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Import CSV" }));
    const dialog = await screen.findByRole("dialog", { name: "Import recipients" });
    const csv = "name,destination_id,account\nJane Wanjiku,dst_ke_bank_kcb,123\nBad Row,dst_nope,1";
    fireEvent.change(within(dialog).getByLabelText("Or paste the rows"), { target: { value: csv } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Check rows" }));
    expect(await within(dialog).findByText("Unknown destination. (destination_id)")).toBeInTheDocument();
    expect(within(dialog).getByText(/2 rows checked · 1 ready · 1 problem/)).toBeInTheDocument();
    expect(api.importCsv).toHaveBeenCalledWith(csv, true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Import 1 recipient" }));
    await waitFor(() => expect(api.importCsv).toHaveBeenLastCalledWith(csv, false));
    expect(await screen.findByRole("status")).toHaveTextContent("1 recipient imported");
  });

  it("reads an uploaded .csv file", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Import CSV" }));
    const dialog = await screen.findByRole("dialog", { name: "Import recipients" });
    const file = new File(["name\nKofi Mensah"], "people.csv", { type: "text/csv" });
    fireEvent.change(within(dialog).getByLabelText("Choose a CSV file"), { target: { files: [file] } });
    await waitFor(() => expect(within(dialog).getByLabelText("Or paste the rows")).toHaveValue("name\nKofi Mensah"));
    expect(within(dialog).getByText("people.csv")).toBeInTheDocument();
  });
});
