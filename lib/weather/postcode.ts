// lib/weather/postcode.ts — pure UK-postcode helpers (no server deps), shared by the
// server resolver/action and the client settings field, so validation is one source.

export function normalisePostcode(pc: string): string {
  return pc.toUpperCase().replace(/\s+/g, " ").trim();
}

// Lenient UK postcode shape (space optional). The provider does strict resolution.
const UK_POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

export function isLikelyPostcode(pc: string | null | undefined): pc is string {
  return !!pc && UK_POSTCODE.test(pc.trim());
}
