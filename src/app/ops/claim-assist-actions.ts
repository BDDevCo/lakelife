"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assistSays, type AssistResult } from "@/lib/claim-assist-words";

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
