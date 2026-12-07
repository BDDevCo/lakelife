import Link from "next/link";
import Image from "next/image";
import { TopBar, Waves } from "@/components/Brand";
import { createServiceClient } from "@/lib/supabase/server";
import { mustRead } from "@/lib/must-read";
import { serviceArt } from "@/lib/service-art";

export const metadata = {
  title: "How LakeLife works",
  description:
    "Choose the work once, see each season pencilled in, and get photographs on the job page when it is done.",
};

/**
 * THE PAGE THAT EXPLAINS THE PRODUCT, AND SHOWS IT.
 *
 * He asked for it on 6 December 2026: "we dont even have additional pages
 * showcasing what our product is for homw owners or service busoinesses or
 * park renters or owners. like ZERO suplamental product showcasing." Counted,
 * the public site was eleven pages, and exactly ONE audience had a page of
 * its own — the one he calls a backend byproduct.
 *
 * Then, on the first draft: "pictures, renderings, emogies like we have. keep
 * simple but visually explain it not just words." The art was already paid
 * for and sitting unused — eleven brand SVGs in public/brand, three of them
 * used anywhere. The catalogue below draws each service with its own, through
 * lib/service-art.ts; the four steps carry an emoji apiece, the same device
 * the hero chip already uses for 📍.
 *
 * IT SELLS, SO IT HAS TO BE TRUE. Everything here is under
 * public-pages-claim-only-what-is-built.test.ts, which exists because the
 * per-lake pages once promised strangers a text message and attached
 * photographs while 81 of 81 texts had failed to deliver:
 *
 *  - "pencils in" is real: seasonal visits are proposed, never auto-booked.
 *  - The price sentence is the LAKE page's, not the homepage's. A crew-priced
 *    service writes `customer_price` NULL at booking and takes its number
 *    from the crew afterwards, so "see the price before anything is charged"
 *    is false for part of the menu. True for all of it: nothing is charged
 *    until the work is done.
 *  - The photographs are on the JOB PAGE. No completion message has ever
 *    carried an image, and the gate is server-enforced (min_photos).
 *  - No text message is claimed anywhere on this page.
 *
 * THE CATALOGUE IS READ, NOT TYPED, with the same fence as the per-lake menu
 * — active, park_only false, standalone or solo bookable — and the pricing
 * columns deliberately absent from the select, so no "from $X" can appear
 * here without first re-adding a column and meeting this note.
 */
export default async function HowItWorksPage() {
  const admin = createServiceClient();

  // A FAILED READ MUST NOT RENDER AS AN EMPTY MENU. {data:null,error} would
  // otherwise print the catalogue heading above nothing at all, on a public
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

  const STEPS = [
    {
      emoji: "📋",
      title: "Tell us about the place",
      body: "Pier sections, boats and lifts, how much lawn, how many rooms. The work is priced to what is actually there rather than to an average, so the number means something.",
    },
    {
      emoji: "✅",
      title: "Pick the services once",
      body: "Opening and closing, the pier in and out, the lift, the lawn through the summer, the house between visits. Change any of it or turn it off whenever you like.",
    },
    {
      emoji: "📅",
      title: "Each season gets pencilled in",
      body: "Nothing books itself. When the season comes round the next visit is proposed and waiting — one tap books it, one tap skips it, and the dates respect when your lake actually thaws and freezes.",
    },
    {
      emoji: "📸",
      title: "You get the photographs",
      body: "A job cannot be marked complete until the crew has uploaded photographs of it, and they land on the job page for you to look at. That rule is enforced on the server, not asked for politely.",
    },
  ];

  const menu = (rows: typeof list, pill: string) => (
    <div className="ll-card ll-card-pad">
      <div className="ll-pill teal">{pill}</div>
      <div className="ll-art-grid">
        {rows.map((s) => {
          const art = serviceArt(s.name);
          return (
            <div className="ll-art-item" key={s.id}>
              <Image src={art.src} alt="" aria-hidden="true" width={96} height={60} />
              <span>
                <span aria-hidden="true">{art.emoji}</span> {s.name}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <TopBar site />
      <main>
        {/* THE SAME PICTURE AS THE FRONT DOOR, on purpose: a stranger who
            clicks "I own a home on a lake" should land somewhere that looks
            like where they came from. Reuses the homepage's hero classes
            rather than inventing a second photo treatment — including the
            caption, which is not optional on a generated image. */}
        <section className="ll-hero photo">
          <Image
            className="ll-hero-photo-img"
            src="/brand/lake-morning.jpg"
            alt=""
            aria-hidden
            width={1600}
            height={900}
            priority
            sizes="100vw"
          />
          <div className="ll-hero-scrim" aria-hidden />
          <div className="ll-hero-inner">
            <div className="ll-eyebrow gold">HOW IT WORKS</div>
            <h1>Choose the work once. Then it comes round on its own.</h1>
            <p>
              A lake house needs the same things every year, in roughly the same
              order, and the work of owning one is mostly remembering when.
              LakeLife keeps that list for you.
            </p>
          </div>
          <p className="ll-hero-credit">
            <span>Illustrative lakefront scene</span>
          </p>
          <Waves />
        </section>

        <section className="wrap" style={{ paddingTop: 28, paddingBottom: 8 }}>
          <div className="ll-step-grid">
            {STEPS.map((s, i) => (
              <div className="ll-card ll-card-pad ll-step" key={s.title}>
                <div className="ll-step-mark" aria-hidden="true">
                  {s.emoji}
                </div>
                <div className="ll-pill teal">STEP {i + 1}</div>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="wrap" style={{ paddingTop: 24, paddingBottom: 8 }}>
          <h2 style={{ fontSize: 20, margin: "0 0 6px" }}>What you can book</h2>
          <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, maxWidth: "60ch", margin: "0 0 14px" }}>
            This is the live list, not a brochure — it is read from the same
            catalogue the booking screens use.
          </p>
          {list.length === 0 ? (
            <div className="ll-card ll-card-pad">
              <p className="mut" style={{ fontSize: 14, margin: 0 }}>
                The catalogue is being set up for this season. Tell us about your
                place and we will come back with what we can cover.
              </p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
              {water.length > 0 && menu(water, "ON THE WATER")}
              {land.length > 0 && menu(land, "HOUSE AND GROUNDS")}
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

        <section className="wrap" style={{ paddingTop: 24, paddingBottom: 48 }}>
          <h2 style={{ fontSize: 20, margin: "0 0 6px" }}>If you are not a lake homeowner</h2>
          <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, maxWidth: "60ch", margin: "0 0 14px" }}>
            The same scheduling, pricing and record-keeping runs underneath a
            mobile-home or RV park, and the crews who do the work have their own
            way in.
          </p>
          <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
            <div className="ll-card ll-card-pad">
              <Image src="/brand/park-homes.svg" alt="" aria-hidden="true" width={190} height={56} />
              <h3 style={{ fontSize: 16, margin: "10px 0 6px" }}>🏘️ You rent a lot in a park</h3>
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
              <Image src="/brand/rv.svg" alt="" aria-hidden="true" width={190} height={56} />
              <h3 style={{ fontSize: 16, margin: "10px 0 6px" }}>🗂️ You own or run a park</h3>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: "0 0 10px" }}>
                Rent on a schedule, shared costs split across the lots that should
                carry them, and the grounds work booked and recorded through the
                same system.
              </p>
              <Link href="/for-parks" className="ll-textlink">
                LakeLife for parks →
              </Link>
            </div>

            {/* THE CREW HAS A PAGE NOW (6 Dec 2026). This card carried a
                mailto for a day, because saying "the way in is a conversation"
                was better than linking somewhere that would turn them away.
                /for-crews says the same thing with the arithmetic, the
                requirements and a form behind it — and this is the only link
                to it inside the site, since the top bar measurably holds three
                links and not four. */}
            <div className="ll-card ll-card-pad">
              <Image src="/brand/mow.svg" alt="" aria-hidden="true" width={190} height={56} />
              <h3 style={{ fontSize: 16, margin: "10px 0 6px" }}>🛻 You do the work</h3>
              <p className="mut" style={{ fontSize: 14, lineHeight: 1.6, margin: "0 0 10px" }}>
                Independent, insured local crews take the jobs, set their own
                rates on their own card, and get the record of what they did kept
                for them. We are onboarding crews now.
              </p>
              <Link href="/for-crews" className="ll-textlink">
                LakeLife for crews →
              </Link>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
