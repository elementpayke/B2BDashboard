import { dialCodeForIso } from "@/lib/data/dialCodes";
import { toE164 } from "@/lib/services/orders";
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

describe("every collection country, every way people type a number", () => {
  // country → [dial code, a local number as people write it, the same number in E.164]
  const PHONES: Record<string, [string, string, string]> = {
    KE: ["254", "0712 345 678", "+254712345678"],
    TZ: ["255", "0712 345 678", "+255712345678"],
    UG: ["256", "0772 123 456", "+256772123456"],
    NG: ["234", "0803 123 4567", "+2348031234567"],
    RW: ["250", "0788 123 456", "+250788123456"],
    ZM: ["260", "0971 234 567", "+260971234567"],
    MW: ["265", "0991 234 567", "+265991234567"],
    BW: ["267", "71 234 567", "+26771234567"],
    CM: ["237", "6 71 23 45 67", "+237671234567"],
    SN: ["221", "77 123 45 67", "+221771234567"],
    TG: ["228", "90 12 34 56", "+22890123456"],
    ZA: ["27", "082 123 4567", "+27821234567"],
    CG: ["242", "06 612 3456", "+242066123456"],
    CI: ["225", "07 12 34 56 78", "+2250712345678"],
    BJ: ["229", "01 97 12 34 56", "+2290197123456"],
  };

  it.each(Object.entries(PHONES))("%s: knows the dial code and accepts each format", (iso, [dial, local, e164]) => {
    expect(dialCodeForIso(iso)).toBe(dial);
    const national = e164.slice(1 + dial.length);
    for (const typed of [local, e164, `+${dial} ${national}`, `00${e164.slice(1)}`, e164.slice(1), ` ${e164} `]) {
      expect(toE164(typed, dial)).toBe(e164);
      expect(mobileNumberError(typed, dial)).toBeNull();
      expect(nationalPart(toE164(typed, dial), dial)).toBe(national);
    }
    expect(exampleMobileNumber(dial)).toHaveLength(e164.length);
    expect(mobileNumberError(exampleMobileNumber(dial), dial)).toBeNull();
  });

  it.each(Object.entries(PHONES))("%s: says when a number is too short or too long", (_iso, [dial, , e164]) => {
    expect(mobileNumberError(e164.slice(0, -1), dial)).toMatch(/^Too short/);
    expect(mobileNumberError(`${e164}9`, dial)).toMatch(/^Too long/);
  });

  it("keeps the leading 0 where it is part of the number, and drops it where it is a prefix", () => {
    expect(toE164("0712345678", "225")).toBe("+2250712345678");
    expect(toE164("066123456", "242")).toBe("+242066123456");
    expect(toE164("0197123456", "229")).toBe("+2290197123456");
    expect(toE164("0712345678", "254")).toBe("+254712345678");
    // Without its 0 an Ivorian number is one digit short, and the form says so.
    expect(mobileNumberError("712345678", "225")).toMatch(/^Too short/);
  });

  it("refuses letters and another country's number", () => {
    expect(mobileNumberError("0712 34A 678", "254")).toBe("Use digits only.");
    expect(mobileNumberError("+256772123456", "254")).toMatch(/isn’t a \+254 number/);
  });
});
