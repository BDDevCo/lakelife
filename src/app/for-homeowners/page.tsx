import Link from "next/link";
import Image from "next/image";
import { TopBar } from "@/components/Brand";
import { GetStarted } from "@/components/GetStarted";
import { createServiceClient } from "@/lib/supabase/server";
import { mustRead, softRead } from "@/lib/must-read";
import { serviceArt } from "@/lib/service-art";
import { priceBasis } from "@/lib/price-basis";
import { PULL_BUFFER_DAYS } from "@/lib/booking";
import { hasSupabaseEnv } from "@/lib/env";

export const metadata = {
  title: "LakeLife for lake homeowners",
  description:
    "The pier, the lift, the boat, the lawn and the house — priced off your own property, booked a season at a time, and photographed when it is done.",
};

/**
 * THE LAKE HOMEOWNER'S DOOR — the sibling /for-parks has had since August.
 *
 * He counted it on 6 December 2026: eleven public pages, four of them legal,
 * and exactly ONE written for an audience — the park owner, who he calls a
 * backend byproduct. The audience the whole business scales on had the hero of
 * the front page and nothing else. "Lake Home Ownership, thats the biggest one
 * we need to be forward focused on it."
 *
 * WHAT MAKES THIS NOT A SECOND COPY OF /how-it-works. The explainer answers
 * "what is this and how does it work" for anybody — a homeowner, a resident, a
 * park, a crew — and ends by pointing at the lakes. This page answers "what is
 * owning a lake home costing me, and what do you take off me", for one person,
 * and ends at the actual sign-up. The explainer is the mechanism; this is the
 * audience. They link to each other rather than repeating each other, which is
 * why the live catalogue is NOT reprinted here: what is printed instead is the
 * thing the explainer does not say — what each price is measured from, and how
 * many photographs each job owes you.
 *
 * NO PHOTO HERO, DELIBERATELY. /` and /how-it-works both open on
 * lake-morning.jpg, and the front door's lead card now points here, so a photo
 * hero would put the identical picture on three consecutive screens of one
 * click path. The visual weight he asked for is carried by the season strip
 * and the measured catalogue below, both of which use the brand art — and the
 * text hero matches /for-parks, which is this page's actual sibling.
 *
 * EVERY NUMBER ON THIS PAGE IS READ OR IMPORTED, NOT TYPED.
 *   - the photo counts are `services.min_photos`, the column the completion
 *     gate enforces server-side;
 *   - what a price is measured from comes from the live rule via
 *     lib/price-basis.ts, which delegates its nouns to `unitNounFor`;
 *   - the pull-deadline buffer is PULL_BUFFER_DAYS from lib/booking.ts, the
 *     same constant the calendar derives the deadline with (rule 7).
 * A number typed into this prose would be a number nobody charged, which is
 * its own long-running defect class in this codebase.
 *
 * AND NO FIGURES. `base`, `unit_rate` and the prices inside `band_pricing` are
 * never selected — the two structural keys come out by json path precisely so
 * a dollar amount is not even loaded. A public "from $X" needs a crew's real
 * agreed rate behind it; see the note over `fromPrice` in lib/lake-pages.ts.
 */
export default async function ForHomeownersPage() {
  const admin = createServiceClient();
  const supaOk = hasSupabaseEnv();

  // THE SAME FENCE AS THE EXPLAINER AND THE PER-LAKE MENU: active, not
  // park-only, standalone or opened for solo booking (0147). A fifth menu
  // reader has to be classified in spring-door.test.ts, which is what caught
  // /how-it-works; this is the sixth.
  //
  // A FAILED READ MUST NOT RENDER AS AN EMPTY CATALOGUE. {data:null,error}
  // would print "what your price is worked out from" above nothing at all, to
  // a stranger with no portal to check it against.
  const services = mustRead(
    "the homeowner service list",
    await admin
      .from("services")
      .select("id, name, pricing_model, min_photos, count_field:band_pricing->>count_field, band_field:band_pricing->>band_field")
      .eq("active", true)
      .eq("park_only", false)
      .or("kind.eq.standalone,solo_bookable.eq.true")
      .order("name"),
  );
  const list = services ?? [];

  /**
   * BUILT AND SWITCHED OFF — read, so it can never go stale.
   *
   * Snow and window washing are real rows with real photo gates and no price
   * and no crew (0159-0161), and the honest thing is to say so rather than
   * either hiding them or putting them on the menu. Read rather than listed
   * because the sentence then DELETES ITSELF the day somebody activates one —
   * a typed "coming soon" is a promise that outlives whoever made it.
   *
   * This is a statement of today, NOT a roadmap: no dates, no order, nothing
   * about when. "Prices come as we go" is standing instruction, and an
   * unpriced service is the safe state.
   *
   * SOFT, because a sales page is not worth 500ing over a list that only adds
   * candour. The section simply does not render — and the failure is logged
   * rather than silently reading as "nothing is switched off".
   *
   * THE SAME FENCE AS THE MENU ABOVE, MINUS `active` — and spring-door.test.ts
   * is what insisted on it. The first draft filtered `kind = 'standalone'`
   * alone, which the guard refuses on any file it has classified as a menu
   * door, and the refusal is right: this list IS the menu, in the one state
   * where a service cannot be booked. Defining it as "what would be on the
   * menu if it were switched on" is the only definition that cannot drift away
   * from the menu itself — and it keeps package components out, since none is
   * marked solo-bookable.
   */
  const [offRows] = softRead(
    "the built-but-inactive service list",
    await admin
      .from("services")
      .select("id, name")
      .eq("active", false)
      .eq("park_only", false)
      .or("kind.eq.standalone,solo_bookable.eq.true")
      .order("name"),
    null,
  );
  const off = offRows ?? [];

  /**
   * A LAKE HOME'S YEAR. Prose, not a service list, and that is the point: a
   * season is the thing the owner already recognises, and mapping services
   * onto seasons would mean inventing a classification the database does not
   * carry. `services` has `is_water_work` and nothing else seasonal — no
   * column says "spring" — so a four-way split would be a guess dressed as
   * data. The one real seasonal number in here is PULL_BUFFER_DAYS.
   *
   * NOTHING ABOUT SNOW IN WINTER. There is no active snow service and no crew
   * for one, and a winter card that mentioned ploughing would be selling the
   * row that the section at the bottom of this page says is switched off.
   */
  const SEASONS = [
    {
      emoji: "🌱",
      art: "/brand/pier.svg",
      title: "Spring — the lake decides when",
      body: "Ice-out is a date per lake, not a date on a calendar, and it is the gate on every piece of water work. Once it clears: the pier goes in, the lifts go in, the water goes back on.",
    },
    {
      emoji: "☀️",
      art: "/brand/mow.svg",
      title: "Summer — it has to keep running",
      body: "The lawn on a cadence you set rather than a call you have to make. The house turned round between visits. The jobs nobody thinks about until they are late.",
    },
    {
      emoji: "🍂",
      art: "/brand/boat.svg",
      title: "Autumn — the clock is real",
      body: `Your pull deadline is your lake's estimated hard freeze minus ${PULL_BUFFER_DAYS} days, worked out from that lake and no other. Lifts and pier out, the boat and the toys away, the house shut down behind them.`,
    },
    {
      emoji: "❄️",
      art: "/brand/snow.svg",
      title: "Winter — nothing on the water",
      body: "Water work closes and the calendar says so, instead of letting you book a crew onto ice. What stays open is the record: every visit, what it cost, and the photographs of it.",
    },
  ];

  return (
    <>
      <TopBar site />
      <main>
        <section className="wrap" style={{ paddingTop: 32, paddingBottom: 8 }}>
          <div className="ll-eyebrow">FOR LAKE HOMEOWNERS</div>
          {/* NO COUNT IN THE HEADLINE. It read "the same twelve things every
              year" for an hour, which was true of the catalogue on the day it
              was typed and nowhere else — a number in prose with nothing
              behind it, the defect this page's own grid exists to avoid.
              Deriving it from `list.length` would be worse: that is the
              BOOKABLE CATALOGUE, not the things a lake house needs, and the
              headline would then move every time a service was activated. */}
          <h1 style={{ fontSize: 30, margin: "6px 0 10px", textWrap: "balance" }}>
            A lake house needs the same things every year. Mostly you just have to
            remember when.
          </h1>
          {/* THE CLAIMS IN THIS PARAGRAPH, AND WHAT BACKS EACH ONE.
              "measured off your own property" — lib/pricing.ts prices off
              counted fields and bands from the profile; the grid below shows
              which, per service, read live.
              "pencilled in" — Autopilot PROPOSES and a one-tap link books
              (AutopilotCard, a/[token]/confirm). Nothing in this product
              schedules a job on its own, and the word has to keep saying that.
              "photographs before it counts as done" — min_photos, enforced on
              the server (rule 2), with the real counts in the grid.
              Nothing here mentions a text message or a card. */}
          <p className="mut" style={{ fontSize: 15.5, lineHeight: 1.65, maxWidth: "60ch" }}>
            Opening and closing. The pier in and the pier out. The lift, the boat,
            the toys, the lawn all summer, the house between visits. LakeLife keeps
            that list for you: each job measured off your own property rather than
            an average, pencilled in when its season comes round for you to book in
            one tap, and photographed before it counts as done.
          </p>
        </section>

        <section className="wrap" style={{ paddingTop: 20, paddingBottom: 8 }}>
          <h2 style={{ fontSize: 20, margin: "0 0 14px" }}>A lake home&apos;s year</h2>
          <div className="ll-season-grid">
            {SEASONS.map((s) => (
              <div className="ll-card ll-card-pad ll-season" key={s.title}>
                <Image src={s.art} alt="" aria-hidden="true" width={96} height={60} />
                <h3>
                  <span aria-hidden="true">{s.emoji}</span> {s.title}
                </h3>
                <p>{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="wrap" style={{ paddingTop: 28, paddingBottom: 8 }}>
          <h2 style={{ fontSize: 20, margin: "0 0 6px" }}>
            What the price is worked out from — and what you get back
          </h2>
          <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, maxWidth: "62ch", margin: "0 0 14px" }}>
            This is the live list, read from the same rules the booking screens
            price off. The photograph count beside each one is the number the
            crew has to upload before the job can be marked complete — not a
            target, a gate.
          </p>
          {list.length === 0 ? (
            <div className="ll-card ll-card-pad">
              <p className="mut" style={{ fontSize: 14, margin: 0 }}>
                The catalogue is being set up for this season. Tell us about your
                place and we will come back with what we can cover.
              </p>
            </div>
          ) : (
            <div className="ll-basis-grid">
              {list.map((s) => {
                const art = serviceArt(s.name as string | null);
                const photos = Number(s.min_photos ?? 0);
                return (
                  <div className="ll-basis-item" key={s.id as string}>
                    <Image src={art.src} alt="" aria-hidden="true" width={96} height={60} />
                    <b>
                      <span aria-hidden="true">{art.emoji}</span> {s.name}
                    </b>
                    <span>{priceBasis(s)}</span>
                    {/* A GATE OF ZERO IS NOT "0 photographs" — it is a service
                        with no gate, and printing a nought beside it would
                        advertise the opposite of what this grid is for. */}
                    {photos > 0 && (
                      <span className="ll-basis-gate">
                        {/* The camera is wrapped rather than left as a bare
                            character for two reasons, one of them not
                            cosmetic: CSS cannot put breathing room after a
                            text node, so "📸 2" rendered as "📸2" on screen;
                            and unwrapped it is read aloud as "camera with
                            flash two photographs", which is not a sentence. */}
                        <span aria-hidden="true">📸</span> {photos}{" "}
                        {photos === 1 ? "photograph" : "photographs"} before it counts as done
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {/* THE ONE HEDGE, SAID ONCE AND IN THE RIGHT PLACE. A `flat` rule may
              carry additive equipment terms — the live water-toy row is base +
              per lift + per toy — so "a set price for the visit" is not a
              promise that nothing else can move it. Saying it here beats
              twelve qualified sentences in the grid. And the charge sentence
              is the one this product genuinely keeps: paymentsAreLive() is
              false today, and even switched on, nothing bills before the work
              and its photographs are in. */}
          <p className="mut" style={{ fontSize: 12.5, margin: "12px 0 0", lineHeight: 1.6, maxWidth: "62ch" }}>
            Where a service covers equipment — lifts, toys — the count of it can
            add to a set price. Water work also runs to each lake&apos;s own
            ice-out and pull dates, so what you can book depends on the season
            where you are. Nothing is charged until the work is done.
          </p>
          <Link href="/how-it-works" className="ll-textlink">
            How a season actually runs →
          </Link>
        </section>

        {off.length > 0 && (
          <section className="wrap" style={{ paddingTop: 20, paddingBottom: 8 }}>
            <div className="ll-card ll-card-pad">
              <div className="ll-pill">BUILT, NOT SWITCHED ON</div>
              {/* IT MUST NOT GUESS WHY. The first draft said "there is no price
                  and no crew behind them yet", which was true of snow and
                  window washing — both rows carry base 0 and unit_rate 0 — and
                  FALSE of the two package legs beside them, which have had
                  real rates since the storage seed. Nothing in `services`
                  records why a row is off, so the only honest sentence is the
                  one fact every row on this list shares: it exists, and you
                  cannot book it. Reading the reason would mean loading the
                  figures, which this page refuses to do at all.
                  Intl rather than a hand-rolled join: `.join(" and ")` printed
                  "A and B and C and D" on screen the first time this rendered,
                  and four is not the ceiling. */}
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: "10px 0 0", maxWidth: "62ch" }}>
                {new Intl.ListFormat("en-GB", { style: "long", type: "conjunction" }).format(
                  off.map((s) => String(s.name ?? "")),
                )}{" "}
                {off.length === 1 ? "is" : "are"} built and switched off, so{" "}
                {off.length === 1 ? "it" : "they"} cannot be booked yet — and we
                would rather tell you that than take a booking we cannot fill.
                When a service is on, it is in the list above.
              </p>
            </div>
          </section>
        )}

        <section className="wrap" style={{ paddingTop: 24, paddingBottom: 48 }}>
          <h2 style={{ fontSize: 20, margin: "0 0 6px" }}>Set up your property</h2>
          <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, maxWidth: "62ch", margin: "0 0 16px" }}>
            Your address, your pier, what floats and how much lawn — that is the
            measuring. You pick the services once; nothing is booked until you tap
            to book it. We are onboarding crews lake by lake, so if nobody covers
            your water yet we will tell you rather than take a job we cannot staff.
          </p>
          {/* THE SAME DOOR THE HERO OPENS, not a second one. GetStarted is the
              sign-up modal, and it already handles the env-less case by saying
              so instead of opening onto nothing. A homeowner CAN sign up today,
              which is the whole difference between this page's ending and
              /for-parks' — a park cannot, because no code creates a park, so
              that page offers a conversation and this one offers the door. */}
          <GetStarted configured={supaOk} />

          {/* THE OTHER DOORS GO ON THEIR OWN LINE, AND THAT IS A THUMB
              DECISION, not a layout one. Written as links inside the sentence
              they measured 18px tall at 375px, against the 44px floor this
              codebase calls non-negotiable — a link in running prose cannot
              carry that floor without stretching the line it sits in.
              `.ll-park-aside` is the pattern the front door already uses for
              exactly this: a quiet row of doors, each one inline-block with
              the padding that makes it tappable. Reused rather than re-solved.
              /for-parks still has the inline version of this paragraph; that
              is its own fix, not something to copy here. */}
          <p className="mut" style={{ fontSize: 13, marginTop: 18, lineHeight: 1.6 }}>
            Want to check we are on your water first — or are you not a lake
            homeowner at all?
          </p>
          <p className="ll-park-aside">
            <Link href="/lakes">Lakes we serve</Link>
            <span aria-hidden="true"> · </span>
            <Link href="/parks/claim">I rent a lot in a park</Link>
            <span aria-hidden="true"> · </span>
            <Link href="/for-parks">I own or run a park</Link>
          </p>
        </section>
      </main>
    </>
  );
}
