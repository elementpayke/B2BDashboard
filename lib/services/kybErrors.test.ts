import { describe, expect, it } from "vitest";
import { ApiRequestError } from "@/lib/apiClient";
import { cleanBackendMessage, kybFieldForPath, parseKybError } from "./kybErrors";

const v422 = (errors: unknown[]) => new ApiRequestError("Validation error", 422, { errors });

describe("parseKybError", () => {
  it("turns the backend's 'Validation error' into the field and its reason", () => {
    const p = parseKybError(v422([{ type: "value_error", loc: "body.website", msg: "Value error, Website must be a full URL, e.g. https://company.com." }]));
    expect(p.fields).toEqual({ website: "Website must be a full URL, e.g. https://company.com." });
    expect(p.message).toBe("Website: Website must be a full URL, e.g. https://company.com.");
  });

  it("reads list-shaped locations from older backends and names every field", () => {
    const p = parseKybError(
      v422([
        { loc: ["body", "legal_name"], msg: "Value error, Enter the real registered business name." },
        { loc: ["body", "registered_address", "city"], msg: "Field required" },
        { loc: ["body", "associates", "1", "full_name", "first_name"], msg: "Field required" },
        { loc: ["body", "associates", "0", "residential_address", "street"], msg: "String should have at most 200 characters" },
        { loc: ["body", "associates", "0", "identities", "0", "id_number"], msg: "Value error, Enter a real ID number." },
      ]),
    );
    expect(p.fields).toEqual({
      legalName: "Enter the real registered business name.",
      city: "This is required.",
      "owners.1.firstName": "This is required.",
      "owners.0.street": "String should have at most 200 characters.",
      "owners.0.idNumber": "Enter a real ID number.",
    });
    expect(p.message).toBe(
      "Fix 5 fields: Legal business name, City, Owner 2: first name, Owner 1: street address, Owner 1: id number.",
    );
  });

  it("maps the address upsert's fields to the registered address", () => {
    expect(kybFieldForPath(["body", "country"], "address")).toBe("addressCountry");
    expect(kybFieldForPath(["body", "country"], "profile")).toBe("country");
  });

  it("points missing documents at their cards and fields at their inputs", () => {
    const p = parseKybError(new ApiRequestError("Customer is incomplete. Missing: identity, proof_of_address, website", 422), {
      scope: "submit",
      documentTypes: ["certificate_of_incorporation", "proof_of_address", "identity"],
    });
    expect(p.documents).toEqual(["identity", "proof_of_address"]);
    expect(p.fields).toEqual({ website: "This is required." });
    expect(p.message).toBe("Website: This is required. 2 documents still need to be uploaded.");
  });

  it("puts a taken registration number on that field", () => {
    const p = parseKybError(new ApiRequestError("Registration number 'R1' is already registered to another business.", 409));
    expect(p.fields.registrationNumber).toMatch(/already registered/);
  });

  it("explains service and file-size failures plainly", () => {
    expect(parseKybError(new ApiRequestError("Bad gateway", 502)).message).toMatch(/temporarily unavailable/);
    expect(parseKybError(new ApiRequestError("Oops", 500)).message).toMatch(/on our side/);
    expect(parseKybError(new ApiRequestError("Payload too large", 413)).message).toMatch(/under 4 MB/);
  });

  it("never shows a bare 'Validation error'", () => {
    expect(parseKybError(new ApiRequestError("Validation error", 422, null)).message).toBe(
      "Some details weren’t accepted. Check your answers and try again.",
    );
    expect(parseKybError(new ApiRequestError("Business not found.", 404)).message).toBe("Business not found.");
    expect(parseKybError(new Error("Network down")).message).toBe("Network down");
  });

  it("cleans Pydantic prefixes", () => {
    expect(cleanBackendMessage("Value error, Enter a real tax ID.")).toBe("Enter a real tax ID.");
    expect(cleanBackendMessage("Field required")).toBe("This is required.");
    expect(cleanBackendMessage("input should be a valid email address")).toBe("Input should be a valid email address.");
  });
});
