// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SignupScreen } from "./SignupScreen";

const STRONG = "Str0ng!Passw0rd";

function setup(submit = vi.fn().mockResolvedValue(undefined)) {
  const onCreated = vi.fn();
  render(<SignupScreen submit={submit} onCreated={onCreated} />);
  return { submit, onCreated };
}

function fill({ country = "KE", password = STRONG } = {}) {
  fireEvent.change(screen.getByLabelText("Registered business name"), {
    target: { value: "  Amani Traders Ltd " },
  });
  if (country) {
    fireEvent.change(screen.getByLabelText("Country of registration"), { target: { value: country } });
  }
  fireEvent.change(screen.getByLabelText("Work email"), { target: { value: " ops@amani.co.ke " } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
}

async function submitForm() {
  await act(async () => {
    fireEvent.submit(screen.getByRole("form", { name: "Open a business account" }));
  });
}

describe("SignupScreen", () => {
  it("asks only for what Mboka's signup takes", () => {
    setup();
    for (const label of ["Registered business name", "Country of registration", "Work email", "Password"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.queryByLabelText(/confirm password/i)).toBeNull();
    expect(screen.queryByLabelText(/full name/i)).toBeNull();
    expect(screen.queryByText(/sole trader$/i)).toBeNull();
  });

  it("sends trimmed values and hands off the email", async () => {
    const { submit, onCreated } = setup();
    fill();
    await submitForm();
    expect(submit).toHaveBeenCalledWith({
      businessName: "Amani Traders Ltd",
      country: "KE",
      email: "ops@amani.co.ke",
      password: STRONG,
      turnstileToken: undefined,
    });
    expect(onCreated).toHaveBeenCalledWith("ops@amani.co.ke");
  });

  it("offers every country, not just our launch markets", async () => {
    const { submit } = setup();
    const select = screen.getByLabelText("Country of registration");
    expect(select.querySelectorAll("option").length).toBeGreaterThan(240);
    fill({ country: "BR" });
    expect(select).toHaveDisplayValue("Brazil");
    await submitForm();
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ country: "BR" }));
  });

  it("requires a country before submitting", async () => {
    const { submit } = setup();
    fill({ country: "" });
    await submitForm();
    expect(screen.getByRole("alert")).toHaveTextContent("Select the country");
    expect(submit).not.toHaveBeenCalled();
  });

  it("enforces the password policy", async () => {
    const { submit } = setup();
    fill({ password: "short" });
    expect(screen.getByText("At least 12 characters")).toBeInTheDocument();
    await submitForm();
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true");
    expect(submit).not.toHaveBeenCalled();
  });

  it("shows a strong-password tick once every rule passes", () => {
    setup();
    fill();
    expect(screen.getByText("Strong password")).toBeInTheDocument();
  });

  it("toggles password visibility", () => {
    setup();
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");
  });

  it("shows the server's error and stays on the form", async () => {
    const { onCreated } = setup(vi.fn().mockRejectedValue(new Error("Email already registered.")));
    fill();
    await submitForm();
    expect(screen.getByRole("alert")).toHaveTextContent("Email already registered.");
    expect(onCreated).not.toHaveBeenCalled();
  });
});
