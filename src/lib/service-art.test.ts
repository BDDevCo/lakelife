import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  serviceArt,
  serviceArtIsSpecific,
  SERVICE_ART_RULES,
  SERVICE_ART_FALLBACK,
} from "./service-art";

const PUBLIC = fileURLToPath(new URL("../../public", import.meta.url));

/**
 * The twelve services on production on 6 December 2026, read off the live
 * catalogue rather than invented. Held here so that a renamed service shows
 * up as a failing expectation naming the new picture, instead of quietly
 * dropping to the generic house on a public page.
 */
const TODAYS_CATALOGUE: Array<[name: string, expected: string]> = [
  ["Boat lift set / pull", "/brand/lift.svg"],
  ["Boat storage & winterize", "/brand/boat.svg"],
  ["Jet ski winterize & store", "/brand/boat.svg"],
  ["Pier install / removal", "/brand/pier.svg"],
  ["PWC lift set / pull", "/brand/lift.svg"],
  ["Water toy prep & storage", "/brand/toys.svg"],
  ["Fall winterization", "/brand/house.svg"],
  ["Housekeeping", "/brand/clean.svg"],
  ["Lawn mowing & trim", "/brand/mow.svg"],
  ["Mobile home de-winterization", "/brand/mobile-home.svg"],
  ["Mobile home winterization", "/brand/mobile-home.svg"],
  ["Spring opening", "/brand/house.svg"],
];

describe("every service gets a picture", () => {
  it("gives each of today's twelve the right one", () => {
    const wrong = TODAYS_CATALOGUE.filter(([name, want]) => serviceArt(name).src !== want).map(
      ([name, want]) => `${name}: wanted ${want}, got ${serviceArt(name).src}`,
    );
    expect(wrong.join("\n")).toBe("");
  });

  it("matches all twelve on a rule, so none is riding the fallback", () => {
    const generic = TODAYS_CATALOGUE.filter(([name]) => !serviceArtIsSpecific(name)).map(
      ([name]) => name,
    );
    expect(generic, `these fell through to the generic house:\n${generic.join("\n")}`).toEqual([]);
  });

  /**
   * THE TWO ORDERINGS A TIDY-UP WOULD BREAK. Both are collapsed deliberately
   * rather than asserted only in the positive, because the rules would still
   * "work" in the wrong order — they would just return the wrong picture,
   * which no type and no lint can see.
   */
  it("finds `lift` before `boat` and `pwc`", () => {
    expect(serviceArt("Boat lift set / pull").src).toBe("/brand/lift.svg");
    expect(serviceArt("PWC lift set / pull").src).toBe("/brand/lift.svg");
    const liftAt = SERVICE_ART_RULES.findIndex((r) => r.keywords.includes("lift"));
    const boatAt = SERVICE_ART_RULES.findIndex((r) => r.keywords.includes("boat"));
    expect(liftAt, "lift moved after boat — both lifts become boats").toBeLessThan(boatAt);
  });

  it("finds `mobile home` before `winteriz`", () => {
    expect(serviceArt("Mobile home winterization").src).toBe("/brand/mobile-home.svg");
    const mhAt = SERVICE_ART_RULES.findIndex((r) => r.keywords.includes("mobile home"));
    const wAt = SERVICE_ART_RULES.findIndex((r) => r.keywords.includes("winteriz"));
    expect(mhAt, "mobile home moved after winteriz — both become a plain house").toBeLessThan(wAt);
  });

  it("gives an unknown service the generic rather than nothing", () => {
    const art = serviceArt("Chimney sweeping");
    expect(art).toEqual(SERVICE_ART_FALLBACK);
    expect(serviceArt(null).src).toBe(SERVICE_ART_FALLBACK.src);
    expect(serviceArt("").emoji).toBe(SERVICE_ART_FALLBACK.emoji);
  });

  /** A rule pointing at a file nobody shipped renders a broken image. */
  it("points every rule at art that actually exists", () => {
    const missing = [...SERVICE_ART_RULES.map((r) => r.art), SERVICE_ART_FALLBACK]
      .map((a) => a.src)
      .filter((src) => !existsSync(`${PUBLIC}${src}`));
    expect(missing, `art referenced but not in public/:\n${missing.join("\n")}`).toEqual([]);
  });

  it("gives every rule an emoji, since that is the small-screen version", () => {
    for (const r of SERVICE_ART_RULES) expect(r.art.emoji.length).toBeGreaterThan(0);
    expect(SERVICE_ART_FALLBACK.emoji.length).toBeGreaterThan(0);
  });
});
