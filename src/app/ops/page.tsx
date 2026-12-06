import Link from "next/link";
import { TopBar } from "@/components/Brand";
import { getOpsParks, getParkEnquiries } from "@/app/ops/parks-data";
import { getProcessorQueue } from "@/app/parks/processor-actions";
import { getPlatformBillingGaps } from "@/app/ops/park-fee-data";
import { getStuckInFlight, getUnreadProcessorEvents } from "@/app/ops/money-rail-data";
import { getStuckHouseholds, getClaimTally, getNotInYet, type ClaimTally } from "@/app/ops/claims-data";
import { OpsStuckClaims } from "@/components/OpsStuckClaims";
import { OpsNotInYet } from "@/components/ops/OpsNotInYet";
import { getSmsHealth, type SmsHealth } from "@/app/ops/sms-health";
import { OpsSmsHealth } from "@/components/OpsSmsHealth";
import { getAutomationHealth, automationVerdict, type AutomationHealth } from "@/app/ops/automation-health";
import { OpsAutomationHealth } from "@/components/OpsAutomationHealth";
import { getEmailHealth, emailVerdict, type EmailHealth } from "@/app/ops/email-health";
import { OpsEmailHealth } from "@/components/OpsEmailHealth";
import { OpsShell } from "@/components/ops/OpsShell";
import { OpsToday } from "@/components/ops/OpsToday";
import { OpsTabProvider } from "@/components/ops/OpsTabs";
import { JobSearch } from "@/components/ops/JobSearch";
import { hasSupabaseEnv } from "@/lib/env";
import {
  assertOps,
  getOpsSummary,
  getJobBoard,
  getActiveVendors,
  getMarginByService,
  getLakeConditions,
  getRoutesForDate,
  getMarginHealth,
  getEscalatedDisputes,
} from "./data";
import { EscalationDecision } from "@/components/ops/EscalationDecision";
import { getMessageThreads } from "./messages-data";
import { getCrews, getCrewSetupServices, getCrewCoverage } from "./crews-data";
import { getNeedsAttention, getPreferredJobIds, getPropertiesWithPreferred } from "./dispatch-data";
import { getProposedFees } from "./recovery-actions";
import { ProposedFees } from "@/components/ops/ProposedFees";
import { getStorageLedger } from "./storage-data";
import { getPayoutQueue } from "./payout-data";
import { getOpsCalendar } from "./calendar-data";
import { getPlatformSettings } from "@/lib/settings";
import { todayLakeDate } from "@/lib/booking";
import { crewDate } from "@/lib/lake-time";
import {
  opsTasks, opsQuietSentence, opsOpeningTab, threadsAwaitingReply, tileFootnote,
} from "@/app/ops/ops-today-helpers";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** A stored fraction as the percentage a person reads: 0.12 → "12", 0.125 → "12.5".
 *  One decimal at most, and no trailing ".0" — a dial printed as a rounded whole
 *  number is a copy figure that no longer matches the column it came from. */
const pct = (fraction: number) => String(Math.round(fraction * 1000) / 10);

export default async function OpsPage() {
  if (!hasSupabaseEnv()) {
    return (<><TopBar /><div className="wrap" style={{ paddingTop: 48 }}>Add your Supabase keys first.</div></>);
  }

  const ops = await assertOps();
  if (!ops) {
    return (
      <>
        <TopBar />
        <div className="wrap" style={{ paddingTop: 48, maxWidth: 480 }}>
          <div className="ll-card ll-card-pad" style={{ textAlign: "center" }}>
            <span className="ll-pill slate">Operations only</span>
            <h2 style={{ fontSize: 22, margin: "12px 0 6px" }}>This is the ops console</h2>
            <p className="mut" style={{ fontSize: 14, marginBottom: 16 }}>
              Your account isn&apos;t an operations account. If you think that&apos;s wrong, contact your admin.
            </p>
            <Link className="ll-btn" href="/portal">Go to my portal</Link>
          </div>
        </div>
      </>
    );
  }

  // Tomorrow in lake time — the router's default target.
  const t = new Date(todayLakeDate() + "T12:00:00");
  t.setDate(t.getDate() + 1);
  const tomorrow = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  const calendarYear = Number(todayLakeDate().slice(0, 4));

  const [summary, jobs, vendors, margin, lakes, routes, threads, crews, coverage, setupServices, needsAttention, preferredJobIds, preferredProps, s, marginHealth, storageLedger, payoutQueue, calendarRows, escalations] = await Promise.all([
    getOpsSummary(),
    getJobBoard(),
    getActiveVendors(),
    getMarginByService(),
    getLakeConditions(),
    getRoutesForDate(tomorrow),
    getMessageThreads(),
    getCrews(),
    getCrewCoverage(),
    getCrewSetupServices(),
    getNeedsAttention(),
    getPreferredJobIds(),
    getPropertiesWithPreferred(),
    getPlatformSettings(),
    getMarginHealth(),
    getStorageLedger(),
    getPayoutQueue(),
    getOpsCalendar(calendarYear),
    getEscalatedDisputes(),
  ]);

  // The payment-setup queue, read defensively like the parks below it: a
  // module this new is the likeliest thing to throw, and losing the console
  // over it would be a self-inflicted outage. `null` means we could not look.
  let processorQueue: Awaited<ReturnType<typeof getProcessorQueue>> = null;
  try {
    processorQueue = await getProcessorQueue();
  } catch (e) {
    console.error("[ops] the payment setup queue:", e instanceof Error ? e.message : e);
  }

  // WHERE OUR OWN BILLING IS LEAKING, read defensively like the rest.
  let billingGaps: Awaited<ReturnType<typeof getPlatformBillingGaps>> = null;
  try {
    billingGaps = await getPlatformBillingGaps(todayLakeDate());
  } catch (e) {
    console.error("[ops] the platform billing gaps:", e instanceof Error ? e.message : e);
  }

  // MONEY THE BANK NEVER DELIVERED, and messages from the processor nobody
  // read. Both stay silent today and both have to exist before a processor is
  // connected rather than after: the first delivery is the moment somebody
  // needs telling, and a debit nobody clears is money in no total anywhere.
  let stuckBankMoney: Awaited<ReturnType<typeof getStuckInFlight>> = null;
  let unreadEvents: number | null = null;
  try {
    [stuckBankMoney, unreadEvents] = await Promise.all([
      getStuckInFlight(todayLakeDate()),
      getUnreadProcessorEvents(),
    ]);
  } catch (e) {
    console.error("[ops] the money rails:", e instanceof Error ? e.message : e);
  }

  // Parks are fetched SEPARATELY and defensively. The Promise.all above is
  // all-or-nothing: one loader throwing 500s the entire operations dashboard.
  // A brand-new module is the likeliest thing to throw, and losing the jobs
  // board over an empty parks table would be a self-inflicted outage.
  // WHO CANNOT GET IN. Read defensively, like parks below: a claim-log query
  // that throws must not take the whole console down with it.
  // WHETHER THE TEXTS ARE ARRIVING. Defensive like the rest: a Twilio hiccup
  // must not take the console down, and it must not read as healthy either —
  // a null window renders as "we couldn't check".
  // ALL FIVE AT ONCE, each still isolated.
  //
  // These were five sequential `await`s, each wrapped in its own try/catch —
  // and the sequencing was accidental, a by-product of writing the blocks one
  // after another rather than a decision. It cost five round trips in a row
  // before the console painted, and the FIRST of them, getSmsHealth, is a live
  // call out to Twilio's API. On LTE, in a truck, on the screen checked twenty
  // times a day.
  //
  // allSettled gives exactly what the try/catch blocks gave — one loader
  // throwing cannot touch the others — with none of the queue. Every fallback
  // and every log line below is the one that sat with its own await.
  //
  // CAUGHT SEPARATELY, because the fallbacks are not equally harmless. `stuck`
  // falls back to an empty list; `tally` falls back to a tally that says it was
  // never read. Sharing one catch meant a failed stuck-households read reset a
  // tally that had already come back fine, inventing a quiet state out of the
  // other read's failure. Settling them separately keeps that apart by
  // construction.
  const [smsRes, mailRes, autoRes, stuckRes, tallyRes, notInRes, parksRes, feesRes, enquiriesRes] = await Promise.allSettled([
    getSmsHealth(),
    // AND WHETHER THE OTHER DOOR IS LANDING. Email carries every ops alarm in
    // this product, including the nightly digest — which is exactly why it
    // cannot be the thing that reports on itself. Read here, on the console,
    // through a channel that is not the one under test.
    getEmailHealth(),
    // WHETHER THE MACHINE RAN AT ALL. Settled alongside the rest for the same
    // reason they are: a failed heartbeat read must not 500 the console, and
    // it must not read as a night that ran.
    getAutomationHealth(),
    getStuckHouseholds(),
    getClaimTally(),
    // EVERYONE WHO STILL HAS TO GET IN, which is not the same list as the one
    // above: that one needs a refusal, so the household who never attempts the
    // code — the one the whole assist door exists for — appeared on neither.
    getNotInYet(),
    getOpsParks(),
    getProposedFees(),
    getParkEnquiries(),
  ]);

  const why = (r: PromiseRejectedResult) =>
    r.reason instanceof Error ? r.reason.message : r.reason;

  // WHETHER THE TEXTS ARE ARRIVING. A Twilio hiccup must not take the console
  // down, and it must not read as healthy either — a null window renders as
  // "we couldn't check".
  let smsHealth: SmsHealth = {
    configured: false, window: null, reasons: [], oldest: null, newest: null, lastAttempt: null,
  };
  if (smsRes.status === "fulfilled") smsHealth = smsRes.value;
  else console.error("[ops] sms health failed", why(smsRes));

  // WHETHER EMAIL IS LANDING. The fallback is `week: null` and both witnesses
  // null — the shape that means "we could not ask" — so a thrown loader renders
  // as "we couldn't check" and never as a week in which nothing was sent.
  // Empty counts here would be the lie: zero receipts is a real answer with a
  // loud meaning of its own, and it has to be earned by a read that worked.
  let emailHealth: EmailHealth = {
    report: { day: null, week: null, verdicts: null, reasons: [], unknownStatuses: [] },
    nightsFinished: null,
    opsRecipients: null,
  };
  if (mailRes.status === "fulfilled") emailHealth = mailRes.value;
  else {
    emailHealth = { ...emailHealth, report: { ...emailHealth.report, error: String(why(mailRes)) } };
    console.error("[ops] email health unavailable", why(mailRes));
  }

  // WHETHER THE MACHINE IS STILL RUNNING. The fallback is `runs: null` — the
  // shape that means "we could not ask" — so a thrown loader renders as "we
  // couldn't check" and never as a night that ran. An empty array here would
  // have been the lie: it is a real answer meaning nothing ran, and that is a
  // different sentence.
  let automation: AutomationHealth = { today: todayLakeDate(), runs: null, recorders: null };
  if (autoRes.status === "fulfilled") automation = autoRes.value;
  else {
    automation = { ...automation, error: String(why(autoRes)) };
    console.error("[ops] automation health unavailable", why(autoRes));
  }

  // WHO CANNOT GET IN.
  let stuck: Awaited<ReturnType<typeof getStuckHouseholds>> = [];
  if (stuckRes.status === "fulfilled") stuck = stuckRes.value;
  else console.error("[ops] stuck households unavailable", why(stuckRes));

  // `checked: false` is the point of the fallback. An unthrown tally that
  // never ran must not arrive as a platform on which nothing has happened —
  // that is the sentence the card used to put on screen when this read broke.
  let tally: ClaimTally = {
    invitesSent: 0, slipsPrinted: 0, claimed: 0,
    refused: 0, refusedUnattributed: 0, declined: 0, empty: true, checked: false,
  };
  if (tallyRes.status === "fulfilled") tally = tallyRes.value;
  else console.error("[ops] claim tally unavailable", why(tallyRes));

  // AND WHO STILL HAS TO. `notInChecked` false is the same point as the
  // tally's: an empty list from a read that never ran must not arrive on
  // screen as "everybody is in", which is the most reassuring way to be wrong.
  let notInYet: Awaited<ReturnType<typeof getNotInYet>> = [];
  let notInChecked = true;
  if (notInRes.status === "fulfilled") notInYet = notInRes.value;
  else {
    notInChecked = false;
    console.error("[ops] who-is-not-in-yet unavailable", why(notInRes));
  }

  // Parks are read defensively for the same reason as the rest: a brand-new
  // module is the likeliest thing to throw, and losing the jobs board over an
  // empty parks table would be a self-inflicted outage.
  let parks: Awaited<ReturnType<typeof getOpsParks>> = [];
  if (parksRes.status === "fulfilled") parks = parksRes.value;
  else console.error("ops: parks board unavailable", why(parksRes));

  // Same treatment: somebody asking about us is worth knowing, and worth
  // strictly less than the rest of this console staying up. An empty list on
  // a failed read would read as "nobody asked" — the loader throws rather than
  // returning [], so this catches it here and says so in the log instead.
  let enquiries: Awaited<ReturnType<typeof getParkEnquiries>> = [];
  if (enquiriesRes.status === "fulfilled") enquiries = enquiriesRes.value;
  else console.error("[ops] park enquiries unavailable", why(enquiriesRes));

  // Newest loader on the page, so the likeliest to throw — and a fee decision
  // nobody can see is a much smaller problem than a jobs board nobody can.
  let proposedFees: Awaited<ReturnType<typeof getProposedFees>> = [];
  if (feesRes.status === "fulfilled") proposedFees = feesRes.value;
  else console.error("ops: proposed fees unavailable", why(feesRes));

  // WHAT NEEDS A PERSON. Every number below was already loaded and already on
  // screen somewhere — spread across nine tabs and a long scroll, with the
  // loudest of them (no crew can take any job) two taps deep on Crews. The
  // console opened on four zeros and an empty board instead.
  //
  // Decided here rather than in the component, and from facts rather than
  // from components, so the ranking and the words can be tested. Counts, not
  // rows: nothing on that card needs a name to be actionable.
  const decidableFees = proposedFees.filter((f) => f.fee > 0 && f.state === "fee_proposed");
  const facts = {
    escalations: escalations.length,
    payoutsReturned: payoutQueue.returned.length,
    crewsInTheRed: payoutQueue.owing.length,
    payoutsQueued: payoutQueue.queuedCount,
    jobsNeedingCrew: needsAttention.length,
    stuckHouseholds: stuck.length,
    parkEnquiries: enquiries.length,
    // The DECIDABLE ones only. getProposedFees also returns rows that are
    // waived or already charging, and `fee_waived` is terminal — counting
    // those would put a number on the card that never goes down.
    proposedFees: decidableFees.length,
    liveCrews: coverage.liveCrews,
    orphanServices: coverage.orphanServices.length,
    coverageHoles: coverage.holes.length,
    coveragePairs: coverage.pairs,
    unpricedCrews: coverage.unpricedCrews,
    unreadThreads: threadsAwaitingReply(threads),
    requestsWaiting: summary.requestsWaiting,
    // A FAILED READ IS NOT AN EMPTY QUEUE, so getProcessorQueue returns null
    // and that is counted as none rather than invented as some. The console
    // already says what it checked in its quiet sentence.
    parksAwaitingPayments: (processorQueue ?? []).filter((a) => a.status !== "active").length,
    // OUR OWN REVENUE. `null` means the read failed and is counted as none
    // rather than invented as some — the console's quiet sentence already
    // says what it checked.
    parksNotBillable: (billingGaps ?? []).filter((g) => g.notBillable).length,
    monthsUnbilled: (billingGaps ?? []).reduce((n, g) => n + g.unbilled.length, 0),
    unbilledCents: (billingGaps ?? []).reduce((n, g) => n + g.unbilled.length * g.monthlyCents, 0),
    // NULL IS NONE HERE, NOT INVENTED AS SOME. A failed read must not raise a
    // task about money that may not be stuck; the loader logged it.
    moneyStuckInFlight: stuckBankMoney?.count ?? 0,
    stuckInFlightCents: stuckBankMoney?.cents ?? 0,
    stuckWorstWeekdays: stuckBankMoney?.worstWeekdays ?? 0,
    processorEventsUnread: unreadEvents ?? 0,
  };
  const tasks = opsTasks(facts);
  const quiet = opsQuietSentence(facts);
  const openingTab = opsOpeningTab(facts, tasks);

  // A ZERO IS ONLY READABLE NEXT TO THE REASON IT IS A ZERO. Four of these
  // read 0, 0, $0 and $0 in production, which is the expected state of a
  // platform whose first real crew is not signed and an emergency on one with
  // forty jobs booked. The tile cannot tell those apart; the console can.
  const kpis = [
    {
      v: String(summary.requestsWaiting), l: "Requests waiting",
      d: tileFootnote({ value: summary.requestsWaiting, liveCrews: facts.liveCrews }),
    },
    {
      v: String(summary.jobsThisWeek), l: "Jobs this week",
      d: tileFootnote({ value: summary.jobsThisWeek, liveCrews: facts.liveCrews }),
    },
    {
      v: money.format(summary.weekRevenue), l: "Week revenue (customer)",
      d: tileFootnote({
        value: summary.weekRevenue, liveCrews: facts.liveCrews,
        followsFromJobs: true, jobsThisWeek: summary.jobsThisWeek,
      }),
    },
    {
      v: money.format(summary.weekMargin),
      l: "Week LakeLife margin",
      // "0% blended" OVER AN EMPTY SET IS A PERCENTAGE NOBODY EARNED. With the
      // fixture jobs fenced out of these figures, a quiet week is the normal
      // state — and a blended rate is a rate ACROSS jobs, so with no jobs there
      // is nothing to blend. Say which it is.
      d: summary.jobsThisWeek > 0
        ? `${summary.weekMarginPct}% blended`
        : tileFootnote({
            value: summary.weekMargin, liveCrews: facts.liveCrews,
            followsFromJobs: true, jobsThisWeek: summary.jobsThisWeek,
          }),
    },
  ];

  return (
    <OpsTabProvider openingTab={openingTab}>
      <TopBar />
      <div className="wrap" style={{ paddingTop: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 10 }}>
          <div>
            <span className="ll-pill gold" style={{ marginBottom: 8, display: "inline-block" }}>Operations · Internal</span>
            <h1 style={{ fontSize: 26 }}>The logistics brain</h1>
            {/* Dynamic — a new lakes row shows up here (and everywhere) with zero code changes. */}
            <p className="mut" style={{ fontSize: 14 }}>
              {lakes.filter((l) => !l.is_fixture).map((l) => l.name.replace(/ Lake$/, "")).join(" · ") || "No lakes yet"}
            </p>
          </div>
          {/* THREE DIFFERENT ANSWERS TO "WHAT DOES LAKELIFE TAKE", IN ONE VIEWPORT.
              This pill said "30% platform margin". MarginTable's footer said
              "the 30% platform fee". The total rendered ten pixels under that
              footer read 33.9%. There is no 30% anywhere in this product: the
              only enforced dial was `margin_floor` at 0.20 — a circuit breaker,
              not a target — and 0174 replaced the idea with two published
              percentages at 12% each.

              A NUMBER IN COPY MUST NAME ITS COLUMN. The pill's true half never
              needed a percentage: this console is the only place the crew's
              cost and LakeLife's share appear at all (rule 1), and that is
              equally true under the menu-margin model and the crew-quote one.
              The dials that DO exist are named underneath, read live from
              platform_settings, and labelled as dials rather than as facts
              about any particular job. */}
          <div style={{ textAlign: "right" }}>
            <span className="ll-pill teal">Crew cost &amp; LakeLife&apos;s share · shown nowhere else</span>
            <div className="mut" style={{ fontSize: 11.5, marginTop: 5, lineHeight: 1.45 }}>
              Live dials · platform fee +{pct(s.platformFeeCustomerPct)}% onto the customer,
              −{pct(s.platformFeeCrewPct)}% out of the crew&apos;s quote · margin floor {pct(s.marginFloor)}%
            </div>
          </div>
        </div>

        <div
          style={{
            display: "grid", gap: 12, marginTop: 18,
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          }}
        >
          {kpis.map((k, i) => (
            <div key={i} className="ll-card ll-card-pad">
              <div style={{ fontSize: 24, fontWeight: 800, fontFamily: "var(--font-display)" }}>{k.v}</div>
              <div className="mut" style={{ fontSize: 12.5 }}>{k.l}</div>
              {k.d && <div style={{ fontSize: 11.5, color: "var(--teal-dark)", fontWeight: 700, marginTop: 2 }}>{k.d}</div>}
            </div>
          ))}
        </div>

        {/* FIRST, DIRECTLY UNDER THE TILES. It went in at the top of OpsShell
            to begin with — above the nine tabs, which is where the taps were —
            and OpsShell renders at the BOTTOM of this page, after four health
            panels and three cards. So the thing that answers "what needs me"
            sat fifteen hundred pixels down a console whose first screen was
            still four zeros. The tab state lives in OpsTabProvider precisely
            so this can be here and still drive the strip down there. */}
        <OpsToday tasks={tasks} quiet={quiet} openingTab={openingTab} />

        <JobSearch />

        <OpsSmsHealth health={smsHealth} />

        {/* AND THE DOOR THAT IS ACTUALLY CARRYING EVERYTHING. Texts have their
            own panel because a month of them vanished; email never had one at
            all, and email is what every alarm in this product — including the
            nightly digest — travels on. Accepted versus confirmed delivered is
            the comparison that would have caught July in July. */}
        <OpsEmailHealth verdict={emailVerdict(emailHealth)} />

        {/* AND WHETHER ANY OF IT RAN. The panel above answers "did the texts
            arrive". Nothing here answered "did anything happen at all": the
            nightly reports itself by email, and a missing email looks exactly
            like a quiet night — which is how a month of dead texts went
            unnoticed. Computed on page load, from data, so it still works on
            the night the scheduler is the thing that died. */}
        <OpsAutomationHealth verdict={automationVerdict(automation)} />

        {/* THE DOOR TO THE SWITCH-ON PAGE. The panel above answers "did they
            arrive"; it cannot answer "is texting even switched on", because
            the two Twilio channels are configured separately and the one that
            carries notifications needs a Messaging Service the console above
            never looks at. That question — and the park notice hold, which
            looks identical from here — lives on its own page. */}
        <p className="mut" style={{ fontSize: 13, margin: "8px 0 0" }}>
          <Link href="/ops/texting">Texting setup &amp; diagnosis →</Link>
        </p>

        {/* The parks go in because the quiet state is ABOUT them: "nobody
            has started onboarding a park" was on this console with a real
            park loaded, and the card could not tell because it had never
            been told one existed. */}
        <OpsStuckClaims stuck={stuck} tally={tally} parks={parks} />

        {/* The list the assist door is actually reached from. Below the stuck
            card because a household who has TRIED and failed is having a worse
            day than one who has not started. */}
        <OpsNotInYet rows={notInYet} checked={notInChecked} />

        {escalations.length > 0 && (
          <div className="ll-card ll-card-pad" style={{ marginTop: 18, borderLeft: "4px solid var(--gold)" }}>
            <span className="ll-pill gold">Make-It-Right · waiting on you</span>
            <h2 style={{ fontSize: 16, margin: "10px 0 4px" }}>
              {escalations.length === 1 ? "1 dispute needs a human call" : `${escalations.length} disputes need a human call`}
            </h2>
            <p className="mut" style={{ fontSize: 13, marginBottom: 12 }}>
              The machine handled everything it could — these crossed the auto-refund line. Crew pay is frozen on each until you decide.
            </p>
            <div style={{ display: "grid", gap: 10 }}>
              {escalations.map((e) => (
                <div key={e.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, padding: "10px 12px", background: "var(--sand-light)", borderRadius: 12 }}>
                  <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{e.service} · {e.where} · {money.format(e.customerPrice)}</div>
                    {e.note && <div className="mut" style={{ fontSize: 12.5 }}>Customer: &ldquo;{e.note}&rdquo;</div>}
                    {e.why && <div className="mut" style={{ fontSize: 12 }}>{e.why} · opened {crewDate(e.openedAt)}</div>}
                  </div>
                  <EscalationDecision disputeId={e.id} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FEE DECISIONS WAITING ON A PERSON. Sits beside the Make-It-Right
            escalations because it is the same kind of thing: the machine did
            everything it could and stopped at the point where money moves. */}
        {proposedFees.length > 0 && (
          <div className="ll-card ll-card-pad" style={{ marginTop: 18, borderLeft: "4px solid var(--warn)" }}>
            {/* THE COUNT SAID THERE WAS WORK WAITING WHEN THERE WASN'T.
                getProposedFees selects fee_proposed, fee_waived AND
                fee_charging with no date bound, and `fee_waived` is terminal —
                nothing in the tree ever moves a row out of it. The card only
                renders buttons for `fee > 0 && state === "fee_proposed"`, so
                the heading could read "5 visit fees to decide" with nothing
                decidable, permanently, and the number never went down.
                The blurb was wrong twice more: waived rows include stand-downs
                the nightly auto-waived because OUR profile was wrong, where
                "nobody was home" is false; and "Nothing is charged until you
                say so" sat above fee_charging cards whose own text says a
                charge was started and may have gone through. */}
            {(() => {
              const decidable = proposedFees.filter((f) => f.fee > 0 && f.state === "fee_proposed");
              const settled = proposedFees.length - decidable.length;
              return (
                <>
                  <span className={`ll-pill ${decidable.length > 0 ? "warn" : "slate"}`}>
                    {decidable.length > 0 ? "Missed visits · waiting on you" : "Missed visits"}
                  </span>
                  <h2 style={{ fontSize: 16, margin: "10px 0 4px" }}>
                    {decidable.length === 0
                      ? "Nothing to decide right now"
                      : decidable.length === 1
                        ? "1 visit fee to decide"
                        : `${decidable.length} visit fees to decide`}
                    {settled > 0 && (
                      <span className="mut" style={{ fontWeight: 400, fontSize: 14 }}>
                        {" "}· {settled} already settled below
                      </span>
                    )}
                  </h2>
                </>
              );
            })()}
            <p className="mut" style={{ fontSize: 13, marginBottom: 12 }}>
              Where nobody was home and the customer didn&apos;t rebook, nothing is
              charged until you say so. Rows already waived or charging are listed
              too, so you can see what was decided.
            </p>
            <ProposedFees rows={proposedFees} />
          </div>
        )}

        <OpsShell marginHealth={marginHealth} storageLedger={storageLedger} payoutQueue={payoutQueue} jobs={jobs} vendors={vendors} margin={margin} lakes={lakes} routes={routes} routeDate={tomorrow} threads={threads} crews={crews} coverage={coverage} setupServices={setupServices} needsAttention={needsAttention} preferredJobIds={preferredJobIds} preferredProps={preferredProps} settings={{ marginFloorPct: Math.round(s.marginFloor * 100), surgeCapPct: Math.round(s.surgeCapPct * 100), feeCustomerPct: Math.round(s.platformFeeCustomerPct * 100), feeCrewPct: Math.round(s.platformFeeCrewPct * 100) }} calendarYear={calendarYear} calendarRows={calendarRows}
          parks={parks} enquiries={enquiries}
          processorQueue={processorQueue}
          openingTab={openingTab} />
      </div>
    </OpsTabProvider>
  );
}
