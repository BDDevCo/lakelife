/**
 * WHICH PICTURE GOES WITH WHICH SERVICE.
 *
 * He asked for the explainer to show the product rather than describe it:
 * "pictures, renderings, emogies like we have. keep simple but visually
 * explain it not just words." The art already existed — eleven brand SVGs in
 * public/brand, of which exactly three were being used anywhere.
 *
 * MATCHED ON THE NAME, WHICH IS A COMPROMISE AND IS WRITTEN DOWN AS ONE.
 * The honest alternative is a column on `services`, and that is the better
 * answer the day somebody adds a service this list has never heard of. It is
 * not worth a migration yet, for two reasons: nothing here can be WRONG in a
 * way that costs money — the worst case is a generic house beside a new
 * service — and a column would need a writer on every insert path or it would
 * join the long list of columns in this codebase that nothing fills in.
 *
 * SO THE FALLBACK IS THE DESIGN, not an afterthought. Every unmatched service
 * gets the house and a neutral emoji, which reads as "a service" rather than
 * as a mistake. A new service is never broken, only plain — and
 * `serviceArtIsSpecific` lets a test say out loud which of today's catalogue
 * is relying on the fallback, so the drift is visible instead of silent.
 *
 * ORDER MATTERS AND IS LOAD-BEARING. "PWC lift set / pull" must find `lift`
 * before `pwc`, and "Mobile home de-winterization" must find `mobile home`
 * before `winteriz`, or both get a picture of the wrong thing. The rules are
 * tried in the order written and the first match wins; the test pins exactly
 * these two orderings, because they are the two a tidy-up would break.
 */

export interface ServiceArt {
  /** A file in public/brand. */
  src: string;
  /** Shown beside the name at small sizes, and decorative in both places. */
  emoji: string;
}

/** The generic. Not an error — see the note above. */
export const SERVICE_ART_FALLBACK: ServiceArt = { src: "/brand/house.svg", emoji: "🏠" };

/** Tried in order; the FIRST whose keyword appears in the lower-cased name wins. */
export const SERVICE_ART_RULES: Array<{ keywords: string[]; art: ServiceArt }> = [
  { keywords: ["pier", "dock"], art: { src: "/brand/pier.svg", emoji: "🪵" } },
  // Before "pwc" and "boat", so "Boat lift set / pull" and "PWC lift set /
  // pull" are both a lift rather than a boat or a toy.
  { keywords: ["lift", "hoist"], art: { src: "/brand/lift.svg", emoji: "🛟" } },
  { keywords: ["jet ski", "pwc", "boat"], art: { src: "/brand/boat.svg", emoji: "🚤" } },
  { keywords: ["toy", "tube", "kayak", "paddle"], art: { src: "/brand/toys.svg", emoji: "🏄" } },
  { keywords: ["lawn", "mow", "trim", "grounds"], art: { src: "/brand/mow.svg", emoji: "🌿" } },
  { keywords: ["housekeep", "clean"], art: { src: "/brand/clean.svg", emoji: "🧺" } },
  { keywords: ["snow", "plough", "plow", "ice"], art: { src: "/brand/snow.svg", emoji: "❄️" } },
  // Before "winteriz", or both mobile-home rows become a plain house.
  { keywords: ["mobile home", "manufactured"], art: { src: "/brand/mobile-home.svg", emoji: "🏘️" } },
  { keywords: ["rv", "camper"], art: { src: "/brand/rv.svg", emoji: "🚐" } },
  { keywords: ["winteriz", "opening", "closing"], art: { src: "/brand/house.svg", emoji: "🍂" } },
];

/** The picture and emoji for a service name. Never throws, never returns null. */
export function serviceArt(name: string | null | undefined): ServiceArt {
  const n = (name ?? "").toLowerCase();
  for (const rule of SERVICE_ART_RULES) {
    if (rule.keywords.some((k) => n.includes(k))) return rule.art;
  }
  return SERVICE_ART_FALLBACK;
}

/** True when a name matched a rule rather than landing on the fallback. */
export function serviceArtIsSpecific(name: string | null | undefined): boolean {
  const n = (name ?? "").toLowerCase();
  return SERVICE_ART_RULES.some((r) => r.keywords.some((k) => n.includes(k)));
}
