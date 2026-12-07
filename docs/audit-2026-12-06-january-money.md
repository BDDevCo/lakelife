# The January money path, audited — 6 December 2026

**Scope:** everything between "closing happens" and "the office has recorded
January's rent and every resident can see what they owe and what they paid."
Read-only. Nothing in the repository or the database was changed. Every
production claim below was checked against project `hxqsnzxiynilysekkfnj` with
SELECT only, or proved inside a `DO` block that raised and rolled back.

**What production actually holds today.** One park, The Haven
(`facade00-…-0001`), `active = false`, `cutover_date = 2027-01-01`,
`rent_due_day = 1`, `rent_notice_days = 30`, `card_fee_pct = 3.00`,
`accepts_online_rent = true`, `max_agreement_months = 6`,
`default_agreement_months = 1`. Twenty-one lots, all live, Lot 11 flagged
`park_owned_home`. Twenty-one `lot_rates` rows, every one $400 monthly. One
`park_fees` row — "Grounds fee", $142.53, monthly, `long_term`. Four
`park_costs` rows, all `period_start = 2026-06-01`, all `fee_covered`,
totalling $1,887.46 a month. `lakelife_park_terms`: `fee_start_month = 2027-06`,
`fee_per_lot_cents` NULL. **Zero rows** in `lot_reservations`, `park_renters`,
`park_charges`, `park_payments`, `lot_cost_shares`, `lot_rent_changes`,
`park_import_batches`, `processor_accounts`.

So nothing has started. Everything below is about what happens when it does.

---

## 1. The 1 January rent reset can no longer be done with the rent-change tool — that window shut on 2 December

**Confirmed.** Proved on production, rolled back.

The standing plan is "seller-roll rents are transitional, all reset 1 January."
There are two doors that can move a rent, and the one that matches those words
is now closed.

A rent change is refused unless `effective_on >= notice_given_on +
notice_days_required`, and the park's notice period is 30 days. Probed on prod
inside a `DO` block that raised:

```
park rent_notice_days = 30; today = 2026-12-06
PROBE1  effective 2027-01-01, notice given today  → REFUSED by rent_change_respects_notice
PROBE2  effective 2027-01-01, notice NULL         → accepted, but the row can never be applied
PROBE3  apply a change with no notice recorded    → REFUSED by rent_change_needs_notice
PROBE4  effective 2027-01-05, notice given today  → ACCEPTED — the earliest start now reachable
```

The latest day notice could have been served for a 1 January start was
**2 December 2026**. The screen does say so in words — `scheduleReRate` returns
"That's inside your 30-day notice period. The earliest this can start is
January 5, 2027" — so this is a closed door, not a silent one. But nothing
anywhere says it in advance, and the Today card that warns about a missed
notice (`today-helpers.ts:980`) only fires for a change *already scheduled*,
which none is.

**The path that still works** is the other door: each household signs a new
lease, and a new lease carries its own rent. That is not a rent change and
needs no notice. Findings 2 and 3 are about that door.

- Code: `src/app/park/rerate-actions.ts:166` (the refusal),
  `src/app/park/rerate-helpers.ts:184` (`earliestEffective = noticeGivenOn + noticeDays`).
  Constraint `rent_change_respects_notice`, migration 0061.
- Hurts: **the park owner** — he presses "Change the rent on everyone", types
  1 January, and is told no, with 25 days to find the other route.
- **Blocks 1 January** for this route. The signing route is unaffected.
- Fix: nothing to fix in code — the constraint is right. Say on the re-rate
  screen, before he types a date, that the earliest reachable start is
  `today + notice days`, and point at the signing door for a takeover reset.

---

## 2. A household with no email address can never be recorded as having signed, so it bills $400 instead of $542.53 — and the card that says so is the lowest-priority, dismissible item on the morning screen

**Confirmed** by tracing all three doors.

The $142.53 fee is withheld from any tenancy the park inherited:

```ts
// src/app/park/fee-helpers.ts:231
if ((stay.origin as string) === "grandfathered") return [];
```

That is deliberate and right — nobody agreed to it. The fee starts when the
household signs, which means a `lot_reservations` row with
`origin = 'office'`. Every door that writes one requires **an email and a
phone**:

- `src/app/park/sign-helpers.ts:281` — "They signed the new lease" on the rent
  roll, the only signing door. Refuses on `contactProblem`.
- `src/app/park/actions.ts:575` — "Someone lives here", asked **only** when the
  signed tick is set. So this door *will* file a no-email household — as a
  holdover, fee-exempt.
- `src/app/park/onboard-helpers.ts:229` — "Who lives here", the batch screen.
  Asks every row, signed or not, so a no-email household cannot be filed here
  at all.

The roll importer, by contrast, writes `email: row.email` with no check
(`src/app/park/import-actions.ts:812`), so a seller's roll with blank email
cells lands 18 grandfathered households that no door can then promote.

**What it costs, per household, per month: $142.53.** Across even four
households that is $570.12 a month, $6,841 a year.

**How it shows up.** The Today card exists and names the lots —
`src/app/park/today-helpers.ts:950` — but:

- it is `urgency: "whenever"` (`:961`), the lowest of three, so on the morning
  of 1 January it sits below everything else on the screen;
- `canDismiss: true` (`:963`), and a dismissal never expires;
- its words are about paperwork — "still on the arrangement they already had,
  so your agreement cap doesn't apply to them yet" — and **never mention the
  fee or the money**. The sentence that does (`src/components/ParkFees.tsx:147`,
  "This won't be charged to the N households you inherited") lives on a
  different screen, and the readiness row (`src/app/park/readiness.ts:243`)
  frames it as "N still lack an email or a number the office can ring",
  a contact-details chore.

Three screens each hold one third of the fact and none holds all of it.

- Hurts: **the park owner** (revenue he believes is billed and isn't) and **the
  office** (no way to see, from the run's report, which households paid the fee).
- **Does not block 1 January** — the run still works. It blocks the January
  *amount*, quietly, and compounds every month.
- Fix: put the money in the card — "Lots 9, 22 — $285.06 a month of Grounds fee
  isn't billed until they sign" — raise it above "whenever" on and after the
  cutover, and stop it being dismissible while the park is inside its first
  billed month.

---

## 3. Eighteen signings means eighteen separate forms, and the run's report is a single total

**Confirmed.** `recordSigning` has exactly one caller in the whole codebase:

```
src/components/ParkRentRoll.tsx:1325   const res = await recordSigning(parkId, seed.reservationId, form);
```

One household, one `reservationId`, one form — date, length, rent, email,
phone. There is no batch signing door. The batch screen that exists
(`commitOnboarding`) files *new* households and explicitly refuses a lot
somebody already holds ("Somebody is already on that lot.",
`src/app/park/onboard-actions.ts:290`), so once the roll is imported it cannot
help with the signings at all.

So 1 January is eighteen trips through a five-field form, each of which can be
refused for its own reason (date outside the window, length already over,
missing contact, a paid bill on the holdover). Then the run reports:

```
"18 bills raised for January 2027 — $9,765.54. Nobody has been told."
```

The count and the total. **Nothing in that sentence distinguishes eighteen
signed leases at $542.53 from seventeen signed leases and one holdover** — the
latter raises eighteen bills too, for $9,623.01. The only tell is $142.53 of
difference in a number nobody has an independent copy of.

- Code: `src/app/park/ledger-actions.ts:289` (`runCharges`), signal assembled at
  `:591`. `src/components/ParkRentRoll.tsx:1252` (the form).
- Hurts: **the office** on the day, and **the park owner** reconciling after.
- **Blocks 1 January operationally** — it is the single largest piece of
  hand-work in the whole plan, on the one day it cannot slip.
- Fix: add a batch signing control to the rent roll (one date, one length, one
  rent, tick the households) and break the run's signal out by basis: "18 bills
  — 17 on new leases at $542.53, 1 still on the arrangement they had at $400.00".

---

## 4. Three different January roll figures live on three screens, and none of them is what the software will raise

**Confirmed.** Re-derived independently from what production holds.

| Where | Number | What it actually counts |
|---|---|---|
| Readiness list, "rates" row | **$8,400.00** | Σ `lot_rates.amount` over all 21 live lots — a rate card, not a tenancy. Includes Lot 11 (the park's own house, earns nothing) and Lots 2 and 6 (vacant). Excludes the $142.53 fee entirely. |
| The plan, and the memory note | **$10,850.60** | Exactly 20 × $542.53 — every lot but Lot 11, including the two that are empty. |
| What `runCharges` will raise | **$9,765.54** | 18 × $542.53. Eighteen is the number of *leased* lots: 21 − Lot 11 (park-owned) − Lot 6 ("Open — needs home") − Lot 2 (vacant since late 2025). |

The gap between the plan and the software is **$1,085.06 a month** — two empty
lots — and it is not a defect: the software is right and the plan's number
counts rent on lots with nobody on them. The code's own rehearsal agrees:
`src/app/park/january.test.ts:551` asserts "Bill 18 households for January
2027 — $9,765.54", and `src/app/park/ledger-helpers.test.ts:279` the same for
February.

The readiness figure is the one that is actually wrong as a sentence:

```ts
// src/app/park/readiness-data.ts:637
const monthlyRoll = liveRates
  .filter((r) => (r.term as string) === "monthly")
  .reduce((s, r) => s + Number(r.amount ?? 0), 0);
```

rendered as "Every live lot has a rent — 21 of 21, **$8,400.00 a month**"
(`src/app/park/readiness.ts:213`). It reads as a roll and is a price list.

**One more figure that is off for the same reason.** The margin on the fee is
$142.53 minus the real shared cost per *paying* lot. At 20 lots that is
$1,887.46 / 20 = $94.37, so **+$48.16 a lot** — the number in the project
memory. At the 18 lots that will actually be billed it is $1,887.46 / 18 =
$104.86, so **+$37.67 a lot**, $678.08 a month in total. The coverage card
computes this correctly once there are payers (see finding 6); the figure
carried in the plan is the 20-lot one.

- Hurts: **the park owner** (he will reconcile January against $10,850.60 and
  find $9,765.54, with no screen explaining the difference) and **the
  accountant**.
- **Does not block 1 January.** It guarantees an unexplained variance on
  2 January.
- Fix: label the readiness figure as a rate card, not a roll ("21 lots priced,
  $8,400 a month if every lot were let"), and add a line that states the
  expected roll from the tenancies actually filed, fee included.

---

## 5. A rent of zero bills the grounds fee on its own, and the run counts it as billed

**Confirmed.** `buildStatement` withholds a total only when rent is `null`:

```ts
// src/app/park/statement-helpers.ts:178
if (rent == null) { problems.push("No rent is set…") }
```

`rent === 0` falls through, pushes a `Lot rent $0.00` line, and the fee line is
added at `:206` — so the total is $142.53 and `problems` is empty.
`classifyForRun` (`src/app/park/ledger-helpers.ts:895`) tests the statement
**total**, not the rent, so $142.53 ≠ 0 and the row is classified `"bill"`.

**The fee is what hides it.** With no monthly fee a zero rent totals 0 and *is*
caught as `noRent`. The Haven's exact configuration is the one where it is not.

Both rent doors accept 0 (`src/app/park/park-helpers.ts:1977` and `:1282` test
only `n < 0`), and so does the database — proved on prod, rolled back:
`PROBE5 (rent set to 0): ACCEPTED`, because
`lot_reservations_quoted_amount_check` is `quoted_amount IS NULL OR
quoted_amount >= 0`. No test anywhere passes `rent: 0`.

- Hurts: **the resident** — a frozen, uneditable bill reading "Lot rent $0.00 ·
  for the month" and "Grounds fee $142.53", which she pays believing it settled
  — and **the park owner**, who sees $142.53 beside seventeen $542.53s while the
  one sentence written to catch this ("8 skipped — no rent set") never fires.
- **Does not block 1 January**, but 21 rents are keyed on or around that day
  and a single stray `0` is absorbed silently and permanently.
- Fix: refuse `amount <= 0` in `buildTenant` / `buildTenantEdit` the way
  `saveFee` already refuses a zero fee, and treat `rent === 0` as a `problems`
  entry in `buildStatement`.

---

## 6. The "is my fee covering my costs" comparison is silent for the whole of the window in which he is deciding $142.53

**Confirmed.** `coverageSummary` returns from its `payers === 0` branch before
it ever reaches the margin sentence:

```ts
// src/app/park/fee-helpers.ts:490
if (feeCount > 0 && payers === 0) { …return the upcoming/nobody sentence… }
…
// :521
if (check.margin >= 0) return "…ahead by $X a lot.";
```

`coveragePayers` counts tenancies covering **today** (`fee-actions.ts:114-131`).
Production has zero `lot_reservations`, so it is 0 now; and on 20 December,
with eighteen leases filed for 1 January, it is **still** 0 — the `upcoming`
set catches those, but only for the sentence, not for the comparison.

So today the card says *"Nobody is on a lot yet, so this fee is collecting
nothing."* After the leases are filed it says *"Nobody is billed it yet — 18
households will be from January 2027, $2,565.54 a month."* The sentence he
needs — "against $1,887.46 a month of real cost, ahead by $37.67 a lot" —
never appears, although every input for it is already in hand. Worse,
`evidenceLine` renders regardless (gated only on `actualCost > 0`,
`src/components/ParkFees.tsx:167`), so a caveat about the evidence sits under a
headline that made no claim.

- Hurts: **the park owner**, on the one screen built to answer whether $142.53
  is set right, in the 25 days before eighteen households sign at that number.
- **Blocks the decision** 1 January locks in for a year, not the mechanics.
- Fix: when `payers === 0` but `upcoming` exists, keep the upcoming clause and
  then run the same margin sentence against `upcoming.count` / `upcoming.income`.

---

## 7. A payment the database has already matched can be overwritten with "we looked and couldn't find it" — and only the resident ever sees that sentence

**Confirmed.** Proved on production, rolled back.

`resolvePaymentClaim` writes `resolved_at / resolution / resolution_note /
resolved_by` with **no `.is("resolved_at", null)` filter**
(`src/app/park/ledger-actions.ts:2058`), and its pre-read at `:2046` checks
park ownership but never whether the claim is already answered. There are **no
triggers at all** on `park_payment_claims` in production (verified against
`pg_trigger`), so nothing freezes the answer the way 0173 freezes a payment's
stamps and 0190 freezes a void.

The chain proved on prod: household claims she paid cash → the office keys the
cheque → 0074's trigger closes the claim as `matched` and the bill goes
`paid / 542.53` → the UPDATE above then rewrites it to `resolution =
'not_found'` with a "checked the drawer and the bank — no such payment" note,
while the bill stays `paid / 542.53`.

The sibling control guards; this one does not. "Yes — I collected it" goes
through `confirmClaimCollected`, which checks `if (claim.resolved_at) return
"That one's already been answered."` (`:2131`). The "no such payment" button
beside it on the same form has no equivalent, so one stale panel and one tap
lands the overwrite — and with two park members now possible (0193/0194) it is
a plain race.

**On screen:** `src/components/RenterHome.tsx:369` renders `ClaimAnswer`
whenever `claimAnswer` is set, **not gated on `outstanding`** — so the
resident's only screen shows "Paid in full" and, in amber directly beneath it,
*"they checked and could not find the payment you said you made on 4 January,
so this is owed again"*. She cannot reply: her bill has no balance, so
`canSayAgain` is false and the "I paid" form is hidden. The office sees a clean
paid row, because **every** reader of `park_payment_claims` filters
`resolved_at is null` — `ledger-actions.ts:1782`, `:1427`, `pos-actions.ts:185`,
`today-actions.ts:216`, `pay-actions.ts:172`/`:442`, `confirm-server.ts:654`,
`park-machine.ts:187` — with one exception: `src/app/parks/my-data.ts:650`, the
resident's own loader.

- Hurts: **the resident** (accused on her own screen, with no door) and **the
  office** (cannot see or undo what it said).
- **Neither** blocks January. It is the first thing that happens when a
  household disagrees about cash, which at a cash park is the normal case.
- Fix: add `.is("resolved_at", null)` to the update and report "that one's
  already been answered" when it matches nothing — the shape
  `handBackOnAccount` (`money-actions.ts:915`) and `voidCharge`
  (`ledger-actions.ts:1518`) already use; the durable version is a 0173-style
  one-way guard on the table.

---

## 8. "Your real cost is $1,887.46 a month" is an undated all-time average resting on four bills that are seven months old

**Confirmed.** `fee-actions.ts:81` reads `park_costs` for the park with **no
period window and no limit**, and `checkCoverage`
(`src/app/park/fee-helpers.ts:383`) sums every row ever into `spentBy`, dividing
by the months those rows were filed against.

Right now the only four rows are June 2026. In December and January the card
will state *"$1,887.46 a month of real cost"* with nothing saying the newest
bill is seven months old. `evidenceLine` (`:429`) says *"From one month of
bills"* but never says **which** month. The sewer line already moved
$1,308.76 → $1,405.36 inside 2026, and `common_electric` is a six-bill
year-to-date average of a seasonal bill.

Structurally it gets worse, not better: by 2030 the sewer figure is a four-year
mean, and because utility costs rise the error is permanently in the
reassuring direction — the same drift the per-category denominator was
introduced to stop, one level up.

- Hurts: **the park owner**. It is the sentence he sets twenty households' fee by.
- **Neither.**
- Fix: window the read (trailing 12 months, or the newest N filed months per
  category) and name the window in `coverageSummary` and `evidenceLine` in words.

---

## 9. The lots screen describes a per-household cost split that does not happen, and will read an annual tax bill as a month

**Confirmed.**

`getSharedCostBaseline` (`src/app/park/cost-actions.ts:871`) selects
`category, amount_paid, period_start` — **not `period_end`** — and sums the
latest filed month's rows whose *category* `canSplit`. `costMonths`
(`cost-helpers.ts:170`), the one function that answers "how many months is this
bill for", has exactly one caller in the codebase (`fee-helpers.ts:387`), and
this reader is not it. It also ignores `allocation_method` entirely.

Two errors in one figure:

- **Live today.** All four Haven rows are `allocation_method = 'fee_covered'`,
  `allocated_total = 0`, and `lot_cost_shares` holds **zero rows** — nothing is
  split across anybody. `monthlyShared` is nevertheless $1,887.46, and
  `/park/lots` renders *"What this does to a $1,887.46 month of shared costs —
  Each household: $89.88 → $81.19"* (`src/components/AddLots.tsx:114`,
  `denominatorImpact` at `park-helpers.ts:2134`). The $89.88 is $1,887.46 / 21,
  which divides the park's real cost across its own house and two empty lots
  and then reports it as what a household bears.
- **Next, and dated.** Production carries an **active annual `tax` reminder**
  (`park_cost_schedules` row `d2a536f5…`, cadence `annual`, due month 11) and
  The Haven's property tax is $3,517.96 **for the year**. The costs form takes
  two free dates, so entering it whole gives a 12-month row; this reader calls
  it a month, and the lots screen would report a "$3,517.96 month of shared
  costs" with per-lot figures twelve times too high.

- Hurts: **the park owner**, deciding whether to bring Lots 2 and 6 online.
- **Neither.**
- Fix: select `period_end` and divide by `costMonths`, and exclude
  `fee_covered` / `park_only` rows from a figure labelled "shared costs".

---

## 10. Nothing records who took the cash in

**Confirmed.** A column with neither a writer nor a reader.

`park_payments.recorded_by` exists in production — migration 0070 line 97,
`references public.users(id)` — and is documented in
`docs/park-module-phase2-design.md:1864` as "the office window". There is **no
occurrence of it anywhere in `src`**: not written by `recordPayment`,
`recordOnAccount`, `recordDeposit`, `payRent` or the amenities door; not read by
any screen or export. 0191's freeze trigger even protects it ("who took this
money in is part of the record") — protecting a column nothing fills.

Every neighbouring money act *does* record its actor: `applied_by`
(`allocations.ts:339`), `removed_by` (`money-actions.ts:596`), `reversed_by`,
`resolved_by` and `logged_by` on claims, `created_by` on refunds and charges.
The money row itself is the one that does not.

- Hurts: **the accountant**, and any future acquirer. At an all-cash park "who
  keyed it" *is* the control, and 0193/0194 now allow a second person at the
  park, so "which of the two took this $542.53" has no answer at all.
- **Neither** — but it is unrecoverable retrospectively: January's receipts will
  never have it.
- Fix: `recorded_by: await currentUserId()` on each `park_payments` insert, and
  surface it on the statement and the CSV.

---

## 11. The paper the household keeps cannot be matched to anything on the office side

**Confirmed.** Two halves of the same gap.

**The receipt reference.** `receiptRef()`
(`src/app/park/receipt-helpers.ts:184`) mints the human-quotable
"TH-2027-0101". It is printed on the receipt (`:203`, `:365`) and on
`/paid/[token]`, which says in words *"ring the office and quote receipt
TH-2027-0101 — they can log it for you"* (`src/app/paid/[token]/route.ts:293`).
Where the office can find that reference: nowhere. The rent roll does not show
it; `getStatement`'s payment read (`src/app/park/receipts-actions.ts:169`) does
not select `receipt_no` and the `Receipt` type (`receipts-helpers.ts:76`) has no
field for it; the accountant's CSV (`receipts-helpers.ts:834`) emits uuids. And
there is **no query by `receipt_no` anywhere in `src`**. The resident's own
screen shows a bare `#101` (`RenterHome.tsx:667`) and the held-money panel
`receipt 101` (`ParkHeldMoney.tsx:370`) — three spellings of one number, none
of them searchable.

**The drop slip.** `park_payments.drop_slip_no` is written by the January
payment form (`ledger-actions.ts:862` and `:889`, collected at
`ParkRent.tsx:924`) whose own comment says it "ties the payment back to the half
they kept, which is the whole point of the slip existing." **Nothing in `src`
ever selects it.** The counterfoil the household keeps says "If this isn't
credited to you, bring this slip in" (`receipt-helpers.ts:429`), and when she
does, no screen can match it. `parks.next_drop_slip_no` is still 1 in
production, so no slip has ever been printed — but the field is on the form the
office will use on 2 January.

This matters more than it looks because `parks.notices_held_at` is set
(2026-08-26), so no receipt email goes out: the printed paper is the only record
the household has. A cheque at least carries its `reference`, which the
statement does show; **cash carries nothing** and is findable only by lot and
day.

- Hurts: **the resident** (her proof is unquotable), **the office** (cannot
  answer the call its own page invited), **the accountant** (cannot tie the CSV
  to the paper).
- **Neither.**
- Fix: carry `receipt_no` and `drop_slip_no` through `getStatement` and the
  `Receipt` type, print `receiptRef()` on the statement row and in the CSV, and
  allow a lookup by reference.

---

## 12. The property-tax reminder will name the wrong year, and the wrong bill will silence it

**Confirmed from production data.** A one-tick configuration fix, not code.

`park_cost_schedules` row `d2a536f5-24b5-4679-8427-83b8ed996680`:
`category = tax`, `cadence = annual`, `due_month = 11`, `due_day = 10`,
**`covers_prior_period = false`**.

With the flag off, `billPeriod`'s unflagged annual branch
(`src/app/park/cost-helpers.ts:682`) labels the card *"due November 10, 2027"*
and sets the covered window to calendar 2027. Indiana bills in arrears — the
November 2027 instalment is the **2026** assessment (25pay26, $3,517.96) — which
is exactly the failure the function's own comment names. Migration 0170 added
the flag to fix it; the only annual schedule in production has it switched off.

Second half: with the flag off, `costAnswersBill`'s pre-0170 signal is still
live (`cost-helpers.ts:785` — `enteredOn` anywhere inside the calendar year), so
**any** tax cost keyed during 2027, for any assessment year, clears the 2027
card.

Separately worth knowing before November 2027: the Grounds fee's `covers` array
does **not** include `tax`, so `recordCost` will offer to split a tax bill
per-lot rather than file it fee-covered. That is visible in the preview, so not
a defect — but it is a ~$167-per-lot line on top of $542.53.

- Hurts: **the park owner** and **the accountant**.
- **Neither** — the first period that is ours is 2027, due November 2027.
- Fix: tick "covers the period before" on that schedule
  (`src/components/ParkCostSchedules.tsx:93`), and consider defaulting it on for
  `tax`.

---

## Also noted, below the threshold

- `confirmUrl` on the printed receipt bypasses `siteUrl()` and uses `?? "http://localhost:3000"`
  (`ledger-actions.ts:1172`, `money-actions.ts:340`). `env.ts:92` documents why
  `??` is wrong here: an env var set to `""` is neither null nor undefined, so
  every printed receipt would carry a bare `/paid/<token>`. The sibling door for
  permanent paper *refuses* on exactly this ground
  (`request-actions.ts:318`). Settled by reading `NEXT_PUBLIC_SITE_URL` in
  Vercel production, which I did not touch.
- `park_charges.period_month`'s CHECK is `~ '^\d{4}-\d{2}$'` — it accepts
  `2027-13` and `2026-00`, where `lakelife_park_terms_start_is_a_month` properly
  bounds the month. Unreachable at The Haven because `cutover_date` is set and
  blocks both out-of-range strings; a park with a NULL cutover could insert one.
- `CheckRun`, the stack-of-cheques sheet (`ParkRent.tsx:680`), hard-codes
  `method: "check"`. Honest copy, but at an all-cash park a mixed stack keyed
  there books cash as a cheque, and method is what the accountant buckets by.
- `nightlyRecoveryTarget` / `nightlyRecoveryLine` (`fee-helpers.ts:553`) are
  correct, tested, and called by nothing. `FEE_EXTRA_COVERS` (`maintenance`,
  `pest`, `amenities`) are offerable tickboxes on the fee form but are not valid
  `park_costs` categories, so a fee claiming one sits permanently under "you
  haven't entered a bill for it" with no door that could ever enter one.

---

## What I checked and found sound

**The January chain itself.**

- **"A go-live on the 1st is not a part-month."** Traced `buildStatement` with
  `stay = [2027-01-01, 2027-02-01)` and `dueDay = 1`: `daysCovered = 31`,
  `prorated = false`, `dueOn = 2027-01-01`. The due-day push-forward
  (`statement-helpers.ts:160`) only ever moves a date later and within its
  month, so a sitting tenant's granted due day is untouched and an 18 February
  move-in is due 18 February. `firstBillablePeriod('2027-01-01')` is `2027-01`,
  so January is ours and December is not — three layers agree (preview, run,
  and 0131).
- **Both billing doors refuse the same months for the same reasons.**
  `preCutoverRefusal` and `notYetBillableRefusal` are checked independently in
  `previewChargeRun` *and* `runCharges`, because either is a separately callable
  server action. Every read in both — park settings, fees, lots, tenancies,
  existing charges, cost shares, rent history, money on account — turns an error
  into a refusal with a sentence rather than an empty result. I looked
  specifically for the `{data: null, error}`-reads-as-empty shape on this path
  and did not find one.
- **The preview and the run resolve the rent at the same instant** — one
  `servedRentHistory` query, filtered to changes whose notice was served,
  resolved at the end of the month being billed, by the same `rentForPeriod` in
  both doors. An unserved increase moves no bill.
- **Run-twice safety, and the cost-share rollback.** The unique index (0081)
  makes a second run add nothing; a charge whose `lot_cost_shares` could not be
  stamped is voided *with* `voided_at` and `void_reason` (so 0070's constraint is
  satisfied non-vacuously), and the reported count and total are computed from
  what survived the rollback, not from the insert list.
- **The overpayment split, against the real constraints on prod.** A rolled-back
  `DO` block replicating `recordPayment`'s two-row insert for $600 against a
  $542.53 bill: January → `paid / 542.53`, two receipt numbers, excess row
  `remaining = 57.47`, the sibling found by `idempotency_key || ':onaccount'`,
  then $57.47 allocated to the older December bill → `paid_total 57.47`,
  `remaining 0.00`. Every guard, trigger and CHECK held.
- **Move-out proration, end to end.** `planMoveOut` (`park-helpers.ts:1505`)
  writes `newEnd = addDays(lastDay, 1)`, half-open, so a 31 January move-out is
  a whole month and a 1 January move-out is 1/31. `finalMonthBill`
  (`actions.ts:1329`) un-applies on-account lines, voids **every** bill from the
  move-out month on, re-raises each, re-stamps released cost shares and names
  what is stranded.
- **Idempotency, amount and date refusals are single-sourced** and reached before
  any write: `paymentAmountRefusal` and `handKeyedRefusal` are called by all five
  hand-keyed doors, `paymentDateProblem` mirrors
  `park_payments_received_on_is_sane` one day tighter on purpose, and 23505 and
  23514 both get named sentences.
- **`voidCharge`, `applyOnAccount`, `unapplyAllocation`, `handBackOnAccount`,
  `refundableOn`** all read fail-closed, all scope by park, all re-read for
  "already done", and the hand-back ceiling is the view's `remaining` rather
  than a JS subtraction. `voidCharge` refuses a bill with an open claim (0190).
- **The statement and CSV reconciliation chain.** `getStatement` uses `mustRead`
  on every read, reversed and bank-returned rows stay in the file marked by one
  writer, refunds and hand-backs are their own negative rows dated the day the
  money left, `park_payment_remaining` is read rather than recomputed, and the
  export route catches a read failure and 503s rather than emitting a short
  file. `summariseReceipts`' by-method rows sum to the total, and `METHOD_ORDER`
  is exactly the six values in `park_payments_method_check`.
- **Period helpers** (`monthPeriod`/`quarterPeriod`/`yearPeriod`/`customPeriod`)
  are inclusive both ends, carry the full leap rule including the century
  exception, and set `open` from `to >= today`.
- **582 tests across 16 files in the payment domain pass, and the files load** —
  no silent suite-import failure of the kind this project has been bitten by.

**Suspicions I had, and refuted.**

- **`parks.active = false` blocks the January run or the resident's access.**
  Refuted. `assertMyPark` (`src/app/park/data.ts:152`) does not filter `active`,
  so the office can key January rent while the park is still dark; and
  `src/app/parks/claim/page.tsx:58` deliberately omits `.eq("active", true)`
  with a comment saying why.
- **`notices_held_at` stops residents seeing what they owe.** Refuted. The claim
  slip is minted in the app, hashed by Postgres, shown once and handed over on
  paper (`src/app/parks/claim-actions.ts:199` — "NEVER TEXT OR EMAIL THE
  RESULT"). No carrier is involved, so the hold does not block it.
- **`accepts_online_rent = true` with zero `processor_accounts` offers residents
  a Pay button that can only fail.** Refuted. `rentCapability` is fail-closed in
  all seven branches, including `merchant === undefined → read_failed`; the Pay
  button is gated on it (`RenterHome.tsx:377`) while the "I paid" form
  deliberately is not, and a "how to pay" card renders for any month still owing
  when online rent is off.
- **An off-switch blocks the hand-keyed path.** Refuted. `paymentsAreLive()` and
  `loadRentCapability` are read only by `payRent`, the readiness screens and the
  statements refund panel — not by `recordPayment`, `recordOnAccount`,
  `recordDeposit`, `voidCharge`, `reversePayment` or any receipt door.
- **`fee_per_lot_cents` being NULL breaks the LakeLife software fee.** Refuted.
  `rateCentsFor` uses `??` (not `||`) and falls through to the $8 dial = 800
  cents, while an explicit 0 is preserved as "held free" and a zero rate nobody
  chose is refused before freezing. And nothing can bill before 2027-06:
  `invoiceRefusal` refuses any earlier period and `unbilledMonths` returns `[]`.
  The Haven's $160/month (20 of 21 lots) starts in June 2027.
- **"Cash reads as clearing."** Refuted at the database. 0191's
  `stamp_payment_settlement` stamps `settled_at` on insert for every rail but
  `ach`, and `park_payments_arrival_rails_have_settled` enforces it, so the
  unfiltered clearing reads in `getLedger` and `my-data.ts` can only ever be
  about an ACH debit. Flow A is untouched.
- **Future-dated receipts.** Refuted as a defect: +31 days is deliberate in 0102
  ("a month forward covers a post-dated check"), and the batch sheet caps the
  input at today.
- **A paid-bill void deadlock on the move-out re-raise.**
  `park_charges_paid_cannot_void` looked like it would refuse a void for a
  household who had paid January in full; 0169 sets `new.paid_total := 0` in a
  BEFORE trigger on void, so the void is accepted and the money is released onto
  account. Not a defect.
- **A split payment whose halves cannot find each other.** Refuted: all three
  callers of `recordPayment` pass an `idempotency_key`, and both `getHeldMoney`
  and `reversePayment` find the sibling by it.
- **Grants and RLS on the money tables.** `anon` and `authenticated` hold
  SELECT only on `park_payments`, `park_payment_claims`,
  `park_payment_allocations`, `park_refunds` and `park_charges`;
  `park_on_account_payments` has no client grant at all. Every policy is scoped
  by `ll_manages_park`, `ll_is_ops`, or the household's own `user_id`.
- **`resolvePeriod` has no caller** — already pinned as known-dormant in
  `src/app/server-actions-have-callers.test.ts:70`, so not re-raised.

**On `docs/go-live-definition.md` §2 and §6.** Both are honest about Flow A
needing no processor, and the fifteen guards §6 names are real and I re-walked
most of them. Two sentences are thinner than they read. "**DONE and proven**"
for Flow A is true of the *chain* — bill, charge, payment, PAID — and not of
getting eighteen households onto it: findings 1, 2 and 3 are all upstream of the
first bill, and none of them is a chain defect. And §6's "a cheque settling to
paid/542.53 on arrival" is only $542.53 for a household whose lease was recorded
as signed, which on today's production is none of them.
