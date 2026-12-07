import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { unitNounFor } from "@/app/vendor/rates-helpers";
import { priceBasis, priceBasisIsSpecific, PRICE_BASIS_FALLBACK } from "./price-basis";

/**
 * The twelve bookable services on production on 6 December 2026, read off the
 * live catalogue — pricing_model plus the two structural keys out of
 * band_pricing, exactly the columns /for-homeowners selects. Held here so a
 * renamed field or a repointed rule fails with the sentence it would have put
 * on the open internet, rather than quietly dropping to the generic.
 */
const TODAYS_CATALOGUE: Array<{
  name: string;
  pricing_model: string;
  count_field: string | null;
  band_field: string | null;
  expected: string;
}> = [
  { name: "Boat lift set / pull", pricing_model: "per_section", count_field: "boat_lifts", band_field: null, expected: "Counted by the boat lift" },
  { name: "Boat storage & winterize", pricing_model: "per_foot", count_field: null, band_field: null, expected: "Measured by the foot, bow to stern" },
  { name: "Fall winterization", pricing_model: "flat", count_field: null, band_field: null, expected: "A set price for the visit" },
  { name: "Housekeeping", pricing_model: "per_sqft_band", count_field: null, band_field: null, expected: "By the square footage of the house" },
  { name: "Jet ski winterize & store", pricing_model: "per_section", count_field: "jet_skis", band_field: null, expected: "Counted by the jet ski" },
  { name: "Lawn mowing & trim", pricing_model: "band", count_field: null, band_field: null, expected: "By how much lawn there is" },
  { name: "Mobile home de-winterization", pricing_model: "flat", count_field: null, band_field: null, expected: "A set price for the visit" },
  { name: "Mobile home winterization", pricing_model: "flat", count_field: null, band_field: null, expected: "A set price for the visit" },
  { name: "Pier install / removal", pricing_model: "per_section", count_field: "pier_sections", band_field: null, expected: "Counted by the pier section" },
  { name: "PWC lift set / pull", pricing_model: "per_section", count_field: "pwc_lifts", band_field: null, expected: "Counted by the PWC lift" },
  { name: "Spring opening", pricing_model: "flat", count_field: null, band_field: null, expected: "A set price for the visit" },
  { name: "Water toy prep & storage", pricing_model: "flat", count_field: null, band_field: null, expected: "A set price for the visit" },
];

describe("what a price is worked out from", () => {
  it("says the right thing about each of today's twelve", () => {
    const wrong = TODAYS_CATALOGUE.filter((s) => priceBasis(s) !== s.expected).map(
      (s) => `${s.name}: wanted "${s.expected}", got "${priceBasis(s)}"`,
    );
    expect(wrong.join("\n")).toBe("");
  });

  it("leaves none of them on the generic", () => {
    const generic = TODAYS_CATALOGUE.filter((s) => !priceBasisIsSpecific(s)).map((s) => s.name);
    expect(generic, `these fell through to the generic:\n${generic.join("\n")}`).toEqual([]);
  });

  /**
   * THE DELEGATION, PINNED BOTH WAYS — and the second half is the half that
   * matters. Asserting only that "pier_sections" produces "pier section"
   * passes just as well against a hard-coded table, which is the third copy
   * this module exists to avoid. What cannot pass against a copy is the
   * UNKNOWN field: `unitNounFor` answers the literal "unit" there, and a
   * module that recognises that sentinel is a module that really called it.
   */
  it("takes its counted nouns from unitNounFor, not a copy of it", () => {
    for (const cf of ["pier_sections", "boat_lifts", "pwc_lifts", "jet_skis", "toy_lifts", "panes", "lots"]) {
      const noun = unitNounFor("per_section", cf);
      expect(noun, `unitNounFor no longer knows ${cf} — widen it, not this test`).not.toBe("unit");
      expect(priceBasis({ pricing_model: "per_section", count_field: cf })).toBe(
        `Counted by the ${noun}`,
      );
    }
  });

  it("refuses the 'unit' sentinel rather than publishing it", () => {
    // "Counted by the unit" says nothing to a homeowner and reads as a bug.
    expect(unitNounFor("per_section", "sprockets"), "the sentinel changed").toBe("unit");
    const got = priceBasis({ pricing_model: "per_section", count_field: "sprockets" });
    expect(got).toBe(PRICE_BASIS_FALLBACK);
    expect(got).not.toContain("unit");
  });

  it("uses the same per_foot noun the crew screens use", () => {
    expect(priceBasis({ pricing_model: "per_foot" })).toContain(unitNounFor("per_foot"));
    // Storage prices per boat foot too (lib/pricing.ts), so it reads the same.
    expect(priceBasis({ pricing_model: "seasonal_plus_perdiem" })).toBe(
      priceBasis({ pricing_model: "per_foot" }),
    );
  });

  /**
   * THE LOAD-BEARING DEFAULT. The live mow row carries {small, medium, large}
   * and NO band_field, so a `band` rule with the key absent must read as the
   * lawn — the same `?? "lawn_band"` fallback pricing.ts documents as the one
   * whose removal silently prices every mow on the platform at $0.
   */
  it("reads a band rule with no band_field as the lawn, like the engine does", () => {
    expect(priceBasis({ pricing_model: "band" })).toBe("By how much lawn there is");
    expect(priceBasis({ pricing_model: "band", band_field: null })).toBe(
      "By how much lawn there is",
    );
    // And a band field that IS named is not swallowed by that default.
    expect(priceBasis({ pricing_model: "band", band_field: "drive_band" })).toBe(
      "By how big the drive is",
    );
    expect(priceBasis({ pricing_model: "band", band_field: "drive_band" })).not.toContain("lawn");
  });

  it("is plain rather than wrong about anything it has never heard of", () => {
    expect(priceBasis({ pricing_model: "per_acre" })).toBe(PRICE_BASIS_FALLBACK);
    expect(priceBasis({ pricing_model: "band", band_field: "roof_band" })).toBe(
      PRICE_BASIS_FALLBACK,
    );
    expect(priceBasis(null)).toBe(PRICE_BASIS_FALLBACK);
    expect(priceBasis({})).toBe(PRICE_BASIS_FALLBACK);
    expect(priceBasisIsSpecific(null)).toBe(false);
  });

  it("never names a flat price as fixed, because a flat rule can carry add terms", () => {
    // The live water-toy row is base + per lift + per toy. The page carries
    // the caveat under the grid; what this pins is that the SENTENCE does not
    // promise an invariant number, which is the thing a reader would hold us
    // to.
    const flat = priceBasis({ pricing_model: "flat" });
    for (const claim of ["whatever", "no matter", "same price", "fixed", "flat rate", "regardless"]) {
      expect(flat.toLowerCase(), `a flat rule is described as "${claim}"`).not.toContain(claim);
    }
  });

  /**
   * NO FIGURE CAN LEAK THROUGH THIS MODULE. Comments come out first, because
   * the header names the very columns it refuses to touch — a raw scan would
   * fail on the paragraph that fixed the problem.
   */
  it("never touches a price column", () => {
    const raw = readFileSync(fileURLToPath(new URL("./price-basis.ts", import.meta.url)), "utf8");
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    // THE STRIPPING IS LOAD-BEARING AND THIS PROVES IT. The module's own
    // header names `unit_rate` to say it refuses to read it, so a scanner
    // without the strip would fail on the paragraph that fixed the problem —
    // and one whose strip had rotted would pass this file by accident.
    expect(raw, "the header this proof relies on was edited away").toContain("unit_rate");
    expect(code, "comments are not being stripped, so the scan below is worthless")
      .not.toContain("unit_rate");
    for (const col of ["rule.base", "svc.base", ".base", "band_pricing?.", "band_pricing."]) {
      expect(code, `price-basis.ts reads ${col} — structure only, never a figure`).not.toContain(col);
    }
  });
});
