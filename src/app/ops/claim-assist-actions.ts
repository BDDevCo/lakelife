"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/**
 * THE DOOR THE RESIDENT'S OWN SCREEN HAS BEEN PROMISING.
 *
 * "No slip — ring them and they can either print one or link it for you."
 * Printing worked. Linking never existed: `park_renters.user_id` has two
 * writers and both take the person from `auth.uid()`, and 0128's guard refuses
 * a park member outright while naming an override nothing ever set.
 *
 * So the household on lot 14 who cannot manage a QR code and a six-character
 * code had no path at all, and the park's own owner could not even walk the
 * resident path to find out what she would hit.
 *
 * 0204 is the database half. This is the only caller.
 *
 * WHY OPS AND NOT THE PARK OFFICE. A park member attaching an account to a
 * resident file is the shape of the abuse the whole claim design exists to
 * stop — the household becomes reachable, billable and readable by whoever
 * typed the address. Ops is a different trust level with a different log: the
 * assisting account's id goes on the event row, which is what makes a
 * non-null `assisted_by_user_id` mean something.
 */

export interface AssistResult {
  ok: boolean;
  outcome: string;
  message: string;
}

/**
 * What each outcome means, in words ops can act on. Every one of these names
 * the NEXT STEP, because "that didn't work" on a screen somebody reached by
 * picking up the phone to a resident is not an answer.
 */
export function assistSays(outcome: string): string {
  switch (outcome) {
    case "claimed":
      return "Linked — her lot, her bills and her lease are on her account now.";
    case "ops_claim_no_account":
      return "No LakeLife account uses that address yet. She can create one at the sign-in box — it needs an email and a password, and no mobile number — or the park can email her an invite. Then link it here.";
    case "ops_claim_ambiguous_email":
      return "Two accounts share that address, so this won't guess between them. Tell me which and I'll sort it by hand.";
    case "ops_claim_already_set_up":
      return "That household is already on somebody's account. If it's the wrong one, release it first — the log then shows both halves.";
    case "ops_claim_declined":
      return "She told the park she'd rather stay on paper. Nothing is wrong; ask her again before overriding that.";
    case "ops_claim_account_has_a_file":
      return "That account already holds another household at this park, and the resident screen can only show one. Two lots on one login needs the switcher built first.";
    case "ops_claim_no_file":
      return "That household isn't there any more — reload the page.";
    case "ops_claim_no_email":
      return "Type the email address of the account to link.";
    case "ops_claim_not_ops":
      return "Only LakeLife ops can link a file for somebody. A park office prints a fresh slip instead.";
    case "ops_claim_not_signed_in":
      return "Your session has expired — sign in again.";
    default:
      return "That didn't go through.";
  }
}

/**
 * Attach an existing account to an unclaimed park file, on the household's
 * behalf. Reversible with `releaseClaim`, and recorded against the ops account
 * that did it.
 */
export async function opsClaimFileFor(
  renterId: string,
  email: string,
): Promise<AssistResult> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("ops_claim_park_file_for", {
    p_renter_id: renterId,
    p_email: email,
  });

  if (error) {
    // THE REASON, NOT "try again". An RPC that errors here is a fault on our
    // side; a refusal comes back as an outcome string, not an error.
    console.error("[claim assist] rpc failed", error.message);
    return { ok: false, outcome: "rpc_error", message: "Couldn't link that just now." };
  }

  const outcome = String(data ?? "");
  if (outcome !== "claimed") {
    return { ok: false, outcome, message: assistSays(outcome) };
  }

  revalidatePath("/ops");
  // Her own screen changes the moment this lands.
  revalidatePath("/parks/my");
  return { ok: true, outcome, message: assistSays(outcome) };
}
