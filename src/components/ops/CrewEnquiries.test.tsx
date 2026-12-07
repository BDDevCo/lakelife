import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { CrewEnquiry } from "@/app/ops/crews-data";

/**
 * A LEAD NOBODY OPENS IS WORSE THAN NO FORM AT ALL — the crew half (0205).
 *
 * The same rule 0164 wrote down for park owners, and it bites harder here:
 * there is not one active, non-test crew on this platform, so every row this
 * card draws is a candidate for the first one. A crew who filled in the form
 * and heard nothing is not just a lost lead, it is the cold start staying
 * cold — and they tell the other crews on the lake.
 *
 * RENDERED, NOT SCANNED. the-crew-door-is-real.test.ts proves the component is
 * imported, wired and ranked; a scan cannot prove it does not throw on a real
 * row. Signing in as ops to look at the live console needs a magic link, so
 * this is the half of that verification worth automating.
 */
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/components/Toast", () => ({ toast: () => {} }));
vi.mock("@/app/ops/enquiry-actions", () => ({
  markCrewEnquiryHandled: async () => ({ ok: true }),
}));

const { CrewEnquiries } = await import("./CrewEnquiries");

const one: CrewEnquiry = {
  id: "c1",
  createdAt: "2026-12-06T16:00:43Z",
  name: "Josh Lindemuth",
  email: "josh@lindemuthdocks.com",
  phone: "260-555-0188",
  company: "Lindemuth Dock & Lift",
  town: "Wolcottville, IN",
  works: "Pier install and removal, boat lifts, shrink wrap",
  waters: "Big Long, Pretty, and Witmer if the money's right",
  crewSize: 3,
  note: "I quote per section now.\nBusiest two weeks are the first of May.",
};

const draw = (enquiries: CrewEnquiry[]) =>
  renderToStaticMarkup(<CrewEnquiries enquiries={enquiries} />);

describe("a crew who asked reaches somebody", () => {
  it("shows every field a decision needs", () => {
    const html = draw([one]);
    expect(html).toContain("Josh Lindemuth");
    expect(html).toContain("josh@lindemuthdocks.com");
    expect(html).toContain("260-555-0188");
    expect(html).toContain("Lindemuth Dock &amp; Lift");
    expect(html).toContain("Wolcottville, IN");
    // ONE TRUCK OR SIX IS A DIFFERENT CONVERSATION — the crew equivalent of
    // the park card's lot count.
    expect(html).toContain("3 people");
  });

  it("shows what they say they do and where, which is what decides a call", () => {
    const html = draw([one]);
    expect(html).toContain("Pier install and removal");
    // AND THE WATER WE DO NOT SERVE SURVIVES. Witmer is not a LakeLife lake;
    // dropping it would hide the single most interesting thing a stranger can
    // tell us, which is where the demand is.
    expect(html).toContain("Witmer");
  });

  it("keeps what they actually wrote", () => {
    expect(draw([one])).toContain("I quote per section now.");
  });

  it("counts who is waiting", () => {
    expect(draw([one, { ...one, id: "c2" }])).toContain("2 waiting");
  });

  it("says one person, not one people", () => {
    expect(draw([{ ...one, crewSize: 1 }])).toContain("1 person");
    expect(draw([{ ...one, crewSize: 1 }])).not.toContain("1 people");
  });

  it("draws nothing for the optional fields that are missing", () => {
    // A crew who gave only a name and an email must not render as " ·  ·  · "
    // or as "null".
    const bare: CrewEnquiry = {
      id: "c3", createdAt: "2026-12-06T16:00:43Z",
      name: "Bare Minimum", email: "bare@example.com",
      phone: null, company: null, town: null, works: null, waters: null,
      crewSize: null, note: null,
    };
    const html = draw([bare]);
    expect(html).toContain("Bare Minimum");
    expect(html).not.toContain("null");
    expect(html).not.toContain("undefined");
    expect(html, "an empty facts line rendered as stray separators").not.toMatch(/·\s*·/);
    expect(html, "an empty label was drawn with nothing after it").not.toContain("Does: ");
    // AND THE OUTER GUARD IS LOAD-BEARING, which mutating it is what showed.
    // Collapsing `(e.works || e.waters) &&` to `true &&` changed nothing the
    // assertions above could see — the per-field guards still suppressed both
    // labels — so the only thing it actually buys is the empty wrapper, and
    // that is what has to be asserted or the guard is untested decoration.
    expect(html, "an empty <div> was left behind where the works/waters block would be")
      .not.toMatch(/<div[^>]*><\/div>/);
  });

  it("does not claim nobody has asked when somebody has", () => {
    expect(draw([one])).not.toContain("Nobody has asked yet");
    // And says so plainly when it is true — the loader throws rather than
    // returning [] on a dropped read, so this sentence is only ever a fact.
    const empty = draw([]);
    expect(empty).toContain("Nobody has asked yet");
    expect(empty).toContain("/for-crews");
    expect(empty, "an empty list still showed a waiting count").not.toContain("waiting");
  });

  it("renders contact details as text, never as a link that carries them off", () => {
    // Every value here was typed by a stranger. A mailto or an href built out
    // of one is a way for it to leave this screen.
    const html = draw([one]);
    expect(html).not.toContain("mailto:");
    expect(html).not.toContain("<a ");
  });
});
