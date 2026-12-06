# Structural sweep — 6 December 2026

A read-only audit of the seven recurring defect shapes this codebase has a name
for, swept over everything shipped since the 6 October audit: migrations 0183
through 0203, and the commits from `3072784` to `f574514`.

Nothing here was fixed. Nothing was committed. No source file was edited.

**Ground truth, verified live on production today** (project `hxqsnzxiynilysekkfnj`,
SELECT only): 211 rows in the migration ledger, 210 migration files, 355 test
files, 8,120 tests collected. `payout_accounts` holds no rows — no crew has
given us bank details. `processor_accounts` holds no live merchant. The nightly
park machine last ran 5 December and reported OK; the 8am seasonal run and the
half-hourly heartbeat both stamped today.

**The headline.** Three of the four payment rails built since October cannot be
reached end to end, and in two cases the screen says they already have been.
None of it blocks the January rent run, because January is cash and cheque in
an office. All of it blocks the first time money is meant to move through the
software.

**What blocks what.** Nothing in this sweep blocks 1 January 2027. Nothing
blocks the 15 December closing. Finding 1 blocks the first crew payout;
findings 2, 3, 5, 10, 11, 14 and 15 block online rent; the rest are guards that
are present but unproven, or copy that misstates what happened.

---

## The ranked findings

| # | Finding | Class | Status | Blocks Jan |
|---|---|---|---|---|
| 1 | Money sent to Mercury leaves every screen and can never be paid, returned or re-sent | 1 | Confirmed | No |
| 2 | No path in the product can switch a park on to take rent | 3 / 4 | Confirmed | No |
| 3 | The ops "Record it" button is refused by the database with a raw error code | 4 | Confirmed | No |
| 4 | The test suite is red right now, and will be until New Year | Tests | Confirmed | No |
| 5 | The merchant application cannot accept a dollar figure | 3 | Confirmed | No |
| 6 | The resident's bank form pre-ticks "Checking" | 4 | Confirmed | No |
| 7 | A role change can leave a park with nobody in charge | 1 | Confirmed | No |
| 8 | The test guarding "only the office sets who prices a service" passes with that guard deleted | Tests | Confirmed | No |
| 9 | The thumb-size rule does not look at 111 buttons, and three are too small | Tests / 3 | Confirmed | No |
| 10 | The crew-pay screen's main button is drawn whether or not the rail exists | 4 | Confirmed | No |
| 11 | Mercury's own reference number is written once and read by nothing | 2 | Confirmed | No |
| 12 | One page asks for "today" twice and gets two different answers | 3 | Confirmed | No |
| 13 | The brand-new timezone rule is enforced over an empty list | Tests | Confirmed | No |
| 14 | "It went to US Card Solutions" — nothing was sent, and the EIN was thrown away | 4 | Confirmed | No |
| 15 | Half-filling a form tells the office the park "has asked", and the owner that nothing is needed from him | 4 | Confirmed | No |

---

## Class 1 — A column with no writer

### 1. Money sent to Mercury leaves every screen and can never be paid, returned or re-sent

**Confirmed.** Class 1 (a status with no writer that advances it), with class 3's
sibling shape on top.

Migration 0202 gave a payout batch a new state, `submitted`, meaning "Mercury
has been asked for this money". `sendQueuedToMercury` writes it. **Nothing in
the product can move a batch out of that state, and no screen shows it.**

- `src/app/ops/mercury-actions.ts:145-147` — writes `status: "submitted"`.
- `src/app/ops/payout-data.ts:154` — the payout queue reads
  `.in("status", ["queued", "exported"])`. A submitted batch is not in the list.
- `src/app/ops/payout-data.ts:85` — `STATUS_RANK` has no entry for it either.
- `src/components/ops/PayoutQueue.tsx:76` and `:141-143` — the screen **does**
  have a banner, "*N* waiting on you in Mercury". It is gated on
  `submittedRows.length > 0`, and `submittedRows` can never be non-empty,
  because the query above excluded the status. The right thing exists; its own
  data layer does not feed it.
- `src/app/ops/payout-actions.ts:49-50` — "mark paid" is scoped
  `.eq("status", "exported")`.
- `src/app/ops/payout-actions.ts:121-123` — "the bank sent it back" is scoped
  `.in("status", ["exported", "paid"])`.
- `src/app/api/ops/payout-export/route.ts:103` — the CSV wants `queued`, or
  `exported` on a re-download.
- `src/components/VendorPayouts.tsx:33-38` — the crew's own list has a coloured
  pill for queued, exported, paid and failed. Not for submitted.

And the half that costs real money: the crew's `payouts` rows keep their
`batch_id`. Every re-batching query in the product filters on `batch_id is
null`. So the money is not merely invisible — it is unreachable by any future
month-end run.

The database is not the problem. I read `guard_payout_batch` on production: it
explicitly **permits** submitted → paid and submitted → failed, and forbids only
submitted → exported (which would pay twice) and any move backwards. The
forward path exists in the schema and has no door in the app.

This is the bug `markBatchesPaid`'s own header comment was written to close,
reproduced one state along. Its words: *"a crew whose bank details were wrong by
one digit was owed money this product could no longer pay them, through any
path, ever, and no screen said so."*

**Who gets hurt:** the crew, and the founder's own books. He taps the gold
primary button on the payout screen; Mercury is asked for the money; the batch
then has no screen and no verb anywhere in the product. If Mercury declines or
returns it, there is nothing to record it against and nothing to pay the crew
from. Latent today because `payout_accounts` is empty, so no batch can qualify.

**Blocks:** the first crew payout, which is spring 2027. Not January. Not closing.

**Fix:** widen `markBatchesPaid` and `markBatchesReturned` to accept
`submitted`, and add `submitted` to the payout-queue read so the banner that
already exists can render.

### 7. A role change can leave a park with nobody in charge

**Confirmed.** Class 1 — a guard that reads a column only on the operations it
fires for.

Migrations 0183 and 0193 exist to make sure a park always has an owner; 0194
exists to make sure a manager was invited before they became one. All three
triggers on `park_members` fire on insert or delete only:

- `supabase/migrations/0183_a_park_may_not_be_left_with_nobody.sql:63` — `before delete`
- `supabase/migrations/0193_a_park_can_be_handed_to_a_second_person.sql:200` — `before delete`
- `supabase/migrations/0194_a_membership_has_to_have_been_invited.sql:65` — `before insert`

So `update park_members set role = 'manager'` where the role was `owner` fires
neither, and leaves a park in exactly the state 0183 names in its own title: *a
park with no owner cannot be opened by anybody, including you*. Likewise
`update ... set user_id = <somebody else>` hands a manager seat to an account
that was never invited.

**Not reachable from a browser today:** `park_members` is not one of the six
tables a signed-in client may write (see class 6), and the only membership write
in the app is a delete at `src/app/park/handoff-actions.ts:300`. The hole is in
the backstop, not the door.

**Blocks:** neither — but it matters the week he hands The Haven to a second
person, which the 15 December closing makes likely.

**Fix:** extend both triggers to `before insert or update`.

---

## Class 2 — A column with no reader

### 11. Mercury's own reference number is written once and read by nothing

**Confirmed.**

`payout_batches.mercury_request_id` (migration 0202) is written at
`src/app/ops/mercury-actions.ts:146` and **never selected anywhere in `src/`**.
I grepped the whole tree: three hits, and two of them are a comment and a test
that matches the migration's index name.

The guard's own reasoning, which I read on production, says why this matters:
*"A BATCH WITH MERCURY HAS MERCURY'S ID. Without it an approval or a return
arriving later has nothing to match against, which is money moving with nothing
in our ledger able to notice."* The id is required, correctly. Nothing then uses
it. There is no screen that shows it, no query that looks a batch up by it, and
no webhook or poller that could bring Mercury's answer back.

This is the same finding as #1 seen from the other side: the handle exists and
nothing holds it.

**Who gets hurt:** the founder, on the phone to Mercury about a payment he
cannot identify from his own screen.

**Blocks:** neither.

**Fix:** show it on the submitted row in the payout queue, and look it up by it
when the eventual reconciliation is built.

---

## Class 3 — A symbol with no caller (and the door that reimplemented it)

**The pure no-caller class came back clean.** See "What I checked and found
sound". What this sweep found is three instances of the sibling shape.

### 2. No path in the product can switch a park on to take rent

**Confirmed — proven on production inside a `DO` block that rolls back, with a
control run that succeeds so the proof is known to discriminate.**

There are two doors into a merchant account and both are dead ends.

The new one-tap form writes `status: "submitted"` directly, skipping `draft`
(`src/app/parks/processor-actions.ts:498`). But `recordProcessorSubmission` —
the only writer of `provider_merchant_id` anywhere in the tree — is filtered
`.eq("status", "draft")` (`:155`), and the ops console only draws its merchant-id
input when `a.status === "draft"`
(`src/components/ops/OpsPaymentSetup.tsx:131-155`). For a submitted row ops is
offered only "Mark it live", and the database refuses that: *"an active merchant
needs the id the processor gave it"* — I read the guard body on production and
the check is real.

Proof, on production, rolled back:

```
STEP 1  what the new form writes: INSERT accepted. status=submitted, provider_merchant_id IS NULL.
STEP 2  recordProcessorSubmission (filter status=draft): matched 0 rows — the merchant id CANNOT be recorded.
STEP 3  activateProcessorAccount ("Mark it live"): REFUSED —
        processor_accounts: an active merchant needs the id the processor gave it
CONTROL same block via the old draft path with application_ready_at set: Mark it live SUCCEEDED (1 row).
```

Meanwhile the owner's screen says "Your application is in / **It went to US Card
Solutions** and they decide from here"
(`src/components/ParkMerchantApplication.tsx:106-111`), and ops sees "**With the
processor.** Once they approve it, record what they actually approved" beside a
blank merchant id (`OpsPaymentSetup.tsx:161-163`).

**Who gets hurt:** the park owner waits for an approval that cannot arrive. The
founder has no control anywhere that can move the row forward. The only escape
is to disable the account and start over, and nothing says so.

**Blocks:** online rent, permanently, until fixed. Not January — January rent is
hand to hand. Not closing.

**Fix:** let `recordProcessorSubmission` accept `status in ('draft','submitted')`
and draw its merchant-id input for both.

### 5. The merchant application cannot accept a dollar figure

**Confirmed.**

`src/components/ParkMerchantApplication.tsx:216` and `:249-252`. The two money
fields — "Expected monthly card and ACH volume" and "Average payment", both
required — round-trip through cents **on every keystroke**: out as
`(value/100).toFixed(2)`, back in as `Math.round(Number(raw)*100)`. The input is
controlled, so the caret lands at the end after each re-render and each new
character is appended to an already-reformatted string. Run keystroke by
keystroke:

```
owner types "542.53"            -> $5.00
owner types "7600"              -> $7.01
owner types "10850.60"          -> $6.00
prefilled $542.53, one backspace -> $542.50  (not a deletion — it zeroes the last digit)
```

A decimal point can never be typed, because `Number("7600.")` is `7600` and the
dot is reformatted away before the next key arrives. Nothing downstream catches
it: `saveApplication` passes the number straight through
(`src/app/parks/processor-actions.ts:392-396`) and migration 0201 has no range
check beyond "not negative".

Every other money input in the product keeps the raw string in state and
converts once at submit — `src/components/ParkCosts.tsx:297-298`, and the same
in ParkRentRoll, TakePayment, ParkFees, VendorRates and about fifteen more. This
screen is the only per-keystroke converter, and the only money screen with no
component test at all.

**Who gets hurt:** the screen tells him "Check each one — you're the one telling
them this, not us". The moment he does what he is told, US Card Solutions
receives an expected monthly volume of **$7.01** for a park that will run about
$10,850 a month. Underwriting on a figure three orders of magnitude out is a
decline or a hard cap, and under 0196 a rejected account means opening a new one
rather than correcting a field.

**Blocks:** neither, today. It blocks online rent ever starting cleanly.

**Fix:** hold the field as a string and convert to cents once at submit, like
the other twenty money inputs.

### 9. The thumb-size rule does not look at 111 buttons, and three are too small

**Confirmed.**

Commit `cf842b7` set a 44-pixel floor on tap targets and added a scan to defend
it. The scan at
`src/lib/a-thumb-is-the-same-size-on-a-small-button.test.ts:69-85` matches only
`<button|a|label|div` tags with a `className` written as a plain string or a
backtick template. Measured: it finds 462 tags while 573 `ll-btn` mentions
exist. **111 are invisible to it** — 100 inside `<Link>`, 10 inside a
`className={cond ? … : …}` ternary, one `<span>`.

Three of the unscanned ones are below the floor right now:

- `src/components/ParkToday.tsx:326` — `<Link className="ll-btn" style={{ padding: "6px 14px" }}>Sort it</Link>`, about 29px. This is the park owner's primary verb on the morning screen, on every task card.
- `src/components/ParkToday.tsx:334` — "Open the ledger", same shape.
- `src/components/ops/EscalationDecision.tsx:31` — the refund-versus-close buttons on a dispute; its `className` is a ternary, so it is invisible for a second reason.

The scan's own padding rule *would* have flagged `"6px 14px"`. The only reason
these pass is that `Link` is not in its tag list — and commit `cf842b7` edited
`ParkToday.tsx` and left both Links behind.

Separately, `chipStyle` in `src/components/wizard-controls.tsx:140-152` sets no
`minHeight` at all (about 37px), and `src/components/ParkRenewals.tsx:151`
overrides it smaller still (about 31px). Chip buttons carry no className, so
they too are outside the scan. One of them is the new checking-or-savings
picker, where a mis-tap means a payout addressed to an account that does not
exist.

**Who gets hurt:** the park owner, on a phone, from 1 January, tapping about
29px targets every morning.

**Blocks:** neither, formally — but it sits in the January daily path.

**Fix:** add `Link` to the scan's tag list, accept a ternary `className`, and
give `chipStyle` a `minHeight` of 44.

### 12. One page asks for "today" twice and gets two different answers

**Confirmed.**

`src/app/lakes/[slug]/page.tsx:8` imports `todayLakeDate` and uses it correctly
at `:192`. Eleven lines earlier, at `:169`, the same function computes a second
"today" from the raw server clock: `new Date().toISOString().slice(0, 10)`. The
server runs UTC, so from 7pm Eastern until midnight that value is tomorrow's
date. `src/app/lakes/page.tsx:21` does the same thing.

116 files in `src/` use `todayLakeDate`. These two are the holdouts — and the
commit that shipped the day before this audit is titled *"Five timestamps were
running on the machine's clock, and a server page is UTC"*. These are server
pages.

**Who gets hurt:** the public. The value feeds `coi_expiry >= today`, so for
five hours each evening a crew whose certificate expires that day is dropped
from the insured count and the lake page says "Recruiting crews". No live impact
while the lakes have zero real crews.

**Blocks:** neither.

**Fix:** use `todayLakeDate()` on both lines — the import is already there on one of them.

---

## Class 4 — Copy that lies

### 3. The ops "Record it" button is refused by the database with a raw error code

**Confirmed — proven on production in a rolled-back `DO` block.**

`startProcessorSetup` inserts a bare draft with `application_ready_at` null
(`src/app/parks/processor-actions.ts:110-112`). `recordProcessorSubmission` then
sets `status`, `provider_merchant_id` and `submitted_at` but never
`application_ready_at` (`:147-152`). Migration 0201's new check requires it:

```
OLD PATH 1  startProcessorSetup insert -> status=draft, application_ready_at IS NULL.
OLD PATH 2  recordProcessorSubmission: REFUSED ->
  new row for relation "processor_accounts" violates check constraint
  "processor_accounts_submitted_means_ready"
```

That string is what the founder reads: the action returns
`{ ok: false, error: error.message }` (`:154`) and the ops card shows it
verbatim. A path that worked before 0201 now fails with a constraint name.

Why it shipped: the only tests over this constraint assert that the *migration
text* contains it —
`src/lib/the-merchant-application.test.ts:94` is
`expect(m0201).toMatch(/check \(submitted_at is null or application_ready_at is not null\)/)` —
and `src/app/parks/getting-a-park-paid.test.ts:49-70` likewise only greps the
action's source. Nothing exercises the write against the constraint. A scan
proves presence, never reachability.

**Blocks:** online rent. Not January, not closing.

**Fix:** set `application_ready_at` in the same statement — the single statement
matters, because 0201's trigger clears it on any field change unless that
statement sets it.

### 6. The resident's bank form pre-ticks "Checking"

**Confirmed.** A default that asserts a fact, next to a control built in the
same week that forbids exactly this.

`src/components/PaymentMethods.tsx:40` initialises
`useState<"checking"|"savings">("checking")`, renders it as a `<select>` with
Checking first and selected (`:183-188`), and resets to `"checking"` at `:99`.

`AccountKindPicker`, built for the crew in the same commit set, states the rule
in the project's own words (`src/components/wizard-controls.tsx:280-286`):

> "**NO DEFAULT.** `setPayoutAccount` requires it and 0203 makes the column NOT
> NULL, both deliberately: a pre-selected 'checking' would be a default that
> asserts a fact about somebody's bank account. The crew picks, or the form does
> not submit."

The resident door neither imports that picker nor honours the rule.
`saveBankAccount` (`src/app/profile/payment-actions.ts:213`) only checks the
value is one of two strings, so a pre-ticked "checking" sails through.

The test half: `src/lib/the-mercury-rail.test.ts:234` has a test actually named
"NOTHING IS PRE-SELECTED" — and it reads only `VendorPayouts.tsx` and
`VendorOnboarding.tsx` (`:206-207`). A rule the codebase states universally is
proven over two of the three files that need it, and the one it misses is the
resident's.

**Who gets hurt:** a resident with a savings account taps through without
reading the dropdown. The debit is addressed to a checking account that does not
exist and comes back days after the receipt said paid — the exact failure 0191's
`settled_at` exists to survive, except here we cause it.

**Blocks:** neither — no resident can pay online yet (finding 2).

**Fix:** start at null, render `AccountKindPicker` here too, and widen that test
to `PaymentMethods.tsx`.

### 10. The crew-pay screen's main button is drawn whether or not the rail exists

**Confirmed in source; the environment half is Suspected.**

`src/components/ops/PayoutQueue.tsx:116-118` draws a gold primary "Send *N* to
Mercury" on `queuedCount > 0` alone. `PayoutQueueData` carries no Mercury
capability at all (`src/app/ops/payout-data.ts:50-77`), so the render path
cannot know whether the rail exists — while the action does check and bails with
*"Mercury isn't connected yet, so nothing was sent"*
(`src/app/ops/mercury-actions.ts:53`, `src/lib/mercury.ts:82-86`). The header
copy above it is unconditional and present tense: "Mercury queues these for
approval **in Mercury** — nothing moves until you approve it there"
(`:103-106`), and the CSV that actually pays crews today is demoted to a ghost
button reading "Download ACH batch (CSV) **instead**" (`:122`).

This is the repo's own lesson — *a switch is a wish, a processor is a rail: gate
the render path on capability too* — unapplied in the newest screen.

**Suspected half, and what settles it:** whether `MERCURY_API_TOKEN`,
`MERCURY_ACCOUNT_ID` and `BANK_ENCRYPTION_KEY` are set in Vercel production. I
did not look; secrets and Vercel are out of bounds for this audit. If any is
unset, the primary action on the crew-pay screen is dead today.

**Blocks:** neither — but it is the screen he will reach for first in spring.

**Fix:** pass a `mercuryReady` flag into `PayoutQueue`, gate both the button and
the header sentence on it, and keep the CSV primary until it is true.

### 14. "It went to US Card Solutions" — nothing was sent, and the EIN was thrown away

**Confirmed.**

`src/app/parks/processor-actions.ts:509-520` says plainly in its own comment:
*"THE API CALL IS NOT HERE… the application is RECORDED and ops is told it needs
sending by hand. The screen says exactly that."* The screen does not. Every
sentence the owner reads asserts a completed transmission:

- `src/lib/merchant-application.ts:287` — "One tap **sends** {park}'s application to US Card Solutions."
- `src/components/ParkMerchantApplication.tsx:193` — the button: "**Send it to** US Card Solutions".
- `src/app/parks/processor-actions.ts:543` — the toast: "**Sent.** US Card Solutions decides from here".
- `src/components/ParkMerchantApplication.tsx:108` — afterwards: "**It went to** US Card Solutions".

And the EIN box promises "Goes **straight to** US Card Solutions when you send…
you'll type it once, here"
(`src/components/ParkMerchantApplication.tsx:163-167`). In fact it reaches
`taxIdLast4()` and is discarded, and the ops email that follows says "Their EIN
is NOT stored — **ask the owner for it** when you submit"
(`src/app/parks/processor-actions.ts:532`). He will be asked again, by phone or
email, for the one number the screen told him he would never have to repeat.

Code comment, copy and behaviour disagree three ways.

**Blocks:** neither.

**Fix:** say what happens — "We've recorded it and will submit it for you; we'll
come back to you for the EIN when we do" — and drop the "type it once" promise.

### 15. Half-filling a form tells the office the park "has asked", and the owner that nothing is needed from him

**Confirmed.** Two sentences, one cause.

`saveApplication` creates the `processor_accounts` row on first save if none
exists (`src/app/parks/processor-actions.ts:418-420`), and `status` defaults to
`draft`. `getProcessorQueue` includes every non-closed row (`:340`), so the park
appears immediately in the ops console under "*N* parks are **waiting to collect
rent**" with the line "**They've asked.** Create the merchant with the
processor, then record the id it gave you"
(`src/components/ops/OpsPaymentSetup.tsx:100`, `:133-135`). Before 0201 a draft
could only be born from `startProcessorSetup`, where "They've asked" was exactly
true. Now one typed box says it — and acting on it hits finding 3.

The owner's side: `src/app/parks/rent-capability.ts:161-163` tells a `submitted`
park "Your payment setup is with the processor. Rent can be collected online as
soon as they approve it; **nothing is needed from you**." On the path the new
screen creates, both halves are false — it is with ops, not the processor, and
his EIN is needed again. That sentence also reaches the "How rent comes in"
screen as `rentBlockSaid` (`src/app/park/actions.ts:1960`).

The mechanical cause of the first half is a column with no reader:
`processor_accounts.application_ready_at` is written at
`src/app/parks/processor-actions.ts:497` and selected by nothing — the ops queue
could tell a half-typed draft from a finished one if it read that column, and
does not.

**Blocks:** neither.

**Fix:** show a draft in the ops queue only once `application_ready_at` is set,
or label the un-ready ones "still filling it in"; and key the owner's sentence
off `provider_merchant_id` being present, not off `status`.

---

## Class 5 — A guard that passes on NULL

**This class came back clean for 0183–0203.** One hole exists in a check
constraint and is closed by the trigger beside it; the full method and result are
in "What I checked and found sound".

---

## Class 6 — Default write grants

**Clean, verified on production.** Full method below.

---

## Class 7 — Migrations with no file

**Clean, verified on production.** Full method below. One bookkeeping hazard is
worth a sentence: production's ledger has 211 rows against 210 files and the
names do not map one to one, so a future `supabase db` reconciliation will
report drift that is not drift. Details below.

---

## Test-quality failures

### 4. The test suite is red right now, and will be until New Year

**Confirmed — I ran the full suite once at `f574514`: 1 failed, 8,119 passed,
across 355 files.**

`src/lib/season-roll.test.ts:255` expects `2026-03-21` and gets `2027-03-21`.

The code is right and the test is wrong. `effectiveSeason`
(`src/lib/booking.ts:122-161`) rolls a lake's season forward when the stored
window has **ended**, not when the calendar year turns — a fix made during walk
4 precisely so that a customer paging to April 2027 in December is not told
"Outside the water-work season". Today is 6 December; the 2026 pull deadline was
14 November; so the correct answer is 2027. The test asserts
`${todayLakeDate().slice(0,4)}` — the current calendar year — and so goes red
every year from roughly 15 November to 31 December. Six weeks, including the
entire January run-up.

**Who gets hurt:** the founder, indirectly and expensively. The project's own
rule is that CI is an alarm, not a lock. An alarm that is already red for an
unrelated reason is an alarm nobody reads — through exactly the weeks when a
real regression would matter most.

**Blocks:** neither, mechanically. It blinds the only automated check through
go-live.

**Fix:** anchor the expected year on the same roll the code performs, not on the
calendar.

### 8. The test guarding "only the office sets who prices a service" passes with that guard deleted

**Confirmed by mutation.**

`src/app/ops/the-switch-has-a-writer.test.ts:50-56`, guarding
`src/app/ops/crew-priced-actions.ts:281`. The test is named "is ops-gated before
it touches anything". It asserts presence on the **whole file**
(`expect(writer).toContain("assertOps")`) but asserts order on a **narrowed
slice** (`writer.slice(writer.indexOf("export async function setServiceCrewPriced"))`).
The file has two `assertOps` call sites plus the import on line 17.

Removing `const ops = await assertOps();` from `setServiceCrewPriced` only, on a
copy outside the repo, and re-running the test's own assertions by hand:

```
UNMUTATED  toContain PASS · idx=118 · ordering PASS PASS -> GREEN
MUTATED    toContain PASS · idx=-1  · ordering PASS PASS -> GREEN
```

`-1` is less than any real index, and the whole-file `toContain` is still
satisfied by the import.

**The guard this leaves unproven:** the ops gate on `setServiceCrewPriced`,
which flips `services.crew_priced` — who sets a service's price. The gate is
present today; it is the proof that is absent. Same gap at `:66`.

Two more of the same shape, both minor:
`src/app/book/an-unpriced-visit-says-so.test.ts:196` (an unread park rate falls
back to "the crew sets the price", the documented safe state) and
`src/lib/nightly-rules.test.ts:241` (delete the unclaim and the nightly deletes a
stranded batch leaving payouts pointing at a vanished row; the test stays green).

**Blocks:** neither.

**Fix:** assert presence on the narrowed slice, not the whole file —
`expect(fn.indexOf("assertOps")).toBeGreaterThan(-1)`.

### 13. The brand-new timezone rule is enforced over an empty list

**Confirmed.**

`src/lib/every-date-a-person-reads.test.ts:62-97` matches
`.toLocale(Date|Time)?String(` and then narrows to calls whose options mention
`hour` or `minute`. Instrumented: **129 calls scanned, 0 reach the narrowing
step.** The health check at `:93` asserts `scanned > 60` and so reports
confidence on the 129 — but the population that matters is never asserted to be
non-empty.

The reason the set is empty is structural. This repo formats dates with
`new Intl.DateTimeFormat(...)` — 20-plus sites outside `lake-time.ts`, plus every
function inside it — which the scanner never matches. The five sites commit
`f574514` fixed now call `lakeStamp()`, which lives in the excluded file. The
scanner watches a door the codebase has stopped using.

**The guard this leaves unproven:** "a timestamp a person reads names its zone".
A sixth offender written in the house idiom, or with the modern `timeStyle:
"short"` spelling, would be invisible. There are **0 live offenders today** —
verified: zero `Intl.DateTimeFormat` timestamps without a `timeZone`, zero
`timeStyle` uses. The product is correct; the guard is not.

**Blocks:** neither.

**Fix:** match `Intl.DateTimeFormat` too, and assert the timestamp-candidate
count is non-zero.

### A guard proven only by grepping its own source text

**Confirmed, and reported here rather than in the ranked fifteen because its
concrete consequence is finding 7.**

`src/app/park/cannot-hand-it-to-an-admin.test.ts` is the only test touching
migrations 0193 and 0194, and neither layer executes anything:

- `assertOwner` (`src/app/park/handoff-actions.ts:39`) appears in exactly one
  test, and only as text — `actions.indexOf("async function assertOwner")` and
  `toMatch(/membership\.role !== "owner"/)` (`:128-140`). It is never invoked.
  Across the whole suite, **no test executes the real `assertOps` or the real
  `assertOwner`** — all fifteen references are a `vi.mock` or a source grep.
- The database guards are asserted as
  `expect(migration).toMatch(/guard_park_keeps_an_owner/)` (`:107`) — "the
  migration file mentions the function's name".
- 0193 and 0194 carry **no post-condition probe**. Migrations 0200 to 0203 each
  end in a rolled-back `DO` block that genuinely exercises every refusal and
  fails the migration otherwise; 0202's has six probes, each checking it was
  refused *for the right sentence*. 0193 and 0194 have nothing equivalent.

**The guards this leaves unproven:** `guard_park_keeps_an_owner`,
`guard_manager_was_invited`, and the owner-only gate on publishing a park,
buying services and handing it on.

**Fix:** a rolled-back `DO` block in the 0200–0203 style for both, and one test
that calls the real `assertOwner` against a fake membership row.

---

## What I checked and found sound

### Class 1 — a column with no writer

I listed every column added in 0183–0203 (25 across 7 tables) plus every column
of the five tables those migrations created, then grepped all of `src/` for each
name, excluding tests. Every one has a live writer:

`park_reminders.kind` → `bill-notice-actions.ts:153` ("raised") and
`reminder-actions.ts:149` ("chase"); `payment_methods.kind/bank_name/account_kind`
→ `profile/payment-actions.ts:226`; `payout_accounts.account_kind` →
`vendor/bank-actions.ts:96`; `payout_accounts.mercury_recipient_id` →
`ops/mercury-recipient.ts:115`; `payout_batches.mercury_request_id` →
`ops/mercury-actions.ts:146`; `park_payments.settled_at` →
`park/clearing-actions.ts:205`; `referral_earnings.payout_batch_id` →
`automation.ts:2303`; all fifteen `processor_accounts` application fields →
`parks/processor-actions.ts` `saveApplication`; `application_ready_at` → `:497`;
`can_accept_ach` / `can_accept_card` / `can_receive_payout` / `activated_at` →
`:206-209`; `disabled_at` → `:242`; `settlement_last4` → `:210` and `:290`.

I then read every trigger function the recent migrations installed, straight off
production, and checked each `NEW.<column>` it reads against that list.
`guard_processor_account`, `guard_payout_batch`, `guard_park_member_invite`,
`guard_park_keeps_an_owner`, `guard_manager_was_invited`,
`stamp_payment_settlement` and `park_payment_is_the_row_it_was` read no column
that nothing writes. The one gap the sweep found is the insert/delete-only
trigger coverage on `park_members` — finding 7.

`cron_runs` has exactly one writer (`src/lib/cron-health.ts:208-222`, and its
own comment says so) and one reader (`checkCronHealth`, called from the
nightly). Production confirms it is working: `intraday` stamped at 19:30 UTC
today, `seasonal` at 12:00 UTC today, both `last_ok = true`.

**One thing that looks like a finding and is not.** `cron_runs` holds no row for
`nightly`, and 0186's title is *"a job that stopped looks like a quiet night"*.
That absence is deliberate and documented at `src/lib/cron-health.ts:36-46`: the
nightly is the reader and cannot watch itself — *"a self-check that always
passes is worse than none, because it makes the screen say somebody looked"* —
so its liveness stays with `park_machine_runs` and `/park/today`, and a test
pins the absence so that adding it would look like a fix. Verified live: the
nightly's own watcher has 114 reconcile runs, the latest 5 December, all OK.

### Class 2 — a column with no reader

I took the same column list and grepped for a `.select(` that names each one.
Two came back without an app-side reader: `mercury_request_id` (finding 11) and
`application_ready_at`, which is read by 0201's check constraint and trigger —
a real reader, which is why it is folded into finding 15 rather than raised on
its own.

Everything else is read on a screen: `settled_at` in
`park/clearing-actions.ts:65`, `park/ledger-actions.ts:2571` and
`park/receipts-actions.ts:605`; `account_kind` in
`profile/payment-actions.ts:62`, `parks/pay-actions.ts:200` and
`ops/mercury-recipient.ts:54`; the merchant-application fields in
`processor-actions.ts:339` and `merchant-application-data.ts`;
`payout_batch_id` in `ops/payout-actions.ts:163`.

I also checked the one place where a shared column could quietly be read as the
wrong thing: `park_reminders` now carries two kinds in one table, and a count
that ignored `kind` would read "we told them the bill exists" as "we chased
them". `alreadyNotified` (`src/app/park/notice-context.ts:114-128`) is correctly
keyed on `kind`, with a comment saying exactly why. The readiness count at
`src/app/park/readiness-data.ts:77` is deliberately unfiltered because the card
only needs "any contact happened" — though its own doc comment at
`src/app/park/readiness.ts:127` calls it "the overdue chase", which is now
narrower than what it counts. A comment drift, not a defect.

### Class 3 — a symbol with no caller

**The pure class is clean.** I enumerated every `export` across the 23 changed
non-test source files and grepped all of `src/` for each name, excluding the
defining file and all tests. Five returned zero external references —
`ENTITY_TYPES`, `splitAddress`, `PARK_MCC`, `WORK_DAYS`, `isPreviewDeployment` —
and all five have same-file callers the grep excluded by construction
(`APPLICATION_FIELDS:111`, `deriveApplication:194/218`, `isWorkDay`,
`worldActionRefusal:78`). Not findings.

Reachability was traced one level past the call site, not just to it:
`sendQueuedToMercury` → `PayoutQueue.tsx:80` → `OpsShell.tsx:171` → `/ops`;
`ensureMercuryRecipient` → inside that same reachable action;
`saveApplication`/`submitApplication` → `ParkMerchantApplication` →
`src/app/park/setup/page.tsx:132`; `startProcessorSetup` →
`ParkOnlineRent.tsx:66`; the four processor-queue actions → `OpsPaymentSetup`;
`resendCrewInvite` → `CrewBoard.tsx:731`; `hasCrewInvite` → `/welcome`;
`trailingNotes`/`planExport`/`EXPORT_HEADER` → the payout-export route;
`cronAuthorized` at six sites, `setPayoutAccount` at fourteen, `takePayment` at
twelve, `worldActionRefusal` at twelve.

**One candidate refuted.** `correctSettlementAccount`
(`src/app/parks/processor-actions.ts:278`) was flagged mid-sweep as having no
caller. It does: `src/components/ops/OpsPaymentSetup.tsx:8` imports it and
`:256` calls it. Not a finding.

**No inline reimplementation of the four shared gates.**
`VERCEL_ENV`/`VERCEL_TARGET_ENV` appears nowhere outside `lib/deployment.ts`;
`CRON_SECRET` outside `api/cron/auth.ts` only in comments;
`LAKELIFE_PAYMENTS_LIVE` outside `lib/charge-gate.ts` only in comments; and no
hand-rolled HTML escaping outside `lib/html-safe`.

### Class 4 — copy that lies

The pre-ticked-default sub-shape is clean in the new work, and deliberately so.
`ParkMerchantApplication.tsx` opens with a comment naming the pre-ticked "they
signed" bug by name; every derived value carries a source pill and, for the two
computed volumes, its workings in words; the labels drop the moment the owner
edits the box (`:220-221`); and `startingValues` puts stored values above
derived ones so a later derivation cannot overwrite what he typed
(`merchant-application-data.ts:149-157`). Grepping every changed `.tsx` for
`defaultChecked`, `defaultValue`, `checked={true}` and `useState(true)` returned
only two disclosure toggles in `CrewBoard.tsx`, which assert nothing. The one
offender is the resident bank form — finding 6.

The failed-read-versus-empty sub-shape is the strongest part of the new work.
`merchant-application-data.ts` is the model: four reads each tagged through
`note()`, `couldNotRead` plumbed to the screen as a prop and rendered as a
caveat (`ParkMerchantApplication.tsx:125-131`), `monthlyRentTotal` forced to
null if any read failed, and an explicit comment that a park with no active lots
is a real state rather than a failure. `getProcessorQueue` returns null on
error, with `src/app/ops/page.tsx:289` commenting "A FAILED READ IS NOT AN EMPTY
QUEUE". `rent-capability.ts:131-138` refuses on an undefined merchant with a
read-failed sentence rather than guessing. `payout-data.ts:150` and `:193`
wrap three money reads in `mustRead` with comments explaining that an empty
answer here would be a claim about money. Nothing to report in this class.

`VendorEarnings.tsx` / `VendorPayouts.tsx`: the new `canStoreBank` prop is
itself a fix of this exact shape — the old banner said "Add them in the card
below" while the card below rendered no inputs. Both branches now come from one
`payoutState`, so they cannot disagree. Sound.

`src/lib/email.ts` and `src/lib/sms.ts`: the new `worldActionRefusal("send")`
gate is placed before the recipient gates, with a correct reason — "may this
deployment contact anyone" is a narrower question than "may we contact this
person". Sound.

### Class 5 — a guard that passes on NULL

I pulled every check constraint on the fifteen tables the recent migrations
touched (61 of them) off production, read each for the NULL case, and then
queried `information_schema.columns` for the nullability of every column each
one reads. A bare `col = ANY(...)`, `col ~ regex`, `btrim(col) <> ''` or
`col <@ array` is only a hole if that column is nullable.

Of the 61, 19 are bare predicates of that shape. Eighteen read a `NOT NULL`
column — `park_payments.kind` and `.method`, `park_reminders.kind/channel/outcome/party`,
`payout_batches.kind/status`, `payout_accounts.account_kind`,
`processor_accounts.status/provider`, `referral_earnings.kind/status`,
`park_refunds.processor_ref/reason`, `park_member_invites.email/role`,
`park_members.role`, `vendors.work_days` — so NULL cannot arise.

**The one hole, and why it is not a finding.**
`processor_accounts_settlement_last4_check` is `CHECK (settlement_last4 ~
'^[0-9]{4}$')` and the column **is** nullable, so a NULL passes. It is closed by
the trigger beside it: I read `guard_processor_account` on production and it
raises *"an active merchant needs the account its money settles to"* whenever
`new.status = 'active'` and `settlement_last4` is null. The constraint alone
would let a live merchant settle nowhere; the trigger does not. Worth tightening
on the next pass, not a defect today.

Three guards that could have had this shape and do not, written NULL-safely on
purpose: `processor_accounts_a_crew_only_receives` uses `IS FALSE` rather than
`= false`; `payment_methods_is_one_kind_of_thing` requires `account_kind IS NOT
NULL` explicitly inside its `WHEN 'bank'` arm; `cron_run_failure_has_a_reason`
reads a `NOT NULL` boolean. And 0203 is the model of the class — it refuses to
backfill `payout_accounts.account_kind` at all, raising rather than guessing
checking or savings for somebody's bank account, and its post-conditions probe
the missing value, the wrong value and both right values.

### Class 6 — default write grants

**Clean, verified on production.** I queried
`information_schema.role_table_grants` for every INSERT, UPDATE, DELETE,
TRUNCATE or REFERENCES privilege held by `anon` or `authenticated` on any table
in `public`. The whole answer is six tables, all of them a person's own data:
`properties`, `property_profile`, `boats`, `toys`, `notification_prefs`,
`vendor_availability`.

All six have row-level security on, with a policy whose `USING` **and** `WITH
CHECK` scope the row to its owner (`owner_id = auth.uid()`, or the same through
`properties`, or `vendor_id = ll_my_vendor_id()`), with `ll_is_ops()` as the
only widening.

All five tables created in 0183–0203 — `verify_attempts` (0184), `cron_runs`
(0186), `email_receipts` (0187), `park_member_invites` (0193),
`processor_accounts` (0196) — carry an explicit REVOKE in their own migration
**and** hold no client write privilege on production. So does every other table
in the schema. There is no table a signed-in client or anon can write that it
should not.

I also checked the adjacent escalation route, because a REVOKE on a table means
nothing if a `SECURITY DEFINER` function will do the write. Supabase's advisor
flags 37 such functions as anon-callable and 44 as signed-in-callable. Almost
all are trigger functions, which cannot be invoked through the REST endpoint at
all. I read the bodies of the seven that take arguments and could matter —
`issue_park_claim_code`, `issue_park_invite`, `claim_park_file_by_invite`,
`decline_park_claim`, `release_park_claim`, `mint_use_token`,
`ll_decrypt_gate_code` — straight off production. Every one of the five that
touch a household's file checks the caller before doing anything:
`auth.uid()` is required, and then either park membership, `ll_is_ops()`, or (for
the invite claim) an exact match between `auth.email()` and the invited address,
with the comment explaining that a forwarded invite to a second address is
refused because we cannot tell it from a stranger. `ll_decrypt_gate_code` takes
the key as an argument, so it decrypts nothing the caller does not already hold.
No escalation found.

The advisor's `multiple_permissive_policies` warning on `vendors` for `anon
UPDATE` looks alarming and is inert: policies without a grant do nothing, and
`vendors` holds no client write grant.

The remaining advisor output is noise at this scale and I am not reporting it:
112 INFO unindexed foreign keys and 42 unused indexes on tables with fewer than
a hundred rows; 32 `auth_rls_initplan` warnings about re-evaluating `auth.uid()`
per row, which costs nothing at 21 lots; three extensions in the public schema.
Two are worth one line each for the record: `owner_jobs` and `vendor_jobs` are
`SECURITY DEFINER` views, which is how the vendor boundary is built on purpose;
and 36 functions have a mutable `search_path`, including every guard shipped in
0183–0203. That last one is a real hardening gap in principle — a definer
function whose `search_path` the caller controls can in theory be hijacked — and
is unexploitable here because no client role can create objects in this
database. Worth a `set search_path = public, pg_temp` on the next migration that
touches each; not a defect to fix now. Leaked-password protection is off in
Supabase Auth, which is a one-click setting.

### Class 7 — migrations with no file

**Clean, verified on production.** 211 rows in
`supabase_migrations.schema_migrations`, 210 files in `supabase/migrations/`. I
normalised both lists (stripping the four-digit prefix from filenames) and
compared them in both directions.

Four ledger rows have no file of their own name. All four are content that **is**
in a repo file:

- `the_extra_they_asked_for_table` and `the_extra_they_asked_for_accept` — 0180 was applied as its own two halves; both are in `0180_the_extra_they_asked_for.sql` (the table at the top, `accept_job_addon` at line 345).
- `0181_ops_types_it_the_crew_confirms_it_fix_band_guard` — the corrected band guard. I compared the production statement against the file: the `case when jsonb_typeof(...)` form is at `0181_ops_types_it_the_crew_confirms_it.sql:172` and `:178`.
- `a_payment_is_not_money_until_it_clears_guard` — the rewritten `park_payment_is_the_row_it_was`. Compared against `0191_a_payment_is_not_money_until_it_clears.sql:251` onward: same function, same body, including the `settled_at` arm.

Three files have no ledger row of their own name. One is the 0180 file above.
The other two are `0022_waitlist.sql` (twelve lines: one `platform_settings`
insert) and `0023_intraday_heartbeat.sql` (two `create extension` statements and
a comment saying the cron schedule is applied out of band because it carries a
secret and this repository is public). Both were applied through the SQL editor
without a ledger row, and both are demonstrably live: production has
`waitlist_warning_days = 2`, `pg_cron 1.6.4`, `pg_net 0.20.4`, and one active
cron job `lakelife-intraday` on `*/30 * * * *` — which is stamping `cron_runs`
as of 19:30 UTC today.

So: **no migration is live and unversioned, and no file is unapplied.** The one
hazard is bookkeeping. Because the ledger names and the file names do not map
one to one, any future `supabase db diff`, `db reset` or CLI-driven
reconciliation will report drift that is not drift, and the safe response to a
false alarm is the dangerous one. A note in the migrations README naming these
seven rows would cost ten minutes.

### The test-file load check — clean

**All 355 test files load, and every one contributes at least one test.** Method:
`npx vitest list --filesOnly` collected exactly 355 files, matching the 355
`*.test.ts(x)` files on disk; `npx vitest list` then collected **8,120 named
tests**, and grouping those names by file left **zero files with no tests**.
Both commands exited 0, so no file failed collection. The failure mode this
project has been burned by — vitest printing "3,728 passed" while a whole suite
never ran — is not present today.

The full suite was then run **once**: 1 failed, 8,119 passed. That one failure is
finding 4. No file errored at runtime, nothing was skipped, and there are no
unhandled errors in the output.

### Mocked guards — one count, and one memory entry that is now out of date

**14 test files mock `assertMyPark` to a truthy value** — the park `pos`, rates,
signature, money, cost, receipts, import-helpers, rerate, ledger, lot-is-free,
import-undo and renew action tests, plus `park/rent/page.test.tsx`,
`parks/invite-actions.test.ts`, `ParkStatements.on-account.test.tsx` and
`lib/successor-row.test.ts`.

**But the real boundary now has real coverage.**
`src/app/parks/one-household-cannot-read-another.test.ts:152` and `:349-350`
import the real `assertMyPark` and assert it returns null for both parks. The
memory entry "9 park tests mock `assertMyPark`, so the resident boundary is
unproved" should be updated: the mocks are still there, and the gap they left is
closed.

`assertMyVendor` is not mocked anywhere. `assertOps` and `assertOwner` are never
executed by any test — that is the finding above. `bankKeyConfigured`,
`paymentsAreLive`, `cronAuthorized` and `isPreviewDeployment` are exercised for
real, in both polarities, in `src/lib/a-branch-deploy-cannot-act.test.ts`, which
is the model of the "collapse the condition both ways" rule.

### Other test-quality classes — mostly learned

**String-order assertions.** 37 inline `indexOf` ordering assertions exist across
the suite. A mechanical screen flagged 29 as lacking a presence check; hand-
checking ten showed most are false positives, guarded either by
`toBeGreaterThan(0)` or by a `toMatch` on the same variable. The genuinely open
ones are finding 8 and its two minor siblings. This class has largely been
learned; the residual pattern is narrower and specific — presence asserted on a
wide variable while order is asserted on a narrowed slice.

**Scanner health checks.** Every source-scanning test in scope guards against the
vacuous-empty-list death: `a-thumb-is-the-same-size-on-a-small-button`
(`BTNS.length > 80`, plus a re-assertion that the CSS rule still exists),
`the-type-scale-holds` (three length floors, three hand-verified classifier
cases, and the mode pinned **positively** at 16 by a 2× margin),
`choosing-a-file-looks-like-the-product` (floors on both buckets plus "the two
exceptions still exist, so the list is not quietly stale"),
`cannot-hand-it-to-an-admin`, `the-switch-has-a-writer` (a dedicated "the
scanner reads what it thinks it reads" block). The one exception is
`every-date-a-person-reads`, whose health check measures the wrong population —
finding 13.

**Rebuilt copies of an expression.** Clean in the new work.
`src/lib/merchant-application.test.ts` imports the real `APPLICATION_FIELDS`,
`STORED_FIELD_IDS`, `ENTITY_TYPES` and `PARK_MCC` and cross-checks each entity
type against the 0201 SQL text rather than restating it;
`the-mercury-rail.test.ts` imports the real `payoutKey`, `recipientKey`,
`mercuryConfigured`, `NOT_CONFIGURED` and `payoutEligibility`; the payout-export
route test does not restate `EXPORT_HEADER`.

**Absence-only tests.** Clean where it counts. 26 negative-only blocks in the
recently changed test files; nearly all are paired with a positive sibling in the
same describe, often named for it. `src/app/vendor/bank-actions.test.ts:179-191`
— the 0203 checking-versus-savings guard — tests both directions: refuses
`"current"`, accepts `"checking"` and `"savings"`, and verifies each was stored.

**Migration post-conditions 0200–0203 are better than the vitest layer.** Each
ends in a rolled-back `DO` block that exercises its refusals and raises
otherwise, with the outer handler swallowing only a `PROVEN` sentinel so it
cannot silently pass. 0202's six probes each check that a refusal came back *for
the right sentence*. The residual, noted and not raised: those post-conditions
ran once at apply time and nothing re-runs them, so a later
`create or replace` of a trigger has only prose-matching tests behind it.

---

## One note for the record

Nothing in `docs/platform-readiness-2026-10-06.md` that it marked fixed was
found unfixed. Three of its October findings are visible in this sweep as having
been built and then stranded one state short of working — the bank rail's ends
(now findings 1 and 11), the processor relationship (findings 2, 3, 14, 15) and
the resident's bank debit (finding 6). That is not a regression on October's
work; it is the same shape at the next layer.
