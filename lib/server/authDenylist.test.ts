import { describe, expect, it } from "vitest";
import { authDenylistRejection, isBlockedClientIp, isThrowawayEmail } from "./authDenylist";

describe("auth denylist", () => {
  it("blocks confirmed hostile IPs and allows the dashboard BFF", () => {
    expect(isBlockedClientIp("176.111.37.5")).toBe(true);
    expect(isBlockedClientIp("3.82.15.203")).toBe(false);
    expect(isBlockedClientIp("203.0.113.9")).toBe(false);
  });

  it("blocks throwaway domains and allows Gmail", () => {
    expect(isThrowawayEmail("mboka@simplelogin.fr")).toBe(true);
    expect(isThrowawayEmail("a@8alias.com")).toBe(true);
    expect(isThrowawayEmail("payer@example.com")).toBe(true);
    expect(isThrowawayEmail("merchant@gmail.com")).toBe(false);
    expect(isThrowawayEmail("ops@sakazidevs.com")).toBe(false);
  });

  it("returns a rejection for denylisted signup attempts", () => {
    expect(authDenylistRejection({ ip: "176.111.37.5", email: "a@gmail.com" })?.status).toBe(403);
    expect(authDenylistRejection({ ip: "203.0.113.9", email: "a@simplelogin.fr" })?.status).toBe(400);
    expect(authDenylistRejection({ ip: "203.0.113.9", email: "merchant@gmail.com" })).toBeNull();
  });
});
