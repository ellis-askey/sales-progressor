"use client";

import "./role-avatar.css";
// Shared avatar/initials components for Contact and User records.
// Centralised gradient definitions — do not duplicate across files.

import { getInitials } from "@/lib/contacts/displayName";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

// ─── Gradient tokens ─────────────────────────────────────────────────────────

const SIDE_STYLES = {
  vendor: {
    bg: "linear-gradient(135deg, #E6F1FB 0%, #B5D4F4 100%)",
    color: "#0C447C",
  },
  purchaser: {
    bg: "linear-gradient(135deg, #E1F5EE 0%, #9FE1CB 100%)",
    color: "#085041",
  },
  internal: {
    bg: "linear-gradient(135deg, var(--agent-avatar-user-start, #FAEEDA) 0%, var(--agent-avatar-user-end, #FAC775) 100%)",
    color: "var(--agent-avatar-user-text, #633806)",
  },
  // Customer-agency agents — brand coral, to sit apart from the internal
  // progressor amber on the activity timeline.
  agent: {
    bg: "linear-gradient(135deg, #FFE3DB 0%, #FF9E86 100%)",
    color: "#7A2E15",
  },
  // Mortgage broker — violet, distinct from the taken coral/blue/green.
  broker: {
    bg: "linear-gradient(135deg, #C7B2FF 0%, #7C5CF6 100%)",
    color: "#39207F",
  },
  // Solicitor / conveyancer with no side context (e.g. the portal, where the
  // client only ever sees their own). Navy/slate. Side-acting solicitors on the
  // agent side pass an explicit sideTint (seller-blue / buyer-green) instead.
  solicitor: {
    bg: "linear-gradient(135deg, #8493A8 0%, #3A4A63 100%)",
    color: "#FFFFFF",
  },
  // Selling / onward agent — the agent on the other side of a chain link. Rose,
  // distinct from the taken coral/blue/green/violet/navy/amber. One tone covers
  // both directions: a client only ever sees one (a buyer's selling agent OR a
  // seller's onward agent, never both).
  chainAgent: {
    bg: "linear-gradient(135deg, #F6A8CC 0%, #E0518D 100%)",
    color: "#7A1E45",
  },
  fallback: {
    bg: "linear-gradient(135deg, #F1EFE8 0%, #D3D1C7 100%)",
    color: "#444441",
  },
} as const;

type Side = keyof typeof SIDE_STYLES;

// Per-side tones for the branded person art (2026-09-03). The SVG is a 3-layer
// scene + a white figure; retinting is just swapping the three --tsp-avatar-*
// vars, so a seller reads blue, a buyer green, everyone else grey. The white
// figure is untouched. Staff/agent (internal/agent) aren't listed here, so they
// keep the coral defaults baked into the art.
const ART_TONES: Partial<Record<Side, { base: string; mid: string; deep: string }>> = {
  vendor:    { base: "#5B9BD5", mid: "#2E6DB4", deep: "#0C447C" },
  purchaser: { base: "#4FB98F", mid: "#1E9273", deep: "#085041" },
  broker:    { base: "#C7B2FF", mid: "#7C5CF6", deep: "#5B21B6" },
  solicitor: { base: "#8493A8", mid: "#3A4A63", deep: "#1E293B" },
  chainAgent:{ base: "#F6A8CC", mid: "#E0518D", deep: "#A11552" },
  fallback:  { base: "#AEB7C4", mid: "#7F8A9B", deep: "#586477" },
};

// ─── Default agent art ───────────────────────────────────────────────────────
// Branded fallback used for staff/agent avatars with no uploaded photo (client
// contacts keep their initials). Inlined so the three coral tones can be
// re-themed via CSS custom properties — they default to the source artwork's
// hexes, so a later per-agency primary-colour change can retint the avatar
// without touching this file. Source: Images/tsp-avatar.svg.
function DefaultAgentAvatarArt({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" style={{ display: "block" }} aria-hidden>
      <rect width="512" height="512" fill="var(--tsp-avatar-base, #FC9C50)" />
      <path
        d="M0 374 C72 392 116 394 166 379 C233 359 278 303 326 248 C376 191 425 164 512 149 L512 512 L0 512 Z"
        fill="var(--tsp-avatar-mid, #FF5E1F)"
      />
      <path
        d="M101 512 C156 468 209 414 280 367 C330 334 375 305 422 318 C460 328 489 358 512 391 L512 512 Z"
        fill="var(--tsp-avatar-deep, #FF2D0F)"
      />
      <circle cx="252" cy="181" r="55" fill="#FFFFFF" />
      <path
        d="M252 258 C197 258 159 296 159 352 C159 373 171 386 190 386 H314 C333 386 345 373 345 352 C345 296 307 258 252 258 Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

// ID-card art for solicitors/professionals. Same 3-tone background as the
// person art, with an ID-card motif; all coral hexes route through the same
// --tsp-avatar-* vars, so it retints as a unit (grey for solicitors). White
// card stays white. Source: Images/tsp-id-card-avatar.svg.
function DefaultIdCardAvatarArt({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" style={{ display: "block" }} aria-hidden>
      <rect width="512" height="512" fill="var(--tsp-avatar-base, #FC9C50)" />
      <path d="M0 374 C72 392 116 394 166 379 C233 359 278 303 326 248 C376 191 425 164 512 149 L512 512 L0 512 Z" fill="var(--tsp-avatar-mid, #FF5E1F)" />
      <path d="M101 512 C156 468 209 414 280 367 C330 334 375 305 422 318 C460 328 489 358 512 391 L512 512 Z" fill="var(--tsp-avatar-deep, #FF2D0F)" />
      <path d="M256 120 C233 120 215 138 215 161 L215 179 H143 C122 179 106 196 106 217 V344 C106 365 122 382 143 382 H369 C390 382 406 365 406 344 V217 C406 196 390 179 369 179 H297 V161 C297 138 279 120 256 120 Z" fill="#FFFFFF" />
      <circle cx="256" cy="152" r="13" fill="var(--tsp-avatar-base, #FC9C50)" />
      <rect x="106" y="240" width="300" height="8" fill="var(--tsp-avatar-base, #FC9C50)" />
      <circle cx="173" cy="287" r="21" fill="var(--tsp-avatar-mid, #FF5E1F)" />
      <path d="M173 314 C151 314 133 329 133 345 C133 353 139 357 148 357 H198 C207 357 213 353 213 345 C213 329 195 314 173 314 Z" fill="var(--tsp-avatar-mid, #FF5E1F)" />
      <rect x="285" y="266" width="93" height="16" rx="8" fill="var(--tsp-avatar-base, #FC9C50)" />
      <rect x="285" y="303" width="93" height="16" rx="8" fill="var(--tsp-avatar-mid, #FF5E1F)" />
      <rect x="242" y="340" width="136" height="16" rx="8" fill="var(--tsp-avatar-deep, #FF2D0F)" />
    </svg>
  );
}

// Pound art for mortgage brokers. Same 3-tone wave background as the person /
// id-card art, with a £ mark; all coral hexes route through the same
// --tsp-avatar-* vars, so it retints as a unit (violet for brokers). White £
// stays white. Source: Downloads/tsp-pound-avatar.svg.
function DefaultPoundAvatarArt({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" style={{ display: "block" }} aria-hidden>
      <rect width="512" height="512" fill="var(--tsp-avatar-base, #FC9C50)" />
      <path d="M0 374 C72 392 116 394 166 379 C233 359 278 303 326 248 C376 191 425 164 512 149 L512 512 L0 512 Z" fill="var(--tsp-avatar-mid, #FF5E1F)" />
      <path d="M101 512 C156 468 209 414 280 367 C330 334 375 305 422 318 C460 328 489 358 512 391 L512 512 Z" fill="var(--tsp-avatar-deep, #FF2D0F)" />
      <g fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round">
        <path d="M199 368 L199 217 C199 167 229 145 271 145 C307 145 329 161 337 185" strokeWidth={38} />
        <path d="M174 273 L290 273" strokeWidth={34} />
        <path d="M169 368 L344 368" strokeWidth={38} />
      </g>
    </svg>
  );
}

// Maps ContactRole to avatar side
function contactRoleToSide(roleType: string): Side {
  if (roleType === "vendor") return "vendor";
  if (roleType === "purchaser") return "purchaser";
  if (roleType === "broker") return "broker";
  if (roleType === "solicitor") return "solicitor"; // navy when no explicit sideTint
  if (roleType === "chain_agent") return "chainAgent"; // selling / onward agent — rose
  return "fallback"; // other — can't determine side
}

// ─── Avatar photo (shimmer + self-healing retry) ─────────────────────────────
// A user/contact WHO HAS a photo should never show the browser's broken-image
// "?" — and, just as importantly (critique #252), should never flash the branded
// SVG art while their photo is simply still loading. The art fallback is ONLY for
// people who genuinely have no photo (handled upstream: AvatarBase renders this
// component only when an image URL exists). So here:
//   • while the photo loads → SHIMMER (never the art), however slow the connection;
//   • when it loads        → the photo fades in;
//   • only once retries are TRULY exhausted (givenUp) do we settle on the art,
//     so a dead URL isn't a blank circle forever.
// Resilience mirrors PropertyThumb: cache-busted retries on a capped backoff, an
// img.complete check so a cached photo shows instantly, and a reconnect / refocus
// / tab-visible re-arm so a photo that missed on poor signal heals itself the
// moment the signal returns — no page refresh needed (the old give-up-until-
// refresh behaviour was the "shows fallback, needs refresh" half of #252).
const MAX_IMG_ATTEMPTS = 10;
const MAX_BACKOFF = 30_000;

function AvatarImage({ src, size, focusX, focusY, fallback, showFallbackImmediately }: { showFallbackImmediately?: boolean; src: string; size: number; focusX: number; focusY: number; fallback: ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [givenUp, setGivenUp] = useState(false); // retries exhausted → show art (re-armable)
  const timer = useRef<number | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Reset when the photo changes (new user/contact, or a fresh ?v= after upload).
  useEffect(() => {
    setLoaded(false);
    setAttempt(0);
    setGivenUp(false);
    return () => { if (timer.current) window.clearTimeout(timer.current); };
  }, [src]);

  // A cached image can finish before React attaches onLoad — catch it so a cached
  // photo shows instantly instead of sitting in shimmer.
  useEffect(() => {
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) setLoaded(true);
  }, [attempt, src]);

  // Reconnect / tab refocus / tab becomes visible → re-arm a stalled or given-up
  // photo immediately rather than waiting out the backoff, so it self-heals the
  // moment the connection returns instead of needing a refresh.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const retry = () => {
      if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) return; // already loaded
      setGivenUp(false); setLoaded(false); setAttempt(0);
    };
    const onVis = () => { if (document.visibilityState === "visible") retry(); };
    window.addEventListener("online", retry);
    window.addEventListener("focus", retry);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("online", retry);
      window.removeEventListener("focus", retry);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [src]);

  // Cache-bust per retry so the browser re-fetches rather than re-reading its
  // cached failure entry. First attempt uses the clean URL (so a healthy photo
  // still benefits from normal caching).
  const retrySrc = attempt === 0 ? src : `${src}${src.includes("?") ? "&" : "?"}r=${attempt}`;

  return (
    <>
      {!loaded && (
        // Still loading → shimmer. Only once retries are exhausted do we reveal
        // the branded art, so a genuinely dead URL is never a blank circle (and
        // the re-arm above can still recover it).
        <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }} aria-hidden>
          {givenUp || showFallbackImmediately ? fallback : <span className="avatar-shimmer" style={{ position: "absolute", inset: 0 }} />}
        </span>
      )}
      {!givenUp && (
        <img
          ref={imgRef}
          key={attempt}
          src={retrySrc}
          alt=""
          width={size}
          height={size}
          referrerPolicy="no-referrer"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: `${focusX}% ${focusY}%`, display: "block", opacity: loaded ? 1 : 0, transition: "opacity 240ms ease" }}
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(false);
            if (attempt >= MAX_IMG_ATTEMPTS) { setGivenUp(true); return; } // dead URL; reconnect/refocus re-arms
            const next = attempt + 1;
            const delay = Math.min(MAX_BACKOFF, 600 * 2 ** attempt); // 0.6s → 1.2s → … capped at 30s
            timer.current = window.setTimeout(() => setAttempt(next), delay);
          }}
        />
      )}
    </>
  );
}

// ─── Base avatar ─────────────────────────────────────────────────────────────

export type SaleIdentityRole = "agent" | "progressor" | "solicitor" | "buyer" | "seller" | "broker" | "other";

type AvatarBaseProps = {
  shimmer?:boolean;
  identityRole?: SaleIdentityRole;
  initials: string;
  side: Side;
  size?: number;
  className?: string;
  // When set, the photo fills the circle and the initials become the fallback
  // (shown only if the image fails to load).
  image?: string | null;
  // Focal point (percent) for cropping the photo — keeps a face centred when a
  // portrait fills a circle. Defaults to dead centre (50/50).
  focusX?: number;
  focusY?: number;
  // When no image is set, render the branded default art instead of initials.
  defaultArt?: boolean;
  // Which art to use for the default: "person" (clients/staff), "idcard"
  // (solicitors/professionals) or "pound" (brokers). Ignored unless defaultArt.
  artKind?: "person" | "idcard" | "pound";
};

function AvatarBase({ shimmer, initials, side, size = 32, className, image, focusX = 50, focusY = 50, defaultArt = false, artKind = "person", identityRole }: AvatarBaseProps) {
  const { bg, color } = SIDE_STYLES[side];
  const fontSize = Math.round(size * 0.375);
  // When showing the branded art for a contact side, retint its layers.
  const artTones = defaultArt ? ART_TONES[side] : undefined;

  const style: CSSProperties = {
    width: size,
    height: size,
    background: identityRole ? "var(--role-avatar-fill)" : bg,
    color: identityRole ? "var(--role-avatar-ink)" : color,
    borderRadius: "50%",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize,
    fontWeight: 600,
    flexShrink: 0,
    userSelect: "none",
    overflow: "hidden",
    position: "relative", // anchors the photo's loading shimmer overlay
    ...(artTones
      ? ({
          "--tsp-avatar-base": artTones.base,
          "--tsp-avatar-mid": artTones.mid,
          "--tsp-avatar-deep": artTones.deep,
        } as CSSProperties)
      : {}),
  };

  // What a photo-less avatar shows — also the fallback a photo settles on if its
  // URL never loads (so a broken photo URL is never a blank circle).
  const artFallback: ReactNode = defaultArt ? (
    artKind === "idcard" ? <DefaultIdCardAvatarArt size={size} />
    : artKind === "pound" ? <DefaultPoundAvatarArt size={size} />
    : <DefaultAgentAvatarArt size={size} />
  ) : (
    initials
  );

  return (
    <span style={style} className={className} data-avatar-role={identityRole} aria-hidden>
      {image ? (
        <AvatarImage src={image} size={size} focusX={focusX} focusY={focusY} fallback={artFallback} showFallbackImmediately={!!identityRole && !shimmer} />
      ) : (
        artFallback
      )}
    </span>
  );
}

// ─── ContactAvatar ────────────────────────────────────────────────────────────

type ContactAvatarProps = {
  shimmer?:boolean;
  identityRole?: SaleIdentityRole;
  contact: { name: string; roleType?: string };
  size?: number;
  className?: string;
  // Render the branded person art (tinted to the contact's side) instead of
  // initials. Default ON (2026-09-03) — a client with no photo shows the
  // side-coloured person everywhere. Pass art={false} to force initials.
  art?: boolean;
  // Override the tint side. Used for solicitors, which have no side of their
  // own — the solicitor card tints its id-card to the side it acts for
  // (vendor blue / buyer green). Omit it (e.g. on the portal) to get the neutral
  // navy solicitor tone instead. "agent" gives the coral/primary tone — used by
  // the broker recommendation card so its £ art matches the coral accents rather
  // than clashing in violet.
  sideTint?: "vendor" | "purchaser" | "agent";
  // A photo / logo. When set it fills the circle and the art becomes the
  // fallback (e.g. a broker firm logo, else the £ art).
  image?: string | null;
};

export function ContactAvatar({ shimmer, contact, size = 32, className, art = true, sideTint, image = null, identityRole }: ContactAvatarProps) {
  const initials = getInitials(contact);
  const side = sideTint ?? (contact.roleType ? contactRoleToSide(contact.roleType) : "fallback");
  const artKind = contact.roleType === "solicitor" ? "idcard" : contact.roleType === "broker" ? "pound" : "person";
  return <AvatarBase shimmer={shimmer} initials={initials} side={side} size={size} className={className} image={image} defaultArt={art && !identityRole} artKind={artKind} identityRole={identityRole} />;
}

// ─── AvatarStack ──────────────────────────────────────────────────────────────
// Overlapping ContactAvatars for "the people on this side" (critique #287 — the
// milestone side tabs). One person = one avatar; two overlap with a surface ring
// so each face reads. Shows at most `max` (default 2). Photos (Contact.image,
// client-uploaded from the portal) fill the circle; the side-tinted person art
// is the fallback. Same stack pattern as LogUpdateModal's lum-avai pills and
// PreviousSalesCard — those predate this primitive and can migrate later.
export function AvatarStack({ people, size = 20, max = 2, sideTint, ringColor, identityRole }: {
  identityRole?: SaleIdentityRole;
  people: { name: string; roleType: string; image?: string | null }[];
  size?: number;
  max?: number;
  // Force every face to a side colour (seller-blue / buyer-green), regardless of
  // each person's roleType — e.g. a one-colour stack for "the buyer side".
  sideTint?: "vendor" | "purchaser" | "agent";
  // The ring colour between overlapping faces. Defaults to the elevated surface;
  // pass the actual background the stack sits on so the ring blends cleanly.
  ringColor?: string;
}) {
  const shown = people.slice(0, max);
  const ov = Math.round(size * 0.35);
  const ring = ringColor ?? "var(--agent-surface-elevated, #fff)";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }} aria-hidden>
      {shown.map((p, i) => (
        <span
          key={`${p.name}-${i}`}
          style={{ display: "inline-flex", position: "relative", marginLeft: i ? -ov : 0, zIndex: shown.length - i, borderRadius: "50%", boxShadow: `0 0 0 1.5px ${ring}` }}
        >
          <ContactAvatar contact={{ name: p.name, roleType: p.roleType }} size={size} image={p.image ?? null} sideTint={sideTint} identityRole={identityRole} />
        </span>
      ))}
    </span>
  );
}

// ─── UserAvatarStack ──────────────────────────────────────────────────────────
// The staff sibling of AvatarStack: overlapping UserAvatars (photo or the
// internal person art) for "who's on the file" — the agent who added it + the
// progressor. Same overlap + surface ring as AvatarStack so the two read as one
// primitive; use this (not AvatarStack) for staff, who get the internal avatar
// look rather than a contact-side tint.
export function UserAvatarStack({ people, size = 24, max = 2 }: {
  people: { name: string; image?: string | null }[];
  size?: number;
  max?: number;
}) {
  const shown = people.slice(0, max);
  const ov = Math.round(size * 0.35);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }} aria-hidden>
      {shown.map((p, i) => (
        <span
          key={`${p.name}-${i}`}
          style={{ display: "inline-flex", position: "relative", marginLeft: i ? -ov : 0, zIndex: shown.length - i, borderRadius: "50%", boxShadow: "0 0 0 1.5px var(--agent-surface-elevated, #fff)" }}
        >
          <UserAvatar user={{ name: p.name, image: p.image ?? null }} size={size} />
        </span>
      ))}
    </span>
  );
}

// ─── UserAvatar ───────────────────────────────────────────────────────────────

type UserAvatarProps = {
  user: { name: string; image?: string | null; imageFocusX?: number | null; imageFocusY?: number | null };
  size?: number;
  className?: string;
};

export function UserAvatar({ user, size = 32, className }: UserAvatarProps) {
  const initials = getInitials({ name: user.name });
  return (
    <AvatarBase
      initials={initials}
      side="internal"
      size={size}
      className={className}
      image={user.image ?? null}
      focusX={user.imageFocusX ?? 50}
      focusY={user.imageFocusY ?? 50}
      defaultArt
    />
  );
}

// ─── ActorAvatar (activity timeline) ─────────────────────────────────────────
// One avatar for whoever a timeline row represents — an internal progressor, a
// customer-agency agent, or a client contact (seller/buyer/solicitor). Photo
// fills the circle; initials on a role-coloured gradient are the fallback.

export type ActorRole = "progressor" | "agent" | "seller" | "buyer" | "solicitor" | "system" | "other";

function actorRoleToSide(role: ActorRole): Side {
  switch (role) {
    case "seller": return "vendor";
    case "buyer": return "purchaser";
    case "progressor": return "internal";
    case "agent": return "agent";
    default: return "fallback"; // solicitor / system / other → grey
  }
}

export function ActorAvatar({
  name, role, image, size = 24, className,
}: { name: string; role: ActorRole; image?: string | null; size?: number; className?: string }) {
  // Everyone falls back to the branded person art (2026-09-03), tinted to their
  // side: staff coral, seller blue, buyer green, solicitor/other grey. A photo
  // still wins when present. Initials are retired here.
  return (
    <AvatarBase
      initials={getInitials({ name: name || "?" })}
      side={actorRoleToSide(role)}
      size={size}
      className={className}
      image={image ?? null}
      defaultArt
      artKind={role === "solicitor" ? "idcard" : "person"}
    />
  );
}
