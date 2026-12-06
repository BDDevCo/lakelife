import type { NotInYet } from "@/app/ops/claims-data";
import { LinkItForHer } from "@/components/ops/LinkItForHer";

/**
 * EVERYONE WHO STILL HAS TO GET IN — AND THE ONE CONTROL THAT HELPS THEM.
 *
 * `OpsStuckClaims` above answers "who is having a bad time with the code",
 * which requires having typed one. The household this door exists for is the
 * one who will never attempt it: she rings the office instead. She has no
 * refusals, so she was on no list anywhere, and a door reachable only from a
 * list she is not on is not a door.
 *
 * WHY IT IS A LIST AND NOT A SEARCH BOX. At nineteen households the list IS
 * the work, and it reads in the order the office reads a roll. A search box
 * would be the right answer at two hundred and the wrong one now, because it
 * answers nothing until you already know who you are looking for.
 *
 * `checked` is the three-state honesty this console insists on: a read that
 * did not happen has no findings to report, and "everybody is in" is the most
 * reassuring possible way to be wrong.
 */
export function OpsNotInYet({
  rows, checked,
}: {
  rows: readonly NotInYet[];
  /** False when the read failed, as opposed to finding nobody. */
  checked: boolean;
}) {
  if (!checked) {
    return (
      <div className="ll-card ll-card-pad" style={{ marginTop: 18 }}>
        <span className="ll-pill slate">Still to get in</span>
        <p style={{ fontSize: 14, margin: "10px 0 0", lineHeight: 1.55 }}>
          We couldn&apos;t check who still has to get in — that read
          didn&apos;t answer. This card is blank because the question went
          unanswered, not because everybody is in.
        </p>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="ll-card ll-card-pad" style={{ marginTop: 18 }}>
        <span className="ll-pill ok">Still to get in</span>
        <p style={{ fontSize: 14, margin: "10px 0 0", lineHeight: 1.55 }}>
          Nobody. Every household with a live tenancy is either on the platform
          or on paper by choice.
        </p>
      </div>
    );
  }

  return (
    <div className="ll-card ll-card-pad" style={{ marginTop: 18 }}>
      <span className="ll-pill teal">Still to get in</span>
      <h2 style={{ fontSize: 16, margin: "10px 0 4px" }}>
        {/* COUNTS, NEVER PERCENTAGES. At nineteen households a percentage
            moves five points per person and means nothing. */}
        {rows.length === 1
          ? "1 household isn't on the platform yet"
          : `${rows.length} households aren't on the platform yet`}
      </h2>
      <p className="mut" style={{ fontSize: 13, marginBottom: 12, lineHeight: 1.55 }}>
        Most will do it themselves from a slip or an invite. For the ones who
        ring instead, link the account they made — you can&apos;t make one for
        them, and this never sets a password.
      </p>

      <div style={{ display: "grid", gap: 8 }}>
        {rows.map((r) => (
          <div
            key={r.renterId}
            style={{
              display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 10,
              padding: "9px 12px", background: "var(--sand-light)", borderRadius: 10,
            }}
          >
            <strong style={{ fontSize: 14, flex: "1 1 220px", minWidth: 0 }}>
              {r.parkName} · Lot {r.lotNumber} — {r.displayName}
            </strong>
            {/* The park's address, to read back over the phone. NOT the one
                the link uses: her account's address is usually different, and
                offering this as the default answer would attach the wrong
                thing confidently. */}
            <span className="mut" style={{ fontSize: 12.5 }}>
              {r.parkEmail ? `park has ${r.parkEmail}` : "no email on the roll"}
              {r.slipOpen ? " · slip out" : ""}
            </span>
            <LinkItForHer renterId={r.renterId} displayName={r.displayName} />
          </div>
        ))}
      </div>
    </div>
  );
}
