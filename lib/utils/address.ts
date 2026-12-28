/** Strip non-phone characters and truncate to 20 chars */
export function cleanPhone(raw: string): string {
  return raw.replace(/[^\d+\s\-()]/g, "").slice(0, 20);
}

/** Format a UK phone number on blur. Returns the original string if unrecognised. */
export function formatUKPhone(raw: string): string {
  const stripped = raw.replace(/[^\d]/g, "");
  if (!stripped) return raw;

  let national: string;
  if (raw.trimStart().startsWith("+44")) {
    national = "0" + stripped.slice(2);
  } else if (stripped.startsWith("44") && stripped.length === 12) {
    national = "0" + stripped.slice(2);
  } else {
    national = stripped;
  }

  if (!national.startsWith("0") || national.length < 10 || national.length > 11) {
    return raw;
  }

  // Mobile: 07XXX XXXXXX → +44 7XXX XXXXXX
  if (/^07\d{9}$/.test(national)) {
    return `+44 ${national.slice(1, 5)} ${national.slice(5)}`;
  }
  // London 020: 020 XXXX XXXX
  if (/^020\d{8}$/.test(national)) {
    return `020 ${national.slice(3, 7)} ${national.slice(7)}`;
  }
  // Other 02X (e.g. 023 Southampton): 0XX XXXX XXXX
  if (/^02\d{9}$/.test(national)) {
    return `${national.slice(0, 3)} ${national.slice(3, 7)} ${national.slice(7)}`;
  }
  // 03XX / 08XX / 09XX national rate: XXXX XXX XXXX
  if (/^0[389]\d{9}$/.test(national)) {
    return `${national.slice(0, 4)} ${national.slice(4, 7)} ${national.slice(7)}`;
  }
  // 01 landlines (11 digits): 5+6 split covers most STD codes
  if (national.length === 11 && national.startsWith("01")) {
    return `${national.slice(0, 5)} ${national.slice(5)}`;
  }
  // 10-digit 01 (rare short-number areas): 4+6
  if (national.length === 10 && national.startsWith("01")) {
    return `${national.slice(0, 4)} ${national.slice(4)}`;
  }

  return raw;
}

/** Format a postcode to "XX## #XX" spacing — only if it looks like a valid UK postcode length */
export function formatPostcode(raw: string): string {
  const clean = raw.toUpperCase().replace(/\s+/g, "");
  if (clean.length >= 5 && clean.length <= 7) {
    return clean.slice(0, -3) + " " + clean.slice(-3);
  }
  return raw.toUpperCase();
}

/** Validate a formatted UK postcode (must already be in "XX## #XX" form) */
export function isValidUKPostcode(pc: string): boolean {
  return /^[A-Z]{1,2}[0-9][0-9A-Z]?\s[0-9][A-Z]{2}$/.test(pc.trim());
}

// Finds the UK-postcode-shaped token inside a combined address string
// (e.g. "12 Made Up Road, Bristol, bs1 4pn") and replaces it with the
// canonical "BS1 4PN" form. Returns the original string unchanged when
// no postcode-shaped token is present. The rest of the address (street,
// city) is left untouched — we don't try to title-case names here.
//
// Used by every server-side write path that accepts a free-form combined
// address (chain stub address, new sale address) so the DB never stores
// "Bs1 4pn"-style entries, and applied at email-assembly time as a
// belt-and-braces render-time fallback for historical rows.
const POSTCODE_TOKEN_REGEX =
  /\b([A-Z]{1,2}[0-9][0-9A-Z]?)\s*([0-9][A-Z]{2})\b/i;

export function normaliseAddressString(raw: string): string {
  if (!raw) return raw;
  const match = raw.match(POSTCODE_TOKEN_REGEX);
  if (!match) return raw;
  const canonical = `${match[1].toUpperCase()} ${match[2].toUpperCase()}`;
  return raw.replace(POSTCODE_TOKEN_REGEX, canonical);
}

// Known UK counties (lower-cased), used to decide whether the piece before the
// postcode is a COUNTY (which groups with the town as "Town, County") rather than
// the town itself. Deliberately EXCLUDES city names that function as the town in
// an address (London, Bristol, Manchester, …) so they stay in the town slot, not
// a "suburb, city" grouping. England + Wales + common Scottish counties.
export const UK_COUNTIES = new Set<string>([
  "bedfordshire", "berkshire", "buckinghamshire", "cambridgeshire", "cheshire",
  "cornwall", "cumbria", "derbyshire", "devon", "dorset", "durham", "county durham",
  "east sussex", "east riding of yorkshire", "essex", "gloucestershire",
  "hampshire", "herefordshire", "hertfordshire", "isle of wight", "kent",
  "lancashire", "leicestershire", "lincolnshire", "merseyside", "norfolk",
  "northamptonshire", "northumberland", "north yorkshire", "nottinghamshire",
  "oxfordshire", "rutland", "shropshire", "somerset", "south yorkshire",
  "staffordshire", "suffolk", "surrey", "tyne and wear", "warwickshire",
  "west midlands", "west sussex", "west yorkshire", "wiltshire", "worcestershire",
  "greater manchester", "greater london", "middlesex", "avon", "cleveland",
  "humberside",
  // Wales
  "anglesey", "blaenau gwent", "caerphilly", "carmarthenshire", "ceredigion",
  "conwy", "denbighshire", "flintshire", "gwynedd", "merthyr tydfil",
  "monmouthshire", "neath port talbot", "pembrokeshire", "powys",
  "rhondda cynon taf", "torfaen", "vale of glamorgan", "wrexham",
  "clwyd", "dyfed", "gwent", "mid glamorgan", "south glamorgan", "west glamorgan",
  // Scotland (common)
  "aberdeenshire", "angus", "ayrshire", "dumfries and galloway", "dunbartonshire",
  "east lothian", "fife", "lanarkshire", "midlothian", "moray", "perthshire",
  "renfrewshire", "stirlingshire", "west lothian", "borders",
]);

// Split a free-text UK address string into the three fields the file hero shows:
// line 1 (street + building/flat), town (grouped as "Town, County" when a county
// is present), and postcode. A comma string has only two reliable anchors — the
// postcode (always last) and a KNOWN county — so everything above the town is
// treated as line 1. Where there's no county, the town is the single piece before
// the postcode; the rare "village, town" case (no county) can't be told apart
// from "street, town" by commas alone, so the last piece is taken as the town.
//
//   "16 Deans Furlong, Tring, HP23 4AR"
//      → { street: "16 Deans Furlong", town: "Tring", postcode: "HP23 4AR" }
//   "Flat 2, Hafod, Church Road, Hythe, Kent, CT21 5DP"
//      → { street: "Flat 2, Hafod, Church Road", town: "Hythe, Kent", postcode: "CT21 5DP" }
export function parseAddressParts(address: string): { street: string; town: string; postcode: string } {
  const parts = (address ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return { street: "", town: "", postcode: "" };

  let postcode = "";
  const last = parts[parts.length - 1];
  const full = formatPostcode(last);
  if (isValidUKPostcode(full)) {
    postcode = full;
    parts.pop();
  } else if (/^[A-Z]{1,2}[0-9][0-9A-Z]?$/i.test(last)) {
    // A bare outward code ("E4", "CO10") — slot it as the postcode rather than
    // letting it fall into the town box, but keep it as-is (it's incomplete).
    postcode = last.toUpperCase();
    parts.pop();
  }

  let town = "";
  if (parts.length > 1) {
    const maybeCounty = parts[parts.length - 1].toLowerCase();
    if (UK_COUNTIES.has(maybeCounty) && parts.length > 2) {
      const county = parts.pop()!;
      const townPart = parts.pop()!;
      town = `${townPart}, ${county}`;
    } else {
      town = parts.pop()!;
    }
  }

  return { street: parts.join(", "), town, postcode };
}

// Extract the outward code (area + district) from a UK postcode. The outward
// code is everything before the inward code (the last 3 chars). Examples:
//   "SW1A 1AA" -> "SW1A"
//   "EN8 8AB"  -> "EN8"
//   "M14 5PP"  -> "M14"
//   "en8 8ab"  -> "EN8"    (case-insensitive)
//   "SW1A1AA"  -> "SW1A"   (missing space tolerated)
// Returns null when the input is missing, non-string, or doesn't contain
// anything postcode-shaped. Used by the provider-coverage matcher: a
// ProviderCoverage row's outwardCode is compared for equality against
// outwardCode(transaction.propertyPostcode).
export function outwardCode(postcode: string | null | undefined): string | null {
  if (!postcode) return null;
  const match = postcode.match(POSTCODE_TOKEN_REGEX);
  if (!match) return null;
  return match[1].toUpperCase();
}

// Like outwardCode, but also accepts a BARE outward code as input — so both
// "EN8 8AB" and "EN8" return "EN8". Used by the provider-coverage editor,
// where admins add outward codes directly (not full postcodes).
export function outwardCodeFromInput(token: string | null | undefined): string | null {
  if (!token) return null;
  const full = outwardCode(token);
  if (full) return full;
  const bare = token.toUpperCase().replace(/\s+/g, "");
  return /^[A-Z]{1,2}[0-9][0-9A-Z]?$/.test(bare) ? bare : null;
}

// Compare UK addresses without the optional post town. Preserve the full unit
// and building, including number ranges. Never collapse addresses by postcode alone.
export function saleAddressKey(address: string) {
  const raw = address.trim().toLowerCase().replace(/\s+/g, " ");
  const pc = raw.match(/\b([a-z]{1,2}\d[a-z\d]?)\s*(\d[a-z]{2})$/);
  if (!pc) return raw;
  const lines = raw.slice(0, pc.index).split(",").map(s => s.trim()).filter(Boolean);
  if (lines.length > 1 && /\d/.test(lines.slice(0,-1).join(" ")) && !/\d|\b(flat|apartment|unit|suite|floor|house|court|lodge|mansions|building|road|lane|street|avenue|drive|terrace|place|close|way|crescent|gardens)\b/.test(lines.at(-1)!)) lines.pop();
  const street = lines.join(" ").replace(/\b(apartment|apt)\b/g,"flat").replace(/(\d)\s+(?=\d)/g, "$1/").replace(/[.'’\s]/g, "");
  return street ? street + "|" + pc[1] + pc[2] : raw;
}
