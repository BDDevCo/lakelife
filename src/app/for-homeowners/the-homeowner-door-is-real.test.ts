import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * THE HOMEOWNER'S PAGE IS REACHABLE, READ, AND HAS A WAY IN.
 *
 * Three separate failures this page could have shipped with, all of which have
 * precedent in this repo:
 *
 *   A PAGE NOBODY CAN GET TO. /for-parks returned 200 for weeks while being
 *   linked from nowhere a crawler or a person would follow, which is the same
 *   as not having it. So the front door's lead card and the masthead are both
 *   pinned here.
 *
 *   A NUMBER NOBODY CHARGED. The whole persuasive weight of this page is that
 *   its figures are the live ones — the photograph gate per service is
 *   `services.min_photos`, the column the completion gate enforces. Typed into
 *   the prose instead, the page would be a brochure quoting itself. There are
 *   four real numbers in this business and three of them are utility bills;
 *   that is how this class of defect goes.
 *
 *   A FIGURE ON THE OPEN INTERNET. `base`, `unit_rate` and the prices inside
 *   `band_pricing` must not even be SELECTED, which is why the two structural
 *   keys come out by json path. A public "from $X" needs a crew's agreed rate
 *   behind it and no such rate exists (lib/lake-pages.ts).
 *
 *   A DOOR ONTO NOTHING. The card on the front page pointed at /portal for an
 *   hour, which redirects a stranger to the page they were already reading.
 *   This page's ending is the sign-up itself, so the control has to be here.
 *
 * It scans source because the alternative is rendering a server component
 * against the live database, and a scan proves PRESENCE and never
 * reachability — the limit is written down rather than papered over.
 */

const PAGE = fileURLToPath(new URL("./page.tsx", import.meta.url));
const FRONT = fileURLToPath(new URL("../page.tsx", import.meta.url));
const BRAND = fileURLToPath(new URL("../../components/Brand.tsx", import.meta.url));

/** Comments here quote the strings under test — the header above names three
    of them — so they come out before anything is counted. */
const strip = (s: string) =>
  s
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const raw = readFileSync(PAGE, "utf8");
const page = strip(raw);
const front = strip(readFileSync(FRONT, "utf8"));
const brand = strip(readFileSync(BRAND, "utf8"));

/** The one `from("services")` chain that feeds the measured catalogue. */
const catalogueChain = (() => {
  const at = page.indexOf('from("services")');
  if (at === -1) return "";
  const rest = page.slice(at + 'from("services")'.length);
  const next = rest.indexOf('from("');
  return rest.slice(0, next === -1 ? 600 : Math.min(next, 600));
})();

describe("the homeowner's page can be reached", () => {
  it("is where the front door's lead card goes", () => {
    const card = front.match(
      /<Link\s+href="([^"]+)"\s+className="ll-public-card lead"/,
    )?.[1];
    expect(card, "the lead card is gone or no longer marked as the lead").toBe("/for-homeowners");
  });

  it("is named in the masthead, and named first", () => {
    const links = [...brand.matchAll(/href:\s*"([^"]+)",\s*label:\s*"([^"]+)"/g)].map((m) => ({
      href: m[1],
      label: m[2],
    }));
    expect(links.length, "SITE_LINKS no longer parses — repoint this scan").toBeGreaterThan(1);
    expect(links.map((l) => l.href)).toContain("/for-homeowners");
    // THE ORDER IS THE FIX, NOT THE PRESENCE. The complaint was that the bar's
    // only audience-named link read "For park owners". A homeowner link added
    // AFTER the park one would leave the masthead saying the same thing.
    const homeAt = links.findIndex((l) => l.href === "/for-homeowners");
    const parkAt = links.findIndex((l) => l.href === "/for-parks");
    expect(parkAt, "the park link vanished from the bar").toBeGreaterThan(-1);
    expect(homeAt, "the park owner is still named before the homeowner").toBeLessThan(parkAt);
  });

  it("names the audience in its own words, so it is not a second explainer", () => {
    expect(page).toMatch(/FOR LAKE HOMEOWNERS/);
    // It must point ON to the explainer rather than restating it.
    expect(page, "the page no longer links to /how-it-works").toContain('href="/how-it-works"');
  });
});

describe("its numbers are read, not typed", () => {
  it("selects the photograph gate and the pricing shape", () => {
    expect(catalogueChain, 'no from("services") read on the page at all').not.toBe("");
    expect(catalogueChain, "min_photos is not selected, so the gate counts cannot be real")
      .toContain("min_photos");
    expect(catalogueChain, "pricing_model is not selected, so the measurement cannot be real")
      .toContain("pricing_model");
  });

  it("takes the two structural keys by json path, so no figure is loaded", () => {
    expect(catalogueChain, "count_field is not read out of band_pricing")
      .toContain("band_pricing->>count_field");
    expect(catalogueChain, "band_field is not read out of band_pricing")
      .toContain("band_pricing->>band_field");
    // The whole jsonb column would bring every band, tier and add rate with
    // it. Only the two scalar paths may appear.
    expect(
      catalogueChain.replace(/band_pricing->>\w+/g, ""),
      "the whole band_pricing object is selected — that is every price in the rule",
    ).not.toContain("band_pricing");
  });

  it("selects no price column anywhere on the page", () => {
    for (const col of ["unit_rate", '"base"', ", base", "base,"]) {
      expect(page, `the page selects ${col} — a figure must not even be loaded`).not.toContain(col);
    }
  });

  it("asks the shared helper what a price is measured from", () => {
    // Not a sentence per service in the markup: the module is the one place
    // that knows, and it delegates its nouns onward to unitNounFor.
    expect(page, "priceBasis is not imported").toContain('from "@/lib/price-basis"');
    expect(page, "priceBasis is imported but never called").toContain("priceBasis(");
  });

  it("prints no photograph count of its own", () => {
    // The gate numbers run 1 to 7 on production today and change the day
    // somebody edits a service. A digit typed beside the word is a figure that
    // stops being true with nothing to notice.
    const typed = [...page.matchAll(/\b\d+\s*photograph/gi)].map((m) => m[0]);
    expect(typed, `a photograph count is typed into the prose: ${typed.join(", ")}`).toEqual([]);

    // AND THE ONE THAT IS RENDERED COMES OFF THE COLUMN. Deliberately not a
    // proximity window — "min_photos within N characters of the word" passes
    // or fails on how the file happens to be wrapped, which measures nothing.
    // What is pinned instead is the chain: the name the gate interpolates is
    // the name assigned from min_photos. Hard-code a digit in that span, or
    // cut the assignment, and this goes red.
    const binding = page.match(/const\s+(\w+)\s*=\s*Number\(\s*\w+\.min_photos/)?.[1];
    expect(binding, "nothing on the page is bound to services.min_photos").toBeTruthy();
    // The whole conditional, not the span: the gate's markup nests one span
    // inside another, so "up to the first </span>" stops at the emoji. Taking
    // the branch instead pins the stronger thing anyway — that the name which
    // GUARDS the line is the same one it PRINTS.
    const gate =
      page.match(new RegExp(`\\{\\s*${binding}\\s*>\\s*0\\s*&&\\s*\\(([\\s\\S]*?)\\n\\s*\\)\\}`))?.[1] ?? "";
    expect(gate, "the photograph gate is gone — repoint this scan").toContain("photograph");
    expect(gate, `the gate prints something other than ${binding}`).toContain(`{${binding}}`);
  });

  it("counts the catalogue nowhere in its prose", () => {
    // IT SHIPPED FOR AN HOUR AS "the same twelve things every year", which was
    // true of production on the day it was typed and of nothing afterwards.
    // The grid below it is read live; a headline that is not makes the page
    // argue with itself the first time a service is switched on.
    const counted = [
      ...page.matchAll(
        /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen)\s+(things|services|jobs)\b/gi,
      ),
    ].map((m) => m[0]);
    expect(counted, `the page counts its own catalogue in prose: ${counted.join(", ")}`).toEqual([]);
  });

  it("takes the pull-deadline buffer from the constant the calendar derives with", () => {
    // Rule 7: pull deadline = estimated hard freeze minus PULL_BUFFER_DAYS. A
    // typed "eight days" is a dial quoted in copy, which is its own defect
    // class here — and this page tells a stranger the number.
    expect(page, "PULL_BUFFER_DAYS is not imported").toContain("PULL_BUFFER_DAYS");
    expect(page, "the buffer is spelled out in words instead of read").not.toMatch(
      /\b(eight|seven|nine|8)\s+days\b/i,
    );
  });
});

describe("and it ends at a door that opens", () => {
  it("renders the sign-up control itself", () => {
    expect(page, "GetStarted is not on the page — the page ends at nothing").toContain(
      "<GetStarted",
    );
    // It refuses to open onto a half-configured deploy rather than throwing,
    // so the flag has to be passed from the server.
    expect(page).toMatch(/<GetStarted\s+configured=/);
  });

  it("gives its secondary doors a thumb, not a word in a sentence", () => {
    // MEASURED, NOT ASSUMED: written inline in the closing paragraph these
    // three links came out 18px tall at 375px, against the 44px floor this
    // codebase treats as non-negotiable. `.ll-park-aside` is the front door's
    // own pattern for a quiet row of doors and carries that floor, so it is
    // reused rather than re-solved.
    const aside = page.match(/<p className="ll-park-aside">([\s\S]*?)<\/p>/)?.[1] ?? "";
    const hrefs = [...aside.matchAll(/<Link href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs, "the closing doors went back into running prose").toHaveLength(3);
    expect(hrefs).toEqual(expect.arrayContaining(["/lakes", "/parks/claim", "/for-parks"]));
    const css = readFileSync(
      fileURLToPath(new URL("../globals.css", import.meta.url)),
      "utf8",
    );
    expect(
      css.match(/\.ll-park-aside a \{([^}]*)\}/)?.[1] ?? "",
      "`.ll-park-aside a` lost its 44px floor, so these links are untappable again",
    ).toMatch(/min-height:\s*44px/);
  });

  it("turns no stranger away", () => {
    expect(page, "the page redirects a signed-out visitor").not.toMatch(
      /if\s*\(\s*!\s*user\s*\)\s*redirect/,
    );
    expect(page, "the page shows a signed-out visitor a sign-in wall").not.toMatch(/Sign in first/i);
  });

  it("does not promise a text message or a card", () => {
    // The public-claims scanner covers the phrase list for every public page;
    // this is the page-local half, because selling is this page's whole job.
    const words = page.toLowerCase();
    for (const claim of ["text you", "we'll text", "get a text", "pay by card", "card payment"]) {
      expect(words, `the homeowner page promises "${claim}"`).not.toContain(claim);
    }
  });

  it("says what is switched off from the catalogue, not from a list", () => {
    // Snow and window washing are real rows with no price and no crew. Named
    // in prose they would be a roadmap that outlives whoever typed it; read,
    // the sentence deletes itself the day one is activated.
    expect(page, 'the "built, not switched on" section is gone').toContain("BUILT, NOT SWITCHED ON");
    expect(page, "the inactive list is no longer read").toMatch(/\.eq\("active",\s*false\)/);
    for (const named of ["Snow removal", "Window washing"]) {
      expect(page, `${named} is typed into the page instead of read`).not.toContain(named);
    }
  });

  it("gives no reason for a service being off, because nothing records one", () => {
    // THIS ONE SHIPPED WRONG AND THE SCREEN CAUGHT IT. The sentence said
    // "there is no price and no crew behind them yet" — true of snow and
    // window washing, both base 0 / unit_rate 0, and false of the two package
    // legs listed beside them, which have carried real rates since the storage
    // seed. `services` has no column saying why a row is inactive, and reading
    // the rates to find out would mean loading the figures this page refuses.
    const block = page.match(/BUILT, NOT SWITCHED ON[\s\S]*?<\/p>/)?.[0] ?? "";
    expect(block, "the switched-off section is gone — repoint this scan").toContain("switched off");
    for (const reason of ["no price", "no crew", "no rate", "not priced", "unpriced"]) {
      expect(
        block.toLowerCase(),
        `the page asserts "${reason}" for every switched-off service, and it is only true of some`,
      ).not.toContain(reason);
    }
  });

  it("joins that list as a sentence rather than by hand", () => {
    // `.join(" and ")` printed "A and B and C and D" the first time this
    // rendered against production. Four is not the ceiling.
    expect(page, "the names are joined by hand again").not.toMatch(/\.join\(\s*" and "\s*\)/);
    expect(page, "no list formatter is used").toContain("Intl.ListFormat");
  });

  it("degrades rather than 500s when that extra list cannot be read", () => {
    // A sales page is not worth failing over a list that only adds candour —
    // but the catalogue it sells IS, so the two reads must not use the same
    // helper. {data:null,error} on the catalogue would print the heading above
    // nothing at all.
    expect(page, "the catalogue read is not fenced by mustRead").toMatch(
      /mustRead\(\s*\n?\s*"the homeowner service list"/,
    );
    expect(page, "the inactive list is fatal, or is not logged at all").toContain("softRead(");
  });
});
