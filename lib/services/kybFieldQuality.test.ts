import { describe, expect, it } from "vitest";
import { businessNameProblem, cleanPhone, identifierProblem, phoneProblem, websiteProblem } from "./kybFieldQuality";

// Cases mirror Mboka-Backend app/utils/kyb/field_quality.py (main), so the
// browser rejects exactly what the backend would.
describe("kybFieldQuality (matches the backend's checks)", () => {
  it("website needs a real domain", () => {
    expect(websiteProblem("https://rfvfvev")).toMatch(/full website address/);
    expect(websiteProblem("https://company")).not.toBeNull();
    expect(websiteProblem("https://my company.com")).not.toBeNull();
    expect(websiteProblem("ftp://company.com")).not.toBeNull();
    expect(websiteProblem("not a url")).not.toBeNull();
    expect(websiteProblem("https://company.com")).toBeNull();
    expect(websiteProblem("https://shop.company.co.ke/about")).toBeNull();
  });

  it("business name: at least 3 letters, not only junk words", () => {
    expect(businessNameProblem("AB")).toMatch(/full registered business name/);
    expect(businessNameProblem("Test Company Ltd")).toMatch(/real registered business name/);
    expect(businessNameProblem("asdf")).not.toBeNull();
    expect(businessNameProblem("aaaa")).not.toBeNull();
    expect(businessNameProblem("Savanna Logistics Ltd")).toBeNull();
    expect(businessNameProblem("Ndege Testing Labs")).toBeNull();
  });

  it("identifiers: no placeholders, repeats or digit runs", () => {
    for (const bad of ["N/A", "none", "TEST", "test123", "0000", "123456", "98765", "ASDF"]) {
      expect(identifierProblem(bad, "registration number"), bad).toBe("Enter a real registration number.");
    }
    for (const ok of ["PVT-AB12CD3", "C123456", "84-2617391", "P051234567X", "A1234567"]) {
      expect(identifierProblem(ok, "registration number"), ok).toBeNull();
    }
  });

  it("phone: international format, formatting stripped like the backend does", () => {
    expect(cleanPhone(" +254 (712) 345-678 ")).toBe("+254712345678");
    expect(phoneProblem("+254 712 345 678")).toBeNull();
    expect(phoneProblem("0712345678")).not.toBeNull();
    expect(phoneProblem("+2541234")).not.toBeNull();
  });
});
