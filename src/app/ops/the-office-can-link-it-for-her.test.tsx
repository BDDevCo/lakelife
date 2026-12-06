import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { assistSays } from "@/lib/claim-assist-words";
import { OpsNotInYet } from "@/components/ops/OpsNotInYet";
import type { NotInYet } from "./claims-data";

/**
 * "RING THEM AND THEY CAN LINK IT FOR YOU" WAS NOT TRUE OF ANYBODY.
 *
 * `park_renters.user_id` has two writers and both take the person from
 * `auth.uid()`. 0128's guard refuses a park member outright and points at
 * `lakelife.ops_claim_override` — a setting NOTHING in the repository ever
 * set. So the household who cannot manage a six-character code had no path,
 * and the park's own owner could not walk the resident path to find out what
 * she would hit, because he is the park member the guard refuses.
 *
 * 0204 built the door. These tests pin the three things that make it a door
 * rather than a function: ops only, every refusal says what to do next, and it
 * is reachable from a list the household in question is actually on.
 *
 * The guard and the override were proved against production inside a
 * rolled-back DO block: refused without it, attached with it, `claimed_at`
 * stamped. That half cannot be re-proved from here — `auth.uid()` is null
 * under the service role — so what is pinned here is the source's promises.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

const MIGRATION = (() => {
  const dir = fileURLToPath(new URL("../../../supabase/migrations/", import.meta.url));
  const name = readdirSync(dir).find((f) => f.startsWith("0204_"));
  return name ? readFileSync(dir + name, "utf8") : "";
})();

const CLAIMS_DATA = readFileSync(
  fileURLToPath(new URL("./claims-data.ts", import.meta.url)),
  "utf8",
);

describe("0204 exists and says what it must", () => {
  it("found the migration", () => {
    // THE SCANNER PROVES ITSELF, or every assertion below is about "".
    expect(MIGRATION).not.toBe("");
    expect(MIGRATION).toContain("ops_claim_park_file_for");
  });

  it("is ops only", () => {
    expect(MIGRATION).toContain("if not public.ll_is_ops() then return 'ops_claim_not_ops'");
  });

  it("opens 0128's guard for exactly one write, and closes it again", () => {
    expect(MIGRATION).toContain("set_config('lakelife.ops_claim_override', 'on', true)");
    expect(MIGRATION).toContain("set_config('lakelife.ops_claim_override', '', true)");
    // `is_local` true on both: a session-level setting would outlive the
    // transaction and leave the guard open behind it.
    expect(MIGRATION).not.toMatch(/set_config\('lakelife\.ops_claim_override',\s*'on',\s*false\)/);
  });

  it("creates no account and sets no password", () => {
    // It resolves an EXISTING account and nothing more. An insert into auth
    // here would be minting an identity for another person.
    expect(MIGRATION).toMatch(/select\s+u\.id\s+into\s+v_target\s+from\s+auth\.users/);
    expect(MIGRATION).not.toMatch(/insert\s+into\s+auth\./i);
    expect(MIGRATION).not.toMatch(/encrypted_password|crypt\(/i);
  });

  it("refuses an address matching none or several, rather than picking one", () => {
    expect(MIGRATION).toContain("'ops_claim_no_account'");
    expect(MIGRATION).toContain("'ops_claim_ambiguous_email'");
  });

  it("is not callable by anon, which is the key in every page bundle", () => {
    expect(MIGRATION).toContain(
      "revoke execute on function public.ops_claim_park_file_for(uuid, text) from public, anon",
    );
  });

  it("records who assisted, which is what makes the column mean anything", () => {
    expect(MIGRATION).toContain("assisted_by_user_id");
    expect(MIGRATION).toMatch(/values\s*\(p_renter_id,\s*v_file\.park_id,\s*'claimed',\s*v_target,\s*v_actor\)/);
  });
});

describe("every refusal the door can return has words that name the next step", () => {
  /** Every `return 'x'` in the migration — the door's whole vocabulary. */
  const outcomes = [...new Set(
    [...MIGRATION.matchAll(/return '([a-z_]+)'/g)].map((m) => m[1]),
  )];

  it("found the vocabulary", () => {
    expect(outcomes.length).toBeGreaterThan(5);
    expect(outcomes).toContain("claimed");
    expect(outcomes).toContain("ops_claim_no_account");
  });

  it.each(outcomes.map((o) => [o]))("%s says something better than the fallback", (outcome) => {
    const said = assistSays(outcome);
    expect(said).not.toBe("That didn't go through.");
    expect(said.length).toBeGreaterThan(20);
  });

  it("the one refusal ops will meet most often tells her how to fix it", () => {
    // No account yet is the common case, and "no account" alone would send
    // ops back to a resident with nothing to say.
    const said = assistSays("ops_claim_no_account");
    expect(said).toContain("create one");
    // And it names the thing that changed today: sign-up needs no mobile.
    expect(said).toContain("no mobile number");
  });

  it("an unknown outcome still says something, rather than rendering blank", () => {
    expect(assistSays("something_from_the_future")).toBe("That didn't go through.");
  });
});

describe("the reader looks for the people the stuck list cannot see", () => {
  it("found getNotInYet", () => {
    expect(CLAIMS_DATA).toContain("export async function getNotInYet");
  });

  it("asks for unclaimed, undeclined households on a live tenancy", () => {
    expect(CLAIMS_DATA).toContain('.is("user_id", null)');
    expect(CLAIMS_DATA).toContain('.is("claim_declined_at", null)');
    expect(CLAIMS_DATA).toContain('.in("status", ["approved", "active"])');
  });

  it("does not require a refusal, which is the whole point", () => {
    const fn = CLAIMS_DATA.slice(CLAIMS_DATA.indexOf("export async function getNotInYet"));
    expect(fn).not.toContain("park_renter_claim_events");
    expect(fn).not.toContain('"refused"');
  });

  it("uses mustRead, so a dropped read cannot read as nobody left", () => {
    const fn = CLAIMS_DATA.slice(CLAIMS_DATA.indexOf("export async function getNotInYet"));
    expect(fn).toContain("mustRead(");
  });
});

// --------------------------------------------------------------------------

const row = (over: Partial<NotInYet> = {}): NotInYet => ({
  renterId: "f1x7-aaaa",
  parkName: "The Haven",
  lotNumber: "14",
  displayName: "Roy Amberg",
  parkEmail: "roy@example.test",
  slipOpen: false,
  ...over,
});

const words = (el: React.ReactElement) =>
  renderToStaticMarkup(el)
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

describe("the card is honest in all three states", () => {
  it("a failed read says the question went unanswered", () => {
    const w = words(<OpsNotInYet rows={[]} checked={false} />);
    expect(w).toContain("couldn't check");
    expect(w).toContain("not because everybody is in");
  });

  it("nobody left says so, and only when it was actually checked", () => {
    const w = words(<OpsNotInYet rows={[]} checked />);
    expect(w).toContain("Nobody.");
    expect(w).toContain("on paper by choice");
  });

  it("names each household by lot, with the control to link her", () => {
    const html = renderToStaticMarkup(
      <OpsNotInYet rows={[row(), row({ renterId: "f1x7-bbbb", lotNumber: "2", displayName: "Dot Lin", parkEmail: null })]} checked />,
    );
    expect(html).toContain("Lot 14");
    expect(html).toContain("Roy Amberg");
    expect(html).toContain("Link it for her");
    const w = words(
      <OpsNotInYet rows={[row({ parkEmail: null })]} checked />,
    );
    // A missing address is said, not left blank — ops would otherwise read the
    // gap as "no email needed".
    expect(w).toContain("no email on the roll");
  });

  it("counts households rather than quoting a percentage", () => {
    const w = words(<OpsNotInYet rows={[row(), row({ renterId: "f1x7-bbbb" })]} checked />);
    expect(w).toContain("2 households aren't on the platform yet");
    expect(w).not.toMatch(/%/);
  });

  it("promises nothing the door cannot do", () => {
    const w = words(<OpsNotInYet rows={[row()]} checked />);
    expect(w).toContain("you can't make one for them");
    expect(w).toContain("never sets a password");
  });
});
