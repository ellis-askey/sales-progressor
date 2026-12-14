"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { HelpCircle } from "@/components/icons/lu";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { useAgentToastCount } from "@/components/agent/AgentToaster";
import { SheetBandHeader, SHEET_BAND_STYLE } from "@/components/ui/SheetHeader";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { useFloatingDeck, setDeckPresence, bringToFront, deckEngaged, deckCardStyle, DECK_SPRING } from "@/lib/ui/floating-deck";

type Category = "bug" | "suggestion" | "question";
type Stage = "categories" | "form" | "success" | "error";

interface Screenshot {
  base64: string;
  filename: string;
  preview: string;
  size: number;
}

// ── Browser detection ─────────────────────────────────────────────────────────

function parseBrowser(ua: string): string {
  const os = /Mac/i.test(ua) ? "macOS" : /Windows/i.test(ua) ? "Windows"
    : /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iOS"
    : /Linux/i.test(ua) ? "Linux" : "Unknown";
  if (/Edg\/(\d+)/.test(ua))     return `Edge ${ua.match(/Edg\/(\d+)/)?.[1]} on ${os}`;
  if (/OPR\/(\d+)/.test(ua))     return `Opera ${ua.match(/OPR\/(\d+)/)?.[1]} on ${os}`;
  if (/Firefox\/(\d+)/.test(ua)) return `Firefox ${ua.match(/Firefox\/(\d+)/)?.[1]} on ${os}`;
  if (/Chrome\/(\d+)/.test(ua))  return `Chrome ${ua.match(/Chrome\/(\d+)/)?.[1]} on ${os}`;
  if (/Version\/(\d+).*Safari/.test(ua)) return `Safari ${ua.match(/Version\/(\d+)/)?.[1]} on ${os}`;
  return `Browser on ${os}`;
}

// ── Auto screenshot ─────────────────────────────────────────────────────────
// On send we grab a picture of the screen the person is looking at (the same
// approach as the founder critique tool), so a report always arrives with the
// exact context. Capture is best-effort: if it fails or the browser can't
// render the page to an image, the message still sends without one.

const nextFrame = () =>
  new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// ── Inline SVG icons ──────────────────────────────────────────────────────────

function IconChat() {
  return (
    <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
    </svg>
  );
}
function IconBug() {
  return (
    <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
    </svg>
  );
}
function IconBulb() {
  return (
    <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.355a3.375 3.375 0 01-3 0m3-11.25a5.25 5.25 0 10-7.5 4.77V15h7.5v-1.477A5.25 5.25 0 0017.25 9z" />
    </svg>
  );
}
function IconQuestion() {
  return (
    <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
    </svg>
  );
}
function IconChevron() {
  return (
    <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
    </svg>
  );
}
function IconBack() {
  return (
    <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
    </svg>
  );
}
function IconClose() {
  return (
    <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}
function IconCamera() {
  return (
    <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
    </svg>
  );
}
function IconCheck() {
  return (
    <svg width="28" height="28" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
    </svg>
  );
}
function IconWarning() {
  return (
    <svg width="28" height="28" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
    </svg>
  );
}
function IconBook() {
  return (
    <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
    </svg>
  );
}

// ── Screenshot upload ─────────────────────────────────────────────────────────

function ScreenshotUpload({ value, onChange }: { value: Screenshot | null; onChange: (s: Screenshot | null) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [err, setErr] = useState("");

  const ALLOWED = ["image/png", "image/jpeg", "image/gif", "image/webp"];

  function handleFile(file: File) {
    setErr("");
    if (!ALLOWED.includes(file.type)) { setErr("Only PNG, JPG, GIF or WebP."); return; }
    if (file.size > 5 * 1024 * 1024) { setErr("Max 5 MB."); return; }
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      onChange({ base64: result.split(",")[1], filename: file.name, preview: URL.createObjectURL(file), size: file.size });
    };
    reader.readAsDataURL(file);
  }

  if (value) {
    return (
      <div>
        <p style={{ fontSize: 11, fontWeight: 600, color: "var(--fw-text-faint, #9ca3af)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Screenshot</p>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", background: "var(--fw-card-bg, #f9faf8)", border: "0.5px solid var(--fw-border, #e5e7eb)", borderRadius: 10 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value.preview} alt="" style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 6, flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontSize: 12, fontWeight: 500, color: "var(--fw-text, #374151)", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value.filename}</p>
            <p style={{ fontSize: 11, color: "var(--fw-text-faint, #9ca3af)", margin: "2px 0 0" }}>{(value.size / 1024).toFixed(0)} KB</p>
          </div>
          <button type="button" onClick={() => onChange(null)} style={{ flexShrink: 0, width: 24, height: 24, display: "flex", alignItems: "center", justifyContent: "center", border: "none", background: "none", cursor: "pointer", color: "var(--fw-text-faint, #9ca3af)", borderRadius: 4 }} aria-label="Remove screenshot">
            <IconClose />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p style={{ fontSize: 11, fontWeight: 600, color: "var(--fw-text-faint, #9ca3af)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Screenshot</p>
      <p style={{ fontSize: 12, color: "var(--fw-text-muted, #6b7280)", margin: "0 0 8px", lineHeight: 1.5 }}>
        We&apos;ll attach a picture of this screen with your message. Add a different image below if you&apos;d rather.
      </p>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
      <button type="button"
        className="fw-dropzone"
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
        onClick={() => inputRef.current?.click()}
        style={{ width: "100%", padding: "14px 12px", border: `1px dashed ${dragging ? "var(--fw-accent-deep, #FF6B4A)" : "var(--fw-border, #d1d5db)"}`, borderRadius: 10, background: dragging ? "rgba(var(--fw-accent-rgb, 255,107,74),0.05)" : "var(--fw-card-bg, #fafaf9)", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, transition: "all 150ms ease" }}
      >
        <span className="fw-cam" style={{ color: "var(--fw-text-faint, #9ca3af)", transition: "color 150ms ease" }}><IconCamera /></span>
        <span style={{ fontSize: 12, color: "var(--fw-text-muted, #6b7280)" }}>Click or drag to add a different image</span>
      </button>
      {err && <p style={{ fontSize: 11, color: "var(--agent-danger, #ef4444)", marginTop: 6 }}>{err}</p>}
    </div>
  );
}

// ── Textarea / label helpers ──────────────────────────────────────────────────

function Field({ label, value, onChange, rows = 3, placeholder, required }: {
  label: string; value: string; onChange: (v: string) => void;
  rows?: number; placeholder?: string; required?: boolean;
}) {
  return (
    <div>
      <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--fw-text-muted, #6b7280)", marginBottom: 6 }}>
        {label}{required && <span style={{ color: "var(--fw-accent-deep, #FF6B4A)", marginLeft: 2 }}>*</span>}
      </label>
      <textarea
        value={value} onChange={(e) => onChange(e.target.value)} rows={rows} placeholder={placeholder} required={required}
        style={{ width: "100%", padding: "10px 12px", border: "0.5px solid var(--fw-border, #e5e7eb)", borderRadius: 10, background: "var(--fw-input-bg, rgba(255,255,255,0.7))", fontSize: 13, color: "var(--fw-text, #111827)", resize: "none", outline: "none", boxSizing: "border-box", fontFamily: "inherit", lineHeight: 1.5, transition: "border-color 150ms" }}
        onFocus={(e) => { e.target.style.borderColor = "var(--fw-accent-deep, #FF6B4A)"; }}
        onBlur={(e) => { e.target.style.borderColor = "var(--fw-border, #e5e7eb)"; }}
      />
    </div>
  );
}

// ── Category card ─────────────────────────────────────────────────────────────

function CategoryCard({ icon, title, description, onClick }: { icon: React.ReactNode; title: string; description: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="fw-cat">
      <span className="fw-cat-icon">{icon}</span>
      <span className="fw-cat-body">
        <span className="fw-cat-title">{title}</span>
        <span className="fw-cat-desc">{description}</span>
      </span>
      <span className="fw-cat-chev"><IconChevron /></span>
    </button>
  );
}

// ── Submit button ─────────────────────────────────────────────────────────────

function SubmitBtn({ label, disabled, submitting }: { label: string; disabled: boolean; submitting: boolean }) {
  return (
    <button type="submit" disabled={disabled}
      style={{ width: "100%", padding: "11px 16px", background: disabled ? "rgba(var(--fw-accent-rgb, 255,107,74),0.45)" : "var(--fw-accent-deep, #FF6B4A)", color: "#fff", border: "none", borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: disabled ? "not-allowed" : "pointer", transition: "background 150ms ease" }}
    >
      {submitting ? "Sending…" : label}
    </button>
  );
}

// ── Main widget ───────────────────────────────────────────────────────────────

export function FeedbackWidget({ portalToken, checklistAware, userId, glass = false }: { portalToken?: string; checklistAware?: boolean; userId?: string; glass?: boolean }) {
  const { theme, isNight } = usePortalTheme();
  // Toasts share the bottom-right corner with this pill. Step aside while any are
  // up (0 outside the agent AgentToaster, so the portal widget is unaffected).
  const toastCount = useAgentToastCount();
  // Floating deck: on agent pages the Help pill and the cookie reopen chip stack
  // in the same corner (see lib/ui/floating-deck.ts). The deck is AGENT-ONLY —
  // the portal widget (portalToken set) never joins it and keeps its own offsets.
  const deck = useFloatingDeck();
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const [isCompact, setIsCompact]   = useState(false);
  const [isOpen, setIsOpen]         = useState(false);
  const [stage, setStage]           = useState<Stage>("categories");
  const [category, setCategory]     = useState<Category | null>(null);
  const [field1, setField1]         = useState("");
  const [field2, setField2]         = useState("");
  const [screenshot, setScreenshot] = useState<Screenshot | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // While true, the panel/trigger/backdrop are hidden so the auto screenshot
  // captures the underlying screen, not the feedback form itself.
  const [capturing, setCapturing] = useState(false);
  const [capturedCtx, setCapturedCtx] = useState<{ url: string; browser: string; viewportSize: string; userAgent: string } | null>(null);
  const [triggerPosition, setTriggerPosition] = useState<"left" | "right">("right");
  // Hidden while the onboarding checklist is active; starts hidden to avoid flash
  const [checklistActive, setChecklistActive] = useState(!!checklistAware);
  // Render into <body> so the fixed trigger + panel escape any transformed or
  // clipped ancestor — the portal mounts this widget deep inside the page's
  // ordered layout, which was pinning it mid-content. Guards SSR (portals need a DOM).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Step aside while a portal overlay (install / notifications toast, iOS sheet)
  // is up — PortalOnboardingToasts dispatches this. We fade, not pop.
  const [overlayVisible, setOverlayVisible] = useState(false);
  useEffect(() => {
    const onOverlay = (e: Event) => setOverlayVisible(!!(e as CustomEvent).detail?.shown);
    window.addEventListener("portal-overlay", onOverlay as EventListener);
    return () => window.removeEventListener("portal-overlay", onOverlay as EventListener);
  }, []);

  // Register this pill's presence in the shared deck. AGENT-ONLY (never when
  // portalToken is set). While the pill is hidden it counts as absent, so the
  // cookie chip doesn't offset behind an invisible card.
  const deckHidden = (checklistAware && checklistActive) || overlayVisible || (toastCount > 0 && !isOpen);
  useEffect(() => {
    if (portalToken) return; // portal keeps its own corner — never joins the deck
    setDeckPresence("help", mounted && !deckHidden);
    return () => setDeckPresence("help", false);
  }, [portalToken, mounted, deckHidden]);

  const triggerRef    = useRef<HTMLButtonElement>(null);
  const triggerWrapRef = useRef<HTMLDivElement>(null);
  const closeRef      = useRef<HTMLButtonElement>(null);
  // Scroll compact behaviour
  useEffect(() => {
    function onScroll() {
      setIsCompact(window.scrollY > 100);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Escape key
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape" && isOpen) close(); }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Focus management
  useEffect(() => { if (isOpen) setTimeout(() => closeRef.current?.focus(), 60); }, [isOpen]);

  // Auto-close success
  useEffect(() => {
    if (stage === "success") {
      const t = setTimeout(() => close(), 4000);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  // Hide while onboarding checklist is active; show when it's dismissed
  useEffect(() => {
    if (!checklistAware || !userId) return;
    // Correct initial state from localStorage (key is user-specific)
    setChecklistActive(!localStorage.getItem(`sp_onboarding_dismissed_${userId}`));
    const handler = () => setChecklistActive(false);
    window.addEventListener("sp_checklist_dismissed", handler);
    return () => window.removeEventListener("sp_checklist_dismissed", handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checklistAware, userId]);

  function open() {
    setCapturedCtx({
      url:          window.location.href,
      browser:      parseBrowser(navigator.userAgent),
      viewportSize: `${window.innerWidth}x${window.innerHeight}`,
      userAgent:    navigator.userAgent,
    });
    setStage("categories");
    setCategory(null);
    setIsOpen(true);
  }

  function close() {
    setIsOpen(false);
    setStage("categories");
    setCategory(null);
    setField1("");
    setField2("");
    setScreenshot(null);
    setTimeout(() => triggerRef.current?.focus(), 60);
  }

  function selectCategory(cat: Category) {
    setCategory(cat);
    setField1(""); setField2(""); setScreenshot(null);
    setStage("form");
  }

  // Grab the screen behind the panel. Hides our own UI first (next frame), then
  // rasterises the page to a JPEG. JPEG keeps the payload well inside the API's
  // size limit even on a tall desktop page. Returns null on any failure.
  async function captureScreen(): Promise<{ base64: string; filename: string } | null> {
    try {
      setCapturing(true);
      await nextFrame();
      const { domToBlob } = await import("modern-screenshot");
      const blob = await domToBlob(document.body, { scale: 1, type: "image/jpeg", quality: 0.85 });
      const base64 = await blobToBase64(blob);
      if (!base64) return null;
      return { base64, filename: `screen-${Date.now()}.jpg` };
    } catch {
      return null;
    } finally {
      setCapturing(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!category || !field1.trim()) return;
    setSubmitting(true);
    try {
      // A manually attached image wins (the person chose it on purpose);
      // otherwise auto-capture the screen they're looking at.
      const shot = screenshot
        ? { base64: screenshot.base64, filename: screenshot.filename }
        : await captureScreen();
      const body: Record<string, unknown> = {
        category, field1: field1.trim(), field2: field2.trim() || null,
        ...(capturedCtx ?? {}),
        ...(portalToken ? { portalToken } : {}),
        ...(shot ? { screenshotBase64: shot.base64, screenshotFilename: shot.filename } : {}),
      };
      const res = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      setStage(res.ok ? "success" : "error");
    } catch { setStage("error"); }
    finally { setSubmitting(false); }
  }

  const CATEGORY_META: Record<Category, { title: string; description: string; label: string }> = {
    bug:        { title: "Report an issue",       description: "Something's not working",   label: "Send report" },
    suggestion: { title: "Suggest an improvement",description: "Share your idea",            label: "Send suggestion" },
    question:   { title: "Ask a question",        description: "Get help and advice",        label: "Send question" },
  };

  // The coral Ribbon band is agent-app only. On the client/solicitor portal
  // (portalToken set) the widget keeps its own neutral header so it doesn't
  // clash with the portal's accent.
  const isPortal = !!portalToken;

  function renderHeader({ title, subtitle, onBack }: { title: string; subtitle: string; onBack?: () => void }) {
    if (isPortal) {
      const iconBtn: React.CSSProperties = {
        width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center",
        border: "none", background: "transparent", cursor: "pointer", color: "var(--fw-text-faint, #9ca3af)",
        borderRadius: 6, flexShrink: 0, transition: "background 150ms",
      };
      return (
        <div style={{ padding: "14px 18px", borderBottom: "0.5px solid var(--fw-border, #e5e7eb)", display: "flex", alignItems: "center", gap: 10 }}>
          {onBack && (
            <button type="button" onClick={onBack} aria-label="Back to categories" style={iconBtn}
              onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(0,0,0,0.05)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
              <IconBack />
            </button>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "var(--fw-text, #111827)" }}>{title}</p>
            <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "var(--fw-text-muted, #6b7280)" }}>{subtitle}</p>
          </div>
          <button ref={closeRef} onClick={close} aria-label="Close feedback panel" style={iconBtn}
            onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(0,0,0,0.05)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
            <IconClose />
          </button>
        </div>
      );
    }
    // Agent app: the coral Ribbon band.
    const whiteBtn: React.CSSProperties = {
      width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center",
      border: "none", background: "transparent", cursor: "pointer", color: "rgba(255,255,255,0.85)",
      borderRadius: 6, flexShrink: 0, transition: "background 150ms",
    };
    return (
      <div style={{ ...SHEET_BAND_STYLE, background: "var(--sheet-band-bg, var(--agent-coral-deep, #FF6B4A))", display: "flex", alignItems: "center", gap: 10 }}>
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Back to categories" style={whiteBtn}
            onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.18)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
            <IconBack />
          </button>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <SheetBandHeader title={title} subtitle={subtitle} />
        </div>
        <button ref={closeRef} onClick={close} aria-label="Close feedback panel" style={whiteBtn}
          onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.18)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
          <IconClose />
        </button>
      </div>
    );
  }

  // Per-stage BODY only (no header), lifted so the legacy panel and the forward
  // GlassDrawer render identical nodes (critique #271). The header for the
  // categories/form stages is composed on in panelContent() below for the
  // legacy shell; the GlassDrawer supplies its own from the same title values.
  function stageBody() {
    if (stage === "success") {
      return (
        <div style={{ padding: "40px 24px", textAlign: "center", flex: 1 }}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: "#dcfce7", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px", color: "#16a34a" }}>
            <IconCheck />
          </div>
          <p style={{ fontSize: 18, fontWeight: 600, color: "var(--fw-text, #111827)", margin: "0 0 8px" }}>Thanks</p>
          <p style={{ fontSize: 13, color: "var(--fw-text-muted, #6b7280)", margin: "0 0 24px" }}>We'll get back to you within 1 business day.</p>
          <button onClick={close} style={{ padding: "9px 28px", background: "var(--fw-accent-deep, #FF6B4A)", color: "#fff", border: "none", borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>Done</button>
        </div>
      );
    }

    if (stage === "error") {
      return (
        <div style={{ padding: "40px 24px", textAlign: "center", flex: 1 }}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: "#fef3c7", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px", color: "#d97706" }}>
            <IconWarning />
          </div>
          <p style={{ fontSize: 16, fontWeight: 600, color: "var(--fw-text, #111827)", margin: "0 0 8px" }}>Couldn't send your message</p>
          <p style={{ fontSize: 13, color: "var(--fw-text-muted, #6b7280)", margin: "0 0 24px" }}>Check your connection and try again.</p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <button onClick={() => setStage("form")} style={{ padding: "9px 20px", background: "var(--fw-accent-deep, #FF6B4A)", color: "#fff", border: "none", borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Try again</button>
            <button onClick={close} style={{ padding: "9px 20px", background: "none", color: "var(--fw-text-muted, #6b7280)", border: "0.5px solid var(--fw-border, #e5e7eb)", borderRadius: 10, fontSize: 13, cursor: "pointer" }}>Cancel</button>
          </div>
        </div>
      );
    }

    if (stage === "categories") {
      return (
        <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
          {/* Browse help tile + divider hidden 2026-07-07: the /help
              surface is not finished yet. Uncomment when it ships. */}
          {/* Support messenger is the CONVERSATION with TSP (Business OS M1-M4);
              this widget keeps the quick contextual forms (screenshot of the
              current screen rides along). One coherent set of doors, no
              disconnected channels — Batch 8 §4.3. */}
          <CategoryCard icon={<IconQuestion />} title="Message us" description="Start a conversation with the TSP team" onClick={() => { close(); window.location.assign("/agent/support"); }} />
          <CategoryCard icon={<IconBug />}      title="Report an issue"        description="Something's not working — we'll attach this screen" onClick={() => selectCategory("bug")} />
          <CategoryCard icon={<IconBulb />}     title="Suggest an improvement" description="Share your idea"         onClick={() => selectCategory("suggestion")} />
        </div>
      );
    }

    if (stage === "form" && category) {
      const meta = CATEGORY_META[category];
      return (
        <form onSubmit={handleSubmit} style={{ padding: "16px", display: "flex", flexDirection: "column", gap: 14, overflowY: "auto" }}>
          {category === "bug" && (
            <>
              <Field label="What were you trying to do?" value={field1} onChange={setField1} rows={3} placeholder="Describe what you were doing…" required />
              <Field label="What happened instead?" value={field2} onChange={setField2} rows={3} placeholder="Describe what went wrong…" required />
            </>
          )}
          {category === "suggestion" && (
            <>
              <Field label="What's the suggestion?" value={field1} onChange={setField1} rows={4} placeholder="Tell us what would make this better…" required />
              <Field label="Why would this help?" value={field2} onChange={setField2} rows={3} placeholder="Optional. What problem does it solve?" />
            </>
          )}
          {category === "question" && (
            <Field label="What's your question?" value={field1} onChange={setField1} rows={4} placeholder="Ask away, we'll get back to you soon…" required />
          )}
          <ScreenshotUpload value={screenshot} onChange={setScreenshot} />
          <SubmitBtn label={meta.label} disabled={submitting || !field1.trim() || (category === "bug" && !field2.trim())} submitting={submitting} />
        </form>
      );
    }

    return null;
  }

  // Legacy panel content: header (where the stage has one) + the shared body.
  function panelContent() {
    if (stage === "success" || stage === "error") return stageBody();

    if (stage === "categories") {
      return (
        <>
          {renderHeader({ title: "Support & feedback", subtitle: "How can we help today?" })}
          {stageBody()}
        </>
      );
    }

    if (stage === "form" && category) {
      const meta = CATEGORY_META[category];
      return (
        <>
          {renderHeader({ title: meta.title, subtitle: "A few details help us understand", onBack: () => setStage("categories") })}
          {stageBody()}
        </>
      );
    }

    return null;
  }

  if (!mounted) return null;

  // Fade the pill out for the onboarding checklist, while a pop-up is up, AND
  // while any toast occupies the corner — it animates back in once they clear.
  // Not while the panel itself is open (the user is mid-interaction).
  const triggerHidden = deckHidden;

  // The deck engages only when both corner controls are present together, and
  // never on the portal. When engaged, this pill becomes a round deck card
  // pinned to the shared corner; "help" is the default front.
  const engaged = !portalToken && deckEngaged(deck);
  const deckStyle = engaged ? deckCardStyle("help", deck) : null;
  // Force the circular (compact) form in the deck so it reads as a round card,
  // not a wide pill behind a circle. Outside the deck, scroll governs compact.
  const compact = engaged ? true : isCompact;

  // Forward GlassDrawer surface (critique #271): swaps ONLY the panel the trigger
  // opens; the floating trigger/pill and its deck behaviour are left untouched.
  // GlassDrawer's header can't hold the Back control, so a glass-only Back row
  // sits at the top of the form body; the success/error stages keep their own
  // in-body heading, so the drawer carries the stable "Support and feedback" frame.
  const glassStageHeader =
    stage === "form" && category
      ? { title: CATEGORY_META[category].title, subtitle: "A few details help us understand" as string | undefined }
      : stage === "categories"
        ? { title: "Support & feedback", subtitle: "How can we help today?" as string | undefined }
        : { title: "Support & feedback", subtitle: undefined as string | undefined };

  const glassBody = (
    <div key={stage} className="fw-stage" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {stage === "form" && category && (
        <button
          type="button"
          onClick={() => setStage("categories")}
          aria-label="Back to categories"
          style={{ display: "inline-flex", alignItems: "center", gap: 6, alignSelf: "flex-start", padding: "12px 16px 0", border: "none", background: "transparent", cursor: "pointer", color: "var(--fw-text-muted, #6b7280)", fontSize: 13, fontWeight: 600, fontFamily: "inherit" }}
        >
          <IconBack /> Back
        </button>
      )}
      {stageBody()}
    </div>
  );

  return createPortal(
    <>
      {/* Click-catcher — closes on outside click, but renders nothing visible:
          no tint, no blur. The popup simply appears over the page as-is. */}
      <div
        onClick={close}
        style={{
          position: "fixed", inset: 0, zIndex: 39,
          background: "transparent",
          pointerEvents: isOpen ? "auto" : "none",
          visibility: capturing ? "hidden" : undefined,
        }}
        aria-hidden
      />

      {/* Panel */}
      {glass ? (
        <GlassDrawer open={isOpen} mode="modal" onClose={close} title={glassStageHeader.title} subtitle={glassStageHeader.subtitle}>
          {glassBody}
        </GlassDrawer>
      ) : (
        <div
          className="feedback-panel-wrap"
          data-surface={portalToken ? "portal" : undefined}
          data-theme={theme}
          data-night={isNight ? "" : undefined}
          role="dialog" aria-modal="true" aria-label="Support and Feedback"
          style={{
            ...(triggerPosition === "left" ? { left: 24, right: "auto" } : {}),
            width: "min(380px, calc(100vw - 32px))",
            maxHeight: "80vh",
            background: "var(--fw-panel-bg, #fff)",
            border: "0.5px solid var(--fw-border, #e5e7eb)",
            borderRadius: 16,
            boxShadow: "0 20px 60px rgba(45,24,16,0.15), 0 0 0 0.5px rgba(255,255,255,0.4) inset",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            transform: isOpen ? "translateY(0)" : "translateY(20px)",
            opacity: isOpen ? 1 : 0,
            transition: "transform 250ms cubic-bezier(0.0,0.0,0.2,1), opacity 200ms ease",
            pointerEvents: isOpen ? "auto" : "none",
            visibility: capturing ? "hidden" : undefined,
            // In the deck the open panel must clear the cookie chip (z60–62).
            // Outside the deck the CSS z-index (50) applies.
            zIndex: isOpen && engaged ? 70 : undefined,
          }}
        >
          {/* Keyed so switching stage (categories ↔ form ↔ success) cross-fades
              + slides in, rather than swapping instantly. */}
          <div key={stage} className="fw-stage" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
            {panelContent()}
          </div>
        </div>
      )}

      {/* Trigger button — fades out for the onboarding checklist and while a
          portal pop-up (install / notifications toast) is on screen. */}
      <div
        ref={triggerWrapRef}
        className="feedback-trigger-wrap"
        data-surface={portalToken ? "portal" : undefined}
        data-night={isNight ? "" : undefined}
        aria-hidden={triggerHidden}
        style={{
          zIndex: 40,
          opacity: triggerHidden ? 0 : 1,
          transform: triggerHidden ? "translateY(8px) scale(0.94)" : "translateY(0) scale(1)",
          pointerEvents: triggerHidden ? "none" : "auto",
          transition: "opacity 240ms ease, transform 260ms cubic-bezier(0.16, 1, 0.3, 1)",
          visibility: capturing ? "hidden" : undefined,
          ...(triggerPosition === "left" ? { left: 24, right: "auto" } : {}),
          // Deck mode: pin to the shared corner (overriding the CSS bottom:76px),
          // stack/scale/dim per the store, and spring the swap. The deck never
          // engages while hidden, so these win cleanly over the fade styles above.
          ...(engaged && deckStyle ? {
            bottom: 16, right: 16, left: "auto",
            zIndex: deckStyle.zIndex,
            opacity: deckStyle.opacity,
            transform: deckStyle.transform,
            transformOrigin: "bottom right",
            transition: reducedMotion ? "opacity 180ms ease" : DECK_SPRING,
          } : {}),
        }}
      >
        <button
          ref={triggerRef}
          onClick={() => {
            // In the deck, if this card is behind, the first tap just springs it
            // to the front — it does NOT open the panel. Otherwise, normal toggle.
            if (engaged && deck.front !== "help") { bringToFront("help"); return; }
            isOpen ? close() : open();
          }}
          aria-label="Open help and feedback"
          aria-expanded={isOpen}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: compact ? 0 : 8,
            padding: compact ? "11px" : "10px 16px 10px 12px",
            background: "var(--fw-trigger-bg, rgba(255,255,255,0.82))",
            backdropFilter: "blur(24px) saturate(180%)",
            WebkitBackdropFilter: "blur(24px) saturate(180%)",
            border: "0.5px solid var(--fw-trigger-border, rgba(255,255,255,0.70))",
            borderRadius: 999,
            boxShadow: "0 8px 24px rgba(45,24,16,0.10), 0 1px 0 rgba(255,255,255,0.80) inset",
            cursor: "pointer",
            transition: "padding 250ms ease, gap 250ms ease, box-shadow 200ms ease",
            color: "var(--fw-accent-deep, #FF6B4A)",
            overflow: "hidden",
            whiteSpace: "nowrap",
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 32px rgba(45,24,16,0.16), 0 1px 0 rgba(255,255,255,0.80) inset"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-1px)"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 8px 24px rgba(45,24,16,0.10), 0 1px 0 rgba(255,255,255,0.80) inset"; (e.currentTarget as HTMLButtonElement).style.transform = ""; }}
        >
          <HelpCircle size={18} strokeWidth={1.9} />
          <span style={{
            fontSize: 13,
            fontWeight: 500,
            color: "var(--fw-text, #1f2937)",
            maxWidth: compact ? 0 : 60,
            opacity: compact ? 0 : 1,
            overflow: "hidden",
            transition: "max-width 250ms ease, opacity 200ms ease",
          }}>
            Help
          </span>
        </button>
      </div>

      <style>{`
        .feedback-panel-wrap, .feedback-trigger-wrap {
          --fw-panel-bg: #ffffff;
          --fw-border: rgba(15,23,42,0.10);
          --fw-card-bg: #fafaf9;
          --fw-text: #1f2937;
          --fw-text-muted: #6b7280;
          --fw-text-faint: #9ca3af;
          --fw-input-bg: rgba(255,255,255,0.7);
          --fw-trigger-bg: rgba(255,255,255,0.82);
          --fw-trigger-border: rgba(255,255,255,0.70);
          --fw-accent: var(--agent-coral, #FF8A65);
          --fw-accent-deep: var(--agent-coral-deep, #FF6B4A);
          --fw-accent-rgb: var(--agent-coral-rgb, 255,107,74);
        }
        .feedback-panel-wrap[data-night], .feedback-trigger-wrap[data-night] {
          --fw-panel-bg: #1a2130;
          --fw-border: rgba(255,255,255,0.10);
          --fw-card-bg: rgba(255,255,255,0.045);
          --fw-text: #EAF0F7;
          --fw-text-muted: #9fb0c3;
          --fw-text-faint: #7c8aa0;
          --fw-input-bg: rgba(255,255,255,0.05);
          --fw-trigger-bg: rgba(26,33,48,0.86);
          --fw-trigger-border: rgba(255,255,255,0.14);
        }
        .fw-cat {
          width: 100%; display: flex; align-items: center; gap: 14px; padding: 14px 16px;
          background: var(--fw-card-bg); border: 0.5px solid var(--fw-border); border-radius: 12px;
          cursor: pointer; text-align: left; transition: border-color 150ms ease, transform 90ms ease;
        }
        .fw-cat:hover { border-color: var(--fw-accent-deep); }
        .fw-cat:active { transform: scale(0.99); }
        .fw-cat-icon { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; color: var(--fw-text-muted); transition: color 150ms ease; }
        .fw-cat:hover .fw-cat-icon { color: var(--fw-accent-deep); }
        .fw-cat-body { flex: 1; min-width: 0; display: flex; flex-direction: column; }
        .fw-cat-title { font-size: 14px; font-weight: 600; color: var(--fw-text); }
        .fw-cat-desc { font-size: 12px; color: var(--fw-text-faint); margin-top: 2px; }
        .fw-cat-chev { flex-shrink: 0; display: inline-flex; color: var(--fw-text-faint); transition: transform 150ms ease, color 150ms ease; }
        .fw-cat:hover .fw-cat-chev { transform: translateX(2px); color: var(--fw-accent-deep); }
        .fw-dropzone:hover .fw-cam { color: var(--fw-accent-deep); }
        .fw-stage { animation: fw-stage-in 240ms cubic-bezier(0.22,1,0.36,1) both; }
        @keyframes fw-stage-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) {
          .fw-stage { animation: none; }
          .fw-cat, .fw-cat-icon, .fw-cat-chev, .fw-cam { transition: none; }
        }
      `}</style>
    </>,
    document.body,
  );
}
