import Link from "next/link";
import { TopBar } from "@/components/Brand";
import { createServiceClient } from "@/lib/supabase/server";
import { mustRead } from "@/lib/must-read";

export const metadata = {
  title: "How LakeLife works",
  description:
    "Choose the work once, see each season pencilled in, and get photographs on the job page when it is done.",
};

/**
 * THE PAGE THAT EXPLAINS THE PRODUCT.
 *
 * He asked for it on 6 December 2026, and the complaint underneath it was
 * exact: "we dont even have additional pages showcasing what our product is
 * for homw owners or service busoinesses or park renters or owners. like ZERO
 * suplamental product showcasing." He was right. The public site was eleven
 * pages — four legal, two utility doors, the homepage, the lake directory and
 * a per-lake page, a 404, and /for-parks. Exactly ONE audience had a page of
 * its own, and it was the audience he calls a backend byproduct.
 *
 * SO THIS PAGE SELLS, AND THEREFORE IT HAS TO BE TRUE. Everything here is
 * under public-pages-claim-only-what-is-built.test.ts, which exists because
 * the per-lake pages once promised strangers a text message and attached
 * photographs while 81 of 81 texts had failed to deliver. The four sentences
 * that follow were each checked against what the code does today:
 *
 *  - "pencils in" is real: seasonal visits are proposed, not auto-booked, and
 *    one tap books or skips them.
 *  - The price sentence says what the LAKE PAGE's sentence says and not what
 *    the homepage's does. A crew-priced service writes `customer_price` NULL
 *    at booking and takes its number from the crew afterwards, so "see the
 *    price before anything is charged" is false for part of the menu. What is
 *    true for all of it is that nothing is charged until the work is done.
 *  - The photographs are on the JOB PAGE. No completion message has ever
 *    carried an image, and the gate is genuinely server-enforced (min_photos).
 *  - Email is the channel that works. Texts are not claimed anywhere here.
 *
 * THE SERVICE LIST IS READ, NOT TYPED, and it carries the same fence as the
 * per-lake menu — `park_only = false`, active only, standalone or solo
 * bookable — with the pricing columns deliberately absent from the select, so
 * no "from $X" can be reinstated here without first re-adding a column and
 * meeting this note. The twelve figures the lake pages used to print were
 * mockup numbers no crew had ever agreed to.
 */
export default async function HowItWorksPage() {
  const admin = createServiceClient();

  // A FAILED READ MUST NOT RENDER AS AN EMPTY MENU. {data:null,error} would
  // otherwise print "a handful of services" above nothing at all, on a public
  // page where the reader has no portal to check it against.
  const services = mustRead(
    "the service list",
    await admin
      .from("services")
      .select("id, name, is_water_work, crew_priced")
      .eq("active", true)
      .eq("park_only", false)
      .or("kind.eq.standalone,solo_bookable.eq.true")
      .order("name"),
  );

  const list = services ?? [];
  const water = list.filter((s) => s.is_water_work);
  const land = list.filter((s) => !s.is_water_work);
  const anyCrewPriced = list.some((s) => s.crew_priced === true);

  return (
    <>
      <TopBar site />
      <main>
        <section className="wrap" style={{ paddingTop: 32, paddingBottom: 8 }}>
          <div className="ll-eyebrow">HOW IT WORKS</div>
          <h1 style={{ fontSize: 30, margin: "6px 0 10px", textWrap: "balance" }}>
            Choose the work once. Then it comes round on its own.
          </h1>
          <p className="mut" style={{ fontSize: 15.5, lineHeight: 1.65, maxWidth: "60ch" }}>
            A lake house needs the same things every year, in roughly the same
            order, and the work of owning one is mostly remembering when. LakeLife
            keeps that list for you: you say once what your place needs, and each
            season the next visit is pencilled in for you to book with one tap or
            skip. The pricing, the schedule and the record of what was done all
            live in one place.
          </p>
        </section>

        {/* FOUR STEPS, each one a thing the product does today. */}
        <section className="wrap" style={{ paddingTop: 8, paddingBottom: 8 }}>
          <div
            style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}
          >
            <div className="ll-card ll-card-pad">
              <div className="ll-pill teal">ONE</div>
              <h3 style={{ fontSize: 16, margin: "10px 0 6px" }}>Tell us about the place</h3>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                Pier sections, boats and lifts, how much lawn, how many rooms.
                The work is priced to what is actually there rather than to an
                average, so the number means something.
              </p>
            </div>

            <div className="ll-card ll-card-pad">
              <div className="ll-pill teal">TWO</div>
              <h3 style={{ fontSize: 16, margin: "10px 0 6px" }}>Pick the services once</h3>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                Opening and closing, the pier in and out, the lift, the lawn
                through the summer, the house between visits. Change any of it
                or turn it off whenever you like.
              </p>
            </div>

            <div className="ll-card ll-card-pad">
              <div className="ll-pill teal">THREE</div>
              <h3 style={{ fontSize: 16, margin: "10px 0 6px" }}>Each season gets pencilled in</h3>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                Nothing books itself. When the season comes round the next
                visit is proposed and waiting — one tap books it, one tap
                skips it, and the dates respect when your lake actually
                thaws and freezes.
              </p>
            </div>

            <div className="ll-card ll-card-pad">
              <div className="ll-pill teal">FOUR</div>
              <h3 style={{ fontSize: 16, margin: "10px 0 6px" }}>You get the photographs</h3>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                A job cannot be marked complete until the crew has uploaded
                photographs of it, and they land on the job page for you to
                look at. That rule is enforced on the server, not asked for
                politely.
              </p>
            </div>
          </div>
        </section>

        {/* WHAT YOU CAN ACTUALLY BOOK — read from the catalogue, not typed. */}
        <section className="wrap" style={{ paddingTop: 24, paddingBottom: 8 }}>
          <h2 style={{ fontSize: 20, margin: "0 0 6px" }}>What you can book</h2>
          <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, maxWidth: "60ch", margin: "0 0 14px" }}>
            This is the live list, not a brochure — it is read from the same
            catalogue the booking screens use.
          </p>
          {list.length === 0 ? (
            <div className="ll-card ll-card-pad">
              <p className="mut" style={{ fontSize: 14, margin: 0 }}>
                The catalogue is being set up for this season. Tell us about
                your place and we will come back with what we can cover.
              </p>
            </div>
          ) : (
            <div
              style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}
            >
              {water.length > 0 && (
                <div className="ll-card ll-card-pad">
                  <div className="ll-pill teal">ON THE WATER</div>
                  <ul style={{ margin: "10px 0 0", paddingLeft: 18, fontSize: 14, lineHeight: 1.8 }}>
                    {water.map((s) => (
                      <li key={s.id}>{s.name}</li>
                    ))}
                  </ul>
                </div>
              )}
              {land.length > 0 && (
                <div className="ll-card ll-card-pad">
                  <div className="ll-pill teal">HOUSE AND GROUNDS</div>
                  <ul style={{ margin: "10px 0 0", paddingLeft: 18, fontSize: 14, lineHeight: 1.8 }}>
                    {land.map((s) => (
                      <li key={s.id}>{s.name}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {/* THE SAME SENTENCE THE LAKE PAGE USES, for the same reason: on a
              crew-priced service the booking door writes customer_price NULL
              and takes the number from the crew afterwards, so a promise that
              the price shows up front would be false for part of this list. */}
          <p className="mut" style={{ fontSize: 12.5, margin: "12px 0 0", lineHeight: 1.6 }}>
            Water work runs to each lake&apos;s own ice-out and pull dates, so what
            you can book depends on the season where you are.{" "}
            {anyCrewPriced
              ? "Some of these are quoted by the crew who takes the job rather than by us. "
              : ""}
            Nothing is charged until the work is done.
          </p>
          {/* ON ITS OWN LINE BECAUSE OF THE THUMB. Inline inside the footnote
              it measured 18px tall at 375px, against a 44px floor this
              codebase calls non-negotiable — `.ll-textlink` carries that
              floor, and a link in a sentence cannot without stretching the
              line it sits in. */}
          <Link href="/lakes" className="ll-textlink">
            See the lakes we serve →
          </Link>
        </section>

        {/* THE OTHER THREE, each one a line and a door rather than a pitch. */}
        <section className="wrap" style={{ paddingTop: 24, paddingBottom: 48 }}>
          <h2 style={{ fontSize: 20, margin: "0 0 6px" }}>If you are not a lake homeowner</h2>
          <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, maxWidth: "60ch", margin: "0 0 14px" }}>
            The same scheduling, pricing and record-keeping runs underneath a
            mobile-home or RV park, and the crews who do the work have their own
            way in.
          </p>
          <div
            style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}
          >
            <div className="ll-card ll-card-pad">
              <h3 style={{ fontSize: 16, margin: "0 0 6px" }}>You rent a lot in a park</h3>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: "0 0 10px" }}>
                Your rent, your receipts, and anything you have reported to the
                office, in one place. You will need your lot number and the code
                your park gave you.
              </p>
              <Link href="/parks/claim" className="ll-textlink">
                Find your lot →
              </Link>
            </div>

            <div className="ll-card ll-card-pad">
              <h3 style={{ fontSize: 16, margin: "0 0 6px" }}>You own or run a park</h3>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: "0 0 10px" }}>
                Rent on a schedule, shared costs split across the lots that
                should carry them, and the grounds work booked and recorded
                through the same system.
              </p>
              <Link href="/for-parks" className="ll-textlink">
                LakeLife for parks →
              </Link>
            </div>

            {/* A CREW HAS NO PUBLIC PAGE YET, so this says what is true — that
                the way in is a conversation — rather than linking somewhere
                that would turn them away. He named service businesses as one
                of the audiences with nothing; this is a line, not the page
                they still need. */}
            <div className="ll-card ll-card-pad">
              <h3 style={{ fontSize: 16, margin: "0 0 6px" }}>You do the work</h3>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: "0 0 10px" }}>
                Independent, insured local crews take the jobs, set their own
                rates on their own card, and get the record of what they did
                kept for them. We are onboarding crews now.
              </p>
              <a href="mailto:hello@lakelife.ai?subject=Crew%20enquiry" className="ll-textlink">
                Talk to us →
              </a>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
