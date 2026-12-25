import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * H-01: a feature stylesheet once redefined the shared `.ep-modal` dialog as
 * `position: fixed` with `justify-content: center`. In the dialog's column
 * layout that centres tall content, so the top of any form taller than the
 * screen (Send fields, transaction detail) sat above the scroll area and could
 * not be reached. Feature styles must use their own class, never `.ep-modal`.
 */
const css = readFileSync(join(__dirname, "globals.css"), "utf8");

/** Bodies of every rule whose selector is exactly `.ep-modal`. */
function bareEpModalRules(source: string): string[] {
  const bodies: string[] = [];
  const re = /^[ \t]*\.ep-modal[ \t]*\{([^}]*)\}/gm;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) bodies.push(match[1]);
  return bodies;
}

describe(".ep-modal dialog shell", () => {
  const rules = bareEpModalRules(css);

  it("is defined", () => {
    expect(rules.length).toBeGreaterThan(0);
  });

  it("never centres its column, which clips the top of tall content", () => {
    for (const body of rules) {
      expect(body).not.toMatch(/justify-content\s*:\s*(safe\s+)?center/);
    }
  });

  it("is never pinned to the viewport itself (the overlay positions it)", () => {
    for (const body of rules) {
      expect(body).not.toMatch(/position\s*:\s*fixed/);
    }
  });
});
