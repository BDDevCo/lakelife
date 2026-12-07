"use server";

import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/lib/supabase/server";
import { assertOps } from "./data";

/**
 * MARK AN ENQUIRY ANSWERED — park (0164) or crew (0205).
 *
 * The card reads only unanswered ones, so this is what stops the list growing
 * forever — an enquiry board that never shrinks is one somebody stops reading,
 * which is the same failure as never having built it, arriving more slowly.
 *
 * It records WHO cleared it. There is one ops account today and that will not
 * always be true, and "who said they had replied to this person" is the
 * question asked when somebody says nobody ever got back to them.
 */
/**
 * THE BODY BOTH ACTIONS SHARE.
 *
 * `table` is a parameter of this PRIVATE helper and never of an exported
 * action: the two public actions below each name their own table in their own
 * source. A server action that takes its target table from its caller is one
 * careless refactor away from taking it from a form, and this one updates
 * rows holding strangers' contact details.
 */
async function markHandled(
  table: "park_enquiries" | "crew_enquiries",
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const me = await assertOps();
  if (!me) return { ok: false, error: "Ops only." };
  if (!id) return { ok: false, error: "Nothing selected." };

  const { data, error } = await createServiceClient()
    .from(table)
    .update({ handled_at: new Date().toISOString(), handled_by: me.id })
    .eq("id", id)
    .is("handled_at", null)   // a second tap loses rather than restamping
    .select("id");

  if (error) return { ok: false, error: "That didn't save — try again." };
  if (!data?.length) return { ok: false, error: "Somebody already picked that one up." };

  revalidatePath("/ops");
  return { ok: true };
}

export async function markEnquiryHandled(id: string): Promise<{ ok: boolean; error?: string }> {
  return markHandled("park_enquiries", id);
}

/**
 * MARK A CREW ENQUIRY ANSWERED (0205).
 *
 * Its own exported action rather than a table argument on the one above, for
 * the reason written over `markHandled`. The stakes are higher on this table
 * than on the park one: there is not one active, non-test crew on the
 * platform, so every unanswered row here is a candidate for the first.
 */
export async function markCrewEnquiryHandled(id: string): Promise<{ ok: boolean; error?: string }> {
  return markHandled("crew_enquiries", id);
}
