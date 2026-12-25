"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronRight, X } from "lucide-react";
import "./install-invitation.css";
import { HomeArtwork } from "./HomeArtwork";
import { Bell, Check } from "lucide-react";

function Mark() {
  return <span className="ai-mark" aria-hidden="true" />;
}

const steps = [
  [
    "Open Share in Safari",
    "Tap the square with the up arrow. If it’s hidden, open Safari’s page menu and choose Share.",
  ],
  [
    "Choose Add to Home Screen",
    "Scroll down the share menu. If the option is missing, tap Edit Actions and add it there.",
  ],
  [
    "Tap Add",
    "Leave Open as Web App switched on if shown. Open Sales Progressor from your Home Screen to go straight to your Hub.",
  ],
];

function Example({ step, client }: { step: number; client?: boolean }) {
  return (
    <div className="ai-stage" aria-hidden="true">
      <div className="ai-scene" key={step}>
        {step === 0 ? (
          <>
            <div className="ai-share-label">Share</div>
            <div className="ai-toolbar">
              <span className="ai-press">
                <svg width="25" height="25" viewBox="0 0 24 24">
                  <path d="M8.4 8.6H6.8Q4.3 8.6 4.3 11.1V19Q4.3 21.5 6.8 21.5H17.2Q19.7 21.5 19.7 19V11.1Q19.7 8.6 17.2 8.6H15.6" />
                  <path className="ai-arrow" d="M12 14V2.1m-3.7 3.7L12 2.1l3.7 3.7" />
                </svg>
              </span>
              <svg width="22" height="22" viewBox="0 0 24 24">
                <path d="M17.5 5.4A8.6 8.6 0 1 0 20.5 12M17.5 1v4.6h-4.6" />
              </svg>
              <svg width="23" height="23" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9.8" />
                <path d="m17 7-3.2 6.8L7 17l3.2-6.8Z" />
                <path fill="currentColor" d="m17 7-3.2 6.8-3.6-3.6Z" />
              </svg>
            </div>
          </>
        ) : step === 1 ? (
          <div className="ai-menu">
            <div className="ai-row">
              Copy
              <svg width="20" height="20" viewBox="0 0 24 24">
                <rect x="8" y="7" width="12" height="15" rx="2.8" />
                <path d="M5 17q-2 0-2-2V5q0-3 3-3h7q2 0 2 2" />
              </svg>
            </div>
            <div className="ai-row ai-highlight ai-press">
              Add to Home Screen
              <svg width="21" height="21" viewBox="0 0 24 24">
                <rect x="2.5" y="2.5" width="19" height="19" rx="4.8" />
                <path d="M7.5 12h9M12 7.5v9" />
              </svg>
            </div>
            <div className="ai-row">Edit Actions</div>
          </div>
        ) : (
          <>
            <div className="ai-card">
              <div className="ai-row">
                {client ? <span className="ai-portal-icon" /> : <Mark />}
                {client ? "My Property" : "Sales Progressor"}
                <b className="ai-press">Add</b>
              </div>
              <div className="ai-row">
                Open as Web App
                <i />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function Guide({ close, done, client }: { close: () => void; done: () => void; client?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const start = useRef<number | null>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector("h2")?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="ai-install ai-guide"
      aria-labelledby="ai-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="ai-inside">
        <header>
          <h2 tabIndex={-1} style={{ outline: "none" }} id="ai-title">
            Add to Home Screen
          </h2>
          <button type="button" className="ai-x" onClick={close} aria-label="Close instructions">
            <X size={17} />
          </button>
        </header>
        <div
          onTouchStart={(e) => {
            start.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (start.current === null) return;
            const dx = e.changedTouches[0].clientX - start.current;
            if (Math.abs(dx) > 45) setStep(Math.max(0, Math.min(2, step - Math.sign(dx))));
            start.current = null;
          }}
        >
          <Example step={step} client={client} />
          <div className="ai-steps">
            {steps.map(([label, detail], index) => (
              <button type="button" key={label} aria-expanded={step === index} onClick={() => setStep(index)}>
                <span>{index + 1}</span>
                <strong>{label}</strong>
                <div aria-hidden={index !== step}>
                  <small>
                    {client && index === 2
                      ? "Leave Open as Web App switched on if shown. Open My Property from your Home Screen to choose whether to receive updates."
                      : detail}
                  </small>
                </div>
              </button>
            ))}
          </div>
        </div>
        <footer>
          <div aria-label={`Step ${step + 1} of 3`} role="status">
            {steps.map(([label], i) => (
              <i key={label} data-current={step === i} />
            ))}
          </div>
          <button type="button" className="ai-next" onClick={() => (step === 2 ? done() : setStep(step + 1))}>
            {step === 2 ? (
              "Got it"
            ) : (
              <>
                Next <ArrowRight size={16} />
              </>
            )}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

// Only for the forced Android preview. Real installations use the browser prompt.
function AndroidPreview({ close, done, client }: { close: () => void; done: () => void; client?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector("h2")?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="ai-install ai-android"
      aria-labelledby="ai-android-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="ai-inside">
        <small>Android preview · No app will be installed</small>
        <h2 tabIndex={-1} style={{ outline: "none" }} id="ai-android-title">
          Install app?
        </h2>
        <div className="ai-app">
          {client ? (
            <>
              <span className="ai-portal-icon" />
              My Property
            </>
          ) : (
            <>
              <Mark />
              Sales Progressor
            </>
          )}
        </div>
        <footer>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="button" className="ai-press" onClick={done}>
            Install
          </button>
        </footer>
      </div>
    </dialog>
  );
}
export function InstallInvitation({
  ios,
  open,
  onOpen,
  onDismiss,
  onClose,
  client,
}: {
  client?: boolean;
  ios: boolean;
  open: boolean;
  onOpen: () => void;
  onDismiss: () => void;
  onClose: () => void;
}) {
  return (
    <>
      <aside className="ai-install ai-invite" hidden={open || client}>
        <button
          type="button"
          onClick={onOpen}
          className="ai-launch"
          aria-haspopup={ios ? "dialog" : undefined}
        >
          <Mark />
          <span>
            <strong>{ios ? "Add to Home Screen" : "Install Sales Progressor"}</strong>
            <small>Open your Hub in one tap</small>
          </span>
          <ChevronRight size={18} />
        </button>
        <button type="button" className="ai-x" onClick={onDismiss} aria-label="Dismiss install prompt">
          <X size={16} />
        </button>
      </aside>
      {open &&
        (ios ? (
          <Guide close={onClose} done={onDismiss} />
        ) : (
          <AndroidPreview client={client} close={onClose} done={onDismiss} />
        ))}
    </>
  );
}

export type HomeFile = { saleWord: string; addressShort: string; photoUrl?: string | null };
export type AlertStatus = "idle" | "asking" | "denied" | "error" | "offline" | "enabled" | "unavailable";

export function MoveInvitation({
  file,
  variant,
  push,
  status,
  dismiss,
  proceed,
  ios,
}: {
  file?: HomeFile;
  variant: string;
  push: boolean;
  status: AlertStatus;
  dismiss: () => void;
  proceed: () => void;
  ios: boolean;
}) {
  const sale = file?.saleWord === "sale";
  const near = variant === "A3" || variant === "B2";
  const fresh = variant === "A_UPD";
  const heading = !file
    ? "Stay ahead of your sales"
    : near
      ? "Exchange is getting close"
      : push
        ? sale
          ? "Follow your sale"
          : "Follow your purchase"
        : fresh
          ? "Catch the next update"
          : sale
            ? "Keep your sale close"
            : "Your new home, one tap away";
  const body = !file
    ? "Get the alerts you choose in Settings, even with your Hub closed."
    : push
      ? `Get a notification when your ${file.saleWord} moves forward or needs your attention.`
      : `Add My Property to your Home Screen to follow your ${sale ? "sale" : "purchase"} and turn on alerts.`;
  const busy = status === "asking";
  const complete =
    status === "offline" || status === "unavailable" || status === "enabled" || status === "denied";
  const message =
    status === "offline"
      ? "Notifications aren’t available right now. Please check back later."
      : status === "unavailable"
        ? "Open this page in your usual browser. In its menu, choose Install or Add to Home Screen if available."
        : status === "error"
          ? "We couldn’t save this choice. Please try again."
          : status === "denied"
            ? "Alerts are off. You can change notification permissions in your device settings."
            : status === "enabled"
              ? "You’ll receive updates on this device."
              : body;
  return (
    <aside
      className={`ai-install ai-invite ai-move ${file ? "ai-client" : ""}`}
      aria-label={push ? "Notifications" : "Home Screen"}
    >
      <div className="ai-view">
        {file && <HomeArtwork photo={file.photoUrl} />}
        {push ? (
          <div className="ai-notice" aria-hidden="true">
            {file ? <span className="ai-portal-icon" /> : <Mark />}
            <span>
              <strong>{file?.addressShort || "Sales Progressor"}</strong>
              <small>
                {file ? "There’s a new update on your " + file.saleWord : "A sale has been assigned to you"}
              </small>
            </span>
            <Bell size={17} />
          </div>
        ) : (
          <div className="ai-address">
            <span className="ai-portal-icon" />
            <strong>{file?.addressShort || "My Property"}</strong>
          </div>
        )}
        {push && <span className="ai-example">Example</span>}
      </div>
      <div className="ai-copy">
        <h2>
          {status === "enabled"
            ? "Notifications are on"
            : status === "denied"
              ? "Notifications are off"
              : heading}
        </h2>
        <p role="status">{message}</p>
        <footer>
          <button disabled={busy} onClick={dismiss}>
            {complete ? "Close" : "Not now"}
          </button>
          {!complete && (
            <button disabled={busy} className="ai-next" onClick={proceed}>
              {busy
                ? "Setting up…"
                : status === "error"
                  ? "Try again"
                  : push
                    ? "Turn on alerts"
                    : ios
                      ? "Show me how"
                      : "Install"}
              {!busy && <ArrowRight size={16} />}
            </button>
          )}
          {status === "enabled" && <Check size={22} />}
        </footer>
      </div>
    </aside>
  );
}
