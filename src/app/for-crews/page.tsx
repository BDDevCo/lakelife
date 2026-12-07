import Link from "next/link";
import Image from "next/image";
import { TopBar } from "@/components/Brand";
import { CrewEnquiryForm } from "@/components/CrewEnquiryForm";
import { getPlatformSettings } from "@/lib/settings";
import { activationGaps } from "@/app/vendor/onboarding-helpers";
import { paymentsAreLive } from "@/lib/charge-gate";
import { todayLakeDate } from "@/lib/booking";

export const metadata = {
  title: "LakeLife for crews",
  description:
    "You set your rates. We bring the work, keep the record, and never price a job for you — and nobody else can see your card.",
};

/**
 * THE CREW'S DOOR — the third audience, and the one with nothing until today.
 *
 * On 6 December 2026 he counted the public site: eleven pages, four legal, and
 * one written for an audience. The lake homeowner got /for-homeowners the same
 * day. This is the last of the three, and the timing is not incidental — the
 * standing directive since 5 September is that the park and its CREWS come
 * first, and he has said he will onboard crews before going live.
 *
 * ============================== WHAT MAY BE CLAIMED =======================
 *
 * This page sells to contractors, who are the hardest audience to lie to: they
 * have been promised leads before. Every claim below traces to something
 * enforced, and the three that would be easiest to overstate are handled like
 * this:
 *
 *   "YOU SET THE PRICE" — decided 23 Sep 2026, in his words: "I do not want
 *   lakelife setting the pricing for crews, that doesnt make us 3rd part
 *   enough… we do not have a menu price". It is also load-bearing legally:
 *   the counsel draft's independent-contractor paragraph opens "Crews
 *   independently set rate cards", and price-setting control is one of the
 *   facts a classification test weighs hardest.
 *
 *   "NOBODY SEES YOUR CARD" — this is the SURVIVING half of CLAUDE.md rule 1
 *   and the only version of it that is still true. A published platform fee
 *   plus a picker showing each crew's customer price means a crew with a
 *   homeowner account can divide by the fee and get a rival's QUOTE for one
 *   job; no RLS argues with division. What is still enforced, at the database
 *   (0178): no client write grants on `vendors` or `vendor_rates`, RLS on
 *   both, and no unconditional read policy on either. So the sentence on this
 *   page is the precise one — a crew never sees another crew's rate CARD —
 *   and not the wider one the brief still carries.
 *
 *   "NO MERCHANT ACCOUNT" — decided 20 Oct 2026, enforced by 0200. A crew is
 *   a payout recipient, never a merchant: the homeowner buys from LakeLife and
 *   the crew is LakeLife's subcontractor, so there is no card to accept, no
 *   underwriting and no credit pull. Verified in code rather than assumed —
 *   `charge-gate.ts` performs no per-recipient merchant lookup.
 *
 * ============================== AND WHAT MAY NOT ==========================
 *
 * NOT A WORD ABOUT WHEN ANYBODY GETS PAID. `paymentsAreLive()` is false, the
 * payout rail out of the ledger is still being built, and a contractor reading
 * a payment promise we cannot keep is the single most expensive sentence this
 * page could carry. The "being built" card says so, conditionally, off that
 * same predicate — so it disappears on its own the day the flag is set.
 *
 * NOT A WORD ABOUT RATINGS OR STANDING. Standing ships OFF behind a dial
 * (`crewStandingPublic`, live value 0) because he did not want it deterring
 * crews from joining before the bench is deep.
 *
 * NO FIGURE THAT IS NOT ARITHMETIC. Every crew rate in this product today is a
 * fixture — all three vendors and all five rate rows belong to test accounts —
 * so this page quotes no rate, no average and no earnings. The only numbers on
 * it are the platform fee, read from the live dials, and a worked example that
 * says in its own first words that the figure is made up.
 */
export default async function ForCrewsPage() {
  const settings = await getPlatformSettings();
  const today = todayLakeDate();

  // THE FEE, FROM THE DIAL, BOTH WAYS. Rule 8 — pricing lives in the database
  // — and [[copy-that-quotes-a-dial-nobody-set]]: a hard-coded 12% on a public
  // page is a promise that survives the dial being changed. Frozen onto each
  // job at booking, so tuning it can never reprice work already sold; that is
  // worth saying to a crew and is said below.
  const crewPct = settings.platformFeeCrewPct;
  const customerPct = settings.platformFeeCustomerPct;
  const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;

  // AN EXAMPLE THAT SAYS IT IS ONE. $200 is invented and the copy says so in
  // the same sentence — the arithmetic around it is the product's own, from
  // the live dials. This is deliberately NOT drawn from `vendor_rates`: every
  // row in that table belongs to a test account, and a fixture presented as
  // evidence is a defect this project has already paid for once.
  const example = 200;
  const money = (n: number) =>
    `$${n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  const customerPays = example * (1 + customerPct);
  const crewKeeps = example * (1 - crewPct);

  /**
   * WHAT YOU NEED BEFORE YOU CAN BE SENT A JOB — asked of the function that
   * actually refuses, not typed into this page.
   *
   * `activationGaps` is the gate: a crew missing any of these is not routable.
   * Handing it an empty crew returns every requirement, in the product's own
   * words, in the product's own order. A list typed here instead would be
   * right today and wrong the first time somebody adds a requirement — which
   * is how a public page starts lying without anybody editing it.
   *
   * `today` matters: the COI branch compares the expiry against it, and with
   * nothing uploaded it is the first gap either way.
   */
  const requirements = activationGaps(
    {
      coi_url: null,
      coi_expiry: null,
      coi_named_insured: null,
      company: null,
      w9_url: null,
      service_types: null,
      service_lakes: null,
      work_days: null,
      daily_capacity: null,
    },
    today,
  );

  // The money rail is not finished, and this page says so rather than going
  // quiet about it. Read from the same predicate every money doorway branches
  // on, so the card removes itself when the flag is set.
  const moneyIsLive = paymentsAreLive();

  return (
    <>
      <TopBar site />
      <main>
        <section className="wrap" style={{ paddingTop: 32, paddingBottom: 8 }}>
          <div className="ll-eyebrow">FOR CREWS</div>
          <h1 style={{ fontSize: 30, margin: "6px 0 10px", textWrap: "balance" }}>
            You set your rates. We bring the work and keep the record.
          </h1>
          <p className="mut" style={{ fontSize: 15.5, lineHeight: 1.65, maxWidth: "62ch" }}>
            LakeLife has no menu. We do not decide what a pier section is worth
            or what your morning costs &mdash; you state your own rate once, and
            the property&apos;s own measurements turn it into the price. We
            handle the customer, the scheduling, the paperwork and the proof the
            job was done.
          </p>
        </section>

        <section className="wrap" style={{ paddingTop: 8, paddingBottom: 8 }}>
          <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
            <div className="ll-card ll-card-pad">
              <Image src="/brand/mow.svg" alt="" aria-hidden="true" width={190} height={56} />
              <div className="ll-pill teal" style={{ marginTop: 10 }}>YOUR PRICE</div>
              <p style={{ fontSize: 14, lineHeight: 1.6, margin: "10px 0 0" }}>
                You give a rate in your own units &mdash; so much a pier section,
                so much a boat foot, so much for a lawn that size. The property
                profile supplies the quantity. We never set it, never suggest a
                number, and never discount your work to win a job.
              </p>
            </div>

            <div className="ll-card ll-card-pad">
              <Image src="/brand/lift.svg" alt="" aria-hidden="true" width={190} height={56} />
              <div className="ll-pill teal" style={{ marginTop: 10 }}>YOUR CARD IS YOURS</div>
              {/* THE PRECISE SENTENCE, NOT THE WIDE ONE. See the header: the
                  wider claim stopped being true the day a platform fee was
                  published, and a contractor who works out the arithmetic
                  afterwards has caught us in it. This is the half that is
                  enforced at the database and it is the half they care about. */}
              <p style={{ fontSize: 14, lineHeight: 1.6, margin: "10px 0 0" }}>
                No other crew can see your rate card. That is not a policy, it is
                how the database is built &mdash; nobody signed in can read
                another crew&apos;s rates at all. Nobody undercuts you by reading
                what you charge.
              </p>
            </div>

            <div className="ll-card ll-card-pad">
              <Image src="/brand/clean.svg" alt="" aria-hidden="true" width={190} height={56} />
              <div className="ll-pill teal" style={{ marginTop: 10 }}>NO MERCHANT ACCOUNT</div>
              <p style={{ fontSize: 14, lineHeight: 1.6, margin: "10px 0 0" }}>
                You are not signing up to take card payments, so there is no
                underwriting, no credit check and no merchant agreement. The
                homeowner buys from LakeLife; you are our subcontractor. A W-9
                and somewhere to send the money is the whole of it.
              </p>
            </div>
          </div>
        </section>

        <section className="wrap" style={{ paddingTop: 24, paddingBottom: 8 }}>
          <h2 style={{ fontSize: 20, margin: "0 0 6px" }}>What it costs you</h2>
          <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, maxWidth: "62ch", margin: "0 0 14px" }}>
            One number, published, both halves of it. We add{" "}
            <b>{pct(customerPct)}</b> to your rate for the homeowner, and take{" "}
            <b>{pct(crewPct)}</b> out of it for us. There is nothing else: no
            listing fee, no lead fee, no subscription, no charge for a job you
            were offered and did not take.
          </p>
          <div className="ll-card ll-card-pad">
            {/* THE EXAMPLE SAYS IT IS AN EXAMPLE IN ITS FIRST FOUR WORDS. Every
                crew rate in this product is a fixture, and a made-up figure
                that does not announce itself is how one becomes a quoted fact. */}
            <p style={{ fontSize: 14.5, lineHeight: 1.75, margin: 0 }}>
              Say, for the sake of a round number, you would charge{" "}
              <b>{money(example)}</b> for a job.
              <br />
              The homeowner is quoted <b>{money(customerPays)}</b>.
              <br />
              You keep <b>{money(crewKeeps)}</b>.
              <br />
              LakeLife keeps <b>{money(customerPays - crewKeeps)}</b> of the{" "}
              {money(customerPays)}.
            </p>
            <p className="mut" style={{ fontSize: 13, lineHeight: 1.6, margin: "12px 0 0" }}>
              The percentage is frozen onto each job when it is booked, so if we
              ever change it, work you have already taken is priced on the deal
              you took it under.
            </p>
          </div>
        </section>

        <section className="wrap" style={{ paddingTop: 24, paddingBottom: 8 }}>
          <h2 style={{ fontSize: 20, margin: "0 0 6px" }}>What we need before we can send you work</h2>
          <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, maxWidth: "62ch", margin: "0 0 14px" }}>
            This is the actual list the system checks, not a shortened version
            of it. Until all of it is there you will not be routed a job &mdash;
            and we will not pretend otherwise.
          </p>
          <div className="ll-card ll-card-pad">
            <ol className="ll-reqs">
              {requirements.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ol>
            {/* THE INSURANCE RULE, SAID PLAINLY, because it is the one that
                surprises people. 0152: the certificate must be unexpired AND
                named to the business — and nothing else about it is judged.
                Saying what we DON'T check is as useful to a contractor as
                saying what we do. */}
            <p className="mut" style={{ fontSize: 13, lineHeight: 1.65, margin: "14px 0 0" }}>
              On insurance we check two things and no others: that the
              certificate has not expired, and that it is in your business&apos;s
              name. We do not judge your limits, your carrier or your policy
              type. An expired certificate drops you out of routing until you
              replace it, and we tell you before it does, not after.
            </p>
          </div>
        </section>

        <section className="wrap" style={{ paddingTop: 24, paddingBottom: 8 }}>
          <h2 style={{ fontSize: 20, margin: "0 0 6px" }}>On the job</h2>
          <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
            <div className="ll-card ll-card-pad">
              <h3 style={{ fontSize: 16, margin: "0 0 6px" }}>📸 Photographs close the job</h3>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                Every service has a number of photographs that have to be
                uploaded before it can be marked complete, and the count is
                enforced on the server rather than asked for politely. It is
                also your evidence: it is what settles an argument about whether
                the work was done.
              </p>
            </div>
            <div className="ll-card ll-card-pad">
              <h3 style={{ fontSize: 16, margin: "0 0 6px" }}>🚚 You can hand a job back</h3>
              {/* HONEST ABOUT THE SHAPE OF IT. `releaseJob` refuses today's and
                  past jobs — that is a no-show, not notice — and refuses one
                  already started or already photographed. The reason is passed
                  to the homeowner in the crew's own words, which is why the
                  action insists on one. */}
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                Something comes up, you hand it back &mdash; any day before the
                day. We ask why, because the homeowner is told their crew has
                changed and is owed a reason in your words. On the day itself it
                is a no-show rather than notice, and we treat it as one.
              </p>
            </div>
            <div className="ll-card ll-card-pad">
              <h3 style={{ fontSize: 16, margin: "0 0 6px" }}>🧾 The record is kept for you</h3>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                What you did, where, on what day, for how much, with the
                photographs attached. You are an independent business and this
                is your paperwork &mdash; we keep it because we need it too, and
                you can see all of it.
              </p>
            </div>
          </div>
        </section>

        {!moneyIsLive && (
          <section className="wrap" style={{ paddingTop: 20, paddingBottom: 8 }}>
            {/* SAYING THIS COSTS US A LITTLE AND BUYS BACK MORE. A contractor
                who signs up, works, and then discovers the payment rail is
                half-built is a contractor we never get back — and one who
                tells the other crews on the lake. It renders off
                paymentsAreLive(), the same predicate every money doorway reads,
                so it disappears by itself rather than needing to be remembered.
                NO DATE IS GIVEN. We do not have one. */}
            <div className="ll-card ll-card-pad">
              <div className="ll-pill">WHERE WE ACTUALLY ARE</div>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.65, margin: "10px 0 0", maxWidth: "62ch" }}>
                We are not taking payments yet, which means we are not paying
                anybody yet either. The work, the scheduling, the pricing and the
                record are all built and running; the rail that moves the money
                is being finished, and we would rather you heard that from this
                page than found it out afterwards. We are onboarding crews lake
                by lake and talking to them as we go &mdash; so if you want to
                know exactly where it stands, ask us and we will tell you
                straight.
              </p>
            </div>
          </section>
        )}

        <section className="wrap" style={{ paddingTop: 24, paddingBottom: 48 }}>
          <h2 style={{ fontSize: 20, margin: "0 0 6px" }}>Tell us about your business</h2>
          <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: "0 0 16px", maxWidth: "62ch" }}>
            {/* NOT A SIGNUP, AND THE REASON IS REAL: nothing in this product
                creates a crew. Ops types what you say on the phone into a
                proposal (0181) and it counts for nothing until you confirm it
                yourself. A "Join now" button would be a lie about the next
                step — the same reasoning /for-parks uses, for the same kind of
                hand-built account. */}
            There is no instant signup, and that is deliberate. Setting a crew up
            means getting your rates right in your own words, and that is a
            conversation &mdash; somebody types up what you tell them and nothing
            counts until you have read it back and confirmed it yourself. Two
            fields are all we need to start.
          </p>
          <CrewEnquiryForm />

          <p className="mut" style={{ fontSize: 13, marginTop: 18, lineHeight: 1.6 }}>
            Curious what the customer sees first?
          </p>
          <p className="ll-park-aside">
            <Link href="/how-it-works">How it works</Link>
            <span aria-hidden="true"> · </span>
            <Link href="/for-homeowners">For homeowners</Link>
            <span aria-hidden="true"> · </span>
            <Link href="/for-parks">For park owners</Link>
          </p>
        </section>
      </main>
    </>
  );
}
