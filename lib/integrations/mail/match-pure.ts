// lib/integrations/mail/match-pure.ts
//
// PURE (no-prisma) address-matching helpers, extracted from match.ts so they can be reused by the
// restricted MCP layer (lib/mcp/**) WITHOUT pulling the privileged Prisma client into the MCP import
// graph. match.ts re-exports these unchanged, so every existing consumer and behaviour is identical.

export type AddressEntry = { txId: string; firstLine: string; postcodes: Set<string> };

// ─── Postcode helpers (disambiguation) ────────────────────────────────────────
const POSTCODE_RE = /\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/gi;

export function extractPostcodes(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.matchAll(POSTCODE_RE)) {
    out.add((m[1] + m[2]).toUpperCase().replace(/\s+/g, ""));
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Does the file's first line appear in the text at a word boundary? The boundary
// is what stops "2 Evans Way" matching inside "12 Evans Way" (the digit-vs-digit
// join is not a boundary), the same house-number-substring trap the folder
// matcher guards against.
export function firstLineAppears(lowerText: string, firstLine: string): boolean {
  if (!firstLine) return false;
  return new RegExp(`\\b${escapeRegExp(firstLine)}\\b`).test(lowerText);
}

// Match free text against an address index: a first-line word-boundary hit, corroborated by a
// shared postcode when one is present (strong), else first-line hits (weak). Returns the matching
// txIds (caller decides: one -> file it, many -> review).
export function matchByAddress(text: string, index: AddressEntry[]): string[] {
  if (!text || index.length === 0) return [];
  const lc = text.toLowerCase();
  const postcodes = extractPostcodes(text);
  const strong = new Set<string>();
  const firstLineHits = new Set<string>();
  for (const e of index) {
    if (!firstLineAppears(lc, e.firstLine)) continue;
    firstLineHits.add(e.txId);
    if ([...e.postcodes].some((pc) => postcodes.has(pc))) strong.add(e.txId);
  }
  if (strong.size) return [...strong];
  return [...firstLineHits];
}
