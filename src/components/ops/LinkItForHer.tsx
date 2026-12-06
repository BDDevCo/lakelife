"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { opsClaimFileFor } from "@/app/ops/claim-assist-actions";

/**
 * "RING THEM AND THEY CAN LINK IT FOR YOU" — THE BUTTON THAT MAKES THAT TRUE.
 *
 * Collapsed by default. A household who is stuck usually needs a fresh slip,
 * which is the park office's own action on their own roll; this is the heavier
 * one, for the person who is never going to type a six-character code, and it
 * should take a deliberate tap to open.
 *
 * It asks for an address rather than offering a list of accounts on purpose:
 * ops picking a name out of a dropdown of every account on the platform is how
 * the wrong household gets attached to the wrong ledger. The address is typed,
 * it must match exactly one account, and the result says what happened.
 */
export function LinkItForHer({
  renterId,
  displayName,
}: {
  renterId: string;
  displayName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null);

  async function go() {
    if (busy) return;
    // The server refuses an empty address too; this keeps the round trip off
    // the wire and says the same sentence.
    if (!email.trim()) {
      setSaid({ ok: false, message: "Type the email address of the account to link." });
      return;
    }
    setBusy(true);
    setSaid(null);
    const res = await opsClaimFileFor(renterId, email.trim());
    setBusy(false);
    setSaid({ ok: res.ok, message: res.message });
    if (res.ok) {
      setEmail("");
      // The card she was listed on is driven by the claim log, so the row
      // should leave the screen rather than sit there looking stuck.
      router.refresh();
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        className="ll-btn ghost sm"
        onClick={() => setOpen(true)}
      >
        Link it for her
      </button>
    );
  }

  return (
    <div style={{ flex: "1 1 100%", marginTop: 8 }}>
      <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>
        {/* HER NAME, so a screen with several of these cannot be acted on for
            the wrong household. */}
        Account to link to {displayName}
      </label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <input
          type="email"
          inputMode="email"
          autoComplete="off"
          placeholder="the address she signed up with"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{ flex: "1 1 220px", minWidth: 0 }}
        />
        <button type="button" className="ll-btn sm" onClick={go} disabled={busy}>
          {busy ? "Linking…" : "Link"}
        </button>
        <button
          type="button"
          className="ll-btn ghost sm"
          onClick={() => { setOpen(false); setSaid(null); }}
          disabled={busy}
        >
          Cancel
        </button>
      </div>
      {said && (
        <p
          style={{
            fontSize: 12.5, margin: "8px 0 0", lineHeight: 1.5,
            color: said.ok ? "var(--ink-good)" : "var(--ink-warn)",
          }}
        >
          {said.message}
        </p>
      )}
      <p className="mut" style={{ fontSize: 11.5, margin: "6px 0 0", lineHeight: 1.5 }}>
        She needs an account already — this never creates one, and it never
        sets a password. It can be undone by releasing the file, and it is
        recorded against your account.
      </p>
    </div>
  );
}
