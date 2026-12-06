# Can anything reach a human in January? — comms audit, 6 December 2026

Read-only audit of one domain: every outbound message the software can send,
whether it would arrive, whether the product tells the truth about it, and what
the office actually needs on 1 January 2027.

Nothing was sent. No migration was applied. No source file was changed. Every
production query was a `SELECT`.

## The one-paragraph answer

**Email works and is proven.** Production holds 71 email receipts, every one
`sandbox = false` and every one `status = 'delivered'`, the most recent today
(6 Dec 2026). The Resend webhook is live, signed, fails closed, and filters out
BD DevCo's traffic by sender domain.

**Text does not work and has not worked for eleven days ago either.** All five
rows in `sms_receipts` carry `status = 'undelivered'`, `error_code = 30034`
(unregistered A2P sender), the most recent **25 November 2026**. Whatever the
Twilio console says, carriers were still dropping our traffic a week and a half
ago. Twilio **Verify** is a different product on a different rail and is
explicitly exempt — Twilio's own error-30034 page lists "Twilio Verify for
verification use cases" as a sender type that is *not* part of A2P 10DLC — so
sign-in codes and the resident opt-in code genuinely do arrive. Messaging does
not.

**January does not need a text.** The rent path is email + paper end to end, and
nothing in the park module reads `phone_verified`. January needs exactly three
things to be deliverable, and two of them are deliverable today: the invite
email, the bill-notice email, and the Supabase **Auth** email that lets a
household create the account the claim requires — which is the one email the
product cannot see, cannot hold, and cannot report on.

**A note on method.** The Twilio MCP available in this session exposes
documentation and API-spec search only, not account reads. I could not confirm
the live brand, campaign, messaging-service or Verify-service state, and I have
not guessed it. What I have instead is better: the carrier's own verdict, in our
own database, dated.

---

## Findings, worst first

### 1. Creating an account still refuses without a mobile number — and the A2P resubmission is about to tell the carrier it doesn't

**Confirmed.**

`src/components/AuthModal.tsx:131-132` refuses to submit the sign-up form
without a mobile, and `:259` labels the field "Mobile — required, we verify by
text". Every one of the ~19 households needs an account: `claim_park_file` is
`revoke execute … from public, anon`
(`supabase/migrations/0129_the_four_doors_and_who_may_knock.sql:280`), so
claiming a lot requires a session, by emailed link or by printed slip.

This is **half of a finding the 6 October readiness doc already raised**
(`docs/platform-readiness-2026-10-06.md:364`, which names both halves:
"Email sign-up refuses without a mobile, then pushes her to /verify, whose only
forward controls are…"). The `/verify` half was fixed — `Skip for now` is at
`src/components/VerifyPanel.tsx:228` with honest copy. **The sign-up half was
not.** Report it as open, not fixed.

It compounds. `docs/a2p-resubmission.md` is the text to be pasted into the
campaign's Message-flow box, and it says: *"Account creation offers an explicit
'Skip for now', so an account can be created and used with no mobile number at
all."* That is false at the first step, and it is false in the exact direction
the campaign was rejected for on 4 October: *"consent cannot be a required
condition for service or transaction completion… create an account."* A reviewer
who tests sign-up finds a required mobile field labelled "we verify by text".
Filing it as written risks a second rejection and another 10–15 business-day
carrier queue.

Who gets hurt: a Haven resident following her invite link, who cannot create an
account without giving a mobile she may not have; and the campaign, which may be
rejected again for a claim we could have made true first.

**Blocks 1 January** (resident onboarding, with a workaround below) **and blocks
texting indefinitely.**

Workaround that exists today: Google/Apple sign-in (`ssoSignIn`,
`src/components/AuthModal.tsx:106-127`) has **no** mobile check and verifies the
email in one tap, and it carries `dest` so an invite link survives it. With a
printed slip the claim matches park + lot + code, not the address, so any
account works.

Fix in one sentence: make the mobile field optional on sign-up (the flag it
feeds is read only by the three booking paths), then re-read the resubmission
text against the screen before filing.

---

### 2. The one email January cannot do without is the one email the product cannot see

**Confirmed** that it bypasses everything. **Suspected** on the rate limit —
what would settle it: the Supabase Dashboard → Authentication → Emails (is a
custom SMTP provider configured?) and → Rate Limits (emails per hour).

Two email paths do not go through `sendEmail`:

- `src/components/AuthModal.tsx:136` — `supabase.auth.signUp(...)`, the
  "confirm your email" message. Confirmation is **on** in production: of eight
  `auth.users`, one (`blochert@bddev.co`) has `confirmation_sent_at` 16 Aug 2026
  and `email_confirmed_at` a day later; the other seven were created service-side
  with `email_confirmed_at = created_at`.
- `src/components/AuthModal.tsx:92` — `resetPasswordForEmail(...)`. Seven users
  carry a `recovery_sent_at`, so this path has been exercised.

Both are sent by Supabase Auth, which means that for these messages:

- `parks.notices_held_at` is **not** checked (the hold lives inside the two
  transports and nowhere else — `src/lib/notice-hold.ts:13-18`);
- the fixture gate and `worldActionRefusal("send")` do not apply, so a preview
  deployment can send them;
- **no `email_receipts` row is written** (`src/lib/email-receipts.ts:55` is the
  sole writer, reached only from `sendEmail`), so `/ops` email health, the
  nightly digest's email section and `emailDeliveryReport` are all blind to
  them;
- a failure is surfaced to nobody but the person clicking.

Who gets hurt: the office, on 1 January, onboarding nineteen households in one
sitting. If the project is on Supabase's built-in email service rather than a
custom SMTP provider, auth email is rate-limited per hour and intended for
testing only — the nineteenth household's confirmation simply never arrives, and
there is no screen anywhere that would say so.

**Blocks 1 January** if the rate limit is the built-in one; harmless if custom
SMTP is configured. Worth twenty minutes to check before the roll is loaded.

Fix in one sentence: confirm custom SMTP and the auth rate limit in the Supabase
dashboard, and prefer Google/Apple sign-in or a printed slip for the January
sitting so no household's entry depends on an auth email.

---

### 3. A bill notice that bounces is recorded as "told", for ever

**Confirmed.**

`src/app/park/bill-notice-actions.ts:191-195` writes
`outcome: "sent"` the moment Resend **accepts** the message. `park_reminders`
has no message id — verified live, eleven columns:
`id, park_id, charge_id, party, channel, outcome, reason, body, sent_at, sent_by, kind`
— so no delivery verdict can ever be joined back to it.

Then the row becomes permanent:

- `alreadyNotified` reads `.in("outcome", ["sent", "printed"])`
  (`src/app/park/notice-context.ts:125`) and excludes that charge from every
  later run;
- the partial unique index makes it durable —
  `supabase/migrations/0192_telling_them_and_chasing_them_are_not_the_same_act.sql:63-65`,
  `where outcome = any (array['sent','printed'])`.

The bounce does land in `email_receipts` (the notice passes
`about: { kind: "bill raised", parkId }`), but `emailDeliveryReport` selects
`created_at, status, status_at, error_code, error_text` only
(`src/lib/email-delivery.ts:164`) — not `to_email`, not `kind`, not `park_id`.
So the ops panel can say "1 came back refused: mailbox does not exist" and
nothing anywhere can say which household, and the park owner's screen never sees
it at all.

Who gets hurt: a household whose address was transcribed from the seller's
spreadsheet. She never learns her rent is due, the office's screen says she was
told, and she cannot be re-notified for that month by any button.

**Blocks 1 January.**

Fix in one sentence: store the Resend message id on the `park_reminders` row and
let a `bounced`/`failed` verdict demote `outcome` out of the "told" set so the
charge becomes eligible again, with the household named on the Rent screen.

---

### 4. A send Resend refuses leaves no row anywhere, and the health panel goes on saying "delivered"

**Confirmed.**

`src/lib/email.ts:178-191` returns on a non-2xx **before**
`recordEmailAttempt` (reached only at `:216`, and only when a message id came
back). The file says so itself: *"WHICH MEANS THIS CLASS OF FAILURE IS INVISIBLE
TO THE RECEIPTS TABLE: a suppressed recipient, an unverified sending domain, a
rate limit."* `src/lib/email-receipts.ts:40-44` repeats it.

The consequence is in the panel, not the comment. Every state
`src/app/ops/email-health.ts:65-77` can report is a judgement about rows that
exist: `nothing-filed`, `no-verdicts`, `none-delivered`, `delivered`. Ten
accepted and fifty refused reads as `attempted: 10`, verdicts on all ten, and
the healthy "delivered" line. The nightly digest's email section has the same
shape (`src/lib/digest-render.ts:504, 508, 520`): its alarms fire on
`attempted === 0`, `verdicts === 0` and `delivered === 0`, never on a refusal
that never became a row. `week.failed` counts bounces reported by webhook, not
door refusals.

`sendSms` is better here: it files the receipt **before** judging the status
(`src/lib/sms.ts:176`) and reports an immediately-final Twilio status as a
failure (`:189-198`). Only a `create` that throws writes nothing.

Who gets hurt: the office, in exactly the shape of the July–August outage — a
green panel over a channel that is dropping mail.

**Blocks neither**, but it is the monitoring hole that would hide finding 3.

Fix in one sentence: file a receipt row for a refused send too (a synthetic key
plus a `refused` status that the delivery-rate maths excludes), so the count of
attempts is the count of attempts.

---

### 5. "Printed" means a print dialog opened, not that anybody was told

**Confirmed.**

`printNoticeSheets` (`src/components/ParkRent.tsx:483-507`) returns `true` as
soon as `window.open` succeeds and `w.print()` has been called. A cancelled
dialog, an empty paper tray, or closing the tab all return `true` →
`setPrinted(true)` → the "Tell them" button is enabled
(`:605`) → every paper household is logged `outcome: "printed"`
(`src/app/park/bill-notice-actions.ts:200-206`;
`src/app/park/reminder-actions.ts:204`), which counts as told and is made
permanent by the same 0192 index as finding 3.

The design note above it is explicit that this must not happen — *"If printing
were optional the software would quietly log 'reminded' for people nobody ever
told"* (`:468-473`) — and the on-screen sentence asserts it: *"they're logged as
told, so the sheet has to exist"* (`:615`). The browser cannot tell us a sheet
exists.

This is the **default** path for The Haven in January, not an edge case. The
importer files every imported household with `contact_pref: "paper"`
(`src/app/park/import-actions.ts:823`), and `channelFor` treats the preference
as an instruction — *"Somebody who asked for paper gets paper even if we hold an
email address"* (`src/app/park/reminder-helpers.ts:136-137`). So unless the
office edits each household's channel after the import, `toSend` is 0 and
`toPrint` is 18.

Second, smaller edge: the print sheet is built from the **preview** plan held in
the client, while `sendBillNotices` re-loads the plan server-side. If the two
differ, a row can be logged `printed` that was never on the sheet.

Who gets hurt: eighteen households logged as told, from a dialog somebody
dismissed.

**Blocks 1 January.**

Fix in one sentence: make the office confirm the sheet is in hand ("I've printed
and checked these") rather than inferring it from `window.print()`, and key the
logged rows to the plan that was actually printed.

---

### 6. The only unattended renter-facing message can never reach anyone, and reports nothing

**Confirmed** — code, comment and test all agree, which is the expensive shape.

`remindExpiringStays` (`src/lib/automation.ts:5078`, nightly cron
`src/app/api/cron/nightly/route.ts:124`) is the single park-renter-facing send
on any cron path. Its gate, `src/lib/automation.ts:5190-5196`:

```
const phone = renter?.mobile_e164 as string | undefined;
if (
  !phone ||
  renter?.contact_pref !== "sms" ||
  !renter?.mobile_verified_at ||
  !renter?.sms_consent_operational_at
) continue;
```

Two independent reasons it can never fire:

1. **`contact_pref === 'sms'` has no writer.** Nothing in the codebase writes
   `'sms'` — the importer writes `'paper'`
   (`src/app/park/import-actions.ts:823`), the apply flow writes `'email'`
   (`src/app/parks/apply-actions.ts:238`), and the consent writer
   (`src/app/parks/consent-actions.ts:155-165`) sets the two consent columns and
   `mobile_e164` but **never touches `contact_pref`**. Migration
   `0141_nothing_goes_out_until_he_says.sql:16` states this as fact, and
   `src/lib/nothing-reaches-a-renter.test.ts:76` pins it.
2. **The `continue` is before the email door.** The notify at `:5275` passes
   both `phone` and `email`, and the comment at `:5269-5274` says the email arm
   was added precisely because *"on text alone it has reached nobody since
   July"* — but a household with an email and no SMS consent never reaches that
   line. This is the identical shape that was found and fixed for the
   night-before reminder: *"`if (!phone) continue` dropped email-only owners
   BEFORE either channel"* (`src/lib/the-reminder-that-reached-nobody.test.ts:13`).
   And it is pinned shut: `src/lib/successor-row.test.ts:1754-1760`, "the consent
   gate still sits in front of all of it", asserts `reminded === 0` and zero
   sends when consent is null.

Third, the silence. The `continue` increments no counter — not `reminded`, not
`unreached`, not `refused`, and nothing goes into `skipped` — so the function
returns all zeros, and `noteSkips("extendReminders")`
(`src/app/api/cron/nightly/route.ts:192`) carries nothing to the digest.
`src/lib/digest-render.ts` contains no mention of extend reminders at all.

Who gets hurt: on about 18 January 2027, nineteen households whose
month-to-month agreement ends 1 February are asked nothing, by any channel, and
the digest says nothing was skipped.

**Blocks the first renewal cycle (18 Jan – 1 Feb), not the 1 January rent run.**
There is a real fallback: `renewalsDue` is rendered on the owner's Today screen
(`src/app/park/today/page.tsx:35`), so the agreements to write are on screen even
though nobody is asked.

Fix in one sentence: split the one branch into two orthogonal facts — SMS
consent decides whether the *phone* is passed, not whether the household is in
the audience — and count what the gate refused so the digest can say it.

---

### 7. The hold only knows people who are rows in `park_renters`, and that table is empty

**Confirmed.**

`recipientIsHeld` (`src/lib/notice-hold.ts:80-89`) asks one question: is this
address or number on a `park_renters` row whose park has a non-null
`notices_held_at`? Live on production:

| | |
|---|---|
| `parks` | one row, The Haven, `active = false` |
| `notices_held_at` | `2026-08-26 04:14:20+00` |
| `notices_held_reason` | "Held on setup — lift it when the roll is loaded and the leases are executed." |
| `cutover_date` | `2027-01-01` |
| `park_renters` | **0 rows** |

Two consequences:

1. **Today the hold protects nobody**, because there is nobody in the table to
   protect. That is fine — it is also why it has never been exercised against a
   real household, so 1 January is its first live test.
2. **Any resident-facing send keyed on `users.email` rather than
   `park_renters.email` escapes it.** Two such paths exist today: the two
   Supabase Auth emails in finding 2, and `sendWelcomeEmail`
   (`src/app/profile/email-actions.ts:99`), which emails the signed-in user's
   auth address — not necessarily the roll address the hold knows.

**Blocks neither**, but it is the hold's blind spot and worth closing before the
roll lands rather than after.

Fix in one sentence: also match the recipient against `users.email` for accounts
joined to a held park's `park_renters` row, so a resident who signed up with a
different address is covered too.

---

### 8. A preview deployment can still send a text

**Confirmed.**

`worldActionRefusal` has exactly six call sites —
`src/lib/email.ts:106`, `src/lib/sms.ts:85`, `src/app/api/cron/auth.ts:20`,
`src/lib/charge-gate.ts:80`, `src/lib/mercury.ts:97`,
`src/app/parks/processor-actions.ts:448`. The Twilio **Verify** path is not among
them:

- `src/app/api/verify/start/route.ts:66-73` — `verifications.create` with no
  deployment guard;
- `src/app/parks/consent-actions.ts:103-107` — `startTextOptIn`, same.

Both hold the live Twilio credentials on a preview deploy (`TWILIO_*` are scoped
`["production","preview"]`, `src/lib/deployment.ts:14`), and Verify is the one
Twilio product that actually delivers — so this is the only send from a branch
deploy that rings a real handset. Both paths do have the reserved-number guard
and the rate gate, so it needs a signed-in session and a real number.

**Blocks neither.**

Fix in one sentence: add `worldActionRefusal("send")` to both Verify entry
points, above the rate gate.

---

### 9. The copy sweep's last three phrases are never checked against the tree

**Confirmed, and proven two ways.**

`src/lib/no-screen-promises-a-text.test.ts` is otherwise one of the better
guards in the repo: it strips comments, normalises `&apos;` and line wrap, proves
it catches four sentences that really shipped, proves `stripComments` is doing
something, keeps the allow-list honest, and collapses the condition the other way
to show it does not ban the subject of texting.

But the tree scan runs too early. `const guilty = FILES.map(...)` sits inside the
`describe("no screen, message body or token page promises a text")` callback,
which executes during collection — and `PROMISED.push("will text as soon", "will
text when", "text as soon as")` is a top-level statement **after** that block. So
the three phrases that were added *because they had shipped undetected*
(`automation.ts:2826`, "and will text as soon as it's set") are proven only
against a hard-coded sample string in the test below them, and never looked for
in `src` at all.

Proof: a node harness reproducing the order prints
`describe-body:scan | guilty computed with 1 phrases | after push: 3`, and the
real file passes 7/7 (`npx vitest run src/lib/no-screen-promises-a-text.test.ts`).

Nothing is live — a literal grep for all three phrases across non-test `src`
returns nothing, so the sentence was genuinely removed. The guard that would
catch it coming back is inert.

**Blocks neither.**

Fix in one sentence: move the three phrases into the `PROMISED` array literal so
they are in the list before the scan runs.

---

### 10. "Paged" is stamped whether or not anybody was paged

**Confirmed.**

`src/lib/message-triage.ts:128` sets `pagedAt = new Date().toISOString()` after
`Promise.all(oncall.map(p => notify(...)))`, without reading a single
`reached`. The catch below claims the opposite — *"The row is still marked
`emergency` with a null `paged_at`, which is the signal that nobody was
reached"* (`:131-133`) — which is true only for a thrown read, never for a failed
send. `messages.paged_at` therefore says somebody was paged on a night nobody
was.

The audience has the second half of the bug: the query filters
`.not("phone", "is", null)` (`:99-103`), so an ops account with an email and no
mobile is excluded from an **emergency** page entirely. Four other ops audiences
were widened off the phone column for exactly this reason
(`src/lib/refund-core.ts:233`, `src/lib/automation.ts:1703`, `:3760`,
`src/app/approvals/actions.ts`); this one was not. Today production holds one
ops account and it does have a phone, so the audience is 1 and the email arm
carries it.

**Blocks neither** — there are no customers sending messages yet.

Fix in one sentence: stamp `paged_at` only when at least one `notify` returned
`reached`, and drop the `.not("phone","is",null)` filter so an email-only ops
account is still paged.

---

### 11. The code's own account of A2P contradicts itself, and the live rejection is still 30034

**Confirmed** (the contradiction, and the live 30034). **Suspected** on the
current console state — what would settle it: read the Twilio console, or give
this session an MCP that can retrieve TrustHub resources.

The repository says two different things:

- `src/lib/sms.ts:100-128` and `docs/a2p-registration.md`: *"THE CAMPAIGN DOES
  NOT EXIST… The console still offers 'Create campaign'"*, as of 30 Sep 2026.
- `docs/a2p-resubmission.md`: campaign **`CMb9ca180daa1e8859869c18d53725e21c`**,
  **rejected 4 Oct 2026**, brand `BNc2b2d71ac…` still approved — "an
  edit-and-resubmit, not a fresh start".

The second is newer and the first is what a developer reads in the sender itself.
What is not in dispute is the carrier's answer: all five `sms_receipts` rows are
`status = 'undelivered'`, `accepted_status = 'queued'`, `error_code = '30034'`,
most recent **25 November 2026**.

What is still missing, and who must do it — **all of it is Brendon, none of it is
code**:

1. Paste the Message-flow block from `docs/a2p-resubmission.md` into the rejected
   campaign and resubmit (the links to `/sms`, `/privacy` and `/terms` travel
   inside that box; there is no separate opt-in-URL field). **First make
   finding 1 true**, or the block contains a false claim about the thing the
   campaign was rejected for.
2. Wait out the carrier queue (Twilio's own docs: up to 5 business days for
   standard use cases, escalate after 10).
3. Attach the approved campaign to a Messaging Service, and put the +1 260
   number in that service's Sender Pool. Twilio's docs are explicit that a
   Messaging Service can be linked to only one campaign at a time, and that
   numbers must be in the Sender Pool **before** submission.
4. Set `TWILIO_MESSAGING_SERVICE_SID` in Vercel (Production) and redeploy.
5. Set the brand's status-callback URL, which is still empty, so the next
   status change is heard rather than remembered.

One stale line to correct while you are in there:
`docs/a2p-registration.md` closes by saying *"`/api/verify/start` … still lacks
the reserved-number guard"*. It has it —
`src/app/api/verify/start/route.ts:38`, `phoneRefusal(e164)`.

**Blocks neither 1 January nor closing.** It blocks every text, indefinitely,
and January does not need one.

---

### 12. A resident invite whose text was refused reads as a clean success

**Confirmed.**

`src/app/parks/invite-actions.ts:214` is the only report of a refused text:
`console.warn`. The success sentence (`:282-292`) appends a text clause in
exactly two cases — `textQueued` true, or `channels.smsHold` non-null (meaning
`planChannels` declined to *try*). A text that **was** attempted and refused
leaves `smsHold === null` and `textQueued === false`, so the office reads a bare
`"Emailed x@y."` and `InviteResult` has no field to carry the failure. In the
bulk path the only effect is that `texted` fails to increment (`:408`), so
`"18 emailed"` prints where `"18 emailed (18 also sent a text)"` would have.

The contrast is what makes it a finding: the **email** arm of the same function
is handled impeccably — a failure unwinds the invite stamp so the roll cannot
show "Emailed" for a household nobody wrote to (`:236-244`), returns
`emailFailed: whyItDidntGo(sent.error)`, and the bulk caller buckets refusals
into "needs a slip" versus "held, lift it in Park setup" via `isHoldRefusal`
(`:414`), which `src/components/InviteEveryone.tsx:51-92` renders as two separate
lists with the right advice on each.

Low harm today because `planChannels` keeps the SMS door shut unless
`mobile_verified_at` **and** `sms_consent_operational_at` are both set
(`src/lib/invite-channels.ts:66-74`), and nothing writes either for an imported
household.

**Blocks neither.**

Fix in one sentence: add a `textFailed` field alongside `emailFailed` and say the
same sentence about it.

---

## What I checked and found sound

Each of these was read as code, not taken from a comment.

- **The hold is in the right place.** `notices_held_at` is checked inside
  `sendEmail` (`src/lib/email.ts:143`) and `sendSms` (`src/lib/sms.ts:144`) and
  nowhere else, deliberately — *"a guard each of them has to remember is a guard
  the next one forgets"*. It **fails closed**, including on a read error
  (`src/lib/notice-hold.ts:91-105`), and it checks **both** phone columns so a
  number the office wrote down is covered too. Within the two transports there
  is no bypass: `api.resend.com` is fetched from exactly one place
  (`src/lib/email.ts:161`) and `messages.create` is called from exactly one
  (`src/lib/sms.ts:161`). The only senders outside them are Twilio Verify
  (finding 8) and Supabase Auth (finding 2).
- **Nothing fires when the hold lifts.** There is no outbox, notice queue or
  backlog table anywhere in `src` or `supabase/migrations`; every path
  re-evaluates live state on its next run or next click. `runParkNightly`
  (`src/lib/park-machine.ts:275`) raises bills and sends nothing. The only
  unattended renter-facing send is `remindExpiringStays`, which cannot fire at
  all (finding 6). So lifting the hold on 1 January sends **nothing** in the
  first minute, the first hour or the first night. The next thing a household
  hears is a button somebody presses.
- **A blocked notice is retried, not lost.** `alreadyNotified` reads only
  `('sent','printed')` and the 0192 unique index is partial on the same two, so a
  hold refusal is logged `outcome: 'failed'` and the charge is planned again on
  the next click. `0071_rent_reminders.sql:66-68` states the intent. The refusal
  sentence is preserved verbatim rather than rewritten as a bad address
  (`whyItDidntGo` / `isHoldRefusal`, `src/app/park/reminder-helpers.ts:365-384`).
- **Sent and opened never agree, by construction.** The Resend webhook drops
  `opened`/`clicked` without touching a row and without logging who read what
  (`src/app/api/resend/webhook/route.ts:109-119, 199-201`).
- **The Resend webhook is the best-built door in this domain.** It fails closed
  before the body is read when either dial is unset (`:139-146`), rejects a
  missing or mismatched signature with a named log line, applies the replay
  window only where the scheme signs a timestamp, compares digests in constant
  time, reads the **message** id and never the delivery's, and solves the shared
  account honestly: `isOurSender` drops BD DevCo's events quietly while keeping
  the "we hold no receipt for this" warning loud for ours — and fails *towards*
  noise when the sender is absent (`:398-420`, `:204-230`).
- **The Twilio status callback is signed and fails closed**
  (`src/app/api/twilio/status/route.ts:97-142`, `twilio.validateRequest` over
  every parameter). And it is demonstrably working: the 30034 verdicts in
  `sms_receipts` arrived through it.
- **Consent has exactly one writer and it is the resident's own.**
  `confirmTextOptIn` (`src/app/parks/consent-actions.ts:129-174`) writes
  `mobile_e164`, `mobile_verified_at`, `sms_consent_operational_at` and
  `sms_consent_text` in one update, only after Twilio Verify returns `approved`,
  scoped by `myFile()` to the signed-in user's own row (`user_id = auth.uid()`,
  `:57-62`) with no renter id on the wire. The snapshot is pinned to one constant
  (`smsConsentText`, `src/lib/sms-consent.ts`). Withdrawal is one tap and clears
  consent and the sentence (`stopTexts`, `:184-201`). A grep for every writer of
  those columns finds this file and two triggers that **clear** them — 0134 on
  file release, 0136 when the number changes. Nothing in the importer or any
  office action sets consent as a side effect.
- **The paper fallback is real and enforced.** I expected this to be the hole and
  it is not: `printNoticeSheets` builds one page per household with the body
  escaped through `lib/html-safe`, and both the bill run and the chase run
  **disable** the send button until it has been called
  (`src/components/ParkRent.tsx:605`, `:801`). (What "printed" proves is
  finding 5; that a sheet exists at all is sound.) The callerless
  `printableNotices` (`src/app/park/reminder-actions.ts:355`) is a dead
  duplicate, not a missing fallback — the live print path is client-side.
- **`/verify` has an honest way past.** "Skip for now"
  (`src/components/VerifyPanel.tsx:228`) plus *"Texts are optional and you can
  carry on without them. You'll be asked again before you book work, which is
  the one thing that needs a verified number."* True: `phone_verified` is read
  only by `src/app/book/page.tsx:60`, `src/app/book/actions.ts:366` and
  `src/app/book/storage/actions.ts:62`, and the booking gate is **server**-side,
  so rule 5 is enforced where the rule actually scopes it. Nothing in
  `src/app/park/**` or `src/app/parks/**` reads it.
- **`/ops/texting` is honest about the five ways nothing arrives.**
  `src/app/ops/texting-setup.ts` separates Verify from Messaging
  (`hasTwilioVerifyEnv` vs `hasTwilioMessagingEnv` — the single predicate that
  hid the original outage is now two), names missing variables **by name and
  never by value**, flags `bareNumberOnly` as its own state, asks
  `statusCallbackUrl()` (the same helper the sender uses, not a second reading of
  the rule), and distinguishes "a park is holding notices" from a broken
  transport — with `holds.failed` so a refused read is never rendered as "no park
  is holding".
- **The public opt-in evidence exists and is logged-out reachable.**
  `src/app/sms/page.tsx` renders the consent card itself — a disabled, unticked
  example checkbox carrying the exact sentence from `lib/sms-consent.ts`, labelled
  as an example, with the Terms and Privacy links under it.
- **The resident's cash claim is not reliant on an email.**
  `tellTheOffice` (`src/app/parks/pay-actions.ts:500-570`) does discard its
  `sendEmail` result — but the claim is surfaced on the owner's Today card and in
  the Rent summary (`src/app/park/today-helpers.ts:306`,
  `src/app/park/ledger-helpers.ts:782`), so the email is the courtesy its own
  comment says it is. Not a finding.
- **One 6 Oct finding is genuinely fixed:** *"Nothing ever tells a resident a
  bill exists"* (`docs/platform-readiness-2026-10-06.md:369`). 0192 and
  `sendBillNotices` added the "Tell them their bill is ready" run, which is
  distinct from the overdue chase and keyed apart in the index.
- **HTML escaping: nothing new escaped the sweep.** Every body I read on the
  January paths interpolates through `html` / `asHtml` / `escapeHtml` from
  `lib/html-safe`, including the client-side print sheet (whose local
  three-character escaper was replaced with the shared one).

---

## The honest inventory

Derived from the code. Every `sendEmail(`, `sendSms(` and `notify(` call site in
`src`. "Delivers today?" assumes production as it is on 6 Dec 2026: email from
`noreply@lakelife.ai` proven delivering, SMS dropped with 30034, The Haven
holding notices, `park_renters` empty, five of eight user accounts
`is_fixture = true`, one real ops mailbox.

`notify()` sends on **both** doors and returns `reached` if either took the
message — so a `notify` row's SMS arm is dead today and its email arm is live.

### Park, resident and park-owner paths — the January surface

| # | file:line | Trigger | Ch | Reaches | Delivers today? | On failure | Needed in Jan? |
|---|---|---|---|---|---|---|---|
| 1 | `park/bill-notice-actions.ts:169` | "Tell them" on `/park/rent` (`ParkRent.tsx:540`) | email | resident, `park_renters.email` | **Held** → will deliver once the hold lifts | `failed[]` + `park_reminders(outcome:'failed')` + toast | **YES — the core one** |
| 2 | `park/reminder-actions.ts:165` | "Remind the late ones" (`ParkRent.tsx:806`) | email | resident, `park_renters.email` | Held → then yes | same | Yes, from ~5 Jan |
| 3 | `park/reminder-actions.ts:257` | same click, owner digest | email | other park owners, `users.email` | Yes | counted only; error string discarded; unlabelled | No (one owner) |
| 4 | `parks/invite-actions.ts:177` | `ClaimSlip.tsx:72` / `InviteEveryone.tsx:40` | email | resident, `park_renters.email` | Held → then yes | unwinds the invite stamp, `emailFailed`, bucketed held vs needs-slip | **YES** |
| 5 | `parks/invite-actions.ts:193` | same | **sms** | resident, `mobile_e164` | **No** (30034) — and the door is shut anyway, no writer for the two consent columns on an imported row | `console.warn` only (finding 12) | No |
| 6 | `park/ledger-actions.ts:1270` | `ParkReceipt.tsx:85` | email | resident, address passed in | Held → then yes | returns `{ok:false, error}` | Yes, after payment |
| 7 | `park/document-actions.ts:381` | `ParkDocuments.tsx:189/214` | email | resident, `park_renters.email` | Held → then yes | `failed[]` with "Nothing was logged." | Yes — lease delivery |
| 8 | `park/handoff-actions.ts:175` | `ParkPeople.tsx:43` | email | incoming co-manager, typed address | Yes (not a renter → not held) | `ok:true` with the failure in `signal` | No |
| 9 | `park/handoff-actions.ts:232` | `ParkPeople.tsx:207` resend | email | same | Yes | `{ok:false}`, raw error (no `whyItDidntGo`) | No |
| 10 | `parks/pay-actions.ts:560` | resident taps "I paid" (`IPaidForm.tsx:64`) | email | every park owner, `users.email` | Yes | **discarded**; the screen carries it instead | No (screen suffices) |
| 11 | `parks/processor-actions.ts:524` | `ParkMerchantApplication.tsx:91` | both | ops | email yes / sms no | discarded in a swallowing try/catch | No |
| 12 | `park/crew-actions.ts:160` | `ParkInviteCrew.tsx:41` | email | crew, `vendors.invite_email` | Yes | `ok:true` + warning naming the error | No |
| 13 | `profile/email-actions.ts:99` | `ProfileWizard.tsx:435` | email | the signed-in user, **auth** email | Yes — **not covered by the hold** (finding 7) | returned; wizard renders it | No |
| 14 | `lib/automation.ts:5275` | **nightly cron** `extendReminders` | both | resident, `park_renters` | **Unreachable** — finding 6 | releases the claim stamp so it is asked again | Feb, not Jan |
| 15 | `lib/automation.ts:5024` | **nightly cron**, last step | email | ops, `users.email` | Yes (one mailbox) | `undelivered[]` → cron HTTP response only | Useful, not required |
| — | `AuthModal.tsx:136` | sign-up | email | the new account holder | **Supabase Auth, outside all of this** | nothing anywhere | **YES** (finding 2) |
| — | `AuthModal.tsx:92` | "Forgot password?" | email | same | Supabase Auth | toast only | Likely |
| — | `verify/start/route.ts:73`, `consent-actions.ts:107` | resident/owner asks for a code | **sms via Verify** | the number typed in | **Yes** — Verify is exempt from A2P | 502 / honest sentence, incl. landline | Optional in Jan |

Token landing pages (`/a`, `/c`, `/d`, `/x`, `/use`, `/doc`, `/paid`, `/fix`)
send nothing — verified by recursive grep over all eight.

### Service-side paths — the rest of the product

Grouped by enclosing function; every one of these has an audience of **zero real
people** today (no households → no properties → no jobs; every vendor and crew
row is `is_fixture = true`, so both transports refuse them at the fixture gate),
except the ops rows, which reach one mailbox.

| Area | Call sites | Ch | Reaches | Delivers today? | Result handled? |
|---|---|---|---|---|---|
| Booking confirmations | `book/actions.ts:855, 886`; `book/storage/actions.ts:265, 275` | sms + email, each behind its own `notification_prefs` channel | homeowner | email yes / sms no | **`void`** both arms |
| Crew dispatch & rush blast | `book/actions.ts:301`; `book/dispatch.ts:1160`; `ops/actions.ts:259, 289` | both | crew, homeowner | fixture-refused | awaited, discarded |
| Contractor / customer imports | `book/contractor-actions.ts:200`; `vendor/import-actions.ts:265`; `ops/crews-invite.ts:549` | email | invitee | yes | **surfaced** on screen (the three best-handled sends in the product) |
| Add-ons (ask, quote, decline, accept, repeat) | `addons/actions.ts:354, 417, 467, 592, 633, 846` | both | crew, homeowner | fixture-refused | awaited, discarded |
| Approvals / margin floor | `approvals/actions.ts:712, 778` | both | ops, crew | ops email yes | `console.error` if nobody reached |
| Cancellations & tips | `requests/actions.ts:433, 455, 1013` | both / email | crew, homeowner | fixture-refused | discarded / `void` |
| Job lifecycle (done, flag, no-show, release, claim) | `vendor/actions.ts:360, 592, 604, 780, 1071`; `vendor/open-actions.ts:583` | both, pref-gated | homeowner | email yes / sms no | `:1071` surfaced; rest `void` or discarded |
| Crew bank & payouts | `vendor/bank-actions.ts:113, 303, 333`; `ops/mercury-actions.ts:174`; `automation.ts:2353, 4141` | both / email | crew, ops | fixture-refused | discarded; `:303` logs only |
| Truck enrolment | `vendor/trucks-actions.ts:326, 386` | **SMS-only** — `crew_units.phone`, no inbox exists | the truck cab | **No, by construction** | discarded |
| Disputes & verdicts | `disputes.ts:261, 292, 346, 701, 1012`; `job-verdict.ts:123` | both | homeowner, crew | fixture-refused | `:701` returned; rest **`void`** |
| Refunds | `refund-core.ts:236, 280, 300` | both | ops, homeowner, crew | ops email yes | **`void`** |
| Emergency ops page | `message-triage.ts:123` | both, audience phone-gated | ops on-call | email yes | discarded; `paged_at` stamped anyway (finding 10) |
| Nightly: routes, no-shows, dispatch, reminders, waitlist, expiry, rush, lake standing, autopilot, spring, overstay, gap SLA | `automation.ts:355, 430, 446, 1469, 1496, 1648, 1714, 1814, 2713, 2834, 2877, 2920, 3012, 3093, 3170, 3381, 3767, 3841, 3926, 4615` | both | crew, homeowner, ops | audience 0 / fixture-refused | most collect `told.note` into `skipped[]` → nightly digest |
| Nightly: receipts, nudges, COI, referral payouts, fill-in digest | `automation.ts:1026, 1102, 2426, 2646, 3501, 4379` | email | homeowner, crew | audience 0 | **`void` + counter incremented anyway** — except `4379`, which withholds its cooldown row on failure |
| Ops alarms | `automation.ts:520, 547, 612, 707, 728` | email | ops, homeowner | yes (one mailbox) | tallied; `console.error` when nobody reached |

Two patterns worth naming, because they will matter when there are real people:

- **A refused send that still spends its one chance.** `runNudges`
  (`automation.ts:2426`) writes the `nudge_log` cooldown row immediately after a
  `void sendEmail`, and `overstayNotices` (`:3926`) and
  `generateAutopilotProposals` (`:3381`) increment their counters
  unconditionally. `sendSeasonalPullReminders` (`:3501`) is the sharpest case:
  `void sendEmail` then `emailed++`, with no `skipped` entry, so the seasonal
  route's own `alertOps` alarm (`seasonal/route.ts:76`, which fires on
  `skipped.length > 0`) cannot fire for it — on the send the file itself calls
  the highest-consequence one in the product. `sendCoiRevalidations` (`:2646`)
  returns no `skipped` field at all and the nightly route calls no
  `noteSkips("coi")`.
- **Forty-four of forty-seven `sendSms` results were historically discarded**, and
  the `void`/`await`-and-drop habit is still the majority of the services side.
  On the park side it is the minority — which is the right way round.

---

## What must be deliverable for January, and the fallback for each

The chain, in order, for nineteen households paying the office on 1 January.

| # | The message | Must deliver? | State today | Fallback if it doesn't |
|---|---|---|---|---|
| 1 | **Invite email** — "your park invited you, tap to claim your lot" (`parks/invite-actions.ts:177`) | **Yes** | Email proven; held until he lifts the hold | **Strong.** `issueClaimSlip` prints a one-household slip with a short code, handed over on paper — the roll screen already buckets failures into "these need a slip" with the reason on each line. The slip path needs no email at all. |
| 2 | **Account confirmation** — Supabase Auth, after `signUp` | **Yes, unless avoided** | Outside the product entirely (finding 2); rate limit unknown | **Strong, and it is the one to use.** Google/Apple sign-in sends no confirmation email, requires no mobile (finding 1), and carries the invite destination through. With a printed slip, the claim matches park + lot + code — not the address — so any account works. Do the January sitting this way. |
| 3 | **The lease / park documents** (`park/document-actions.ts:381`) | No | Email proven; held | **Strong.** Courier-not-witness is the decided posture: park docs are filed with a delivery log, and nothing turns on a signature LakeLife is not party to. Hand the leases over in person on 1 January — which is the plan anyway. |
| 4 | **"Your bill is ready"** (`park/bill-notice-actions.ts:169`) | **Yes** | Email proven; held. But the importer files every household `paper`, so the default route is the print sheet | **Strong on paper, weak on record.** The print sheet exists and the send is gated on it. The exposure is finding 5 (a dismissed dialog still logs "told") and finding 3 (a bounce logs "told" for ever). Both are recording defects, not delivery defects. |
| 5 | **Overdue reminder** (`park/reminder-actions.ts:165`) | Only from ~5 Jan | Same as 4 | Same as 4, plus: the owner's Rent screen shows arrears per lot regardless, so the office always knows who to go and see. |
| 6 | **Payment receipt** (`park/ledger-actions.ts:1270`) | Nice to have | Email proven; held | **Strong.** The receipt book is park-scoped, sequential and gapless in the database; a receipt can be printed or re-emailed later. Nothing depends on the email. |
| 7 | **Rent-extension / renewal ask** (`automation.ts:5275`) | Not in January | **Cannot fire at all** (finding 6) | **Adequate.** `renewalsDue` on `/park/today` lists the agreements to write, so the office can ask by hand — which is what will have to happen on about 18 January. |
| 8 | **Any text, to anybody** | **No** | Dead; 30034 as of 25 Nov 2026 | Not needed. Nothing in the January path reads `phone_verified`, no park screen requires a verified mobile, and `SMS_ENABLED = false` is hardcoded in both notice runs (`bill-notice-actions.ts:45`, `reminder-actions.ts:46`), so SMS-preferring households are downgraded to email or paper automatically. |

**So: January needs one channel that works, and it works.** Email delivers,
proven today, 71 for 71. The two things to do before the roll is loaded are both
small and neither is a build: make the mobile optional on sign-up (finding 1), or
commit to Google/Apple sign-in plus printed slips for the sitting; and spend
twenty minutes confirming the Supabase auth email configuration (finding 2).

The two recording defects — finding 3 and finding 5 — do not stop January, but
they both end the same way: a household who was never told, in a system that says
she was, with no screen that can name her. At nineteen households that is
recoverable by walking round the park. It is the thing to fix before park #2.
