# What to do — the plain-English version

**6 December 2026.** Five audits ran in parallel today across the January money
path, resident onboarding, the two consoles, the messaging rail, and the
structure of everything built since October. Between them they raised 66
findings. This file is the front door: what actually matters, in order, and
who has to do it.

The five detail files, if you want the evidence for any line below:

| File | What it covers |
|---|---|
| `audit-2026-12-06-january-money.md` | Billing, rent reset, cash/cheque, statements |
| `audit-2026-12-06-resident-onboarding.md` | Getting 19 households in, and what they can see |
| `audit-2026-12-06-consoles.md` | Your park screens and the ops screens |
| `audit-2026-12-06-comms.md` | Email and text — what can actually reach a person |
| `audit-2026-12-06-structural-sweep.md` | Code health across everything since October |

---

## First, the two numbers you should know before anything else

### January collects $9,765.54 — confirmed again, and the two empty lots are invisible to the software

This is not news: the $10,850.60 in the original plan was corrected to
$9,765.54 back on 4 September, once Mike's own documents showed lots 2 and 6
unleased. Today's audit confirms the software agrees — its own rehearsal
produces $9,765.54, and 18 × $542.53 is exactly that.

```
20 rentable lots × $542.53  = $10,850.60   ← the original plan, full occupancy
18 leased lots   × $542.53  =  $9,765.54   ← what January will actually raise
                                ----------
                  two empty lots =  $1,085.06 a month
```

**What is new, and checked against production directly today: those two
vacancies do not exist in the database.** All 21 lots are `lifecycle = 'live'`
and `active = true`, and the only one flagged differently is Lot 11, marked
park-owned. Lots 2 and 6 are empty only in Mike's paperwork. Nothing in the
system knows it, so every readiness count says 21, and there is nothing for a
"fill these lots" task to hang off.

Filling them is worth $13,020 a year — more than everything else in this file
combined — and it is a leasing job, not a software job.

### The $142.53 shared-cost fee is not backed by anything in the system

I checked production directly. The only cost data The Haven holds is **four
rows, all for June 2026**:

| Category | Amount |
|---|---|
| Sewer | $1,405.36 |
| Grounds | $198.08 |
| Common electric | $144.02 |
| Other | $140.00 |
| **Total, one month** | **$1,887.46** |

A $142.53 fee across 20 lots implies about **$2,850 a month** of shared cost.
What is recorded is $1,887.46, for a single month six months ago. The
difference — property tax (~$293/month over the seven parcels), insurance,
whatever else — is not entered anywhere.

Two consequences. The screen that answers *"is my fee covering my costs?"* is
**blank for the whole of December**, because it counts households living there
*today* and there are none; it will not speak until January. And a card
elsewhere reports "$1,887.46 a month of real cost", which is June being
presented as every month, with no date on it. So the one number every lease on
1 January will quote is the one number nothing in the system can check.

**This is a question for you, not a defect to fix:** is $142.53 right? Entering
the real December costs would let the software answer it. Nothing else here
depends on it.

---

## What genuinely stands between you and 1 January

Five things. Everything else in the five files can wait.

### 1. A resident can never open the lease she signs

Her screen shows a card headed "Your agreement" with the word *monthly* on it
and **nothing to open**. Two causes, both real: the documents tables have
row-level security switched on with no policies and no grants, so a resident
has no read permission at all; and filing a lease as hand-delivered mints no
link. She has the paper you handed her, and the software has a card that
implies otherwise.

*Fix: grant the resident read access to her own park's documents, and mint a
link on hand delivery. Half a day.*

### 2. If a household can't claim her own lot, nobody can do it for her

The claim guard refuses a park manager, by design — the file is supposed to be
claimed by the resident. There is an intended escape hatch for ops, and
**nothing in the codebase ever sets it**, so no ops door exists. One screen
tells her to ring the office and the office can do nothing.

With nineteen households, some of whom will not manage a QR code and a
six-character slip, this is the finding most likely to turn 1 January into a
long day. It also means **you cannot rehearse the resident path on The Haven
with your own login** — the guard refuses you as a park member.

*Fix: an ops-only "claim this lot on her behalf" door, which the guard already
anticipates. One day.*

### 3. Nothing tells you who is actually in

The moment a household claims her lot, a trigger stamps the time — and
**nothing reads it**. The readiness screen counts invitations sent and slips
printed, which is "we tried", not "she's in". On 2 January the only way to
answer *"who still hasn't signed up?"* is to open 21 rent-roll rows one at a
time.

*Fix: one count on the readiness card, reading a column that already exists.
An hour.*

### 4. Creating an account still demands a mobile number

Sign-up refuses without one. Some of your households will not have a mobile,
and texts cannot send anyway. There is a working way around it — Google or
Apple sign-in needs no phone and sends no confirmation email — but the form
does not know that.

Worse: the A2P resubmission document says the mobile is optional. That is the
exact ground the carrier rejected the campaign on in October, so submitting it
as written risks a second rejection.

*Fix: make the mobile optional on sign-up, matching the screen the October
audit already fixed. Half a day. Then the resubmission tells the truth.*

### 5. A household with no email gets billed $400 instead of $542.53

All three ways of recording a signing require an email **and** a phone. The
importer accepts blank emails without complaint. A household that can't be
recorded as signed stays on the old seller rent, and the $142.53 is silently
withheld. The card that mentions this is marked "whenever", can be dismissed,
and never mentions the money.

At four such households that is $570 a month, and the run will report a total
that looks plausible.

*Fix: let a signing be recorded against a household with no email, and make
the run say "17 signed, 1 holdover" instead of one total. Half a day.*

---

## The things to know about, but not act on this month

**Operationally annoying, by design or by omission:**

- Eighteen signings means eighteen separate forms. There is a batch screen and
  it refuses a lot that is already held.
- Eighteen claim slips print one household at a time, code shown once — an
  expand-print-collapse cycle each.
- Nobody's move-in date gets recorded. No screen asks, so "living here since"
  is blank for all eighteen.
- Nothing records who took the cash in. The column exists, nothing writes it,
  and it cannot be reconstructed afterwards.
- "Printed" means a print dialog opened. Cancel it and all eighteen paper
  households are still logged as told.
- A bill notice that bounces is recorded as "told", permanently, and no screen
  can name who it was.

**On your screens, cosmetic to mildly embarrassing:**

- The readiness checklist draws **twice** on your morning screen, and will
  until 1 January.
- Lot 11 — your own house — is listed as an empty lot waiting for a tenant on
  the occupancy readers, and as not-a-lot on the money readers.
- Occupancy shows as "86%" next to a tile that says "18 of 21", against the
  project's own rule that at 21 lots you use counts.
- The terms gate will block all 13 park screens until you tap through it a
  third time, saying "one read-through, once".
- The two buttons you will press every morning are 34 pixels tall next to
  44-pixel siblings, and the guard built to catch that can't see them.
- The park console's costs card sums every bill ever entered, with no period
  label. Harmless today only because all four rows happen to be the same month.

**Reassuring, and verified rather than assumed:**

- **Email works.** 71 messages delivered, one of them today. The invite email
  and the bill-ready email — the only two January needs — are proven.
- **Nothing fires when you lift the notice hold.** There is no queue, no
  backlog, no outbox anywhere. Every message waits on a button.
- **No text is required for January.** Nothing in the park module checks phone
  verification, and texting is switched off in both notice runs, so
  text-preferring households fall back to email or paper automatically.
- **Verification codes do arrive.** The A2P problem blocks notification texts,
  not Twilio Verify — their own error documentation says so.
- **Security is sound.** No table a signed-in browser can write that it
  shouldn't; all five tables added since October correctly revoked; every
  privileged database function checks its caller.
- **The resident boundary is proved**, not just built — one household genuinely
  cannot read another's, verified by two auditors independently against the
  real guard rather than the nine tests that mock it away.
- **No migration is live-but-unversioned**, and all 355 test files genuinely
  load — the old "passed while a suite never ran" failure is gone.
- **The nightly is alive:** 114 consecutive good runs, the last on 5 December.
- **Nothing bills the LakeLife software fee before June 2027**, as decided.
- The ops console's old four-zero-tiles defect is genuinely fixed.

---

## Three that are not about January but will bite the first time money moves

Worth one day between now and spring, not now:

1. **The merchant application cannot accept a dollar figure.** Typing
   "10850.60" produces **$6.00**; a decimal point can never be entered. You are
   about to submit this form to US Card Solutions, and it would underwrite The
   Haven at about $7 a month.
2. **"It went to US Card Solutions" — nothing was sent.** Four sentences on
   screen assert a completed transmission. The code's own comment says ops must
   send it by hand. The EIN typed into the form is discarded.
3. **Money sent to Mercury leaves every screen.** Once marked submitted it
   cannot be paid, returned or re-sent, and the crew's record stays attached so
   no later run can pick it up. The database permits the move; the screen has
   no button for it.

Also: **nothing anywhere can change who owns a park**, and two screens tell you
to ask LakeLife to do it. That is the one state here with no way back out.

---

## Your list, outside the code

| # | Thing | Effort |
|---|---|---|
| 1 | **Fill lots 2 and 6** — worth $13,020 a year, more than everything else here combined | leasing |
| 2 | Decide whether $142.53 is right, and enter December's real costs so the software can check it | an hour |
| 3 | `BANK_ENCRYPTION_KEY` into Vercel — `openssl rand -hex 32`. Absent in every environment; it is the gate on paying a crew at all | two minutes |
| 4 | Rotate `CRON_SECRET` — last written 23 July 2026. Vercel **and** the pg_cron command together | ten minutes |
| 5 | Lift the notice hold before inviting anyone — held since 26 August, and "invite everyone" refuses all eighteen until you do | one tap |
| 6 | Decide whether The Haven gets published, so the undismissable "not published" row stops nagging | a decision |
| 7 | A staging Supabase project, so preview deployments stop sharing the live database | a cost decision |
| 8 | A2P resubmission — all five remaining steps are yours; none is code. Do it *after* the sign-up fix above | an hour |

---

## One piece of housekeeping worth doing today

**The test suite is red right now, and stays red until New Year.** A single
test asserts the current calendar year, and the code correctly rolled to 2027
after the November pull deadline. It fails every 15 November to 31 December —
the entire January run-up. One line. Fix it, or every real failure between now
and January hides behind it.

---

## Suggested order

**This week, before closing:**
the red test (one line), the mobile-optional sign-up, the lease a resident can
open, the ops claim-on-her-behalf door, the "who's in" count, and the
signing-without-an-email path. That is the five January blockers plus the
housekeeping — call it three days.

**Between closing and New Year:**
the readiness card drawing twice, Lot 11 counted as empty, the 34-pixel
buttons, the terms gate, and the costs card's missing period label. Half a day
of cosmetics on the screen you will look at every morning.

**Before money moves, not before January:**
the merchant application's dollar field, the "it went to US Card Solutions"
copy, and the Mercury dead end.

**Not yet:** the processor drain, the staging database, crew payouts. All three
are waiting on somebody outside this building, and none of them is in January's
way.
