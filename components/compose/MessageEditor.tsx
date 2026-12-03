"use client";

// Shared rich-text message editor — ONE writing experience for every place the
// user composes an email (the New-email pop-up AND the chase drawers). Built from
// the chase drawer's editor (the better of the two) so aligning is an UPGRADE,
// not a downgrade: active-state toolbar buttons, plain-text paste, an inline link
// box (not a browser prompt), a placeholder, and strict attachment caps — plus
// the New-email pop-up's two extras folded back in, both OPTIONAL so each host
// shows only what it needs:
//   • the in-body, EDITABLE signature (the host seeds the sign-off + signature
//     block into `valueHtml`; this editor just edits it in place, so you can tweak
//     the sign-off inline — the style chosen by Ellis), and
//   • the AI "Refine" button (shown only when `onRefine` is passed).
//
// Formatting uses execCommand — deprecated but universally supported and the right
// weight for a small inline editor. The server re-sanitises authoritatively on
// send. Icons import from @phosphor-icons/react directly (not the in-flight icon
// shim) so this component is clean to ship on its own.

import { useRef, useEffect, useState, useCallback } from "react";
import { TextB, TextItalic, ListBullets, ListNumbers, LinkSimple, Paperclip, X, IdentificationCard, Check, Stack, ArrowsClockwise } from "@phosphor-icons/react";
import { AnchoredPanel } from "@/components/ui/Popover";
import type { SignatureStyleKey, SignatureStyleOption } from "@/lib/email/signature-options";
import { isHtmlEmpty } from "@/lib/chase/rich-text";
import { DictationMic } from "@/components/dictation/DictationMic";
import { useContentEditableDictation } from "@/components/dictation/useDictation";

export type SigStyle = SignatureStyleKey;
export type MessageAttachment = { id: string; file: File };

// 10MB per file, 20MB total (SendGrid caps ~30MB; leave headroom for encoding).
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function ToolButton({
  active, disabled, title, onMouseDown, children,
}: {
  active?: boolean;
  disabled?: boolean;
  title: string;
  onMouseDown: (e: React.MouseEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className="msge-tool-btn"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={onMouseDown}
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        width: 30, height: 30, border: "none",
        // Darker default (text-secondary, not muted) so the icons read clearly on
        // every surface; coral when active. Hover circle comes from CSS below.
        color: active ? "var(--agent-coral-deep)" : "var(--agent-text-secondary)",
        cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.4 : 1,
        transition: "color 120ms, background 120ms, transform 120ms",
      }}
    >
      {children}
    </button>
  );
}

export function MessageEditor({
  valueHtml,
  onChangeHtml,
  placeholder,
  attachments,
  onAttachmentsChange,
  charCount,
  sigStyle,
  onSigStyleChange,
  sigOptions,
  onRefine,
  refining = false,
  label = "Message",
  onTemplates,
  templatesOpen = false,
  onRegenerate,
  regenerating = false,
  dictationAppendBeforeSelector,
  eyebrowActions,
}: {
  valueHtml: string;
  onChangeHtml: (html: string) => void;
  placeholder: string;
  attachments: MessageAttachment[];
  onAttachmentsChange: (next: MessageAttachment[]) => void;
  charCount: number;
  // ── Eyebrow row (above the editor) ──────────────────────────────────────────
  // The canonical New-email arrangement: label on the left; templates, mic and
  // (chase only) a regenerate refresh on the right. All optional except the mic,
  // so each host shows only what it has; the toolbar below stays identical.
  label?: string;
  onTemplates?: () => void;      // templates button (Stack icon). Absent -> hidden.
  templatesOpen?: boolean;       // reflects the picker's open state in the icon.
  onRegenerate?: () => void;     // chase "Regenerate" as a refresh icon, far right.
  regenerating?: boolean;
  // Optional signature-style control. Absent → no icon. The host swaps the
  // in-body signature block when this fires (same contract both composers use).
  sigStyle?: SigStyle;
  onSigStyleChange?: (s: SigStyle) => void;
  // The style options for this file (Basic / Logo / Image / Custom). The picker
  // shows only when there's more than one.
  sigOptions?: SignatureStyleOption[];
  // Optional AI "Refine" — neatens the current text in the user's voice. Shown
  // only when the host passes it (the New-email pop-up does; chase drafts from a
  // tone instead, so they don't). Keeps the toolbar identical everywhere else.
  onRefine?: () => void;
  refining?: boolean;
  // Optional: keep dictation in the body ABOVE a given selector (e.g. the
  // signature block) when the editor isn't focused, instead of landing at the
  // very end. The New-email host passes its signature anchor here.
  dictationAppendBeforeSelector?: string;
  // Optional host actions rendered in the eyebrow row, just LEFT of the tool
  // buttons (with a hairline divider). The chain composer puts its "Share our
  // latest" / "Full chain email" text actions here.
  eyebrowActions?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sigAnchorRef = useRef<HTMLDivElement>(null);
  const lastEmitted = useRef<string | null>(null);
  // Voice typing — streams into the body at the caret. Hidden where the browser
  // has no SpeechRecognition.
  const dictation = useContentEditableDictation(ref, dictationAppendBeforeSelector ? { appendBeforeSelector: dictationAppendBeforeSelector } : undefined);
  const [active, setActive] = useState({ bold: false, italic: false, ul: false, ol: false });
  const [sigMenuOpen, setSigMenuOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [attachError, setAttachError] = useState<string | null>(null);

  // Push external value changes (seeded signature, AI generate / refine) into the
  // editor without clobbering the caret while the agent types. Only reset
  // innerHTML when the incoming value differs from what we last emitted ourselves.
  useEffect(() => {
    const el = ref.current;
    if (el && valueHtml !== lastEmitted.current && valueHtml !== el.innerHTML) {
      el.innerHTML = valueHtml;
    }
  }, [valueHtml]);

  const emit = useCallback(() => {
    const html = ref.current?.innerHTML ?? "";
    lastEmitted.current = html;
    onChangeHtml(html);
  }, [onChangeHtml]);

  const refreshActive = useCallback(() => {
    if (typeof document === "undefined") return;
    // Only reflect state while the editor holds the selection.
    if (ref.current && document.activeElement !== ref.current) return;
    try {
      setActive({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        ul: document.queryCommandState("insertUnorderedList"),
        ol: document.queryCommandState("insertOrderedList"),
      });
    } catch {
      // queryCommandState throws in some engines when nothing is focused.
    }
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", refreshActive);
    return () => document.removeEventListener("selectionchange", refreshActive);
  }, [refreshActive]);

  const exec = (command: string, value?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, value);
    emit();
    refreshActive();
  };

  // mousedown + preventDefault keeps the editor's selection while the button is
  // pressed (a click would blur it first, losing the range).
  const toolMouseDown = (command: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    exec(command);
  };

  const applyLink = () => {
    const raw = linkUrl.trim();
    if (raw) {
      const url = /^(https?:|mailto:|tel:)/i.test(raw) ? raw : `https://${raw}`;
      exec("createLink", url);
    }
    setLinkOpen(false);
    setLinkUrl("");
  };

  const addFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setAttachError(null);
    const next = [...attachments];
    let total = next.reduce((sum, a) => sum + a.file.size, 0);
    for (const f of Array.from(files)) {
      if (f.size > MAX_FILE_BYTES) { setAttachError(`${f.name} is over 10MB.`); continue; }
      if (total + f.size > MAX_TOTAL_BYTES) { setAttachError("Attachments are over the 20MB total."); break; }
      if (next.some((a) => a.file.name === f.name && a.file.size === f.size)) continue;
      next.push({ id: `${f.name}-${f.size}-${next.length}`, file: f });
      total += f.size;
    }
    onAttachmentsChange(next);
    if (fileRef.current) fileRef.current.value = "";
  };

  const removeFile = (id: string) => onAttachmentsChange(attachments.filter((a) => a.id !== id));

  const showPlaceholder = isHtmlEmpty(valueHtml);

  return (
    <div>
      <style>{`
        /* Canonical icon-button hover circle (mirrors .agent-icon-btn) on the
           toolbar + eyebrow tool buttons. */
        .msge-tool-btn{background:transparent;border-radius:50%;}
        .msge-tool-btn:hover:not(:disabled){background:var(--agent-hover-shade);color:var(--agent-text-primary);}
        .msge-tool-btn:active:not(:disabled){transform:scale(0.92);}
        /* Refine: ghost button with coral text (was solid flat coral). */
        .msge-refine{background:transparent;color:var(--agent-coral-deep,#FF6B4A);border:1px solid var(--agent-coral,#FF8A65);}
        .msge-refine:hover:not(:disabled){background:color-mix(in srgb, var(--agent-coral,#FF8A65) 12%, transparent);}
      `}</style>
      {/* Eyebrow: label + templates / mic / (i) / regenerate. Sits ABOVE the
          editor (the New-email arrangement), so it reads the same in both
          composers. Mic lives here now, not in the toolbar below. */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: "var(--agent-text-primary)" }}>{label}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
          {eyebrowActions && (
            <>
              <span style={{ display: "inline-flex", alignItems: "center" }}>{eyebrowActions}</span>
              <span aria-hidden style={{ width: 1, height: 16, background: "var(--agent-border-subtle)", margin: "0 8px" }} />
            </>
          )}
          {onTemplates && (
            <ToolButton title="Email templates" active={templatesOpen} onMouseDown={(e) => { e.preventDefault(); onTemplates(); }}>
              <Stack size={16} weight={templatesOpen ? "fill" : "regular"} />
            </ToolButton>
          )}
          <DictationMic controls={dictation} size={17} />
          {/* Regenerate (chase) as a refresh icon, furthest right. */}
          {onRegenerate && (
            <ToolButton title="Regenerate" disabled={regenerating} onMouseDown={(e) => { e.preventDefault(); if (!regenerating) onRegenerate(); }}>
              <ArrowsClockwise size={16} weight="regular" />
            </ToolButton>
          )}
        </span>
      </div>

      {/* Editor */}
      <div style={{ position: "relative" }}>
        {showPlaceholder && (
          <div aria-hidden style={{ position: "absolute", top: 12, left: 14, fontSize: 13, lineHeight: 1.6, color: "var(--agent-text-muted)", pointerEvents: "none" }}>
            {placeholder}
          </div>
        )}
        <div
          ref={ref}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Message"
          onInput={emit}
          onKeyUp={refreshActive}
          onMouseUp={refreshActive}
          onFocus={() => { try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch { /* unsupported browser */ } refreshActive(); }}
          onPaste={(e) => {
            // Coerce to plain text so nothing messy enters the HTML.
            e.preventDefault();
            const text = e.clipboardData.getData("text/plain");
            document.execCommand("insertText", false, text);
            emit();
          }}
          className="msge-editor agent-focus"
          style={{
            minHeight: 150, boxSizing: "border-box",
            padding: "12px 14px", borderRadius: "12px 12px 0 0", fontSize: 13, lineHeight: 1.6,
            border: "0.5px solid var(--agent-border-subtle)", borderBottom: "none", outline: "none",
            background: "var(--agent-surface-glass)", color: "var(--agent-text-primary)",
            overflowY: "auto",
          }}
        />
      </div>

      {/* Toolbar */}
      <div style={{
        display: "flex", alignItems: "center", gap: 2,
        padding: "5px 8px", borderRadius: "0 0 12px 12px",
        border: "0.5px solid var(--agent-border-subtle)", borderTop: "0.5px solid var(--agent-border-subtle)",
        background: "var(--agent-surface-glass)",
      }}>
        <ToolButton title="Bold" active={active.bold} onMouseDown={toolMouseDown("bold")}>
          <TextB size={16} weight={active.bold ? "bold" : "regular"} />
        </ToolButton>
        <ToolButton title="Italic" active={active.italic} onMouseDown={toolMouseDown("italic")}>
          <TextItalic size={16} weight={active.italic ? "bold" : "regular"} />
        </ToolButton>
        <ToolButton title="Bulleted list" active={active.ul} onMouseDown={toolMouseDown("insertUnorderedList")}>
          <ListBullets size={16} weight={active.ul ? "bold" : "regular"} />
        </ToolButton>
        <ToolButton title="Numbered list" active={active.ol} onMouseDown={toolMouseDown("insertOrderedList")}>
          <ListNumbers size={16} weight={active.ol ? "bold" : "regular"} />
        </ToolButton>
        <ToolButton title="Add link" active={linkOpen} onMouseDown={(e) => { e.preventDefault(); setLinkOpen((v) => !v); }}>
          <LinkSimple size={16} weight={linkOpen ? "bold" : "regular"} />
        </ToolButton>
        <ToolButton title="Attach a file" onMouseDown={(e) => { e.preventDefault(); fileRef.current?.click(); }}>
          <Paperclip size={16} weight="regular" />
        </ToolButton>
        <input ref={fileRef} type="file" multiple style={{ display: "none" }} onChange={(e) => addFiles(e.target.files)} />

        {onSigStyleChange && (sigOptions?.length ?? 0) > 1 && (
          <>
            <span style={{ width: 1, height: 18, background: "var(--agent-border-subtle)", margin: "0 4px" }} />
            <div ref={sigAnchorRef} style={{ position: "relative" }}>
              <ToolButton title="Signature style" active={sigMenuOpen} onMouseDown={(e) => { e.preventDefault(); setSigMenuOpen((v) => !v); }}>
                <IdentificationCard size={17} weight={sigMenuOpen ? "fill" : "regular"} />
              </ToolButton>
              {/* Smart-positioned panel (flips + shifts to stay on-screen), so it's
                  never clipped off the edge of a narrow drawer. */}
              <AnchoredPanel anchorRef={sigAnchorRef} open={sigMenuOpen} onClose={() => setSigMenuOpen(false)} placement="top-start" bare>
                <div style={{
                  minWidth: 196,
                  background: "var(--agent-surface-elevated)", border: "0.5px solid var(--agent-border-default)",
                  borderRadius: 12, boxShadow: "0 14px 34px -16px rgba(0,0,0,0.5)", padding: 6,
                }}>
                  <p style={{ margin: 0, padding: "4px 8px 6px", fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--agent-text-muted)" }}>Signature style</p>
                  {(sigOptions ?? []).map((s) => {
                    const selected = sigStyle === s.key;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        onMouseDown={(e) => { e.preventDefault(); onSigStyleChange(s.key); setSigMenuOpen(false); }}
                        className="msge-sig-opt"
                        style={{
                          display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left",
                          background: "transparent", border: `1px solid ${selected ? "var(--agent-coral-deep)" : "transparent"}`,
                          borderRadius: 9, padding: "8px 10px", cursor: "pointer",
                        }}
                      >
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "var(--agent-text-primary)" }}>{s.label}</span>
                          <span style={{ display: "block", fontSize: 10.5, color: "var(--agent-text-muted)", marginTop: 1 }}>{s.sub}</span>
                        </span>
                        {selected && <Check size={13} weight="bold" style={{ color: "var(--agent-coral-deep)", flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                </div>
              </AnchoredPanel>
            </div>
          </>
        )}

        {/* Refine + char count sit at the right. Refine only when the host wants it. */}
        <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 10 }}>
          {onRefine && (
            <button
              type="button"
              onMouseDown={(e) => { e.preventDefault(); if (!refining) onRefine(); }}
              disabled={refining}
              className="msge-refine"
              style={{
                display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 12px",
                fontSize: 12, fontWeight: 650, borderRadius: 8,
                cursor: refining ? "default" : "pointer", opacity: refining ? 0.7 : 1,
                // Colours (ghost + coral text + coral border) live in .msge-refine.
                transition: "background 120ms",
              }}
            >
              {refining ? "Refining…" : "Refine"}
            </button>
          )}
          <span style={{ fontSize: 11, color: "var(--agent-text-tertiary)", paddingRight: 4, whiteSpace: "nowrap" }}>
            {charCount} characters
          </span>
        </span>
      </div>

      {/* Link entry — inline box, not a browser prompt */}
      {linkOpen && (
        <div className="agent-reveal-in" style={{ display: "flex", gap: 6, marginTop: 8 }}>
          <input
            autoFocus
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyLink(); } if (e.key === "Escape") { setLinkOpen(false); setLinkUrl(""); } }}
            placeholder="Paste or type a link, then Enter"
            className="agent-focus"
            style={{ flex: 1, boxSizing: "border-box", padding: "8px 12px", borderRadius: 10, fontSize: 12.5, border: "0.5px solid var(--agent-border-subtle)", outline: "none", background: "var(--agent-surface-glass)", color: "var(--agent-text-primary)" }}
          />
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyLink(); }}
            style={{ padding: "8px 14px", borderRadius: 10, fontSize: 12, fontWeight: 700, border: "none", background: "var(--agent-coral-deep)", color: "white", cursor: "pointer" }}
          >
            Add
          </button>
        </div>
      )}

      {/* Attachment chips */}
      {attachments.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
          {attachments.map((a) => (
            <span key={a.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 8px 5px 10px", borderRadius: 9, background: "var(--agent-surface-glass)", border: "0.5px solid var(--agent-border-subtle)", fontSize: 11.5, color: "var(--agent-text-primary)", maxWidth: "100%" }}>
              <Paperclip size={12} weight="bold" style={{ color: "var(--agent-text-muted)", flexShrink: 0 }} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 150 }}>{a.file.name}</span>
              <span style={{ color: "var(--agent-text-tertiary)", flexShrink: 0 }}>{formatBytes(a.file.size)}</span>
              <button type="button" aria-label={`Remove ${a.file.name}`} onClick={() => removeFile(a.id)} style={{ display: "inline-flex", background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--agent-text-muted)", flexShrink: 0 }}>
                <X size={12} weight="bold" />
              </button>
            </span>
          ))}
        </div>
      )}
      {attachError && (
        <p style={{ margin: "6px 0 0", fontSize: 11, color: "#dc2626" }}>{attachError}</p>
      )}
    </div>
  );
}
