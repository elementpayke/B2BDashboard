// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { emptyKybWizardDraft } from "./kyb";
import {
  clearAllLocalKybDrafts,
  clearLocalKybDraft,
  loadLocalKybDraft,
  mergeKybDrafts,
  saveLocalKybDraft,
} from "./kybDraftStore";

function draftWithOwner() {
  const d = emptyKybWizardDraft("KE");
  d.legalName = "Acme";
  d.associates = [{ ...d.associates[0], id: "o1", firstName: "Jane", idNumber: "A1234567", bvn: "12345678901", nin: "10987654321" }];
  return d;
}

beforeEach(() => window.sessionStorage.clear());

describe("kybDraftStore", () => {
  it("round-trips a draft per business, without ID numbers, BVN or NIN", () => {
    saveLocalKybDraft(9, draftWithOwner());
    const raw = window.sessionStorage.getItem("mboka:kyb-draft:9")!;
    expect(raw).not.toMatch(/A1234567|12345678901|10987654321/);
    const back = loadLocalKybDraft(9)!;
    expect(back.legalName).toBe("Acme");
    expect(back.associates[0].firstName).toBe("Jane");
    expect(back.associates[0].idNumber).toBe("");
    expect(loadLocalKybDraft(10)).toBeNull();
  });

  it("ignores and removes copies older than a day", () => {
    saveLocalKybDraft(9, draftWithOwner(), Date.now() - 25 * 60 * 60 * 1000);
    expect(loadLocalKybDraft(9)).toBeNull();
    expect(window.sessionStorage.getItem("mboka:kyb-draft:9")).toBeNull();
  });

  it("ignores corrupt or foreign data", () => {
    window.sessionStorage.setItem("mboka:kyb-draft:9", "{not json");
    expect(loadLocalKybDraft(9)).toBeNull();
    window.sessionStorage.setItem("mboka:kyb-draft:9", JSON.stringify({ v: 2, savedAt: Date.now(), draft: {} }));
    expect(loadLocalKybDraft(9)).toBeNull();
  });

  it("clears one business, or all on sign-out, leaving other keys alone", () => {
    saveLocalKybDraft(1, draftWithOwner());
    saveLocalKybDraft(2, draftWithOwner());
    window.sessionStorage.setItem("other", "keep");
    clearLocalKybDraft(1);
    expect(loadLocalKybDraft(1)).toBeNull();
    expect(loadLocalKybDraft(2)).not.toBeNull();
    clearAllLocalKybDrafts();
    expect(loadLocalKybDraft(2)).toBeNull();
    expect(window.sessionStorage.getItem("other")).toBe("keep");
  });

  it("merges newer local answers over saved ones, never blanking a saved value or ID number", () => {
    const server = draftWithOwner();
    server.industry = "Fintech";
    server.city = "Nairobi";
    const local = loadLocalKybDraft(0) ?? { ...server, associates: server.associates.map((a) => ({ ...a, idNumber: "" })) };
    local.industry = "Logistics";
    local.city = "";
    local.associates = [{ ...local.associates[0], firstName: "Janet" }, { ...local.associates[0], id: "o2", firstName: "Brian" }];
    const merged = mergeKybDrafts(server, local);
    expect(merged.industry).toBe("Logistics");
    expect(merged.city).toBe("Nairobi");
    expect(merged.associates).toHaveLength(2);
    expect(merged.associates[0].firstName).toBe("Janet");
    expect(merged.associates[0].idNumber).toBe("A1234567");
    expect(merged.associates[1].firstName).toBe("Brian");
    expect(mergeKybDrafts(server, null)).toBe(server);
  });
});
