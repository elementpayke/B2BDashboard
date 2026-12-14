import { describe, expect, it } from "vitest";
import { exampleMobileNumber, mobileNumberError, nationalPart } from "./phone";

describe("mobileNumberError", () => {
  it("accepts full and local numbers of the right length", () => {
    expect(mobileNumberError("+237671234567", "237")).toBeNull();
    expect(mobileNumberError("0712 345 678", "254")).toBeNull();
    expect(mobileNumberError("712345678", "254")).toBeNull();
    expect(mobileNumberError("+2348012345678", "234")).toBeNull();
  });

  it("is quiet when empty or the corridor has no dial code", () => {
    expect(mobileNumberError("", "254")).toBeNull();
    expect(mobileNumberError("123", undefined)).toBeNull();
  });

  it("flags short, long and foreign numbers on entry", () => {
    expect(mobileNumberError("+23767123", "237")).toMatch(/Too short.*9 digits.*\+237671234567/);
    expect(mobileNumberError("+2376712345678", "237")).toMatch(/Too long/);
    expect(mobileNumberError("+254712345678", "237")).toMatch(/isn’t a \+237 number/);
    expect(mobileNumberError("07a2", "254")).toBe("Use digits only.");
  });

  it("falls back to E.164 bounds for unlisted codes", () => {
    expect(mobileNumberError("+4412", "44")).toMatch(/Check the number/);
    expect(mobileNumberError("+447700900123", "44")).toBeNull();
  });
});

describe("nationalPart", () => {
  it("strips the code from E.164 and international forms", () => {
    expect(nationalPart("+254712345678", "254")).toBe("712345678");
    expect(nationalPart("00254712345678", "254")).toBe("712345678");
    expect(nationalPart("254712345678", "254")).toBe("712345678");
  });
  it("keeps local digits that only look like a code", () => {
    expect(nationalPart("2547", "254")).toBe("2547");
  });
});

it("examples have the corridor's length", () => {
  expect(exampleMobileNumber("254")).toBe("+254712345678");
  expect(exampleMobileNumber("267")).toHaveLength(1 + 3 + 8);
  expect(mobileNumberError(exampleMobileNumber("225"), "225")).toBeNull();
});
