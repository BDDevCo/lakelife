import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * A MOBILE WAS A CONDITION OF HAVING AN ACCOUNT, AND IT MUST NOT BE AGAIN.
 *
 * Two things rode on this one field.
 *
 * The resident: nineteen Haven households need an account before they can
 * claim a lot — `claim_park_file` is revoked from `anon` (0129) — and some of
 * them have no mobile. The form refused to submit without one, so the phone
 * stood between a household and the lease she came to read.
 *
 * The carrier: `docs/a2p-resubmission.md` tells the A2P reviewer that "an
 * account can be created and used with no mobile number at all". That was
 * false here, and false in the exact direction the campaign was rejected on
 * 4 October — "consent cannot be a required condition for service or
 * transaction completion". A reviewer who tests sign-up decides the filing.
 *
 * RULE 5 IS NOT WEAKENED. "Email AND an SMS-verified mobile before first
 * booking" is enforced where booking happens — `src/app/book/actions.ts`
 * refuses on `phone_verified` — not at the door of the account.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("@/components/Toast", () => ({ toast: () => {} }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: {} }) }));
vi.mock("@/lib/env", () => ({ siteUrl: () => "https://example.test" }));

const { AuthModal } = await import("./AuthModal");

const render = (initialMode: "signup" | "signin") =>
  renderToStaticMarkup(<AuthModal onClose={() => {}} initialMode={initialMode} />);

const SRC = readFileSync(
  fileURLToPath(new URL("./AuthModal.tsx", import.meta.url)),
  "utf8",
)
  // Strip comments first: this file argues with itself in prose about the very
  // strings being matched, and a raw search finds its own subject.
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:])\/\/.*$/gm, "$1");

/** The body of `emailSignUp`, from its signature to the next top-level fn. */
function emailSignUpBody(src: string): string {
  const start = src.indexOf("async function emailSignUp()");
  if (start < 0) return "";
  const rest = src.slice(start + 1);
  const end = rest.indexOf("\n  async function ");
  return end < 0 ? rest : rest.slice(0, end);
}

describe("The mobile is optional on sign-up", () => {
  it("the field says optional, and the old label is gone", () => {
    const html = render("signup");
    expect(html).toContain("Mobile — optional");
    // The sentence that made it a condition of service.
    expect(html).not.toContain("required, we verify by text");
    expect(html).not.toContain("Mobile — required");
  });

  it("tells her why she might want one anyway, without requiring it", () => {
    const html = render("signup");
    expect(html).toContain("Leave it blank if you");
    expect(html).toContain("before you book work");
  });

  it("asks for nothing extra on sign-in", () => {
    const html = render("signin");
    expect(html).not.toContain("Mobile");
  });

  it("the submit guard requires name, email and password — and not the mobile", () => {
    const body = emailSignUpBody(SRC);
    // THE SCANNER PROVES ITSELF FIRST. Without this, renaming or moving
    // emailSignUp makes `body` empty and every assertion below passes
    // vacuously — an absence-only test pinning nothing.
    expect(body).not.toBe("");
    expect(body).toContain("!name");
    expect(body).toContain("!email");
    expect(body).toContain("!password");
    // The guard itself, both halves: the mobile is not in the refusal, and the
    // refusal no longer names it to the person.
    expect(body).not.toContain("!mobile");
    expect(body).toContain('toast("Please fill in name, email and password.")');
    expect(body).not.toContain("password and mobile");
  });

  it("a blank mobile is omitted rather than sent as an empty string", () => {
    const body = emailSignUpBody(SRC);
    expect(body).not.toBe("");
    // A sanitised value looks like an absent one: `phone: ""` would read
    // downstream as a number she typed. The key is dropped instead.
    expect(body).toContain("mobileGiven ? { full_name: name, phone: mobile } : { full_name: name }");
  });

  it("does not send a household with no mobile to the verify-your-mobile screen", () => {
    const body = emailSignUpBody(SRC);
    expect(body).not.toBe("");
    expect(body).toContain('mobileGiven ? "/verify" : (dest ?? "/portal")');
  });
});

describe("Rule 5 still lives where booking happens", () => {
  it("the booking path still refuses an unverified mobile", () => {
    const booking = readFileSync(
      fileURLToPath(new URL("../app/book/actions.ts", import.meta.url)),
      "utf8",
    );
    expect(booking).toContain("phone_verified");
    expect(booking).toContain("needsVerification: true");
  });
});
