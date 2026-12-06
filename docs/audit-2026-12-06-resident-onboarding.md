# Getting 19 households in — and keeping them apart

**6 December 2026.** Read-only audit of one domain: every way a resident can come
to exist, what the identity rules do to her, and whether one household can reach
another's records. Nothing was fixed. Nothing was written to production outside a
`DO` block that always `RAISE`s.

**What production actually holds, read today:** The Haven, `active = false`,
`cutover_date = 2027-01-01`, notices held since 26 August 2026. **21 lots**
(1, 2, 6, 7, 9, 10, 11, 14, 15–24, 26, 27, 28). **0 households, 0 tenancies,
0 bills, 0 documents, 0 deliveries.** 8 user accounts, 5 of them fixtures.
9 acceptance rows, all of LakeLife's own terms. `verify_attempts`: **0 rows**.
`sms_receipts`: 5 rows, **all `undelivered`**, most recent 25 November 2026.

So the path from zero to nineteen has never been walked, and four of the findings
below are about steps on that path that do not exist at all.

Method for the 375px section: **markup and CSS inspection, not a live browser.**
This worktree has no `.env.local` (only `.env.local.example`), so every page the
dev server would serve renders the "Add your Supabase keys first" card. I read
`src/app/globals.css` and the inline styles on each resident-facing component
instead, and say so in each place it matters.

Prior findings read first, so nothing fixed is re-raised:
`docs/platform-readiness-2026-10-06.md` (its "What a real resident must actually
do" section covers this exact ground) and `docs/park-owner-audit-findings.md`.
Three of its findings are **still open** and are marked as such below; two that it
raised are now genuinely fixed and are named in *What I checked and found sound*.

---

## 1. A resident can never open the lease she signs on 1 January

**Confirmed. Blocks 1 January.**

**Who gets hurt and what they see.** Every one of the nineteen. Her screen has a
card headed **"Your agreement"**. It contains the word *monthly* and the words
*rolls on*. It is not a link, and nothing else on the screen is either. In March,
when she wants to check what she signed, there is nothing to open.

The lease lives in `park_documents` + a `park_document_deliveries` row. On
production, **both tables have row-level security enabled, zero policies, and no
grant of any kind to `authenticated`** — so there is no API path to them for a
signed-in resident, by design. The resident loader never opens either table, and
the boundary test asserts that as a feature
(`src/app/parks/one-household-cannot-read-another.test.ts:300`, *"never opens a
documents table at all"*). Her only copy is the one-time `/doc/<token>` link in
the delivery email.

And on 1 January that link will not exist. A lease handed over at a kitchen table
is logged with `channel = 'hand'`, and `token` is minted **only** for
`channel === 'email'` (`src/app/park/document-actions.ts:364`), with 0140's own
constraint `check (channel <> 'email' or token is not null)` confirming the
intent. So for a hand-delivered lease the delivery row carries no link, and there
is no reprint path anywhere.

`file:line` — `src/components/RenterHome.tsx:617-625` (the card);
`src/app/park/document-actions.ts:364`, `:379-392`;
`src/app/doc/[token]/route.ts` (the only reader);
`supabase/migrations/0140_*.sql:100,117`; production grants on `park_documents`
and `park_document_deliveries`.

**Fix in one sentence.** Give the resident's screen a documents card that lists
her own `park_document_deliveries` rows and re-signs the storage object on
demand, and mint a token for `hand` and `post` too so a paper delivery still has
a digital copy behind it.

---

## 2. "The office can link it for you" — no office, and no ops, can

**Confirmed. Blocks 1 January.**

**Who gets hurt and what they see.** The 78-year-old on lot 14 who cannot manage
the code. Her screen tells her: *"No slip — ring them and they can either print
one or **link it for you**."* She rings. The office looks for the button. There
isn't one, and there is no way to build one from a screen.

`park_renters.user_id` has exactly two writers in the whole system — the two
SECURITY DEFINER claim doors, both of which take the person from `auth.uid()` and
nothing from the wire. Production carries six claim/invite functions
(`claim_park_file`, `claim_park_file_by_invite`, `issue_park_claim_code`,
`issue_park_invite`, `release_park_claim`, `decline_park_claim`,
`park_claim_code_status`) and **not one of them attaches an account on somebody
else's behalf**. 0128's guard then refuses even the direct route, and its escape
hatch is a setting **nothing in the repository ever sets**:
`grep -r lakelife.ops_claim_override src supabase` returns the guard itself and
nothing else.

Proven against production inside a rolled-back `DO` block — a fixture household
on a real Haven lot, then an attempt to attach the park member's own account:

```
PROBE (rolled back) -> guard fired: a park manager cannot claim a resident file — ask ops
```

There is no "ask ops" door. This also means **Brendon cannot rehearse the
resident path on The Haven with his own login at all**, because he is the park
member.

`file:line` — `src/app/parks/my/page.tsx:91` (the promise);
`supabase/migrations/0128_a_file_changes_hands_only_when_asked.sql:243` (the
guard and its orphan setting); `src/app/parks/claim-actions.ts:202-262` (what the
office actually has: issue, decline, release).

**Fix in one sentence.** Either add an ops-only door that sets the override and
attaches a named account (logging a `park_renter_claim_events` row for it), or
change the sentence to the two things the office really can do — print another
slip, or email the link.

---

## 3. A lapsed session tells a resident she has no lot

**Confirmed. Neither — but it is the January support call.**
**Raised on 6 October 2026 and NOT fixed.**

**Who gets hurt and what they see.** Anyone who bookmarks `/parks/my`, which is
the one page the product wants her to bookmark. Her cookie expires. She opens the
bookmark and reads: *"No lot on your account. We looked for a tenancy attached to
this sign-in and didn't find one."* There is no sign-in on the page. Every clause
of that sentence is false. The two buttons are "I have a code" (she has no slip
left) and "Go to my portal", which redirects to `/portal`, which redirects a
signed-out visitor to `/` — the marketing hero.

`getRenterHome()` returns `null` for a missing user and `null` for a missing
tenancy, and the page cannot tell them apart. There is no `middleware.ts` in the
repository, so nothing redirects her either.

`file:line` — `src/app/parks/my-data.ts:374`;
`src/app/parks/my/page.tsx:66-108`; `src/app/portal/page.tsx:24`.

**Fix in one sentence.** Have the loader return a third answer for "no session"
and render `SignInHere next="/parks/my"` for it — the component already exists
and is used on both claim screens.

---

## 4. The claim code is handed to Google and Apple in a URL

**Confirmed. Neither.**

**Who gets hurt and what they see.** Nothing on screen — which is what makes it
worth writing down. The slip's QR square encodes
`/parks/claim?park=the-haven&c=K7QM-3XR9`. The claim page rebuilds that exact URL
as `selfUrl`, **code and all**, and hands it to the sign-in modal as `next`.
`safeNext()` deliberately permits a query string, and `ssoSignIn` puts `next`
inside the OAuth `redirectTo`. So when she taps "Continue with Apple" from a
scanned slip, the single-use credential for her tenancy travels to a third party
as part of the authorization request, and lands in that provider's logs.

Separately, `/parks/claim` is **not** in `TOKEN_PATHS`, so unlike the eight paths
that are, it carries no `Referrer-Policy: no-referrer` and no `X-Robots-Tag` —
even though for a scanned slip the URL *is* the credential, which is exactly the
test `src/lib/token-paths.ts` exists to apply.

This contradicts the project's own rule, stated twice in the code: a claim code
"never emailed to an address we have not verified", "NEVER TEXT OR EMAIL IT".

`file:line` — `src/components/ClaimSlip.tsx:106-108`;
`src/app/parks/claim/page.tsx:99-102`; `src/lib/safe-next.ts:23` (the pattern
that allows a query); `src/components/AuthModal.tsx:111-127`;
`src/lib/token-paths.ts:35` (the list `/parks/claim` is missing from).

**Fix in one sentence.** Strip `c` out of `selfUrl` before it becomes a `next`
(the field is already filled in her browser by then), and add `parks/claim` to
`TOKEN_PATHS` so the response carries no-referrer.

---

## 5. Withdrawing text consent destroys the words she consented to

**Confirmed. Neither.**

**Who gets hurt and what they see.** She sees nothing — the consent record does.
`stopTexts()` sets `sms_consent_text` to `NULL`, so after a change of mind there
is no answer to the only question anybody will ever ask: *what was she shown?*

0139 built the cure and named this exact function as the disease in its own
header — *"`stopTexts()` currently nulls `sms_consent_text`, so withdrawing
consent destroys the record of what was consented to. That is the wrong shape and
this table refuses to repeat it: withdrawing is a new row with
`act='withdrawn'`."* The append-only ledger is real (verified on production: the
`acceptances_no_edit` trigger raises on UPDATE and DELETE, live rows carry
`document_text` plus `text_sha256`). But **`withdrawAcceptance()` has no caller**
— the repository's only caller of the ledger at all is `src/lib/tos-server.ts`,
and `src/components/MyAgreements.tsx:134` says so out loud in a comment. So the
withdrawal path is correct, tested, migrated, and called by nothing, while the
live code goes on overwriting.

The task asked directly: *is withdrawal appended rather than overwritten?* For
LakeLife's own terms it would be — but nothing ever withdraws them. For SMS
consent, the one consent a resident actually gives, it is overwritten.

`file:line` — `src/app/parks/consent-actions.ts:184-199`;
`src/lib/acceptances.ts:129` (no caller);
`supabase/migrations/0139_*.sql:33-37`.

**Fix in one sentence.** Make `stopTexts()` append a `withdrawn` acceptance
carrying the stored sentence before it clears the consent timestamp, and leave
`sms_consent_text` alone.

---

## 6. Two lots, one person: the screen and the write pick different households

**Confirmed (code). Blocks 1 January only if a Haven household holds two lots —
which the roll will say and production cannot, because it holds no households.**

**Who gets hurt and what they see.** A person with two files — two lots at one
park via the office, or a lot here and a lot at park #2 later.

* `getRenterHome()` reads **all** her files, then picks one by a documented
  tenancy heuristic and scopes every money read to `file.id` alone. There is no
  lot switcher anywhere in `RenterHome`. Her second lot, its bill and its
  receipts are invisible, and `chainReservationIds` says in its own comment that
  this is deliberate — but nothing ever offers her the other one.
* `consent-actions.myFile()` picks a file with `.limit(1).maybeSingle()` and **no
  `order()`**, so Postgres may hand back the other one. Her consent, and the
  snapshotted sentence naming a park, can land on the household she is not
  looking at; `stopTexts()` can switch off the wrong one and leave the one she
  meant consented.
* And she cannot create the second one through either door anyway:
  `claim_already_here` refuses any claim at a park where this account already has
  a file. `FollowInvite` renders that refusal as *"This account already has a lot
  at this park."* — a full stop with no control, unlike the slip screen, which at
  least offers "See my lot →".

`file:line` — `src/app/parks/my-data.ts:395-401`, `:464`, `:532`;
`src/lib/tenancy-chain.ts:18-25`; `src/app/parks/consent-actions.ts:57-62`,
`:168`; `supabase/migrations/0166_*.sql:147-149`, `:217-219`;
`src/lib/park-invite.ts:149`.

**Fix in one sentence.** Make the resident screen take a file id (defaulting to
the picked one) with a switcher when she has more than one, pass that id into the
consent actions instead of re-picking, and decide whether a second lot at one
park is a second file or a second tenancy on the same file.

---

## 7. No verification code has ever been asked for in production

**Confirmed as a fact; Suspected as a conclusion.** **Blocks neither.**

**What would settle it:** send one Verify code to a real handset through
`/api/verify/start` and look for a row in `verify_attempts` and a message on the
phone — or read the Verify service's own delivery log in the Twilio console. One
delivered code closes this.

**Who gets hurt and what they see.** Any household who takes the offer on her own
screen: *"Want a text when your rent's due?"* She types her number, ticks the
consent line, taps **Send me a code**, and reads *"Code sent to (260) 555-0142."*
Nothing arrives. The card is now stuck on six empty boxes, and "Texts are on" —
the only success state — is unreachable.

`mayStartVerification()` writes one row to `verify_attempts` for **every** send
attempt on a real deployment, before it counts anything. That table was created
by migration 0184 (~30 September) and holds **zero rows**. So neither the sign-up
verify route nor the resident opt-in has been exercised once in ten weeks, and
the only SMS evidence production carries is five receipts, every one
`undelivered`, the last of them eleven days ago.

Meanwhile `src/lib/no-screen-promises-a-text.test.ts` exempts verification copy
from its ban on the stated ground that *"Verify rides Twilio's managed pool and
genuinely works"* — an assertion with nothing behind it in this database. And
both doors report a queue as a send, which is the exact wording rule the invite
door enforces on itself twenty lines from the same idea (*"QUEUED, NOT
DELIVERED, and the variable says so"*).

`file:line` — `src/lib/verify-rate.ts:152-160` (the row that is never there);
`src/app/parks/consent-actions.ts:108`; `src/components/VerifyPanel.tsx:94`;
`src/lib/no-screen-promises-a-text.test.ts:31-35`;
`supabase/migrations/0184_a_code_is_not_free_to_send.sql`.

**Fix in one sentence.** Prove one delivered code before January, and until then
say "we've asked the carrier to text you — if nothing arrives in a minute, carry
on without it" rather than "Code sent".

---

## 8. "I'd rather not do this" writes nothing, and the card it shows is a dead end

**Confirmed. Blocks neither.** **Raised on 6 October 2026 and NOT fixed.**

**Who gets hurt and what they see.** The quarter of a park that never converts.
She taps the way out; `setOptedOut(true)` is local React state and no server call
follows, so `claim_declined_at` stays null and the office goes on printing slips
for her. The card she lands on renders **no control at all** — one mis-tap on a
borrowed phone and the only way back is a reload she will not think to try.

`declineClaim()` exists and works; its only caller is the office's own panel.

`file:line` — `src/components/ClaimMyLot.tsx:203` (the state write),
`:77-89` (the card with no button); `src/app/parks/claim-actions.ts:227`
(`declineClaim`, called only from `src/components/ClaimSlip.tsx`).

**Fix in one sentence.** Call a resident-side decline action from that button and
put "Actually, let me try" on the card.

---

## 9. Nothing anywhere counts how many of the nineteen are actually in

**Confirmed. Blocks neither — but it is how 2 January goes wrong quietly.**

**Who gets hurt and what they see.** The office. The readiness list and the Today
cards count `invitesSent` (`invite_sent_at` set) and `slipsIssued`
(`claim_code_issued_at` set) — both of which are "we tried", not "they're in".
`claimed_at` is stamped correctly by a trigger and **read by nothing**: the only
occurrence of the string outside the writers is a comment in
`src/app/parks/my-data.ts:24`. The households readiness row counts *lots with
someone filed on them*, which will read 18 of 20 on 2 January whether or not a
single person has a login.

So the only way to answer "who still can't see their lot?" is to expand twenty-one
rent-roll rows one at a time and read each one's slip status.

`file:line` — `src/app/park/readiness.ts:122-141` (what `ContactFacts` counts),
`:228-277` (the households row); `src/app/parks/claim-actions.ts:262`
(`claimStatusFor`, per-row only); `park_renters_claim_stamp` on production (the
writer of `claimed_at`).

**Fix in one sentence.** Add a claimed count to `ContactFacts` and one readiness
row — "11 of 18 households can see their lot" — with the names of the seven who
cannot.

---

## 10. `properties` is writable from a browser, including the park flag and the gate code

**Confirmed. Blocks neither.**

**Who gets hurt and what they see.** Nothing visible, but two of this project's
own stated invariants are false at the grant level. Read off production:
`properties` grants `SELECT, INSERT, UPDATE, DELETE` to `authenticated`, with
column grants covering **`park_id`** and **`gate_code_encrypted`**, under a single
policy `properties_owner` whose `USING` and `WITH CHECK` are both
`owner_id = auth.uid() OR ll_is_ops()` — and **nothing else**.

So:

* `src/app/parks/booking-actions.ts:119-122` says `park_id` is *"declared HERE by
  the resident about their own home, which is the only way it may ever be set."*
  It is not: any signed-in account can `POST` a row with `park_id` set to The
  Haven. The park owner's visits screen reads that count as
  `anyLinkedProperties` and changes its empty state on it
  (`src/app/park/visits-data.ts:92-94`). Park *rates* are safe — they hang off
  `parks.service_property_id`, not this flag — so the exposure is a wrong count
  and a wrong sentence, not money.
* A client can write plaintext into `gate_code_encrypted`, which CLAUDE.md rule 3
  requires to be encrypted at rest. `decryptGate` throws and the page shows no
  code, so the failure is silent rather than leaky — but the column's guarantee
  lives only in the server action, never in the database.

`file:line` — production grants and `properties_owner` policy;
`src/app/parks/booking-actions.ts:119-122`; `src/app/park/visits-data.ts:92-94`;
`src/app/profile/data.ts:312-318` (`decryptGate` swallowing the failure).

**Fix in one sentence.** Revoke client `INSERT`/`UPDATE` on `properties` the way
every `park_*` table already revokes them, or at minimum revoke those two
columns, and let the server actions be the only writers they already claim to be.

---

## 11. An applicant is told she has no lot

**Confirmed. Blocks neither today — The Haven is `active = false`, so the apply
door is shut. It opens the day the park is published.**

**Who gets hurt and what they see.** Somebody who applies for a lot from the
park's public page. `applyForLot` creates her a **claimed** file and a
`lot_reservations` row with `status = 'applied'`, then tells her *"Sent to The
Haven. They'll get back to you."* Both of the screens that could show her
anything afterwards filter to `approved | active | ended`: `/portal` falls
through to `/book`, the dock-installation page, and `/parks/my` renders *"No lot
on your account — we looked for a tenancy attached to this sign-in and didn't
find one"* about an application she made five minutes earlier.

`file:line` — `src/app/parks/apply-actions.ts:271-277`;
`src/app/portal/page.tsx:112-142`; `src/app/parks/my-data.ts:415-421`.

**Fix in one sentence.** Include `applied` in both reads and give the resident
screen a one-line pending state naming the lot and the day she applied.

---

## 12. The invite landing opens the wrong sign-in mode and hides the one warning that matters

**Confirmed. Blocks neither, but it is the first tap for eighteen households.**

**Who gets hurt and what they see.** A household who has never had a LakeLife
account follows the emailed link to `/parks/welcome`. The page says *"First,
sign in — use the same email address this message was sent to"* and renders
`SignInHere` with its **default `mode="signin"`**. Two consequences:

1. She has no account, so she must notice "New here? Create a profile" at the
   bottom of the modal.
2. The box warning *"sign in with the exact address they invited, not a relay or
   an alias: the invitation is matched on that address and nothing else"* is
   gated on `mode === "signup"` and is therefore **not on screen** — while the
   "Continue with Apple" button, which is the single likeliest way to produce a
   private-relay address, is. A relay address makes
   `claim_park_file_by_invite` return `invite_wrong_account` for that account for
   good.

`FollowInvite` does handle the refusal well — it offers `SwitchAccount`, which
signs out and returns to the same link. The problem is upstream of it.

A smaller sibling, same file family: `/verify` redirects an already-verified
visitor to `/welcome` and **drops `next`**, so a resident who verified last week
and then follows a slip link lands in the lake-house wizard
(`src/app/verify/page.tsx:72-74`).

`file:line` — `src/app/parks/welcome/page.tsx:71`;
`src/components/SignInHere.tsx:23` (the default);
`src/components/AuthModal.tsx:303` (the gated warning), `:111-127` (SSO live in
signin mode); `supabase/migrations/0166_*.sql:212-213`.

**Fix in one sentence.** Pass `mode="signup"` from `/parks/welcome` and show the
relay warning in both modes, since it is true for both.

---

## Still open from 6 October, folded in rather than re-listed

Two more of that audit's resident findings are still live and sit just outside
the twelve, both in the money half of the path:

* `contact_pref` is written **unconditionally** as `"paper"` by the roll importer
  (`src/app/park/import-actions.ts:823`), and `recordPayment` returns
  `renterEmail: null` for any paper household
  (`src/app/park/ledger-actions.ts:1215-1217`). So no household the importer
  creates can be emailed a receipt — including after she has claimed her file and
  given us an address — because claiming writes only `user_id`, and 0128's guard
  explicitly refuses a claim that also changes `contact_pref`.
* `renter_confirmed_via` still has one writer and one value: `'link'`
  (`src/lib/confirm-server.ts:573`). `'counterfoil'` and `'in_person'` remain
  unreachable.

Both were correctly scoped as "blocks Park #2" in October; neither has moved.

---

## What I checked and found sound

These chains I walked end to end and believe. Several were open findings in
October and are genuinely closed now.

* **The two claim doors are the best-built thing in this domain.** Both are
  SECURITY DEFINER, both take the person from `auth.uid()` and accept no user id
  or renter id on the wire, both refuse rather than raise so the attempt counter
  and the audit row survive, and both now accept a tenancy that has **not started
  yet** (0166) — which matters enormously, because the roll will write every
  Haven tenancy as `[2027-01-01, 2028-01-01)` and slips go out in December. I
  traced that: `rangeForTerm` (`src/app/park/import-helpers.ts:220-233`) builds
  from `cutover_date`, production's cutover is `2027-01-01`, and `getRenterHome`
  picks a not-yet-started link correctly via its "next link to start" fallback.
  **Slips printed this month will work in December and on 1 January.**
* **`parks.active` no longer shuts the door in any of the four places it used
  to.** The Haven is `active = false` today. The slip door dropped the filter
  (0153/0166), the invite door never had it, and `/parks/claim` reads the park's
  name with the service client and no active filter — so all 21 households get a
  page that names their park rather than a nameless "See your lot".
* **The mobile-verification wall is passable.** "Skip for now" is built, with the
  A2P 10DLC skip requirement quoted beside it
  (`src/components/VerifyPanel.tsx:228-241`), and `phone_verified` is read by
  exactly three lake-booking call sites and nothing in the park module. So the
  rule in CLAUDE.md §5 does **not** stand between a resident and her lease or her
  bill. That was an October finding and it is fixed.
* **The resident boundary holds at the application layer, and it is now proved.**
  `src/app/parks/one-household-cannot-read-another.test.ts` stands two households
  on one park and signs in as one, then **collapses each guard both ways** —
  `BLIND` drops the ownership filters and every refusal is required to turn into
  a leak. It covers the loader, `payRent`, `sayIPaid`, `getMyPark`,
  `assertMyPark`, `assertOps` and `getMyVendorId`, and it reads the migration
  files for the database half. Memory's "BUILT AND UNPROVED" is out of date. It
  does **not** cover documents, `park_requests`, the consent actions, or the
  signed-out case — hence findings 1, 3 and 6.
* **The nine tests that mock `assertMyPark` to `true` prove nothing about the
  guard, and nothing depends on them to.** I swept it directly instead: every
  `"use server"` export under `src/app/park` and `src/app/parks` that touches
  park, lot or household data asserts the caller. The ones my first scan flagged
  all guard through a named helper one call away — `assertReservationIsMine`
  (which resolves lot → park → `assertMyPark`), `theRow` (which also re-scopes
  the write with `.eq("park_id", parkId)`), `loadBatch`, `assertLotIsMine`,
  `assertParkOwner`. `resolvePeriod` is a pure date function with no data in it.
  **I found no unguarded park-scoped action.** `charge-edits.ts` and
  `gap-bills.ts` still carry park-scoped exports with no assertion, and the
  tripwire that fails the build if either becomes a `"use server"` module is real
  and bites in both directions.
* **RLS and the column grants are narrow where they matter.** Read off
  production: `park_renters` read is `user_id = auth.uid() OR ll_manages_park OR
  ll_is_ops`, with `notes`, `claim_code`, `phone_on_file_with_park` and
  `merged_into` kept out of the `authenticated` column grant; `park_charges`,
  `park_payments`, `park_payment_allocations`, `park_payment_claims`,
  `park_refunds` and `lot_reservations` all reach the household through
  `park_renters.user_id = auth.uid()`; `park_renter_claim_events` is ops-only, so
  a refused attempt never becomes a record on a landlord's screen; `anon` has no
  select on any of them. Client writes are revoked everywhere in this family —
  `properties` (finding 10) is the one exception.
* **The acceptance ledger is what it claims to be.** Verified on production: the
  `acceptances_no_edit` trigger raises on UPDATE and DELETE, live rows carry
  `document_text` and `text_sha256` under a CHECK that exempts only
  `migrated_pre_ledger` rows, and the five `tos-v3-beta` / `tos-v2-beta`
  clickwrap rows all carry both. `terms-versions.ts` pins a digest per version
  including the current `tos-v5-beta`. The resident is gated once, on
  `/parks/my`, deliberately and in the right place (not at the claim, not at a
  token route), and `/agreements` reads the words back with a standing badge
  computed by a pure, testable function. Its card promises only "your LakeLife
  terms and your text-message consent" — which is exactly what it can show.
* **375px.** Inspected markup and CSS, as described at the top. The iOS-zoom
  guard is applied three ways in `globals.css` (bare `input`/`select`/`textarea`,
  `.ll-field input`, and a standalone `select, textarea` rule), every one at
  16px. No resident-facing component sets a fixed width — only `maxWidth` — and
  the `.wrap` gutter is 24px each side. `CodeBoxes` are `flex: 0 1 46px` with
  `min-width: 0`, so six of them shrink rather than overflow inside a 335px
  modal. Keyboards are right: `inputMode="tel"` on both phone fields,
  `inputMode="numeric"` on the code boxes, `type="date"` on the I-paid form, and
  the claim screen's lot field asks the park whether its lots are all digits
  before choosing a keypad — failing to the full keyboard, which can type digits,
  rather than a keypad, which cannot type "12A". `IPaidForm` uses
  `minmax(140px, 1fr)` auto-fit, which gives two columns at 375px. The verbatim
  terms block is `white-space: pre-wrap` and the terms text contains no token
  longer than 23 characters and no URL, so it wraps. **I found no resident-facing
  overflow, wrong keyboard or dead end at 375px.**
* **Two October findings that read as copy-lies are now honest.** "What you
  reported" no longer tells a household to scan a sticker that does not exist —
  it says "Tell the office and they'll log it for you" when `qr_token` is null
  (`src/components/RenterHome.tsx:780`) — and the quiet state on `/parks/my`
  now offers `/parks/claim`, which it used to hide.
* **`/portal` no longer dumps the wrong role in the wrong console.** Park
  membership is checked **before** `claimCrewInvite`, which would otherwise flip
  a park owner to `role = 'vendor'` on an email match; `isParkMember` throws on a
  failed read rather than answering "no"; and a resident with a claimed file and
  a tenancy in any of the three states (including `ended`, which holds her
  deposit) is routed to `/parks/my`. The known bug class is closed here.
* **The recipient gate fails open and will not silence the January invites.**
  `recipientIsFixture` looks a household's address up in `users` and returns
  `false` on an error, a throw, or no such user — so an address belonging to a
  household with no account yet is never mistaken for a fixture.

---

## The nineteen households, step by step

What the office would actually do on and around 1 January, in order, with each
step marked for whether it exists.

| # | Step | Screen | State |
|---|---|---|---|
| 0 | Rehearse the resident path end to end | — | **Does not exist for him.** The database refuses to attach a park member's account to a household file, and the ops override has no setter (finding 2). He needs a second, non-member account on a fixture park. |
| 1 | Lift the notice hold | `/park/setup` | Exists. Production has held notices since 26 Aug 2026, so until he does this, "Invite everyone" refuses all eighteen — correctly, and with the hold named as the reason. |
| 2 | Load the seller's roll | `/park/import` → paste → review → Commit | Exists. Writes 18 `park_renters` + 18 `lot_reservations` at `[2027-01-01, 2028-01-01)`, `status active`, `contact_pref 'paper'`, email stored if the roll carried one. |
| 2b | Record each household's real move-in date | — | **Does not exist.** The importer deliberately never invents one, and no screen asks for `tenancy_began_on`, so "living here since" stays blank for all eighteen — including the family of eleven years. |
| 3 | Fill in each household's email and phone | `/park` rent roll, one row at a time | Exists. Eighteen rows, by hand. |
| 4 | Sign the new leases on paper | kitchen table | Exists by decision — LakeLife is not a party and hosts no signature. |
| 5 | File the lease and log the delivery | `/park/documents` → upload (`park_lease`) → pick households → channel | Exists. |
| 5b | Let the household reopen her lease later | — | **Does not exist** (finding 1). A `hand` delivery mints no token at all. |
| 5c | Record that she agreed to the lease | — | **Does not exist, by decision** (courier, not witness). `acceptances.document_kind = 'park_lease'` and the `park_renter_id` subject both have no writer — and if one were ever written, the read policy (`user_id = auth.uid()`) means she could not read it even after claiming. |
| 6a | Email everyone a link | `/park` → "Invite everyone" | Exists. Needs step 1 done and an email on file; names everyone who needs paper instead, with the real reason. |
| 6b | Print a slip for everyone else | `/park` → expand a row → "Print a slip" | Exists, **one household at a time**, code shown once, no bulk. Eighteen expand-print-collapse cycles. |
| 7 | Household creates an account | homepage, or the slip / invite landing | Exists. On the invite landing it opens in the wrong mode with the relay warning hidden (finding 12). |
| 8 | Household verifies her mobile, or skips | `/verify` | Skip exists. Verification itself is **unproven in production** (finding 7). |
| 9 | Household claims her lot | `/parks/claim` (park + lot + code) or `/parks/welcome?t=…` | Exists, and works against a not-yet-started January tenancy. |
| 9b | Office does it for her when she can't | — | **Does not exist** (finding 2). |
| 10 | Household accepts LakeLife's terms and sees her lot | `/parks/my` → TermsGate → `RenterHome` | Exists. Writes an acceptance row with the exact words and a digest. |
| 11 | Raise January's bills | `/park/rent` → Raise the bills | Exists. Nothing tells the household a bill exists — previously raised, still true. |
| 12 | Answer "who is in, and who still isn't?" | — | **Does not exist** (finding 9). Twenty-one rows, read one at a time. |

The two steps that will decide how 1 January feels are **9b** and **12**: there is
no way to help a household who cannot do it herself, and no way to see which ones
those are.
