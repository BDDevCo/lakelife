"use client";

import { useState, useTransition } from "react";
import { submitCrewEnquiry } from "@/app/for-crews/actions";

/**
 * THE CREW'S DOOR.
 *
 * Two required fields and six optional ones, the same asymmetry
 * `ParkEnquiryForm` uses and for the same reason: a form that interrogates
 * somebody who is only curious is a form they close. The business name is
 * optional on purpose — a sole operator who has registered nothing yet is
 * exactly who we want to hear from.
 *
 * WHAT THEY DO AND WHERE ARE FREE TEXT, NOT PICKERS. The enforced answers are
 * `vendors.service_types` and `service_lakes`, set during onboarding where
 * somebody can ask a follow-up. A picker here would make a stranger guess at
 * our vocabulary before we have spoken, and would silently exclude anybody
 * working water we do not list yet — who is the most interesting person who
 * could fill this in.
 *
 * It does NOT promise a timescale. "We'll be in touch within 24 hours" is a
 * sentence the product cannot keep on a Sunday, and this codebase has a whole
 * defect class for copy that asserts what the code does not do.
 */
export function CrewEnquiryForm() {
  const [busy, start] = useTransition();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (done) {
    return (
      <div className="ll-card ll-card-pad" style={{ background: "var(--mint)" }}>
        <h3 style={{ fontSize: 17, margin: "0 0 6px" }}>Thanks &mdash; that&apos;s with us.</h3>
        <p className="mut" style={{ fontSize: 14, margin: 0, lineHeight: 1.6 }}>
          We read every one of these ourselves. If you left a phone number we may
          ring rather than write &mdash; setting a crew up is a conversation, and
          it is quicker out loud.
        </p>
      </div>
    );
  }

  return (
    <form
      className="ll-card ll-card-pad"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setError(null);
        start(async () => {
          const res = await submitCrewEnquiry(data);
          if (res.ok) setDone(true);
          else setError(res.error ?? "That didn't send.");
        });
      }}
    >
      <div style={{ display: "grid", gap: 14 }}>
        <div className="ll-field">
          <label htmlFor="ce-name">Your name</label>
          <input id="ce-name" name="name" autoComplete="name" required maxLength={120} />
        </div>

        <div className="ll-field">
          <label htmlFor="ce-email">Email</label>
          {/* type=email gives a phone the @ key without a second tap. */}
          <input id="ce-email" name="email" type="email" inputMode="email"
                 autoComplete="email" required maxLength={200} />
        </div>

        <div className="ll-field">
          <label htmlFor="ce-phone">Phone <span className="mut">(optional)</span></label>
          <input id="ce-phone" name="phone" type="tel" inputMode="tel"
                 autoComplete="tel" maxLength={40} />
        </div>

        <div className="ll-field">
          <label htmlFor="ce-company">Business name <span className="mut">(optional)</span></label>
          <input id="ce-company" name="company" autoComplete="organization" maxLength={160} />
        </div>

        <div className="ll-field">
          <label htmlFor="ce-works">What you do <span className="mut">(optional)</span></label>
          <input id="ce-works" name="works" maxLength={400}
                 placeholder="Piers and lifts, mowing, housekeeping, winterizing…" />
        </div>

        <div className="ll-field">
          <label htmlFor="ce-waters">Where you work <span className="mut">(optional)</span></label>
          {/* Deliberately not a lake picker — see the note at the top. A lake
              we do not serve yet is a reason to read this, not to drop it. */}
          <input id="ce-waters" name="waters" maxLength={400}
                 placeholder="Which lakes, or how far you'll travel" />
        </div>

        <div className="ll-field">
          <label htmlFor="ce-size">How many of you <span className="mut">(optional)</span></label>
          {/* inputMode numeric: a keypad, not a full keyboard, for a number. */}
          <input id="ce-size" name="crew_size" inputMode="numeric" maxLength={4} placeholder="e.g. 3" />
        </div>

        <div className="ll-field">
          <label htmlFor="ce-town">Where you&apos;re based <span className="mut">(optional)</span></label>
          <input id="ce-town" name="town" maxLength={160} placeholder="Town and state" />
        </div>

        <div className="ll-field">
          <label htmlFor="ce-note">Anything else <span className="mut">(optional)</span></label>
          <textarea id="ce-note" name="note" rows={4} maxLength={2000}
                    placeholder="How you quote today, what your season looks like, what you'd want from us." />
        </div>

        {error && (
          <p role="alert" style={{ fontSize: 13.5, margin: 0, color: "var(--danger)" }}>{error}</p>
        )}

        <button className="ll-btn gold" type="submit" disabled={busy}>
          {busy ? "Sending…" : "Send it"}
        </button>
      </div>
    </form>
  );
}
