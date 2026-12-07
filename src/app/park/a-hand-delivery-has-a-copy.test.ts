import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * A LEASE SIGNED AT A KITCHEN TABLE HAD NO DIGITAL COPY.
 *
 * `logDelivery` minted a token only for `channel === 'email'`. On 1 January
 * eighteen households sign on paper, which is logged `channel 'hand'` — so the
 * delivery row carried no link, there was no reprint path anywhere, and the
 * resident's own screen showed a card headed "Your agreement" with nothing to
 * open. In March, wanting to check what she signed, she had the paper or she
 * had nothing.
 *
 * Every delivery now carries a token. What must NOT follow is `opened_at`
 * spreading with it: 0140 holds that column to email on purpose, because a
 * household reading the portal copy of a lease she was handed is not evidence
 * she read the paper, and the owner's delivery log would quietly start
 * answering a different question. These tests pin both halves — the link
 * widened, the claim did not.
 */

const read = (rel: string) =>
  readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8")
    // This codebase argues with itself in prose about the strings being
    // matched, so comments go first or a scan finds its own subject.
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");

const ACTIONS = read("./document-actions.ts");
const ROUTE = read("../doc/[token]/route.ts");

describe("every delivery carries a link, not just an emailed one", () => {
  it("mints a token unconditionally", () => {
    // THE SCANNER PROVES ITSELF. Without this the file could be renamed to
    // nothing and every assertion below would pass over an empty string.
    expect(ACTIONS).toContain("park_document_deliveries");
    expect(ACTIONS).toContain("const token = randomUUID().replace(/-/g, \"\")");
    // The shape it replaced, which is the defect.
    expect(ACTIONS).not.toContain('channel === "email" ? randomUUID()');
  });

  it("still writes the token onto the delivery row", () => {
    expect(ACTIONS).toMatch(/\.insert\(\{[\s\S]*?token,[\s\S]*?\}\)/);
  });
});

describe("opened_at did not widen with it", () => {
  it("the route reads the channel and stamps only for email", () => {
    expect(ROUTE, "the route moved; the assertions below mean nothing").toContain(
      "park_document_deliveries",
    );
    expect(ROUTE).toContain('.select("id, opened_at, channel, park_documents(storage_path, title)")');
    expect(ROUTE).toContain('delivery.opened_at == null && delivery.channel === "email"');
  });

  it("the document still opens for a channel it will not stamp", () => {
    // The redirect is not inside the stamp's branch: a hand-delivered copy
    // must still serve, it just records nothing.
    const stampAt = ROUTE.indexOf("delivery.opened_at == null");
    const redirectAt = ROUTE.indexOf("NextResponse.redirect");
    expect(stampAt).toBeGreaterThan(-1);
    expect(redirectAt).toBeGreaterThan(stampAt);
  });
});

describe("0140's two constraints still say what they said", () => {
  const sql = (() => {
    const dir = fileURLToPath(new URL("../../../supabase/migrations/", import.meta.url));
    const name = readdirSync(dir).find((f) => f.startsWith("0140_"));
    return name ? readFileSync(dir + name, "utf8") : "";
  })();

  it("found the migration", () => {
    expect(sql).not.toBe("");
    expect(sql).toContain("park_document_deliveries");
  });

  it("opened_at is still email-only — the claim this fix did not make", () => {
    expect(sql).toContain("check (opened_at is null or channel = 'email')");
  });

  it("email still requires a token, which minting for everyone cannot break", () => {
    expect(sql).toContain("check (channel <> 'email' or token is not null)");
  });

  // The courier rule — no column in these tables ever records assent — is
  // pinned in document-helpers.test.ts ("no migration, ever, gives these
  // tables a column recording assent") and deliberately not copied here. A
  // second copy of a rule that already exists is its own defect in this
  // codebase: the two drift, and the weaker one is the one that gets believed.
});
