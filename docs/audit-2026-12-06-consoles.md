# The two consoles — audit, 6 December 2026

One domain: the park console (`src/app/park/*`) and the ops console
(`src/app/ops/*`) — the two screens Brendon sits in front of every day after
closing. Read-only pass. Nothing was fixed.

Verified against the working tree on `claude/haven-audit-agents-97f558` and
against **production** (`hxqsnzxiynilysekkfnj`, SELECT only). Line numbers are
from the files as they stand now.

Prior findings read first so nothing already closed is re-raised:
`docs/park-owner-audit-findings.md`, `docs/platform-readiness-2026-10-06.md`,
`docs/park-experience-blueprint.md`. Two are **not** fixed and are flagged
below (#5's sibling, and the `/park`-from-ops claim at
`platform-readiness-2026-10-06.md:144`).

## Production, as it actually stands today

| | |
|---|---|
| parks | 1 — The Haven, `active = false`, `cutover_date = 2027-01-01` |
| lots | 21, all `lifecycle = live`, all `active`; **Lot 11 `park_owned_home = true`** |
| `lot_rates` | 21 rows, all `$400.00` monthly (the $142.53 fee is the other half of $542.53) |
| households | **0** — `lot_reservations` 0, `park_renters` 0 |
| money | `park_charges` 0 · `park_payments` 0 · `park_reminders` 0 · `lakelife_park_invoices` 0 |
| costs | 4 rows, **every one period `2026-06-01 → 2026-07-01`**, `allocation_method = fee_covered` |
| schedules | 2 — LaGrange sewer (monthly, due 5th), property tax (annual, due month 11) |
| fees | 1 — Grounds fee $142.53/mo, `long_term`, covers water/sewer/trash/common_electric/grounds/other |
| software fee | `lakelife_park_terms`: `fee_start_month = 2027-06`, `fee_per_lot_cents = NULL` (so the $8 dial applies) |
| crews | 3 vendors, all fixtures → `liveCrews = 0` |
| processor | `processor_accounts` 0 · `processor_events` 0 · `accepts_online_rent = true` |
| notices | `notices_held_at = 2026-08-26` — held, deliberately |
| people | `park_members` 1 (owner), `park_member_invites` 0 ever |
| nightly | `park_machine_runs` green every lake day through 5 Dec, `ok = true`, `found = 0` |
| terms | his latest acceptance is **`tos-v3-beta`** (26 Aug). Code is on **`tos-v5-beta`** |

---

# The twelve, worst first

### 1. The merchant application is the one card on `/park/setup` the page's own unsaved-work guard does not know about

**Confirmed.**

`/park/setup` is wrapped in `UnsavedWatch` (`src/app/park/setup/page.tsx:71`),
whose whole purpose is stated in its own header: *"ONE PLACE THAT SAVES, ON A
PAGE WITH FOUR SAVE BUTTONS"* (`src/components/UnsavedGuard.tsx:13`). Four
cards register with it — `ParkSetup.tsx:81`, `ParkDials.tsx:71`,
`ParkOnlineRent.tsx:107`, `ParkStreams.tsx:74`.

The page now has a **fifth** card: `ParkMerchantApplication`
(`src/app/park/setup/page.tsx:132`), fifteen fields plus the EIN, with its own
`Save for later`. It never calls `useUnsavedCard`. Three consequences, all
from the same miss:

- Its Save is `disabled={pending}` only (`ParkMerchantApplication.tsx:195`) —
  always live, with no dirty tracking. The guard's promise that *"the button
  he can see is never a button that lies about his work"* is false for it.
- The nav-click interceptor returns early on `live.current.length === 0`
  (`UnsavedGuard.tsx:101`). So when the merchant application is the **only**
  dirty card — the normal case, since it is the longest form on the page — a
  tap on any ParkNav tab or pill navigates with **no prompt at all** and the
  typed values are gone.
- `beforeunload` returns early for the same reason (`:86`), so a reload or a
  closed tab loses it silently too.

**Who's hurt:** Brendon, in December, filling in the underwriting application
that is the gate on residents ever paying rent in the app. He checks eleven
prefilled fields, corrects the two volume numbers, taps "Money" to look
something up, and comes back to the server's draft.

`src/components/ParkMerchantApplication.tsx:64`, `:195`;
`src/components/UnsavedGuard.tsx:86`, `:101`; `src/app/park/setup/page.tsx:71`, `:132`.

**Blocks:** neither date. It costs work, not a deadline.

**Fix:** register the card — `useUnsavedCard({ key: "park-merchant-application", label: "Getting you set up to take rent", dirty, save: saveDraft })`
with `dirty` compared against `initial`, and gate its Save on `dirty` the way the other four are.

---

### 2. The readiness checklist renders twice on `/park/today`, today and every morning until 1 January

**Confirmed — from the JSX structure, unambiguously.**

`src/components/ParkToday.tsx` has two sibling children in the same
`<div className="wrap">`:

- `:121` — `{view.beforeGoLive && view.readiness ? <ParkReadiness …/> : <div>…the money card…</div>}`
- `:182` — `{view.readiness && <ParkReadiness …/>}`

And the loader sets `readiness` non-null **whenever** `beforeGoLive`
(`src/app/park/today-actions.ts:855`: `beforeGoLive || showReadinessOnToday(...)`).
So while `cutover_date > today` — which on production is every morning from
now until 1 January 2027 — **both** expressions render the same list with the
same props, one directly under the other.

This was introduced by the fix for the opposite bug. The comment at
`ParkToday.tsx:173-181` records that the gate *used* to read
`!view.beforeGoLive &&`, which hid the list for the whole setup window; the
repair deleted the gate instead of inverting it, and the duplicate is what
replaced the absence. The repo's own "fixing a contradiction can rebuild it".

The test written for exactly this branch cannot see it:
`src/components/ParkToday.test.tsx:92-96` renders `beforeGoLive: true` and
asserts `toContain("107 days to go-live.")` and `toContain("21 lots on file")`
— presence checks, true of one copy and of two.

**Who's hurt:** Brendon, now. At 375px the morning screen is two full
twelve-row checklists stacked before "Needs you", under a Welcome card.

`src/components/ParkToday.tsx:121`, `:182`; `src/app/park/today-actions.ts:855`.

**Blocks:** neither — but it is live on the screen he opens with coffee during
the closing window, and it is a one-line fix.

**Fix:** change `:182` to `{!view.beforeGoLive && view.readiness && …}` and add
a count assertion to the existing test.

---

### 3. Lot 11, the park's own home, is an empty let-able lot to every occupancy reader and not a lot at all to both money readers

**Confirmed.**

`park_owned_home` has exactly four readers in `src`
(`park_lots` select sites aside): the platform-fee counter
(`src/lib/park-platform-fee.ts:117` — *"the park's own home"*, excluded), the
cost-share denominator (`src/app/park/cost-actions.ts:136`, `:905` — *"In the
denominator, never a payer… The park carries it."*), and `stream-actions.ts:93`.

It is **not** read by either occupancy rule:

- `summarise` (`src/app/park/park-helpers.ts:314-343`) skips `planned`,
  `renovating`, `retired`, `short_term` and `inactive` — and has no branch for
  `parkOwnedHome`. Lot 11 therefore lands in `s.lots++` and, with nobody on
  it, in `s.vacant++`, and in the denominator of
  `occupancyPct = (occupied + lapsed) / lots` (`:341`).
- `lotOccupancy` (`src/app/park/today-helpers.ts:1294-1356`) builds
  `vacantLotNumbers` from every live lot with no held row — Lot 11 included.

So from the first morning of occupancy, with 18 of the 20 let-able lots filled:

- `/park/today` reads **"18 of 21 lots taken."** and **"Empty: lot 11, lot X, lot Y."** — it names the park's own house as empty, every day, with nothing he can do about it.
- `/park` (the default landing screen) reads **Occupied 18 of 21 · Occupancy 86% · Vacant 3**.
- The `$8/lot` invoice counts **20**.

The real let-able occupancy is 18 of 20 — 90%. `park-helpers.ts:298-304` makes
precisely this argument for planned lots ("four unbuilt homes would take a true
91% down to 77%, and that number goes in front of a lender") and then does not
apply it to the one lot that can never be let.

`src/app/park/park-helpers.ts:314`, `:341`; `src/app/park/today-helpers.ts:1294`;
`src/lib/park-platform-fee.ts:117`; `src/app/park/cost-actions.ts:905`.

**Blocks:** neither — but it is wrong from 2 January onward and the figure goes
to a lender.

**Fix:** give `summarise` and `lotOccupancy` the same `parkOwnedHome` branch the
fee counter has (counted and said out loud, never in `lots`, `vacant` or the
percentage), and carry the flag through `RollRow.lot` and `lotOccupancy`'s rows.

---

### 4. Nothing anywhere can change who owns a park, and two screens tell him to ask LakeLife to do it

**Confirmed** (found by the handover sub-audit, verified against prod).

There is no `.update(` on `park_members` anywhere in `src`. The only
`role: "owner"` insert is `createPark` (`src/app/ops/parks-actions.ts:141`), and
both `guard_park_keeps_an_owner` (**0193**) and `guard_last_park_member`
(**0183**) refuse deleting a sole owner. Yet:

- `src/app/park/handoff-actions.ts:295` — *"Changing who owns a park isn't something this screen does — ask LakeLife."*
- `src/app/profile/account-actions.ts:181` — *"Email hello@lakelife.ai and we'll move the park to another login first."*

Nobody — ops included — can perform either. Production holds exactly one
`park_members` row: owner, `brendonlochert@gmail.com`.

**Who's hurt:** Brendon the day the park should sit on a different login
(`blochert@bddev.co` already exists as a separate account), or the day that
Gmail is lost; and any future park sale. One of those two sentences is
addressed to himself.

**Blocks:** neither — a manager invitation (0193/0194/0195, verified working
end to end on prod inside a rolled-back `DO` block) is a usable day-to-day
substitute. It is the one unrecoverable state in this area.

**Fix:** one ops action that reassigns the owner row inside a transaction the
two guards tolerate; until it exists, make both sentences describe what
actually happens rather than promising a move.

---

### 5. When the evening check runs and fails, the morning screen says it has never run — and the recorded reason reaches no screen, ever

**Confirmed** (found by the reminders sub-audit).

Three collapses in one sentence:

- `liveness()` counts only `ok && finishedAt != null`
  (`src/app/park/machine-helpers.ts:83`), so a night that ran and failed is
  `never_ran` and prints *"The evening check hasn't run yet."* (`:125`). Its own
  test pins that: `machine-helpers.test.ts:32`.
- The loader reads only the last 7 nights
  (`src/app/park/today-actions.ts:636`), so once it has been failing for eight
  days the pure function is handed `[]` and the `stale` branch
  (*"Nothing has been checked since …"*, `machine-helpers.ts:136`) is
  **unreachable** — the last-checked date is lost entirely.
- `park_machine_runs.error` is written (`src/lib/park-machine.ts:266`),
  selected twice (`today-actions.ts:634`, `ops/automation-health.ts:225`),
  mapped onto both view models — and **rendered nowhere**. `ParkToday.tsx:57`
  and `:219` render only `alarm` and `line`; `OpsAutomationHealth.tsx:35`
  likewise. Migration **0079**'s `machine_run_failure_has_a_reason` CHECK
  guarantees a reason exists and nothing shows it.

The ops console is honest in the same state (*"No nightly run has finished in
the last 8 nights"*, `automation-health.ts:140`), so two screens tell two
stories and the misleading one is the one he opens daily.

**Not fixed, related:** `src/lib/park-machine.ts:175-178` still reads
`park_charges` with no date floor, no limit and no `.neq("status","void")`,
twenty lines below a read that has both — `platform-readiness-2026-10-06.md:154`
and `:637`, written two months ago. Both halves are still open. At ~21 charges a
month from January, the `.in("charge_id", …)` query string crosses a common
8KB request-line limit in late 2027, and when it trips the park's evening check
dies every night while the screen above says it never ran.

**Blocks:** neither — but it goes live 15 December and it is the only
error-detection surface the park has.

**Fix:** widen the runs read past the verdict window, give `liveness` a third
state for "ran and failed", and print `error` (and `brokenRunners`) in the alarm.

---

### 6. Two "needs you today" cards on the ops console point their verb at a tab that cannot show the thing, and one of them can never be cleared

**Confirmed.**

`opsTasks` raises two `now`-urgency rows on the money rails:

- `money-stuck-in-flight` (`src/app/ops/ops-today-helpers.ts:252-265`) — *"N bank payments worth $X have been on the way for up to D working days and never landed"* → button **"Check they actually went"** → `tab: "parks"`.
- `processor-events-unread` (`:267-277`) — *"N messages from the payment processor have arrived and nothing has acted on them. One of them may be a bank payment that came back."* → button **"Read what they sent"** → `tab: "parks"`.

The parks tab renders `ParkEnquiries`, `OpsPaymentSetup` and `ParkBoard`
(`src/components/ops/OpsShell.tsx:212-222`). None of them shows a payment or a
processor event, and neither loader's result is even passed to `OpsShell`
(`src/app/ops/page.tsx:519-522`). Worse, both loaders return **aggregates
only** — `{count, cents, worstWeekdays}` and a bare count
(`src/app/ops/money-rail-data.ts:55`, `:94`) — so nothing anywhere names which
park, which household or which payment. The only screen that lists in-flight
money per payment is `ParkMoneyInFlight` on `/park/rent`
(`src/app/park/rent/page.tsx:120`) — a park-owner screen ops cannot open
(see #6's note below).

And `processor_events.processed_at` has **no writer**: the webhook inserts with
it null (`src/app/api/processor/webhook/route.ts:98`) and the drainer is, by its
own comment, *"written after the processor call, against real event names"* and
does not exist. So from the first webhook delivery the count only ever rises —
a permanent red card with a button that goes to the wrong screen.

This is the exact defect `OpsToday` was built to remove, reintroduced for the
two newest rails.

**Side finding, and `platform-readiness-2026-10-06.md:144` is NOT fixed:**
`assertMyPark` (`src/app/park/data.ts:152-177`) reads `park_members` only and
has no ops bypass, so an ops login cannot open a single `/park/*` screen — while
`handoff-helpers.ts:101` refuses an ops address with *"They can already see
every park."* It cannot. (Harmless at The Haven, where he is the owner; it is
the park-#2 support story.)

**Blocks:** neither — no processor is connected, so both counts read 0 today.

**Fix:** carry park and payment identity out of both loaders, give the parks tab
a list for each, and point the verbs at it; write `processed_at` (even if only
"read and dismissed") so the second count can go down.

---

### 7. The 44px touch floor is undone on exactly two controls in the product — both of them on the morning screen — and the guard built to catch that cannot see them

**Confirmed, by re-running the guard's own scanner.**

`.ll-btn` has **no** `min-height` of its own; it reaches 43.7px from
`padding: 11px 20px` alone (`src/app/globals.css:260-273`). Only `.ll-btn.sm`
carries the explicit `min-height: 44px` (`:312`).

`ParkToday.tsx` overrides that padding on its two task-card links:

- `:327-328` — `<Link className="ll-btn" … style={{ padding: "6px 14px", fontSize: 14 }}>Sort it</Link>`
- `:335-336` — `<Link className="ll-btn ghost" … style={{ padding: "6px 12px", fontSize: 14 }}>Open the ledger</Link>`

That is ~34px, beside sibling `Not this week` / `Don't mention it again`
buttons that *are* `.sm` and therefore 44px, with an 8px gap, on a phone.

The guard exists and passes:
`src/lib/a-thumb-is-the-same-size-on-a-small-button.test.ts:124` — *"NO .ll-btn
WITHOUT .sm CARRIES AN INLINE VERTICAL PADDING BELOW 11px"*. Its element
scanner matches `<(?:button|a|label|div)\b…>` (`:75`) and **`Link` is not in the
list**. I re-ran that scanner verbatim with and without `Link`: 462 buttons
found and 0 offenders as written; 562 buttons and exactly the two above with
`Link` added. 100 `.ll-btn` links across the app are invisible to it, and the
only two offenders among them are on the screen he opens every morning.

`src/components/ParkToday.tsx:327`, `:335`;
`src/lib/a-thumb-is-the-same-size-on-a-small-button.test.ts:75`, `:124`;
`src/app/globals.css:260`, `:312`.

**Blocks:** neither.

**Fix:** add `sm` to both classNames and drop the inline padding; add `Link` to
the scanner's tag list in the same commit, so it fails first.

---

### 8. The park console opens on a terms gate that says "One read-through, once" — for the third time — and the readiness row for not having accepted can never be seen

**Confirmed, including against production.**

`src/app/park/layout.tsx:45` returns **only** `TermsGate` and no children when
`hasAccepted(user, "tos", TOS_VERSION)` is false. It wraps every route under
`/park`. On production his most recent acceptance is `tos-v3-beta`
(26 Aug 2026); `TOS_VERSION` is `tos-v5-beta` (`src/lib/tos.ts:89`), with v4
and v5 both in `src/lib/terms-versions.ts`. So the whole park console — Today,
Rent roll, Rent, Costs, Statements, Lots, Setup, Import, People, Visits,
Documents, Amenities, Onboard — is a terms card until he taps "I agree". The
statements CSV route 403s too (`src/lib/terms-gate-route.ts:48`).

The accept path itself is good (`AcceptTermsButton` reports failures and does
not hang), so this is one tap, not a lock. What is wrong is what it says:

- *"One read-through, once."* (`layout.tsx:55`) — it will be the **third**
  time, and v5 is the fifth version.
- *"Before you run a park here"* (`:53`) — on a park he has run since August.

And a dead branch falls out of it: the readiness list's not-accepted row
(`src/app/park/readiness.ts:348`, *"LakeLife's park terms not accepted yet"*,
`optional: false`) can only render on `/park/setup` or `/park/today`
(`ParkReadiness` has no other caller) — both behind the gate. So for a park
member the row is unreachable: it is drawable only once it is done.
`readinessProgress` therefore always counts terms as a required row that is done.

`src/app/park/layout.tsx:45`, `:53`, `:55`; `src/lib/tos.ts:89`;
`src/app/park/readiness.ts:348`; `src/app/park/readiness-data.ts:92`.

**Blocks:** neither (one tap) — but it is the first screen of 2 January.

**Fix:** say "there's an updated agreement" rather than "once" when a prior
version was accepted, and either drop the unreachable readiness row or move the
not-accepted case to a surface outside the gate.

---

### 9. "Getting The Haven ready" sits above a billing park, with a required "Publish my park" row he cannot tick off or dismiss

**Confirmed.**

`readinessHeadline` uses the countdown wording only while
`cutoverOn >= today` (`src/app/park/readiness.ts:436`). From 2 January it
always returns **"Getting The Haven ready — N of M done."** — rendered directly
under a money card showing live rent and arrears.

And it will not go away. The published row is `optional: false`
(`readiness.ts:355-375`), `showReadinessOnToday` is
`!f.published || !readinessComplete(rows)` (`:430`), and production has
`parks.active = false`. Unlike the first-run welcome card — which has a
"Don't show this again" writing to `park_task_states`
(`ParkToday.tsx:84`, `today-actions.ts:884`) — the readiness card has **no
dismissal of any kind**, and `visibleTasks`' snooze/dismiss machinery is never
consulted for it. A park he keeps unlisted carries the card on
`/park/today` and `/park/setup` for ever, with a `next` instructing him to
publish.

**What would settle the severity:** whether he intends to publish The Haven. If
he does, this is only the wrong headline for a day. If he does not — and the
park is 18/18 let, so it has no need of a public page — it is a permanent nag
about a decision he has made.

`src/app/park/readiness.ts:358`, `:430`, `:436`; `src/components/ParkToday.tsx:182`.

**Blocks:** neither.

**Fix:** let the published row be dismissed per park (a `park_task_states` key,
as the welcome card does), and drop the "Getting … ready" headline once the
park has raised a bill.

---

### 10. The costs card sums every bill ever entered, with no period and no period label, directly above a fee comparison that is explicitly monthly

**Confirmed.**

`listCosts` (`src/app/park/cost-actions.ts:619-684`) reads `park_costs`
`order period_start desc limit(120)` with **no period filter**, and
`recoveryByCategory` (`src/app/park/cost-helpers.ts:402-457`) sums every row it
is handed. `ParkCosts`' headline card (`src/components/ParkCosts.tsx:145-214`)
renders `you paid / split across the lots / actually on a bill / still yours`
with **no heading and no period** anywhere on it.

The card immediately below it is monthly by construction and says so:
`checkCoverage` divides each row by `costMonths(period_start, period_end)`
(`src/app/park/fee-helpers.ts:342-410`), `coverageSummary` states the figures
are monthly, and `evidenceLine` names the denominator per bill. That half is
excellent. The screen's own intro — *"Enter your bills here and the fee below
gets checked against them — that comparison is the only honest answer to 'is my
grounds fee set right?'"* (`ParkCosts.tsx:139-142`) — puts an untotalled
running sum and a monthly figure in one viewport and invites him to read one
against the other.

Today that is accidentally harmless: all four production rows are the same
June 2026 month, so the sum *is* one month. From January he enters a sewer bill
every month, and by December 2027 "you paid" is twelve sewers plus four
baselines against a $142.53 monthly fee. The `limit(120)` then silently starts
dropping the oldest rows out of a total that has no label saying what it covers.

Second clause on the same card: every production row carries
`allocation_method = 'fee_covered'`, and `recoveredByFee` is gated on
`feesPage.coveragePayers > 0` (`src/app/park/costs/page.tsx:52`) — correctly,
*"a fee that nobody pays recovers nothing"*. So until a household is on a lot
the card reads **"still yours $1,887.46"** over four rows that each say
`fee_covered` on them, under a note nudging him to pass water and trash on.

`src/app/park/cost-actions.ts:619`, `:629`; `src/app/park/cost-helpers.ts:402`;
`src/components/ParkCosts.tsx:145`.

**Blocks:** neither (bites from mid-2027).

**Fix:** put a period selector on the costs card — or at minimum a label saying
which months the four numbers cover — and reuse `costMonths` so the top card
and the fee card are denominated the same way.

---

### 11. The default park landing screen reports occupancy as a rounded percentage of twenty-one lots

**Confirmed.**

`src/components/ParkRentRoll.tsx:500-511` renders an "Occupancy" tile as
`${summary.occupancyPct}%`, from
`Math.round(((occupied + lapsed) / lots) * 100)` (`park-helpers.ts:341`). At 21
lots one lot is 4.76 points, so 18 let reads **86%** — a number that cannot be
inverted to a lot count, beside a tile that already says "Occupied 18 · of 21
lots". With Lot 11 in the denominator (#3) it is wrong as well as unreadable.

The codebase states the opposite rule for itself, in words, elsewhere:
`src/app/park/document-helpers.ts:130` — *"COUNTS, NEVER PERCENTAGES. At
twenty-one households '67% opened' is …"*; and `/park/today`'s occupancy line
follows it (`today-helpers.ts:361-383`: "18 of 21 lots taken. Empty: lot 7, lot
12.").

The two already-fixed hazards around this tile (a measured-looking 0% before
go-live, and 100% on the morning every lease lapsed) are genuinely handled at
`:489-511`. What is left is the percentage itself.

**Blocks:** neither.

**Fix:** replace the tile's value with the count it is already computing, or
drop the tile — "Occupied 18 of 21" is the whole answer at this size.

---

### 12. The ops quiet sentence counts three questions it never asked

**Confirmed in code; unreachable on today's data.**

Three ops loaders deliberately return `null` on a failed read so a dropped
connection cannot read as "all clear" — `getProcessorQueue`,
`getPlatformBillingGaps`, `getStuckInFlight` / `getUnreadProcessorEvents`. Each
is then folded into `facts` as a zero
(`src/app/ops/page.tsx:285`, `:291-299`), with the justification *"A FAILED READ
IS NOT AN EMPTY QUEUE … The console already says what it checked in its quiet
sentence."*

It does not. `opsQuietSentence` (`src/app/ops/ops-today-helpers.ts:321-329`)
counts `Object.keys(f).length` and asserts four facts flatly: *"Nothing needs
you right now. N crews are live, no job is without one, nobody is waiting on a
reply, and no payout is stuck. 28 things were checked to say that."* Nothing
distinguishes a question that was asked and answered from one whose loader threw
and was counted as a zero.

Not reachable today: `liveCrews === 0` on production always pushes the "No crew
can take any job" task (`ops-today-helpers.ts:196`), so `tasks.length > 0` and
the quiet branch never renders. It wakes up the day the first real crew signs.

**Blocks:** neither.

**Fix:** carry the three `null`s into `OpsFacts` as a list of unread checks and
have the quiet sentence name them ("…26 of 28 things were checked; we couldn't
read the payment-setup queue or our own billing").

---

## What the owner sees on the morning of 2 January

Honestly, against production as it stands **today** (no roll loaded):

1. He opens `/park` or `/park/today` and gets **the terms card** — "Before you
   run a park here 🌊 … One read-through, once." One tap clears it (#8).
2. `/park/today` then draws, top to bottom:
   - No dead-man alarm. The nightly is genuinely alive — 114 consecutive green
     runs on prod, last one 5 December.
   - **"Welcome to LakeLife 🌊"** — `firstRunCard` is non-null because the park
     is unpublished and no bill or payment exists.
   - Last night's findings: nothing (`found = 0` every night).
   - The money card: **"Nothing has come in yet this month."** ·
     **"Nothing billed yet this month."** · **"0 of 21 lots taken. 21 empty."**
     Those are all true — there are no households on production.
   - The readiness list, once (`beforeGoLive` is now false), headed
     **"Getting The Haven ready — N of M done."** with
     **"Not published — only you can see it"** undone and undismissable (#9),
     and the honest **"Notices on hold since August 26, 2026 — nobody on your
     roll is written to"**.
   - Needs you: **one** card — the LaGrange sewer bill for January, due the
     5th, which is correct and actionable. No raise-bills card, because
     `liveOccupiedLots` is 0.
   - "Checked: costs." — the only thing there is to check.
3. If the roll **is** loaded by then, which is the plan, the same screen instead
   shows **"18 households have no January 2027 bill"** with its own
   `Raise the bills` button (verified: the `month_not_billed` card fires on
   2 January, `until = -1`, urgency overdue, and `runTaskAction` dispatches
   `raise_bills` for 2027-01) — and **"18 of 21 lots taken. Empty: lot 11, …"**,
   naming his own house (#3).
4. The two buttons on every one of those task cards are ~34px tall next to
   44px siblings (#7).
5. `/ops` opens with four tiles reading **0 · 0 · $0 · $0**, each correctly
   footnoted **"no live crew yet"**, and a gold **"Needs you today"** card whose
   first line is **"No crew can take any job — there is not one active,
   non-test crew on the platform."** It opens on the Crews tab, not Jobs. The
   old four-zeros defect is genuinely fixed.
6. Rent in January is cash and cheque, hand-keyed. Nothing on either console
   quotes or charges the LakeLife software fee: `fee_start_month = 2027-06` on
   production, `getPlatformBillingGaps` returns `[]` for any month before it,
   and the fee appears in `src/app/ops/*` only — never on a park screen.

Nothing I found in either console stops him billing 18 households on 2 January.

---

## What I checked and found sound

Chains walked end to end, not scanned:

- **`/park/today`'s whole loader.** Every read in `today-actions.ts` goes
  through `mustRead` and throws to the error boundary rather than rendering a
  confident empty state — 14 of them, each with a comment naming the calm
  sentence a swallowed failure would have reached. The money block reconciles:
  the headline is every dollar received, the off-book clause names the
  difference, hand-backs are their own clause (0168), disputed and clearing
  money are separated out of arrears (0191), and `quiet` is suppressed when
  `arrearsLine` or `disputedLine` is non-null. Arrears are keyed on the park,
  not the month, so the debt cannot roll off the list.
- **The go-live boundary, simulated for 2 January 2027 against real
  production rows.** The reminder walk's floor resolves to `2027-01-01`
  (`today-actions.ts:764-776`), so neither the December sewer nor the seller's
  property tax is raised; the annual tax is clipped 312 days out by
  `BILL_DUE_LEAD_DAYS`. `periodIsBillable` / `firstBillablePeriod` /
  `preCutoverCostRefusal` all treat a 1st-of-month go-live as wholly ours, and
  the card only offers a tap the action would accept.
- **The software fee.** `fee_per_lot_cents`/`fee_start_month` are read in
  `src/app/ops/*` and nowhere else. `getParkFeeView` uses `mustRead` for the
  terms (*"a failed terms read must not read as 'not billing'"*) and `softRead`
  for the raised rows, keeps the live figure and the frozen rows apart, and
  `lotsThatMoved` names the lots that changed since the last raise.
- **Statements are month/quarter/year selectable**, as asked:
  `ParkStatements.tsx:153-182` draws Last month · This month · Q1–Q4 · this
  year · last year · any two dates, and labels a part-period as one.
- **The six tabs plus pill row.** `ParkNav`'s `matchLength` keeps the bare
  `/park` exact so an unlisted route lights nothing, and the most specific
  prefix wins (`/park/statements/export` lights Statements). The notice hold is
  drawn on every park screen with the route that lifts it.
- **Every card carries its own verb** where it can act (`runTaskAction`
  dispatches on a word, not a function, and refuses an unknown kind out loud);
  "Sort it" survives only on cards that genuinely need a form. `OpsToday` does
  the same and its tab buttons scroll the strip into view.
- **The iOS zoom floor holds app-wide.** `globals.css:374` and `:386` set 16px
  on every field, select and textarea, and
  `design-system-holds.test.ts:283-316` walks every `fontSize` back to its
  owning tag and proves itself against a planted offender. Zero offenders.
- **Wide ops tables are all wrapped in `overflowX: auto`** (MarginTable,
  MarginHealth, PayoutQueue, StorageLedger), both tab strips wrap rather than
  clip, and the six-box code row has its measured `min-width: 0` fix.
- **Manager seats work end to end today** (sub-audit, proved on prod inside a
  rolled-back `DO` block): ParkNav pill → `/park/people` → "Send the
  invitation" → `park_member_invites` (0193/0195) → signup → `/portal`
  `claimParkInvite` → `park_members` with `role: manager`, gated by 0194's
  `guard_manager_was_invited`. An uninvited manager is refused; an
  `role = 'owner'` invitation is refused. Every column those constraints read
  has a writer. `getParkPeople` uses `mustRead` and the page draws "We couldn't
  read who can open this park just now" rather than "Only you".
  `platform-readiness-2026-10-06.md:298` is genuinely fixed.
- **`park_reminders.kind` + the 0192 partial index are correct** (sub-audit,
  verified against prod): the index is
  `UNIQUE (charge_id, party, kind) WHERE outcome IN ('sent','printed')`, `kind`
  is NOT NULL with a CHECK and is written explicitly at all seven insert sites,
  and there is no `ON CONFLICT`/`upsert` on the table at all — so the
  predicate-mismatch trap does not apply. The guard read is narrowed per kind
  and fails closed.
- **The nightly really runs and the digest really lands** (sub-audit, prod):
  `cron.job` has `lakelife-intraday` on `*/30`, `cron_runs` is fresh for both
  watched jobs, `email_receipts` shows the digest delivered to ops@lakelife.ai
  every day for 25 days, and `checkCronHealth` reads through `mustRead`.
- **`accepts_online_rent = true` with no processor does not lie.**
  `ParkOnlineRent.tsx:139-170` renders "**Not yet.** …" from the capability's
  own verdict, draws the one button he can act on and no others, and the
  readiness row takes its words from the same verdict rather than writing a
  second set.
- **Write paths report failures honestly.** Every `if (error)` in
  `src/app/park/actions.ts`, `cost-actions.ts`, `ledger-actions.ts` and
  `today-actions.ts` returns a sentence; none returns an empty list or a zero.
- **The ops console's defensive reads** are correctly split: `allSettled` with
  per-loader fallbacks whose shapes mean "we couldn't ask" (`week: null`,
  `runs: null`, `checked: false`) rather than "nothing happened", and the claim
  tally and stuck-households reads are caught separately so one failure cannot
  invent a quiet state out of the other's.

## Also raised by the two sub-audits, below the top twelve

- `MANAGER_CANNOT` (`handoff-helpers.ts:39`) names three owner-only acts; there
  is a fourth (`saveOnlineRent`, `actions.ts:1983`, gated via
  `canEnableParkServices`). The guard at
  `cannot-hand-it-to-an-admin.test.ts:182` counts **modules** containing one of
  two literals, and `actions.ts` already matches on another line — so a second
  act in that file is invisible to it. The screen itself is honest; the
  invitation email over-promises.
- `ParkPeople.tsx:189` gates *"Taking somebody off doesn't delete their
  account"* on `managers.length === 0` — inverted. It shows when there is
  nobody to take off and vanishes the moment the button exists. `ParkPeople` is
  never rendered in any test.
- `park_reminders` is **write-only**: `body`, `reason`, `channel`, `sent_at`
  and `sent_by` have no reader anywhere, under 0071's own comment that the body
  is kept because *"'we emailed you' is not evidence"*. And `sent_by` is set on
  every bill-announcement row and on none of the chase rows.
- `JOB_CEILING`/`mayAct`, `cutoverMonthNote` and `reconcileSummary` have no
  caller; `server-actions-have-callers.test.ts` only scans `"use server"`
  exports, so plain helpers have no ratchet.
- `readiness-data.ts:76` runs a per-park `park_reminders` count on every
  `/park/today` load whose only consumer (`firstRunCard`) returns null whenever
  a charge exists — and `park_reminders.charge_id` is NOT NULL, so the branch is
  unreachable.
- `src/components/ops/ParkBoard.tsx:132` prints `{p.members} manager(s)` from a
  count that includes the owner, so The Haven reads "1 manager" with zero.
- `park_cost_schedules` for the property tax has `covers_prior_period = false`
  on prod. Indiana bills the 2026 assessment in November 2027, which is the
  exact case 0170's flag exists to catch. Data, his call, lands Nov 2027.
- `cron.job.command` stores the cron bearer token in plaintext in the database.
  Not read or recorded; routed on as a note for whoever owns secrets.
