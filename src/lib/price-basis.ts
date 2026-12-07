/**
 * WHAT A SERVICE'S PRICE IS WORKED OUT FROM, in a homeowner's words.
 *
 * The strongest true claim this product makes to a lake homeowner is that the
 * number is measured off their own property rather than averaged — "priced to
 * what is actually there". /for-homeowners makes that claim, so the claim has
 * to be READ from the live rule rather than asserted in prose beside it.
 *
 * STRUCTURE ONLY. NEVER A FIGURE. The shape of a rule (which field it counts,
 * which band it reads) is public by nature — it is what the customer is asked
 * for in the set-up wizard. The AMOUNTS are not: `base`, `unit_rate` and every
 * price inside `band_pricing` stay off this page, and the page's select pulls
 * `band_pricing->count_field` and `band_pricing->band_field` by json path for
 * exactly that reason, so no dollar figure is ever even loaded. See
 * lib/lake-pages.ts for the one helper that does compute a public floor, and
 * the paragraph above it explaining why it has no caller.
 *
 * THE COUNTED NOUNS ARE NOT COPIED, THEY ARE DELEGATED.
 * `unitNounFor` (app/vendor/rates-helpers.ts) already owns the count_field →
 * noun table, and lake-pages.ts holds a second, customer-facing copy of it
 * whose own comment says "its twin is unitNounFor; widen them together". A
 * THIRD copy on a public page is how a service added later advertises itself
 * in the wrong unit with no error anywhere — so this calls that function and
 * price-basis.test.ts pins the delegation, including the case where
 * `unitNounFor` does not know the field.
 *
 * "unit" IS A SENTINEL, NOT A NOUN. `unitNounFor` returns the literal "unit"
 * for a count_field it has never heard of. "Counted by the unit" on the open
 * internet says nothing and reads as a bug, so that answer is refused here and
 * falls through to the generic — the same decision, and the same reasoning, as
 * SERVICE_ART_FALLBACK in lib/service-art.ts.
 */

import { unitNounFor } from "@/app/vendor/rates-helpers";

/** Just the structural columns. A caller handing this a `base` would be a bug. */
export interface PriceBasisFacts {
  pricing_model?: string | null;
  /** `band_pricing->>'count_field'`, selected by json path. */
  count_field?: string | null;
  /** `band_pricing->>'band_field'`, selected by json path. */
  band_field?: string | null;
}

/**
 * The generic. Says the true thing every rule has in common and promises no
 * particular measurement, so a pricing model nobody has written a sentence for
 * is plain rather than wrong.
 */
export const PRICE_BASIS_FALLBACK = "Worked out from your property";

/** What `unitNounFor` returns when it does not recognise the counted field. */
const UNKNOWN_NOUN = "unit";

/**
 * The size fields a `band` rule can read. `pricing.ts` documents that the
 * `?? "lawn_band"` default is LOAD-BEARING — the live mow row carries no
 * `band_field` at all — so the same default is applied here, and the test
 * pins it against that row.
 */
const BAND_WORDS: Record<string, string> = {
  lawn_band: "By how much lawn there is",
  drive_band: "By how big the drive is",
};

/** One plain sentence naming what this service's number comes from. */
export function priceBasis(svc: PriceBasisFacts | null | undefined): string {
  switch (svc?.pricing_model ?? null) {
    case "per_section": {
      const noun = unitNounFor("per_section", svc?.count_field ?? null);
      return noun === UNKNOWN_NOUN ? PRICE_BASIS_FALLBACK : `Counted by the ${noun}`;
    }
    case "per_foot":
    case "seasonal_plus_perdiem":
      // Bow to stern is the owner's own phrase for the measurement, and the
      // noun still comes from the shared table rather than being typed.
      return `Measured by the ${unitNounFor("per_foot")}, bow to stern`;
    case "band":
      return BAND_WORDS[svc?.band_field ?? "lawn_band"] ?? PRICE_BASIS_FALLBACK;
    case "per_sqft_band":
      return "By the square footage of the house";
    case "flat":
      // DELIBERATELY NOT "the same whatever you own". A flat rule may carry
      // additive equipment terms — the live water-toy row is base + per lift
      // + per toy — so a sentence promising one invariant number would be
      // false for exactly the service most likely to be read. The page says
      // so once, under the grid, instead of hedging twelve times in it.
      return "A set price for the visit";
    default:
      return PRICE_BASIS_FALLBACK;
  }
}

/**
 * True when a real sentence was found rather than the generic. Lets a test
 * name which of today's catalogue is relying on the fallback, so drift is
 * visible instead of silent.
 */
export function priceBasisIsSpecific(svc: PriceBasisFacts | null | undefined): boolean {
  return priceBasis(svc) !== PRICE_BASIS_FALLBACK;
}
