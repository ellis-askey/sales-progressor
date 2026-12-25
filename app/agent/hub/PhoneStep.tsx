"use client";
import { useRef, useState } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { LabelInput } from "@/components/ui/LabelInput";
import { Button } from "@/components/arc/button/button";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { normalizePhone } from "@/lib/utils";
import { addProfilePhone } from "@/app/actions/profile";

export function PhoneStep({
  preview=false,
  saved,
  complete,
}: {
  preview?:boolean;
  saved: boolean;
  complete: () => void;
}) {
  const [expanded, expand] = useState(false);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const feedback = useShellFeedback();
  const open = expanded && !saved;
  function close() {
    expand(false);
    setError("");
    trigger.current?.focus();
  }
  async function submit() {
    if (busy || saved) return;
    setBusy(true);
    setError("");
    try {
      const result = preview
        ? {error:/^\+?[0-9 ().-]+$/.test(phone.trim()) && /^\d{7,15}$/.test(phone.replace(/\D/g,"")) ? null : "Check the number, including the area or country code."}
        : await addProfilePhone(phone);
      if (result.error) {
        setError(result.error);
        return;
      }
      close();
      complete();
      if(!preview) window.dispatchEvent(
        new CustomEvent("sp_onboarding_step", { detail: { hasPhone: true } }),
      );
      feedback.publish({ kind: "success", title: "Phone number saved" });
    } catch {
      setError("Couldn’t save your phone number. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="hwelcome-phone">
      <button
        type="button"
        className="hwelcome-step"
        ref={trigger}
        aria-expanded={open}
        aria-disabled={saved || busy}
        aria-controls="hub-phone"
        onClick={() => {
          if (!busy && !saved) {
            if (open) close();
            else expand(true);
          }
        }}
      >
        <svg
          width="19"
          height="19"
          viewBox="0 0 20 20"
          aria-hidden="true"
          className="hwelcome-tick"
          data-done={saved}
        >
          <circle cx="10" cy="10" r="8" />
          <path d="M6 10l2.6 2.7L14 7.3" />
        </svg>
        <span>{saved ? "Phone number added" : "Add your phone number"}</span>
        {!saved && <CaretDown size={14} />}
      </button>
      <div
        id="hub-phone"
        className="hwelcome-fold"
        inert={!open}
        data-open={open}
      >
        <div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !busy) close();
            }}
          >
            <LabelInput
              key={String(open)}
              autoFocus={open}
              fullWidth
              size="app"
              type="tel"
              autoComplete="tel"
              label="Phone number"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setError("");
              }}
              onBlur={() => setPhone(normalizePhone)}
              invalid={!!error}
              required
            />
            {error && <small role="alert">{error}</small>}
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={close}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={busy || !phone.trim()}
              >
                {busy ? "Saving…" : "Save number"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
