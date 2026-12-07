import { describe, it, expect, vi } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * THE FRONT DOOR LEADS WITH THE LAKE HOME — AND STILL LETS EVERYONE IN.
 *
 * Two separate promises, and they pull against each other, which is why they
 * are tested together.
 *
 * WEIGHT. On 6 December 2026 he said it twice. First the symptom: the page
 * "looks like we just cater to RV parks". Then, when a third card had been
 * added and the balance was still wrong, the rule — "Lake Home Ownership,
 * thats the biggest one we need to be forward focused on it. the parks
 * (renters and owners) are a backend byproduct." Three cards of equal weight
 * handed the byproduct two thirds of the only place on the page that asks a
 * visitor who they are, and a reader counts cards before reading any of them.
 * So: ONE card, the lake home, and the park doors are a line beneath it.
 *
 * REACH. The park doors may not quietly become nothing. They exist because a
 * resident who mislaid her slip made an account, fell through /portal to
 * /book, and was shown dock installation while she was trying to pay her
 * rent. Demotion is about weight; deletion would rebuild that defect. A
 * future tidy-up that drops the aside has to fail here.
 *
 * AND EVERY DOOR MUST OPEN. The lake door's first href was `/portal`, which
 * begins `if (!user) redirect("/")` — a stranger clicking it would have been
 * bounced to the page he was already reading, a door that appears to do
 * nothing. `/book` signed out is the same family: "Please sign in to book
 * services" above a button that only offers "Back to start". A door is its
 * destination, so that is what this pins, for every door, by reading the page
 * each one actually opens.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
/** Comments discuss the very strings under test — this file's own header
    names all three audiences — so they come out before anything is counted. */
const strip = (s: string) =>
  s
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const front = strip(read("./page.tsx"));

/** The prominent cards, in source order, as {href, heading}. Walked from the
    source rather than listed here, so a card added, removed or reordered is
    seen without anyone updating this file. */
function cards() {
  const out: { href: string; heading: string }[] = [];
  const re = /<Link\s+href="([^"]+)"\s+className="ll-public-card[^"]*"[\s\S]*?<h3>([^<]*)<\/h3>/g;
  for (const m of front.matchAll(re)) out.push({ href: m[1], heading: m[2] });
  return out;
}

/** The hrefs inside the quiet park line. */
function asideHrefs() {
  const block = front.match(/<p className="ll-park-aside">([\s\S]*?)<\/p>/)?.[1] ?? "";
  return [...block.matchAll(/<Link href="([^"]+)"/g)].map((m) => m[1]);
}

describe("the front door leads with the lake home", () => {
  it("gives the lake home the only card", () => {
    const c = cards();
    expect(c, "the park doors came back as cards, or the lake card went").toHaveLength(1);
    expect(c[0].heading).toMatch(/own a home on a lake/i);
  });

  it("marks that card as the lead, so it is not just first but bigger", () => {
    expect(front, "the lead modifier went, so the card is sized like any other").toMatch(
      /className="ll-public-card lead"/,
    );
    const css = read("./globals.css");
    expect(css, "`.ll-public-card.lead` has no rule, so the class does nothing").toMatch(
      /\.ll-public-card\.lead\s*\{/,
    );
  });
});

describe("and still lets the park people in", () => {
  it("keeps both park doors on the page", () => {
    const hrefs = asideHrefs();
    expect(hrefs, "the quiet park line lost a door — or all of them").toHaveLength(2);
    expect(hrefs).toContain("/parks/claim");
    expect(hrefs).toContain("/for-parks");
  });

  it("gives those links a real tap target", () => {
    const css = read("./globals.css");
    const rule = css.match(/\.ll-park-aside a \{([^}]*)\}/)?.[1] ?? "";
    expect(rule, "the park links are below the 44px floor on a phone").toMatch(
      /min-height:\s*44px/,
    );
  });
});

/**
 * THE ASSEMBLY, NOT A COPY OF IT. Every destination the band offers — the
 * card's and the aside's — resolved to the page it actually opens, and that
 * page read. Pointing any of them at a route that turns strangers away fails
 * here, including a route nobody has written yet.
 */
describe("every door opens for a stranger", () => {
  it("has no sign-in wall and no bounce behind any of them", () => {
    const all = [...cards().map((c) => ({ href: c.href, what: c.heading })),
                 ...asideHrefs().map((h) => ({ href: h, what: `the park link ${h}` }))];
    expect(all, "the band offers no destinations at all").toHaveLength(3);

    for (const { href, what } of all) {
      const page = `${HERE}${href.replace(/^\//, "")}/page.tsx`;
      expect(existsSync(page), `${what} points at ${href}, which has no page`).toBe(true);

      const src = strip(readFileSync(page, "utf8"));
      expect(src, `${what} points at ${href}, which redirects a signed-out visitor away`)
        .not.toMatch(/if\s*\(\s*!\s*user\s*\)\s*redirect/);
      expect(src, `${what} points at ${href}, which shows a signed-out visitor a sign-in wall`)
        .not.toMatch(/Sign in first/i);
    }
  });
});

/**
 * The masthead. Rendered BOTH ways rather than scanned, because the defect
 * was a ternary: a scan for the tagline passed while the branch that dropped
 * it was the one the homepage took. Collapsing the condition either way has
 * to leave the lake business named.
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
