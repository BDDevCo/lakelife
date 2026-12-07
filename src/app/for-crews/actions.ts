"use server";

import { createServiceClient } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/env";

/**
 * A SERVICE BUSINESS ASKING ABOUT US.
 *
 * Not a signup, and not because nobody got round to building one. A crew is
 * onboarded by hand: ops types what the crew said on the phone into
 * `crew_setup_proposals` (0181) and NOTHING counts until the crew taps confirm
 * on it themselves. There is no self-serve INSERT on `vendors` anywhere in
 * `src`. A "Join now" button would be a lie about the next step.
 *
 * SERVICE CLIENT, and no client grant. `anon` holding INSERT on a table fed by
 * a public form is how it fills with rubbish, so 0205 revokes everything and
 * this action is the only writer. Same shape as `submitParkEnquiry`, and
 * deliberately a separate action rather than a shared one with a table
 * argument: the validation differs, and a public writer that takes its target
 * table from its caller is one refactor away from taking it from a form.
 */

export interface CrewEnquiryResult {
  ok: boolean;
  error?: string;
}

/** Trim, collapse whitespace, and cap. Null when there is nothing left. */
function tidy(v: FormDataEntryValue | null, max: number): string | null {
  const s = String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  return s.length ? s : null;
}

export async function submitCrewEnquiry(form: FormData): Promise<CrewEnquiryResult> {
  if (!hasSupabaseEnv()) {
    return { ok: false, error: "We can't take that just now. Please email us instead." };
  }

  const name = tidy(form.get("name"), 120);
  const email = tidy(form.get("email"), 200);

  // THE TWO THINGS WITHOUT WHICH THIS IS NOT AN ENQUIRY. Everything else is
  // optional on purpose — including the business name, because a sole
  // operator who has not registered anything yet is exactly who we want to
  // hear from, and a required "company" field turns them away at the door.
  if (!name) return { ok: false, error: "Please add your name so we know who we're talking to." };
  if (!email || !/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(email)) {
    return { ok: false, error: "Please add an email address we can reply to." };
  }

  // HOW MANY PEOPLE — the crew equivalent of the park's lot count, and the one
  // optional number most worth having. A typo must not refuse the whole
  // enquiry, so an unreadable one is dropped rather than argued with. Capped
  // at the same ceiling the CHECK uses, so a long string of digits comes back
  // as a number the database will accept rather than a constraint violation
  // the stranger is shown a generic apology for.
  const sizeRaw = String(form.get("crew_size") ?? "").replace(/[^0-9]/g, "");
  const crewSize = sizeRaw ? Math.min(1000, Number(sizeRaw)) : null;

  const { error } = await createServiceClient().from("crew_enquiries").insert({
    name,
    email,
    phone: tidy(form.get("phone"), 40),
    company: tidy(form.get("company"), 160),
    town: tidy(form.get("town"), 160),
    // IN THEIR WORDS, NOT OUR VOCABULARY. `vendors.service_types` and
    // `service_lakes` are the enforced answers and they are set during
    // onboarding, where somebody can ask a follow-up. Asking a stranger to
    // pick from our list before we have spoken would quietly drop anybody who
    // works water we have not listed — who is precisely the person worth a
    // call.
    works: tidy(form.get("works"), 400),
    waters: tidy(form.get("waters"), 400),
    crew_size: crewSize,
    note: tidy(form.get("note"), 2000),
  });

  if (error) {
    // NEVER "try again" over a constraint that will refuse it again, and never
    // the database's own words to a stranger.
    console.error("[crew enquiry] insert failed:", error);
    return {
      ok: false,
      error: "That didn't send. Please email hello@lakelife.ai and we'll pick it up from there.",
    };
  }

  return { ok: true };
}
