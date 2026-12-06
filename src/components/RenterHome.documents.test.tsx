import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { RenterHome as RenterHomeView } from "@/app/parks/my-data";

/**
 * "YOUR AGREEMENT — MONTHLY · ROLLS ON", AND NOTHING TO OPEN.
 *
 * That card was the whole of what a household could learn about the lease she
 * signed. The document lives in a table a browser has no path to, and the only
 * openable copy was a one-time link in a delivery email — which a lease handed
 * over at a kitchen table never had.
 *
 * These tests are about what she can READ. The scoping — that these are her
 * deliveries and not her neighbour's — is pinned in
 * app/parks/one-household-cannot-read-another.test.ts, where the filter is
 * collapsed both ways.
 */

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    <a href={href}>{children}</a>,
}));
vi.mock("@/components/PayRentButton", () => ({ PayRentButton: () => <i>pay</i> }));
vi.mock("@/components/IPaidForm", () => ({ IPaidForm: () => <i>ipaid</i> }));
vi.mock("@/components/TextOptIn", () => ({ TextOptIn: () => <i>texts</i> }));
vi.mock("@/components/EnableLotBooking", () => ({ EnableLotBooking: () => <i>booking</i> }));

const { RenterHome } = await import("./RenterHome");

const LEASE = {
  title: "The Haven 2027 lease",
  kind: "park_lease",
  version: "2027",
  givenOn: "2027-01-01",
  channel: "hand",
  link: "/doc/aaaabbbbccccddddeeeeffff00001111",
};
const RULES = {
  title: "Park rules",
  kind: "park_rules",
  version: "Rev C",
  givenOn: "2026-12-20",
  channel: "post",
  link: "/doc/aaaabbbbccccddddeeeeffff00002222",
};

const view = (over: Partial<RenterHomeView> = {}): RenterHomeView => ({
  parkName: "The Haven", parkAddress: "9085 E 500 S, Wolcottville, IN 46795",
  lotNumber: "7", hasSticker: false,
  displayName: "Roy Amberg", since: "2015-04-01",
  textsOn: false, textNumber: null, term: "Month to month", leavingOn: null,
  acceptsOnlineRent: false, hasCard: false, bookingReady: false, cardFeePct: 0,
  today: "2027-01-02",
  bill: null, arrears: [], tenancyEnded: null, finalMonthBilled: false, deposit: null, depositReturned: null,
  payments: [], reported: [], reportedFailed: false,
  documents: [], documentsFailed: false,
  ...over,
});

const html = (v: RenterHomeView) => renderToStaticMarkup(<RenterHome view={v} />);
/**
 * Tags out, entities back to characters. Without the decode an apostrophe
 * arrives as `&#x27;` and every assertion about a sentence containing one
 * fails for a reason that has nothing to do with the sentence.
 *
 * Dates are NOT asserted in full here: `pretty()` uses the runtime's locale,
 * so "1 January 2027" and "January 1, 2027" are both correct renders and a
 * test that picks one pins the test runner's locale instead of the screen.
 */
const words = (v: RenterHomeView) =>
  html(v)
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

describe("the lease she signed is on her screen", () => {
  it("lists it, with a link, in the words a person uses", () => {
    const h = html(view({ documents: [LEASE, RULES] }));
    expect(h).toContain('href="/doc/aaaabbbbccccddddeeeeffff00001111"');
    expect(h).toContain("The Haven 2027 lease");
    const w = words(view({ documents: [LEASE, RULES] }));
    expect(w).toContain("From your park");
    // The database's own vocabulary must never reach her.
    expect(w).not.toContain("park_lease");
    expect(w).not.toContain("park_rules");
    expect(w).toContain("Your lease");
    // How it reached her, and when — the date in whatever form the reader's
    // locale gives it.
    expect(w).toMatch(/Handed to you [^·]*2027/);
    expect(w).toMatch(/Posted to you [^·]*2026/);
    // Never the database's word for the channel.
    expect(w).not.toMatch(/\bhand\b/);
  });

  it("the agreement card finally opens something", () => {
    const h = html(view({ documents: [LEASE] }));
    expect(h).toContain("Read your lease");
    expect(h).toContain('href="/doc/aaaabbbbccccddddeeeeffff00001111"');
  });

  it("claims nothing when the park has filed nothing — which is every household today", () => {
    const w = words(view({ documents: [] }));
    expect(w).not.toContain("From your park");
    expect(w).not.toContain("Read your lease");
    // And the card it sits beside still says what it does know.
    expect(w).toContain("Your agreement");
  });

  it("says we could not look, rather than that the park filed nothing", () => {
    const w = words(view({ documents: [], documentsFailed: true }));
    expect(w).toContain("From your park");
    expect(w).toContain("couldn't load your documents");
    expect(w).toContain("not a list of nothing");
  });

  it("stays on screen after she has moved out — the lease is still hers", () => {
    // Unlike the maintenance card, which is correctly hidden: she is not owed
    // a live screen about a pad somebody else lives on, but she is owed the
    // agreement she signed.
    const w = words(view({ documents: [LEASE], tenancyEnded: "2027-06-30" }));
    expect(w).toContain("From your park");
    expect(w).toContain("The Haven 2027 lease");
    expect(w).not.toContain("What you reported");
  });

  it("keeps saying whose agreement it is", () => {
    const w = words(view({ documents: [LEASE] }));
    // The courier sentence, the same one the delivery email carries. This card
    // must never read as though LakeLife holds the agreement.
    expect(w).toContain("Your agreement is with the park");
    expect(w).toContain("isn't a party to it");
  });

  it("falls back to a plain noun for a kind it has never heard of", () => {
    // A new `kind` in a later migration must degrade to "Document", never
    // print the raw token at a resident.
    const w = words(view({ documents: [{ ...LEASE, kind: "inspection_report" }] }));
    expect(w).toContain("Document");
    expect(w).not.toContain("inspection_report");
  });
});
