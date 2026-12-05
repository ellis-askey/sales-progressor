"use client";

// Add a client's email from the reminders card, when autopilot couldn't chase
// them ("No email on file for the client"). Mirrors the add-solicitor modal's
// shell. The affordance knows the side, so the contact picker is a dropdown of
// that side's contacts (same shape as the chase card's recipient picker); the
// email is written onto the EXISTING contact, so we never create a duplicate.

import { useState, useRef, useEffect } from "react";
import { CheckCircle, CaretDown, Check } from "@phosphor-icons/react";
import type { CSSProperties } from "react";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { ScrollFade } from "@/components/ui/ScrollFade";
import { buttonClasses } from "@/components/arc/button/button";
import { SavingPulse } from "@/components/ui/SavingPulse";
import { ContactAvatar } from "@/components/ui/Avatar";
import { saveContactEmailAction } from "@/app/actions/transactions";

type SideContact = { id: string; name: string; roleType: string; email: string | null };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AddClientEmailModal({
  contacts,
  isBuyer,
  onClose,
  onSaved,
}: {
  contacts: SideContact[];
  isBuyer: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  // Default to the first contact that's missing an email (the one blocking the
  // chase), else the first on the side.
  const initialId = (contacts.find((c) => !c.email) ?? contacts[0])?.id ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const selected = contacts.find((c) => c.id === selectedId) ?? null;

  const [email, setEmail] = useState(selected?.email ?? "");
  const [touched, setTouched] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const emailValid = EMAIL_RE.test(email.trim());

  // Switching contact loads their current email (usually blank — that's the point).
  function pick(id: string) {
    setSelectedId(id);
    setEmail(contacts.find((c) => c.id === id)?.email ?? "");
    setError(null);
    setMenuOpen(false);
  }

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!selected) { setError("Choose a client first."); return; }
    if (!emailValid) { setError("That email address doesn't look right"); return; }
    setSaving(true);
    setError(null);
    try {
      await saveContactEmailAction(selected.id, email);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save. Try again.");
      setSaving(false);
    }
  }

  const multiple = contacts.length > 1;

  return (
    <GlassDrawer
      open={true}
      onClose={onClose}
      mode="modal"
      zLayer="deep"
      dismissOnBackdrop={false}
      title="Add client email"
      subtitle={`So we can chase the ${isBuyer ? "buyer" : "seller"} by email and switch this back to autopilot.`}
      footer={
        <>
          <button type="button" onClick={onClose} className={buttonClasses({ variant: "secondary", size: "md" })}>Cancel</button>
          <button
            type="submit"
            form="add-client-email-form"
            disabled={!selected || !emailValid || saving}
            className={buttonClasses({ variant: "primary", size: "md", className: "flex-1" })}
            style={{ ["--foreground"]: "#FF6B4A", ["--background"]: "#ffffff" } as CSSProperties}
          >
            {saving ? <SavingPulse label="Saving…" tone="muted" /> : "Save email"}
          </button>
        </>
      }
    >
        <form id="add-client-email-form" onSubmit={handleSubmit}>
            <div className="space-y-5">
              {/* Client picker — avatar + name; a dropdown when the side has more
                  than one contact, otherwise a static row. */}
              <div ref={menuRef} style={{ position: "relative" }}>
                <label className="text-xs font-semibold text-slate-900/65 mb-1.5 block">Client</label>
                <button
                  type="button"
                  onClick={() => multiple && setMenuOpen((o) => !o)}
                  aria-haspopup={multiple ? "listbox" : undefined}
                  aria-expanded={multiple ? menuOpen : undefined}
                  className="ace-picker w-full"
                  style={{ cursor: multiple ? "pointer" : "default" }}
                >
                  {selected ? (
                    <>
                      <ContactAvatar contact={{ name: selected.name, roleType: selected.roleType }} size={34} />
                      <span style={{ flex: 1, minWidth: 0, textAlign: "left", fontSize: 14, fontWeight: 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {selected.name}
                      </span>
                    </>
                  ) : (
                    <span style={{ flex: 1, textAlign: "left", fontSize: 14, color: "var(--agent-text-muted)" }}>Choose a client</span>
                  )}
                  {multiple && <CaretDown size={15} weight="bold" style={{ color: "var(--agent-text-muted)", flexShrink: 0 }} />}
                </button>

                {menuOpen && multiple && (
                  <div role="listbox" className="ace-menu">
                    <ScrollFade maxHeight={212}>
                    {contacts.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        role="option"
                        aria-selected={c.id === selectedId}
                        onClick={() => pick(c.id)}
                        className="ace-option"
                      >
                        <ContactAvatar contact={{ name: c.name, roleType: c.roleType }} size={28} />
                        <span style={{ flex: 1, minWidth: 0, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {c.name}
                          {c.email && <span style={{ color: "var(--agent-text-muted)", fontWeight: 400 }}> · has email</span>}
                        </span>
                        {c.id === selectedId && <Check size={14} weight="bold" style={{ color: "var(--agent-coral-deep)", flexShrink: 0 }} />}
                      </button>
                    ))}
                    </ScrollFade>
                  </div>
                )}
              </div>

              {/* Email */}
              <div>
                <label className="flex items-center text-xs font-semibold text-slate-900/65 mb-1.5">
                  Email address
                  {emailValid
                    ? <CheckCircle size={13} weight="fill" color="#059669" style={{ marginLeft: 4, flexShrink: 0 }} />
                    : touched && !emailValid
                      ? <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--agent-coral-deep)", display: "inline-block", marginLeft: 4, flexShrink: 0 }} />
                      : null}
                </label>
                <input
                  type="text"
                  inputMode="email"
                  autoFocus
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(null); }}
                  onBlur={() => { setTouched(true); setEmail((v) => v.trim().toLowerCase()); }}
                  placeholder="e.g. jamie@email.co.uk"
                  className={`glass-input agent-focus w-full px-3 py-2.5 text-sm${touched && !emailValid ? " agent-input-error" : ""}`}
                />
              </div>

              {error && <p className="agent-helper-error" style={{ fontSize: 12 }}>{error}</p>}
            </div>
        </form>

      <style jsx global>{`
        .ace-picker {
          display: flex; align-items: center; gap: 10px;
          padding: 8px 12px; border-radius: 12px;
          background: var(--agent-surface-glass, rgba(255,255,255,0.5));
          border: 1px solid var(--agent-border-default, rgba(0,0,0,0.1));
          transition: border-color 140ms;
        }
        .ace-picker:hover { border-color: var(--agent-coral); }
        .ace-menu {
          position: absolute; z-index: 30; left: 0; right: 0; top: calc(100% + 4px);
          background: var(--agent-surface-raised, #fff);
          border: 1px solid var(--agent-border-default, rgba(0,0,0,0.1));
          border-radius: 12px; padding: 4px; overflow: hidden;
          box-shadow: 0 8px 28px rgba(0,0,0,0.14);
        }
        .ace-option {
          display: flex; align-items: center; gap: 10px; width: 100%;
          padding: 7px 8px; border-radius: 8px; font-size: 13.5px; font-weight: 600;
          color: var(--agent-text-primary); background: none; border: none; cursor: pointer;
          transition: background 120ms;
        }
        .ace-option:hover { background: var(--agent-hover-tint, rgba(0,0,0,0.04)); }
      `}</style>
    </GlassDrawer>
  );
}
