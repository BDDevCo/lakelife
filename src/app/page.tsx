import Image from "next/image";
import Link from "next/link";
import { TopBar, Waves } from "@/components/Brand";
import { GetStarted } from "@/components/GetStarted";
import { RefCatcher } from "@/components/RefCatcher";
import { ConfigNotice } from "@/components/ConfigNotice";
import { hasSupabaseEnv, hasTwilioVerifyEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { softRead } from "@/lib/must-read";
import { SERVED_LAKE_MATCH } from "@/lib/lake-visibility";

export default async function Home() {
  const supaOk = hasSupabaseEnv();
  // The VERIFY channel, explicitly: the banner this feeds says "enable text
  // verification", which is the six-digit code on Twilio's managed pool — not
  // the messaging channel that carries booking and dispatch texts.
  const twilioOk = hasTwilioVerifyEnv();

  // A signed-in customer gets a shortcut into their portal, not a signup pitch.
  let signedIn = false;
  // The lake list is DYNAMIC (new lakes row = new copy, zero code changes);
  // the founding three stay as the env-less fallback so the page never
  // renders empty.
  //
  // SERVED LAKES ONLY, and this chip is why the predicate exists. The filter
  // here used to be `is_fixture = false` alone, which asks "is this one of our
  // own scratch rows" — a question that says nothing about whether LakeLife
  // works there. A customer typing "Adamm Lake" into the set-up wizard put
  // their typo in this sentence, on the front door, with nobody in between.
  // lib/lake-visibility.ts holds the whole rule; this is one call so it cannot
  // be half-taken.
  let shortNames = ["Big Long", "Pretty", "Big Turkey"];
  if (supaOk) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    signedIn = !!user;
    // A FAILED READ IS NOT AN EMPTY LAKES TABLE — but here it is one of the
    // few places where the fallback is genuinely defensible, so the failure is
    // DEGRADED rather than fatal: the three founding lakes below are real
    // markets, the sentence they build is incomplete rather than untrue, and
    // 500ing the front door over a marketing chip would cost a new customer
    // more than a short list does. What was missing was any trace at all —
    // softRead logs it. The flag is deliberately not rendered: there is no
    // honest sentence to add to a hero chip, and the lake a visitor can't find
    // here they can still name themselves at booking (lib/lake-birth.ts).
    const [lakeRows] = softRead(
      "the list of lakes for the front door",
      await supabase.from("lakes").select("name").match(SERVED_LAKE_MATCH).order("name"),
      null,
    );
    if (lakeRows && lakeRows.length > 0) {
      shortNames = lakeRows.map((l) => (l.name as string).replace(/ Lake$/, ""));
    }
  }
  // The prose sentence went with the locale line it built — the chip below the
  // paragraph carries the lake names now, and once was enough.
  const lakeChips = shortNames.join(" · ");

  return (
    <>
      <RefCatcher />
      {/* The same `signedIn` the hero chip below already acts on. Handing it to
          the top bar is what puts a sign-up control into the HTML a crawler
          reads — until now the bar shipped as an empty 64px spacer and the
          hero's own chip was the only door in the served markup. */}
      <TopBar signedIn={signedIn} site />
      <ConfigNotice missing={{ supabase: !supaOk, twilio: !twilioOk }} />

      <main>
        <section className="ll-hero photo">
          {/* THE PICTURE IS LABELLED BECAUSE OF WHAT IT IS.
              Approved artwork from the October brand review — a generated
              lakefront with a seasonal sectional aluminium pier, chosen
              because it is the work we actually sell. It is not a customer's
              property and not a finished job, and an unlabelled photograph on
              the front door is read as both. The caption below says so on the
              page, not only in a file.

              `priority` because this is the largest paint on the first screen
              a stranger sees; `aria-hidden` because the headline over it
              already says everything the picture says. */}
          <Image
            className="ll-hero-photo-img"
            src="/brand/lake-morning.jpg"
            alt=""
            aria-hidden="true"
            width={1600}
            height={900}
            priority
            sizes="100vw"
          />
          <div className="ll-hero-scrim" aria-hidden="true" />
          <div className="ll-hero-inner">
            {/* Copy set by Brendon, verbatim — EXCEPT five words, changed
                30 Sep 2026 and flagged to him the same day.
                "automates scheduling and payments" was false on both halves:
                paymentsAreLive() reads an unset LAKELIFE_PAYMENTS_LIVE so every
                charge path declines, and this file's OWN comment 100 lines
                below says "nothing in this product schedules a job on its own"
                — the feature card was rewritten for that reason and the hero
                was left standing. The same sentence also ships as the meta,
                og and twitter description on every page in the tree, so it is
                what a search result and a shared link show.
                The replacement describes the mechanism the card beside it
                already does. Revert it in one word if he would rather.
                The em dash in
                "complete—season after season" is closed up (no spaces) as
                specified; `.ll-eyebrow` and `.ll-pill` uppercase in CSS, so
                the strings below are written the way they render. */}
            <div className="ll-eyebrow">WELCOME TO LAKELIFE</div>
            <h1>Your LakeLife, Automated.</h1>
            <p>
              House, lawn, dock, lift, boat and toys. Choose what you need
              once. LakeLife pencils in each season&rsquo;s visit for you to book
              with one tap, keeps the pricing and the record in one place, and
              provides photo proof when each job is
              complete&mdash;season after season.
            </p>
            <div className="ll-hero-chips">
              <span className="ll-chip">📍 <b>Lakefront or nearby — {lakeChips}</b></span>
              <span className="ll-chip">Home · housekeeping · lawn · seasonal</span>
              <span className="ll-chip">Boats · jet skis · docks · lifts · storage</span>
              {signedIn ? (
                <Link
                  className="ll-chip"
                  href="/portal"
                  style={{
                    cursor: "pointer",
                    background: "var(--sun)",
                    color: "var(--ink)",
                    borderColor: "var(--sun)",
                    fontWeight: 800,
                    textDecoration: "none",
                  }}
                >
                  Welcome back&mdash;open my portal →
                </Link>
              ) : (
                <GetStarted configured={supaOk} />
              )}
            </div>
          </div>
          {/* IN FLOW, NOT OVER THE TOP. Positioned absolutely at the
              bottom-right it landed on "Set up my LakeLife →" at 375px — the
              caption sat across the one button on the screen. It is the last
              thing in the hero instead, so it cannot collide with anything
              whatever the copy above it does, and it carries the bottom
              padding that keeps the waves clear of it. */}
          <p className="ll-hero-credit"><span>Illustrative lakefront scene</span></p>
          <Waves />
        </section>

        {/* WHO LANDS HERE — AND THE LAKE HOMEOWNER IS ONE OF THEM.
            This hero is written for a lake house and says so — "House, lawn,
            dock, lift, boat and toys." Until this band existed the word "park"
            appeared nowhere on lakelife.ai, so the two people the park module
            was built for had no door at all:

              a RESIDENT who mislaid her slip, or just typed the address, made
              an account and fell through /portal to /book — a page selling
              dock installation, to somebody trying to pay her rent;

              a park OWNER, who had nothing whatsoever.

            Deliberately BELOW the hero and not a chooser in front of it: the
            lake business is the one earning today and must not be made to
            wait behind a question. Deliberately plain lines rather than a
            second pitch — a resident is looking for one specific thing and
            wants to be told where it is.

            AND THE LAKE HOMEOWNER HAS A DOOR OF HIS OWN NOW, 6 DECEMBER 2026.
            He read the shipped page and said it "looks like we just cater to
            RV parks" — with the lake home being "the real focus on how we
            scale". The hero had always been his door, and the 26 August
            decision was that it should lead. But the hero's door is a BUTTON,
            and the only two things on the page shaped like "pick who you are"
            both said park. Someone scanning rather than reading found no
            option that described them, so the page argued against its own
            headline. The fix is not to demote the park doors — it is to let
            the homeowner be a peer in the band he was already meant to lead,
            pointing exactly where the hero's button points. */}
        {/* THE APPROVED ARTWORK, AND THE RULE IT COMES WITH.
            `park-homes.svg` is the mobile home and the RV drawn together, and
            the brand review is explicit that the pair is what a general park
            or resident placement uses: a single illustration is only correct
            where the actual housing type is known, and neither of the two
            PARK doors knows it. The lake-home door is the case the rule
            allows for: that housing type is known, so it gets `house.svg`.
            The picture never assigns a role or a permission — it says which
            page you are looking at, nothing more. */}
        <section className="wrap" style={{ paddingTop: 36 }}>
          <div>
            {/* FIRST — AND IT HAD TO GO SOMEWHERE PUBLIC.
                The obvious target was wrong twice over. The hero's own button
                is not a link at all: signed out it opens the sign-up modal
                (GetStarted), and only the signed-IN variant goes to /portal.
                And /portal begins `if (!user) redirect("/")`, so a stranger
                clicking a door pointed there would be bounced to the page he
                was already reading — a door that appears to do nothing, which
                is worse than no door. /book is no better: signed out it
                renders "Please sign in to book services" with no way to sign
                in, only "Back to start".
                It pointed at /lakes for a day, which was honest but thin — a
                directory answers "do you cover me", not "what is this" — and
                then at the explainer for an hour.
                IT GOES TO /for-homeowners NOW, the sibling /for-parks has had
                since August. The explainer is the right page for a stranger
                who has never heard of this; it is the WRONG page for somebody
                who has just told us who they are by clicking a card that says
                "I own a home on a lake", because it opens by explaining the
                product to all four audiences at once. The audience page
                answers the question the card asked, shows what each job is
                measured from, and ends at the sign-up rather than at a
                directory — and it links on to the explainer for whoever wants
                the mechanism. */}
            <Link
              href="/for-homeowners"
              className="ll-public-card lead"
              style={{ textDecoration: "none", color: "inherit" }}
            >
              <Image src="/brand/house.svg" alt="" aria-hidden="true" width={190} height={56} />
              <h3>I own a home on a lake →</h3>
              <p>
                Opening and closing, the pier and the lift, the lawn and the
                house. Choose what you need once and book each season&apos;s
                visit in a tap.
              </p>
            </Link>

            {/* AND THE PARK DOORS ARE A LINE, NOT TWO CARDS.
                They were peers here until 6 December 2026, when he said it
                plainly: "Lake Home Ownership, thats the biggest one we need
                to be forward focused on it. the parks (renters and owners)
                are a backend byproduct." Three cards of equal weight gave the
                byproduct two thirds of the only place on this page that asks
                a visitor who they are, and a reader counts the cards before
                reading any of them.
                WHAT THIS LINE MUST NOT BECOME IS NOTHING. Both doors are
                still here, still one tap, still 44px, because the reason they
                were built has not changed: a resident who mislaid her slip
                made an account, fell through /portal to /book, and was shown
                dock installation while she was trying to pay her rent. The
                park module's own people must be able to find their way in.
                Their weight is the thing that changed, not their existence —
                and the wording carries the housing type the two park doors
                share, which is what the artwork used to say and no longer
                needs to. */}
            <p className="ll-park-aside">
              In a mobile-home or RV park?{" "}
              <Link href="/parks/claim">I rent a lot</Link>
              <span aria-hidden="true"> · </span>
              <Link href="/for-parks">I own or run a park</Link>
            </p>
          </div>
        </section>

        <section className="wrap" style={{ paddingTop: 40 }}>
          <div
            style={{
              display: "grid",
              gap: 16,
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            }}
          >
            {/* Copy set by Brendon, verbatim, EXCEPT the first card's body.
                It said "each job is automatically scheduled in the right
                season", and nothing in this product schedules a job on its
                own: Autopilot proposes a date and a one-tap link books it
                (AutopilotCard, a/[token]/confirm). A customer who never taps
                gets no visit, so the page promised work that would never
                happen. The replacement says the mechanism the card beside it
                already describes. `.ll-pill` uppercases in CSS;
                the labels are written uppercase so the source reads as the
                page does. Note the em dashes in the BODY strings are the
                character, not `&mdash;` — an entity in a string prop is not
                JSX text and would render literally. */}
            <FeatureCard
              pill="SET IT ONCE"
              title="Choose the services your LakeLife needs"
              body="Select the work once, and each season we pencil in the next visit at your locked price — one tap books it, or skip it. Change or turn off a service anytime."
            />
            {/* "SEE THE FULL PRICE UPFRONT" on the front door, with no login
                and no property behind it. It is the marketing form of the
                sentence /lakes/[slug], /book and /profile/setup all gave up in
                this pass, and it was the last one on an unauthenticated page.
                A crew_priced service (0174) has NO number before dispatch —
                `createBookingBatch` writes customer_price NULL and takes the
                figure from the crew afterwards — so "upfront" is false for
                exactly the services the owner's model is built around.

                The replacement keeps the promise this product does keep, which
                is the stronger one anyway: whoever names the number, you see
                it before any money moves, because nothing is charged until the
                work is complete and its photos are in. */}
            <FeatureCard
              pill="SIMPLE FROM START TO FINISH"
              title="Pricing, scheduling and payments in one place"
              body="See the price — worked out from your own property, or named by the crew who takes the job — before anything is charged. Know when the work is scheduled, and see what you owe in one place."
            />
            <FeatureCard
              pill="PHOTO PROOF"
              title="See when every job is complete"
              body="Every finished visit puts the crew’s photographs on your job page, so you know the work was completed—even when you aren’t there."
            />
          </div>
        </section>

        {/* THE LEGAL PAGES HAVE TO BE FINDABLE FROM THE FRONT DOOR.
            /terms was reachable only from inside an acceptance modal, and
            /privacy did not exist. A2P campaign vetting checks for a public,
            unauthenticated privacy policy and messaging-terms page, and a
            crawler that cannot reach them is the same as not having them. */}
        <footer
          style={{
            borderTop: "1px solid var(--line)", marginTop: 40, paddingTop: 18,
            display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center",
            fontSize: 13,
          }}
          className="mut"
        >
          <span>© {new Date().getFullYear()} LakeLife AI</span>
          <Link href="/privacy">Privacy</Link>
          <Link href="/sms">Text messages</Link>
          <Link href="/terms">Terms</Link>
          <a href="mailto:hello@lakelife.ai">hello@lakelife.ai</a>
        </footer>
      </main>
    </>
  );
}

function FeatureCard({
  pill,
  title,
  body,
}: {
  pill: string;
  title: string;
  body: string;
}) {
  return (
    <div className="ll-card ll-card-pad">
      <span className="ll-pill gold" style={{ marginBottom: 10 }}>
        {pill}
      </span>
      <h3 style={{ fontSize: 16, margin: "10px 0 6px" }}>{title}</h3>
      <p className="mut" style={{ fontSize: 14 }}>
        {body}
      </p>
    </div>
  );
}
