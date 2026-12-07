"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/Toast";
import { markCrewEnquiryHandled } from "@/app/ops/enquiry-actions";
import type { CrewEnquiry } from "@/app/ops/crews-data";

/**
 * SERVICE BUSINESSES WHO HAVE ASKED ABOUT US.
 *
 * The reader half of /for-crews, shipped in the same commit as the form and
 * the table, because 0164 learned the lesson for parks and 0205 is not
 * allowed to forget it: a lead that lands in a table nobody opens is worse
 * than no form at all, because the person who filled it in believes they have
 * been heard.
 *
 * IT SITS ABOVE EVERYTHING ELSE ON THIS TAB. The coverage card answers "is
 * what we have enough" and the roster answers "who have we got" — and the
 * true answer to the second is nobody: every vendor on production is a test
 * account, which the console's loudest task says out loud. A crew who filled
 * this in is the only thing on the page that could change that.
 *
 * Everything here is somebody's real name, email and phone, typed by a
 * stranger. It renders as text and never as a link that could carry it
 * somewhere else.
 */
const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    timeZone: "America/Indiana/Indianapolis",
  });

export function CrewEnquiries({ enquiries }: { enquiries: CrewEnquiry[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();

  return (
    <div className="ll-card ll-card-pad" style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
        <div>
          <h3 style={{ fontSize: 17, margin: "0 0 2px" }}>Crews who asked about us</h3>
          <p className="mut" style={{ fontSize: 13, margin: 0 }}>
            From the form on /for-crews. Answered ones drop off this list.
          </p>
        </div>
        {enquiries.length > 0 && (
          <span className="ll-pill gold">{enquiries.length} waiting</span>
        )}
      </div>

      {enquiries.length === 0 ? (
        /* "Nobody has asked" is a fact, not a failure — and it must not read
           as an error. The loader throws rather than returning [] on a dropped
           read, so this sentence is only ever true. */
        <p className="mut" style={{ fontSize: 13.5, padding: "10px 2px 2px" }}>
          Nobody has asked yet. The form is live at /for-crews.
        </p>
      ) : (
        <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
          {enquiries.map((e) => (
            <div key={e.id} style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                <span style={{ fontWeight: 700, fontSize: 14 }}>{e.name}</span>
                {e.company && <span className="mut" style={{ fontSize: 13.5 }}>— {e.company}</span>}
                <span className="mut" style={{ fontSize: 12.5, marginLeft: "auto" }}>{when(e.createdAt)}</span>
              </div>

              <div className="mut" style={{ fontSize: 13, marginTop: 4, lineHeight: 1.6, wordBreak: "break-word" }}>
                {e.email}
                {e.phone ? ` · ${e.phone}` : ""}
                {e.town ? ` · ${e.town}` : ""}
                {/* ONE TRUCK OR SIX IS A DIFFERENT CONVERSATION — the crew
                    equivalent of the lot count on the park card, and the one
                    optional number most worth having asked for. */}
                {e.crewSize != null
                  ? ` · ${e.crewSize} ${e.crewSize === 1 ? "person" : "people"}`
                  : ""}
              </div>

              {/* WHAT THEY SAY THEY DO AND WHERE — their words, not our
                  vocabulary, and the two lines that decide whether this is
                  worth a call. Water we do not serve yet is a reason to read
                  it, not a reason to skip it. */}
              {(e.works || e.waters) && (
                <div style={{ fontSize: 13.5, marginTop: 6, lineHeight: 1.6 }}>
                  {e.works && (
                    <div>
                      <span className="mut">Does: </span>
                      {e.works}
                    </div>
                  )}
                  {e.waters && (
                    <div>
                      <span className="mut">Works: </span>
                      {e.waters}
                    </div>
                  )}
                </div>
              )}

              {e.note && (
                <p style={{ fontSize: 13.5, margin: "8px 0 0", lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
                  {e.note}
                </p>
              )}

              <button
                className="ll-btn ghost sm"
                style={{ marginTop: 10 }}
                disabled={busy}
                onClick={() =>
                  start(async () => {
                    const res = await markCrewEnquiryHandled(e.id);
                    toast(res.ok ? "Cleared." : (res.error ?? "Couldn't do that."));
                    if (res.ok) router.refresh();
                  })
                }
              >
                {busy ? "Saving…" : "I've replied"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
