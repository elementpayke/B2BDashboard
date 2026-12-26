import { afterEach, describe, expect, it, vi } from "vitest";
import { friendlyStatusMessage } from "./httpMessages";
import { apiEnvelope, ApiRequestError } from "./apiClient";

describe("friendlyStatusMessage", () => {
  it("never echoes a bare status code", () => {
    for (const status of [400, 403, 404, 405, 409, 422, 429, 500, 502, 503, 504, 418]) {
      const text = friendlyStatusMessage(status);
      expect(text).not.toMatch(/\d{3}/);
      expect(text.length).toBeGreaterThan(10);
    }
  });
});

async function failure(p: Promise<unknown>): Promise<ApiRequestError> {
  try {
    await p;
  } catch (e) {
    return e as ApiRequestError;
  }
  throw new Error("expected the request to fail");
}

describe("apiEnvelope fallback copy", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("turns a message-less 405 into plain language", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "Method Not Allowed" }), {
          status: 405,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    const err = await failure(apiEnvelope("DELETE", "/v1/x"));
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err.message).toBe("This action isn’t available yet.");
    expect(err.status).toBe(405);
  });

  it("turns a non-JSON 502 into plain language", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>Bad gateway</html>", { status: 502 })));
    const err = await failure(apiEnvelope("GET", "/v1/x"));
    expect(err.message).toBe("Something went wrong on our side. Try again in a moment.");
  });

  it("keeps the backend's own message when there is one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: "error", message: "Card not found.", data: null }), { status: 404 }),
      ),
    );
    const err = await failure(apiEnvelope("GET", "/v1/x"));
    expect(err.message).toBe("Card not found.");
  });
});
