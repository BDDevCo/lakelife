import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { activationGaps } from "@/app/vendor/onboarding-helpers";

/**
 * THE CREW PAGE SAYS ONLY WHAT IS TRUE, AND THE FORM LANDS SOMEWHERE SOMEBODY
 * LOOKS.
 *
 * Contractors are the hardest audience on this site to lie to — they have been
 * promised leads before, and one who works out that a claim is wrong tells
 * every other crew on the lake. Four specific overstatements were available
 * when this page was written and each is pinned here:
 *
 *   THE WIDE VERSION OF RULE 1. CLAUDE.md still says "vendors NEVER see
 *   customer prices or margin", and that stopped being true the day a platform
 *   fee was published: with a picker showing each crew's customer price, a
 *   crew with a homeowner account divides by the fee and has a rival's quote.
 *   The surviving, database-enforced guarantee is narrower — a crew never sees
 *   another crew's rate CARD — and that is the only one this page may make.
 *
 *   A TYPED PERCENTAGE. The fee is a dial (rule 8), frozen onto each job at
 *   booking. A hard-coded "12%" on a public page outlives the dial being
 *   turned, and a crew would be right to hold us to the page.
 *
 *   A PAYMENT PROMISE. `paymentsAreLive()` is false and the payout rail out of
 *   the ledger is unfinished. "You get paid weekly" is the most expensive
 *   sentence this page could carry.
 *
 *   A RATING. Standing ships OFF behind a dial, deliberately, so that it does
 *   not deter crews from joining before the bench is deep.
 *
 * AND THE FORM. 0164 learned it for parks and 0205 is not allowed to forget
 * it: a lead that lands in a table nobody opens is worse than no form at all,
 * because the person who filled it in believes they have been heard. So the
 * whole chain is asserted here — form, action, table, ops reader, ops card,
 * and the task the console raises.
 */

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const strip = (s: string) =>
  s
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
const read = (rel: string) => readFileSync(at(rel), "utf8");

const rawPage = read("./page.tsx");
const page = strip(rawPage);
const action = strip(read("./actions.ts"));
const form = strip(read("../../components/CrewEnquiryForm.tsx"));
const opsPage = strip(read("../ops/page.tsx"));
const opsShell = strip(read("../../components/ops/OpsShell.tsx"));
const opsCard = strip(read("../../components/ops/CrewEnquiries.tsx"));
const opsToday = strip(read("../ops/ops-today-helpers.ts"));
const crewsData = strip(read("../ops/crews-data.ts"));
const migration = read("../../../supabase/migrations/0205_a_crew_asking_about_us.sql");

describe("the crew page claims only the guarantee that survived", () => {
  it("promises that no crew sees another crew's rate card", () => {
    expect(page.toLowerCase(), "the surviving half of rule 1 is not on the page").toContain(
      "rate card",
    );
  });

  it("does not make the wider claim the brief still carries", () => {
    // Each of these would be read by a crew as "nobody can work out what my
    // customer pays", and one division disproves it.
    const words = page.toLowerCase().replace(/\s+/g, " ");
    for (const claim of [
      "never see customer prices",
      "nobody can see what the customer",
      "no one sees the customer price",
      "the customer price is hidden",
    ]) {
      expect(words, `the page makes the retired claim "${claim}"`).not.toContain(claim);
    }
  });
});

describe("its numbers are dials and arithmetic, never typed", () => {
  it("reads the fee from the platform settings both ways", () => {
    expect(page, "the fee is not read from the dials").toContain("platformFeeCrewPct");
    expect(page, "only one side of the fee is read").toContain("platformFeeCustomerPct");
    expect(page).toContain("getPlatformSettings");
  });

  it("types no percentage of its own", () => {
    // A literal on a public page outlives the dial being turned.
    const typed = [...page.matchAll(/\b\d{1,2}(\.\d+)?\s*(%|per ?cent)/gi)].map((m) => m[0]);
    expect(typed, `a percentage is typed into the page: ${typed.join(", ")}`).toEqual([]);
  });

  it("computes the worked example instead of writing the answers down", () => {
    // Only the invented starting figure may be a literal; every number derived
    // from it has to come off the dials, or the arithmetic stops agreeing with
    // the fee the moment the dial moves.
    expect(page, "the example is not computed from the customer dial").toMatch(
      /customerPays\s*=\s*example\s*\*\s*\(1\s*\+\s*customerPct\)/,
    );
    expect(page, "the example is not computed from the crew dial").toMatch(
      /crewKeeps\s*=\s*example\s*\*\s*\(1\s*-\s*crewPct\)/,
    );
    const dollars = [...page.matchAll(/\$\d[\d,]*(\.\d+)?/g)].map((m) => m[0]);
    expect(dollars, `the example's answers are written out: ${dollars.join(", ")}`).toEqual([]);
  });

  it("says the example is made up, in the sentence that contains it", () => {
    // Every crew rate in this product is a fixture. A figure that does not
    // announce itself as invented is how one becomes a quoted fact.
    expect(page, "the worked example does not flag itself as an example").toMatch(
      /for the sake of a round number/i,
    );
  });

  it("quotes no crew's earnings, rate or average", () => {
    const words = page.toLowerCase();
    for (const claim of ["earn up to", "crews earn", "average job", "typical job", "per week", "a week"]) {
      expect(words, `the page quotes crew earnings: "${claim}"`).not.toContain(claim);
    }
  });
});

describe("it promises no payment and no rating", () => {
  it("names no payment schedule", () => {
    const words = page.toLowerCase().replace(/\s+/g, " ");
    for (const claim of [
      "get paid", "paid weekly", "paid every", "paid within", "paid in",
      "next day", "same day pay", "direct deposit", "fast pay", "instant pay",
    ]) {
      expect(words, `the page promises a payment: "${claim}"`).not.toContain(claim);
    }
  });

  it("says out loud that the money rail is not finished", () => {
    // Conditional on the same predicate every money doorway reads, so the card
    // removes itself rather than needing to be remembered.
    expect(page, "paymentsAreLive is not consulted").toContain("paymentsAreLive");
    expect(page, "the honest card is not gated on it").toMatch(/!moneyIsLive\s*&&/);
    expect(page, "the card is gone").toContain("WHERE WE ACTUALLY ARE");
    // AND NO DATE. We do not have one.
    expect(page, "a delivery date is promised").not.toMatch(
      /\b(january|february|march|april|may|june|july|spring|summer|autumn|fall|winter)\s+20\d\d/i,
    );
  });

  it("offers no rating or standing, which ship switched off", () => {
    const words = page.toLowerCase();
    for (const claim of ["star rating", "your rating", "five star", "ranked", "leaderboard", "standing"]) {
      expect(words, `the page offers "${claim}", which is off behind a dial`).not.toContain(claim);
    }
  });
});

describe("the joining requirements come from the gate itself", () => {
  it("asks activationGaps rather than listing them", () => {
    expect(page, "activationGaps is not imported").toContain(
      'from "@/app/vendor/onboarding-helpers"',
    );
    expect(page, "activationGaps is imported but never called").toMatch(/activationGaps\(/);
  });

  it("types none of the requirement sentences into the page", () => {
    // THE WHOLE POINT. A list typed here is right today and wrong the first
    // time somebody adds a requirement — a public page that starts lying with
    // nobody having edited it.
    const gaps = activationGaps(
      {
        coi_url: null, coi_expiry: null, coi_named_insured: null, company: null,
        w9_url: null, service_types: null, service_lakes: null,
        work_days: null, daily_capacity: null,
      },
      "2026-12-06",
    );
    expect(gaps.length, "an empty crew has no gaps — the page would render nothing").toBeGreaterThan(3);
    for (const g of gaps) {
      expect(page, `"${g}" is typed into the page instead of read`).not.toContain(g);
    }
  });

  it("draws the list as a numbered list, which has to be asked for", () => {
    // IT SHIPPED WITHOUT NUMBERS AND THE DOM SAID IT WAS FINE. The global
    // reset puts `list-style-type: none` on every list, so this <ol> rendered
    // as an indented block with no markers at all — six requirements and
    // nothing saying they were a sequence. Caught in a screenshot.
    const css = readFileSync(at("../globals.css"), "utf8");
    const rule = css.match(/\.ll-reqs \{([^}]*)\}/)?.[1] ?? "";
    expect(rule, "`.ll-reqs` has no rule at all").not.toBe("");
    expect(rule, "`.ll-reqs` does not ask for its markers back").toMatch(
      /list-style:\s*(decimal|[a-z-]+\s+)*decimal/,
    );
    // `display: grid` blockifies the children and is the other way the markers
    // vanish; the spacing is on the items instead.
    expect(rule, "the list is a grid again, which loses the markers").not.toMatch(
      /display:\s*grid/,
    );
    expect(page, "the requirements are no longer an ordered list").toContain('<ol className="ll-reqs">');
  });

  it("says what we do NOT judge about an insurance certificate", () => {
    // 0152: unexpired, and named to the business. Nothing else. Telling a
    // contractor what is not examined is worth as much as telling them what is.
    expect(page.toLowerCase()).toContain("expired");
    expect(page.toLowerCase()).toMatch(/do not judge|we don't judge/);
  });
});

describe("the form is a door, and somebody is behind it", () => {
  it("is on the page, and the page turns no stranger away", () => {
    expect(page, "the form is not on the page").toContain("<CrewEnquiryForm");
    expect(page, "the page redirects a signed-out visitor").not.toMatch(
      /if\s*\(\s*!\s*user\s*\)\s*redirect/,
    );
    expect(page, "the page shows a signed-out visitor a sign-in wall").not.toMatch(/Sign in first/i);
  });

  it("says there is no instant signup, because nothing creates a crew", () => {
    expect(page.toLowerCase()).toMatch(/no instant signup/);
    // And it must not contradict itself with a button that implies one.
    expect(page, "a join-now control is offered").not.toMatch(/Join now|Sign up now|Create account/i);
  });

  it("does not ask a stranger to guess at our vocabulary", () => {
    // `works` and `waters` are free text on purpose: a lake picker would
    // silently drop anybody working water we do not list yet, who is the most
    // interesting person who could fill this in.
    expect(form, "the form grew a picker").not.toMatch(/<select\b/);
    expect(form).toContain('name="works"');
    expect(form).toContain('name="waters"');
  });

  it("promises no timescale for a reply", () => {
    const words = (form + page).toLowerCase();
    for (const claim of ["within 24 hours", "same day", "by tomorrow", "within a day", "straight away"]) {
      expect(words, `a reply time is promised: "${claim}"`).not.toContain(claim);
    }
  });

  it("writes through the service client only — anon may not reach the table", () => {
    expect(action).toContain("createServiceClient");
    expect(migration).toMatch(/revoke all on public\.crew_enquiries from anon, authenticated/);
    expect(migration).toMatch(/enable row level security/);
  });
});

describe("and the lead lands where somebody looks", () => {
  it("has a reader at all", () => {
    expect(crewsData, "nothing reads crew_enquiries").toContain('from("crew_enquiries")');
    expect(crewsData, "the reader does not filter to unanswered ones").toMatch(
      /is\("handled_at", null\)/,
    );
    // "Nobody has asked" is a claim, so a dropped read must not make it.
    expect(crewsData, "the reader would render a failed read as an empty list").toMatch(
      /mustRead\(\s*\n?\s*"crews who have asked about us"/,
    );
    // A table of strangers' contact details gets its own lock, not just the
    // page's.
    expect(crewsData, "the reader is not ops-guarded").toMatch(/assertOps\(\)/);
  });

  it("is loaded by the console and rendered on the crews tab", () => {
    // THE CALL, NOT THE IMPORT. Deleting the loader from the console's
    // `Promise.allSettled` left the import line behind, so a scan for the bare
    // name passed against a console that no longer loads anything — caught by
    // mutating it. The parentheses are the difference, and the result has to
    // reach the shell as well.
    expect(opsPage, "the console imports the loader but never calls it").toMatch(
      /getCrewEnquiries\(\)/,
    );
    expect(opsPage, "the loaded enquiries never reach the shell").toContain(
      "crewEnquiries={crewEnquiries}",
    );
    expect(opsShell, "the card is not rendered").toContain("<CrewEnquiries");
    // ABOVE the roster and the coverage card: the roster answers "who have we
    // got" and the answer is nobody, so somebody asking to join is the only
    // thing on that tab that could change it.
    const crewsTab = opsShell.match(/tab === "crews" && \(([\s\S]*?)\n\s*\)\}/)?.[1] ?? "";
    expect(crewsTab, "the crews tab no longer parses — repoint this scan").toContain("CrewBoard");
    expect(
      crewsTab.indexOf("<CrewEnquiries"),
      "the enquiries are below the roster, where they are scrolled past",
    ).toBeLessThan(crewsTab.indexOf("<CrewBoard"));
  });

  it("raises a task on the console's own front page", () => {
    expect(opsToday, "the console says nothing about a waiting crew").toContain("crew-enquiries");
    expect(opsToday, "the task points at no tab").toMatch(/key: "crew-enquiries",[\s\S]{0,300}tab: "crews"/);
    // Ranked above the park enquiry deliberately: with zero live crews, one
    // crew who asked to join outranks any backlog on this list.
    expect(
      opsToday.indexOf('key: "crew-enquiries"'),
      "a park enquiry is ranked above a crew who asked to join",
    ).toBeLessThan(opsToday.indexOf('key: "park-enquiries"'));
  });

  it("can be cleared, so the list does not grow until nobody reads it", () => {
    expect(opsCard).toContain("markCrewEnquiryHandled");
    const actions = strip(read("../ops/enquiry-actions.ts"));
    expect(actions).toContain("markCrewEnquiryHandled");
    // The table name is named in this module's own source and never taken from
    // a caller: a public-facing update whose target table is an argument is one
    // refactor from taking it from a form.
    expect(actions).toContain('"crew_enquiries"');
    expect(actions, "an exported action takes a table argument").not.toMatch(
      /export async function \w+\([^)]*table[^)]*\)/,
    );
  });
});
