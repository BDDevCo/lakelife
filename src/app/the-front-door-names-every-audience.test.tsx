import { describe, it, expect, vi } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * THE FRONT DOOR MUST NAME EVERY AUDIENCE, AND EVERY DOOR MUST OPEN.
 *
 * He read the shipped homepage on 6 December 2026 and said it "looks like we
 * just cater to RV parks", with the lake home being "the real focus on how we
 * scale". He was right, and two of the three reasons were mine:
 *
 *  - The band under the hero held exactly two doors, "I rent a lot in a park"
 *    and "I own or run a park". That is older than the reskin — the 26 August
 *    decision was that the HERO is the lake homeowner's door and should lead,
 *    which it does. But the hero's door is a BUTTON. The only two things on
 *    the page shaped like "pick who you are" both said park, so anyone
 *    scanning rather than reading found no option that described them.
 *  - The masthead was mine. The tagline "House, boat & toys — every season."
 *    sat in a ternary against the public links, so asking for the links
 *    DELETED the one line naming the lake business — leaving a nav whose only
 *    audience-named item read "For park owners".
 *  - The artwork was mine too: `park-homes.svg` is the mobile home and the RV
 *    drawn together, so the doors carried RV imagery onto a page that had had
 *    none.
 *
 * WHY THE HREFS ARE TESTED AND NOT JUST THE WORDS. The first cut of the lake
 * door pointed at `/portal`, which reads `if (!user) redirect("/")` — a
 * stranger clicking it would have been bounced to the page he was already on,
 * a door that appears to do nothing. `/book` signed out is the same family of
 * mistake: "Please sign in to book services" above a button that only says
 * "Back to start". A door is its destination, so that is what this pins.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
/** Comments discuss the very strings under test — this file's own header
    names all three doors — so they come out before anything is counted. */
const strip = (s: string) =>
  s
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const front = strip(read("./page.tsx"));

/** Every `<Link … className="ll-public-card">` in the band, in source order,
    as {href, heading}. Walked from the source rather than listed here, so a
    door added or reordered is seen by this test without anyone updating it. */
function doors() {
  const out: { href: string; heading: string }[] = [];
  const re = /<Link\s+href="([^"]+)"\s+className="ll-public-card"[\s\S]*?<h3>([^<]*)<\/h3>/g;
  for (const m of front.matchAll(re)) out.push({ href: m[1], heading: m[2] });
  return out;
}

describe("the front door names every audience", () => {
  it("has a door for each of the three people who land here", () => {
    const headings = doors().map((d) => d.heading);
    expect(headings, "a door was removed or its markup changed shape").toHaveLength(3);
    expect(headings.join(" | ")).toMatch(/own a home on a lake/i);
    expect(headings.join(" | ")).toMatch(/rent a lot in a park/i);
    expect(headings.join(" | ")).toMatch(/own or run a park/i);
  });

  it("puts the lake homeowner first, because that is where the business leads", () => {
    expect(doors()[0]?.heading, "the park doors came before the lake home").toMatch(
      /own a home on a lake/i,
    );
  });

  /**
   * THE ASSEMBLY, NOT A COPY OF IT. This resolves each door's href to the
   * page it actually opens and reads THAT file, so pointing a door at a route
   * that turns strangers away fails here even if the route is one nobody has
   * written yet.
   */
  it("opens every door for a stranger — no sign-in wall, no bounce", () => {
    for (const { href, heading } of doors()) {
      const dir = href.replace(/^\//, "");
      const page = `${HERE}${dir}/page.tsx`;
      expect(existsSync(page), `${heading} points at ${href}, which has no page`).toBe(true);

      const src = strip(readFileSync(page, "utf8"));
      expect(
        src,
        `${heading} points at ${href}, which redirects a signed-out visitor away`,
      ).not.toMatch(/if\s*\(\s*!\s*user\s*\)\s*redirect/);
      expect(
        src,
        `${heading} points at ${href}, which shows a signed-out visitor a sign-in wall`,
      ).not.toMatch(/Sign in first/i);
    }
  });
});

/**
 * The masthead. Rendered BOTH ways rather than scanned, because the defect
 * was a ternary: a scan for the tagline passed while the branch that drops it
 * was the one the homepage took. Collapsing the condition either way has to
 * leave the lake business named.
 */
vi.mock("@/components/TopBarAuth", () => ({
  TopBarAuth: () => null,
}));

describe("the masthead names the lake business either way", async () => {
  const { TopBar } = await import("@/components/Brand");

  it("keeps the tagline on a page that asks for the public links", () => {
    const html = renderToStaticMarkup(<TopBar site />);
    expect(html, "asking for the links deleted the tagline again").toContain("every season");
    expect(html, "the public links went missing").toContain("For park owners");
  });

  it("keeps the tagline on a page that does not", () => {
    const html = renderToStaticMarkup(<TopBar />);
    expect(html).toContain("every season");
    expect(html, "the public links leaked onto every page").not.toContain("For park owners");
  });
});
