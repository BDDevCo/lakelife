"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { siteUrl } from "@/lib/env";
import { safeNext } from "@/lib/safe-next";
import { toast } from "@/components/Toast";

function AppleIcon() {
  return (
    <svg width="15" height="18" viewBox="0 0 15 18" fill="currentColor" aria-hidden="true">
      <path d="M12.5 9.6c0-2.4 2-3.6 2.1-3.6-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8C2.6 4.2 1.1 5.1.3 6.6c-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.7 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.1-1.2 2.9-2.4.9-1.4 1.3-2.7 1.3-2.8 0-.1-2.5-1-2.5-4zM10.1 2.5c.7-.8 1.1-1.9 1-3-1 0-2.1.6-2.8 1.4-.6.7-1.2 1.9-1 3 1 .1 2.1-.6 2.8-1.4z" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.8-2.1 5.1-4.4 6.7v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.2z" />
      <path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.3l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.5-3.8-12.3-9H4.4v5.7C8 41.2 15.4 46 24 46z" />
      <path fill="#FBBC05" d="M11.7 28.3c-.4-1.3-.7-2.8-.7-4.3s.3-3 .7-4.3V14H4.4C2.9 17 2 20.4 2 24s.9 7 2.4 10l7.3-5.7z" />
      <path fill="#EA4335" d="M24 10.8c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3C34.9 4.2 29.9 2 24 2 15.4 2 8 6.8 4.4 14l7.3 5.7c1.8-5.2 6.6-8.9 12.3-8.9z" />
    </svg>
  );
}

export function AuthModal({
  onClose,
  initialMode = "signup",
  next,
}: {
  onClose: () => void;
  initialMode?: "signup" | "signin";
  /**
   * WHERE SHE WAS GOING BEFORE WE INTERRUPTED HER.
   *
   * Signing in used to land everybody on /portal regardless of what they were
   * doing, which is fine for a lake homeowner who came to book a mow and
   * useless for a park resident holding a slip or an invite link: she arrived
   * at /parks/claim with a code in her hand, was sent to the front page to
   * sign in, and came out the other side in a services portal that means
   * nothing to her. The welcome page's own copy had to say "then come back to
   * this page" — an instruction that, on a phone, means going back to the
   * email and finding the link again.
   *
   * Same-origin paths only. It reaches an OAuth `redirectTo`, so anything that
   * could carry an absolute URL would be an open redirect.
   */
  next?: string;
}) {
  const router = useRouter();
  const dest = safeNext(next);
  const supabase = createClient();
  const [mode, setMode] = useState<"signup" | "signin">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mobile, setMobile] = useState("");
  const [busy, setBusy] = useState(false);

  async function emailSignIn() {
    if (!email || !password) {
      toast("Enter your email and password.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      // Supabase says "Invalid login credentials" for both wrong password AND
      // no-such-account — point people at the recovery path.
      toast(
        /invalid login/i.test(error.message)
          ? "Email or password doesn't match. Try “Forgot password?” below."
          : error.message,
      );
      return;
    }
    toast("Welcome back!");
    router.push(dest ?? "/portal");
    router.refresh();
  }

  async function forgotPassword() {
    if (!email) {
      toast("Enter your email above first, then tap “Forgot password?”");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl()}/auth/callback?next=/reset-password`,
    });
    setBusy(false);
    if (error) {
      toast(error.message);
      return;
    }
    toast("Check your email for a link to set a new password (check spam too).");
  }

  // Enter in any field submits the visible action.
  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (mode === "signup") emailSignUp();
    else emailSignIn();
  }

  async function ssoSignIn(provider: "google" | "apple") {
    setBusy(true);
    // New customers continue to mobile verification; returning customers go
    // straight to booking (verify/welcome will still catch stragglers). A
    // resident who came from a slip or an invite link goes back to it instead.
    const next = dest ?? (mode === "signup" ? "/verify" : "/portal");
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    if (error) {
      toast(error.message);
      setBusy(false);
    }
    // On success the browser redirects to the provider; nothing more to do.
  }

  async function emailSignUp() {
    // THE MOBILE IS OPTIONAL HERE, AND RULE 5 IS UNTOUCHED.
    //
    // This form used to refuse without a mobile, which put a phone between a
    // Haven resident and the lease she came to read — and some of nineteen
    // households do not have one. The requirement it was standing in for lives
    // at the moment of BOOKING (src/app/book/actions.ts:366 checks
    // phone_verified and refuses), which is where "a crew must be able to
    // reach you" actually means something. Nothing in the park module reads
    // phone_verified at all.
    //
    // It also made `docs/a2p-resubmission.md` false in the exact direction the
    // carrier rejected the campaign on 4 October: consent to texts cannot be a
    // condition of creating an account. Now the screen matches the filing.
    if (!name || !email || !password) {
      toast("Please fill in name, email and password.");
      return;
    }
    const mobileGiven = mobile.trim().length > 0;
    // A resident who gave no mobile is not sent to a screen asking her to
    // verify one; she goes where she was heading.
    const afterSignUp = mobileGiven ? "/verify" : (dest ?? "/portal");
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(afterSignUp)}`,
        // A BLANK PHONE IS NOT A PHONE. `phone: ""` would hand every reader
        // downstream an empty string that looks like something she typed, and
        // a guard asking "did she give us a number?" cannot tell that from a
        // number we sanitised away. The key is omitted instead.
        data: mobileGiven ? { full_name: name, phone: mobile } : { full_name: name },
      },
    });
    setBusy(false);

    if (error) {
      toast(error.message);
      return;
    }

    // Remember the number so the verify screen can pre-fill it.
    if (mobileGiven) {
      try {
        sessionStorage.setItem("ll_pending_phone", mobile);
      } catch {}
    }

    if (data.session) {
      // Email confirmation is OFF — we're logged straight in.
      toast(
        mobileGiven
          ? "Account created — email on file. Now verify your mobile."
          : "Account created — email on file.",
      );
      // The destination survives the mobile check rather than being dropped
      // at it: a resident creating an account FROM her invite link would
      // otherwise verify her phone and land in the lake-services welcome
      // wizard, with the link she came in on nowhere on screen.
      router.push(
        mobileGiven && dest ? `/verify?next=${encodeURIComponent(dest)}` : afterSignUp,
      );
    } else {
      // Email confirmation is ON — they must click the link first.
      toast(
        mobileGiven
          ? "Account created! Check your email to confirm, then verify your mobile."
          : "Account created! Check your email to confirm.",
      );
      onClose();
    }
  }

  return (
    <div
      className="ll-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Create your LakeLife profile"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ll-modal">
        <div className="ll-modal-head">
          <div>
            <span className="ll-pill teal">{mode === "signup" ? "New customer" : "Welcome back"}</span>
            <h3 style={{ fontSize: 22, marginTop: 8 }}>
              {mode === "signup" ? "Create your LakeLife profile" : "Sign in to LakeLife"}
            </h3>
            <div className="mut" style={{ marginTop: 4, fontSize: 13 }}>
              {mode === "signup"
                ? "One account for services, scheduling, photos & billing."
                : "Good to see you again."}
            </div>
          </div>
          <button className="ll-x" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="ll-modal-body">
          <button
            className="ll-sso apple"
            onClick={() => ssoSignIn("apple")}
            disabled={busy}
            style={{ marginBottom: 10 }}
          >
            <AppleIcon /> Continue with Apple
          </button>
          <button className="ll-sso" onClick={() => ssoSignIn("google")} disabled={busy}>
            <GoogleIcon /> Continue with Google
          </button>

          <div className="ll-or">{mode === "signup" ? "or start from scratch" : "or with email"}</div>

          <form onSubmit={onSubmit}>
            {mode === "signup" && (
              <div className="ll-field">
                <label>Full name</label>
                <input
                  placeholder="First & last name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}
            <div className="ll-field">
              <label>{mode === "signup" ? "Email — required, receipts & records" : "Email"}</label>
              <input
                type="email"
                autoComplete="email"
                placeholder="you@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="ll-field">
              <label>Password</label>
              <input
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                placeholder={mode === "signup" ? "Choose a password" : "Your password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {mode === "signin" && (
              <div style={{ textAlign: "right", marginTop: -4, marginBottom: 10 }}>
                <button
                  type="button"
                  onClick={forgotPassword}
                  disabled={busy}
                  style={{ background: "none", border: "none", color: "var(--teal-dark)", fontWeight: 700, fontSize: 12.5, cursor: "pointer", padding: 0 }}
                >
                  Forgot password?
                </button>
              </div>
            )}
            {mode === "signup" && (
              <div className="ll-field">
                <label>Mobile — optional</label>
                <input
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="(260) 555-0100"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                />
                <p className="mut" style={{ fontSize: 12, marginTop: 6, marginBottom: 0, lineHeight: 1.5 }}>
                  Leave it blank if you&rsquo;d rather not — you can add it any
                  time. You only need a verified number before you book work, so
                  a crew can reach you on the day.
                </p>
              </div>
            )}

            <button className="ll-btn" style={{ width: "100%" }} type="submit" disabled={busy}>
              {busy ? (mode === "signup" ? "Creating…" : "Signing in…") : mode === "signup" ? "Create account" : "Sign in"}
            </button>
          </form>

          <div style={{ textAlign: "center", marginTop: 14, fontSize: 13 }}>
            {mode === "signup" ? (
              <button
                onClick={() => setMode("signin")}
                style={{ background: "none", border: "none", color: "var(--teal-dark)", fontWeight: 700, cursor: "pointer" }}
              >
                Already have an account? Sign in
              </button>
            ) : (
              <button
                onClick={() => setMode("signup")}
                style={{ background: "none", border: "none", color: "var(--teal-dark)", fontWeight: 700, cursor: "pointer" }}
              >
                New here? Create a profile
              </button>
            )}
          </div>

          {/* THIS BOX USED TO RECOMMEND THE ONE THING THAT BREAKS AN INVITATION.
              It said Apple's Hide My Email "works fine, mail still reaches you" —
              true for a homeowner, and the exact trigger for a crew. An invitation
              is matched by `claimCrewInvite` with `.eq(invite_email, session email)`
              and nothing else, so a private-relay address matches no invitation,
              `handle_new_auth_user` lands them as role 'owner', and they arrive in
              the homeowner property wizard. This modal cannot tell the two readers
              apart — same box, same page — so the sentence has to be true for both,
              and "use the address they invited" is.
              The escape hatch for anyone who already did it is on /welcome. */}
          {mode === "signup" && (
            <div className="mut" style={{ fontSize: 11.5, marginTop: 12, lineHeight: 1.5 }}>
              Apple/Google sign-in verifies your email in one tap. If somebody invited
              you — a crew invitation, or a homeowner asking for your company — sign in
              with the exact address they invited, not a relay or an alias: the
              invitation is matched on that address and nothing else. Every account
              needs a working email on file and a text-verified mobile before the first
              service books.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
