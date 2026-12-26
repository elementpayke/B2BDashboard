// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VerifyEmailScreen } from "./VerifyEmailScreen";

function setup(props: Partial<React.ComponentProps<typeof VerifyEmailScreen>> = {}) {
  const verify = props.verify ?? vi.fn().mockResolvedValue(undefined);
  const resend = props.resend ?? vi.fn().mockResolvedValue(undefined);
  const onVerified = vi.fn();
  render(
    <VerifyEmailScreen
      initialEmail="ops@amani.co.ke"
      {...props}
      verify={verify}
      resend={resend}
      onVerified={onVerified}
    />,
  );
  return { verify, resend, onVerified };
}

async function paste(code: string) {
  await act(async () => {
    fireEvent.paste(screen.getAllByRole("textbox")[0], { clipboardData: { getData: () => code } });
  });
}

describe("VerifyEmailScreen", () => {
  it("names the email the code went to instead of asking for it", () => {
    setup();
    expect(screen.getByText("ops@amani.co.ke")).toBeInTheDocument();
    expect(screen.queryByLabelText("Work email")).toBeNull();
  });

  it("asks for the email when none was handed over", () => {
    setup({ initialEmail: "" });
    expect(screen.getByLabelText("Work email")).toBeInTheDocument();
  });

  it("lets the user change the email", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByLabelText("Work email")).toHaveValue("ops@amani.co.ke");
  });

  it("verifies as soon as the code is complete, upper-cased", async () => {
    const { verify, onVerified } = setup();
    await paste("a3b7k9");
    expect(verify).toHaveBeenCalledWith("ops@amani.co.ke", "A3B7K9");
    expect(onVerified).toHaveBeenCalledWith("ops@amani.co.ke");
    expect(screen.getByRole("heading", { name: "Email verified" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue to sign in" })).toHaveAttribute(
      "href",
      "/login?email=ops%40amani.co.ke",
    );
  });

  it("verifies on load when a link carries the email and code", async () => {
    const verify = vi.fn().mockResolvedValue(undefined);
    await act(async () => {
      setup({ initialCode: "A3B7K9", verify });
    });
    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify).toHaveBeenCalledWith("ops@amani.co.ke", "A3B7K9");
  });

  it("shows the server's error and marks the code invalid", async () => {
    setup({ verify: vi.fn().mockRejectedValue(new Error("That code has expired.")) });
    await paste("A3B7K9");
    expect(screen.getByRole("alert")).toHaveTextContent("That code has expired.");
    expect(screen.getAllByRole("textbox")[0]).toHaveAttribute("aria-invalid", "true");
  });

  it("resends, clears the code and starts the cooldown", async () => {
    const { resend } = setup({ verify: vi.fn().mockRejectedValue(new Error("Wrong code.")) });
    await paste("A3B7K9");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Resend code" }));
    });
    expect(resend).toHaveBeenCalledWith("ops@amani.co.ke");
    expect(screen.getByRole("status")).toHaveTextContent("new code is on its way");
    expect(screen.getByRole("button", { name: /Resend in 60s/ })).toBeDisabled();
    expect(screen.getAllByRole("textbox")[0]).toHaveValue("");
  });
});
