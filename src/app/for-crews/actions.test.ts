import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * THE PUBLIC WRITER, TESTED — which `submitParkEnquiry` never was.
 *
 * This action is reachable by anybody on the internet and it writes a row
 * holding a stranger's name, email and phone. Two things therefore have to
 * hold and neither is visible from reading the page:
 *
 *   IT REFUSES WHAT THE DATABASE WOULD REFUSE. 0205's CHECK constraints reject
 *   an address with no `@` and a negative crew size. If the action let either
 *   through, the stranger would get the generic "that didn't send" apology for
 *   a problem they could have fixed in a second, and the real reason would be
 *   in a server log nobody reads.
 *
 *   IT NEVER HANDS THE DATABASE'S WORDS TO A STRANGER. A failed insert must
 *   come back as a sentence a person can act on, not a Postgres error and not
 *   "try again" over a constraint that will refuse it again.
 */

const captured: { table: string | null; row: Record<string, unknown> | null } = {
  table: null,
  row: null,
};
let insertError: { message: string } | null = null;

vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    from: (table: string) => ({
      insert: (row: Record<string, unknown>) => {
        captured.table = table;
        captured.row = row;
        return { error: insertError };
      },
    }),
  }),
}));

const { submitCrewEnquiry } = await import("./actions");

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};

beforeEach(() => {
  captured.table = null;
  captured.row = null;
  insertError = null;
});

describe("a crew asking about us", () => {
  it("writes to its own table, not the park one", () => {
    // 0205 exists BECAUSE park_enquiries is the wrong shape — "two trucks,
    // docks and lifts" does not fit `lots integer`. Writing here would be
    // silent and would lose the two fields that decide whether to call.
    return submitCrewEnquiry(form({ name: "Josh", email: "josh@example.com" })).then((res) => {
      expect(res.ok).toBe(true);
      expect(captured.table).toBe("crew_enquiries");
    });
  });

  it("takes an enquiry with only a name and an email", async () => {
    // The asymmetry is the design: everything else is optional, including the
    // business name, because a sole operator who has registered nothing yet is
    // exactly who we want to hear from.
    const res = await submitCrewEnquiry(form({ name: "Josh", email: "josh@example.com" }));
    expect(res.ok).toBe(true);
    expect(captured.row).toMatchObject({ name: "Josh", email: "josh@example.com" });
    expect(captured.row?.company).toBeNull();
    expect(captured.row?.crew_size).toBeNull();
  });

  it("refuses what the database would refuse, in words a person can act on", async () => {
    for (const bad of ["", "   ", "not-an-email", "a@b", "@example.com", "josh@"]) {
      const res = await submitCrewEnquiry(form({ name: "Josh", email: bad }));
      expect(res.ok, `"${bad}" was accepted as an address`).toBe(false);
      expect(res.error, `"${bad}" got no sentence`).toMatch(/email/i);
      expect(captured.row, `"${bad}" reached the database`).toBeNull();
    }
    const noName = await submitCrewEnquiry(form({ name: "  ", email: "josh@example.com" }));
    expect(noName.ok).toBe(false);
    expect(noName.error).toMatch(/name/i);
    expect(captured.row).toBeNull();
  });

  it("drops an unreadable crew size rather than refusing the whole enquiry", async () => {
    // A typo in an optional field must never cost us the lead.
    const res = await submitCrewEnquiry(
      form({ name: "Josh", email: "josh@example.com", crew_size: "a few" }),
    );
    expect(res.ok).toBe(true);
    expect(captured.row?.crew_size).toBeNull();
  });

  it("clamps a crew size to what the column accepts", async () => {
    // 0205 CHECKs crew_size between 0 and 1000. Passing 999999 straight
    // through would turn a fat-fingered optional field into a constraint
    // violation and a generic apology.
    const res = await submitCrewEnquiry(
      form({ name: "Josh", email: "josh@example.com", crew_size: "999999" }),
    );
    expect(res.ok).toBe(true);
    expect(captured.row?.crew_size).toBe(1000);
    // And a real one survives untouched.
    await submitCrewEnquiry(form({ name: "Josh", email: "josh@example.com", crew_size: "3" }));
    expect(captured.row?.crew_size).toBe(3);
  });

  it("caps every free-text field at what the column holds", async () => {
    const long = "x".repeat(5000);
    await submitCrewEnquiry(
      form({
        name: long, email: "josh@example.com", phone: long, company: long,
        town: long, works: long, waters: long, note: long,
      }),
    );
    const caps: Record<string, number> = {
      name: 120, phone: 40, company: 160, town: 160, works: 400, waters: 400, note: 2000,
    };
    for (const [field, max] of Object.entries(caps)) {
      expect(String(captured.row?.[field]).length, `${field} was not capped`).toBe(max);
    }
  });

  it("collapses whitespace rather than storing a form's stray newlines", async () => {
    await submitCrewEnquiry(
      form({ name: "  Josh   Green  ", email: " josh@example.com ", works: "docks\n\n  lifts" }),
    );
    expect(captured.row?.name).toBe("Josh Green");
    expect(captured.row?.email).toBe("josh@example.com");
    expect(captured.row?.works).toBe("docks lifts");
  });

  it("never hands a stranger the database's own words", async () => {
    insertError = { message: 'duplicate key value violates unique constraint "x"' };
    const res = await submitCrewEnquiry(form({ name: "Josh", email: "josh@example.com" }));
    expect(res.ok).toBe(false);
    expect(res.error).not.toContain("constraint");
    expect(res.error).not.toContain("duplicate");
    // And it points somewhere that works, rather than saying "try again" over
    // a refusal that will refuse again.
    expect(res.error).toContain("hello@lakelife.ai");
    expect(res.error?.toLowerCase()).not.toContain("try again");
  });
});
