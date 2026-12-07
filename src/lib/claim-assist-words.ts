/**
 * THE WORDS THE ASSIST DOOR SAYS, AND THE SHAPE IT RETURNS.
 *
 * These live apart from `claim-assist-actions.ts` because that file is a
 * `"use server"` module, and **every export of one must be an async function**
 * — a sync helper or an exported type there is a build error, not a type error,
 * so neither typecheck nor the test suite catches it. `next build` does, and
 * this project's CI runs typecheck, tests and lint without a build.
 *
 * Same split, and the same reason, as `src/lib/claim-reasons.ts` beside the
 * four claim doors.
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
