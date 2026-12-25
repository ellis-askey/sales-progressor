"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { AuthFrame, Feedback, Tick, coral, primary } from "./AuthFrame";
import { LabelInput } from "@/components/ui/LabelInput";
import { Button } from "@/components/arc/button/button";
import { PasswordStrength } from "./PasswordStrength";

export function Recovery({
  preview,
  reset,
}: {
  preview?: string;
  reset?: { email: string; token: string; invalid: boolean };
}) {
  const [mode, setMode] = useState(
    preview === "Resend"
      ? "Sent"
      : preview === "Mismatch" || preview === "Password rejected" || preview === "Update failed"
        ? "Reset"
        : preview === "Connection lost"
          ? "Request"
          : preview || (!reset ? "Request" : reset.invalid ? "Expired" : "Reset"),
  );
  const [email, setEmail] = useState(reset?.email || (preview ? "alex@example.com" : ""));
  const [password, setPassword] = useState(preview === "Mismatch" ? "Example only 3!" : "");
  const [confirm, setConfirm] = useState(preview === "Mismatch" ? "Example only 4!" : "");
  const [passwordError, setPasswordError] = useState(
    preview === "Password rejected"
      ? "That password has appeared in a known data breach. Please choose another."
      : "",
  );
  const [mismatch, setMismatch] = useState(preview === "Mismatch");
  const [error, setError] = useState(
    preview === "Connection lost" || preview === "Update failed" ? "Couldn’t connect. Please try again." : "",
  );
  const [busy, setBusy] = useState(false);
  const [seconds, count] = useState(preview === "Sent" ? 5 : 0);
  const [recipient, setRecipient] = useState(preview ? "alex@example.com" : "");
  const waiting = seconds > 0 && recipient === email.trim().toLowerCase();
  const [revision, replay] = useState(0);
  useEffect(() => {
    if (preview || reset) return;
    try {
      setEmail(sessionStorage.getItem("tsp-auth-email") || "");
      sessionStorage.removeItem("tsp-auth-email");
    } catch {}
  }, [preview, reset]);
  useEffect(() => {
    if (seconds <= 0) return;
    const id = setTimeout(() => count(seconds - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);
  async function send() {
    if (busy || waiting) return;
    setBusy(true);
    setError("");
    try {
      if (!preview) {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim() }),
        });
        if (!res.ok) {
          setError((await res.json()).error || "We couldn’t send the email. Please try again.");
          return;
        }
      }
      setRecipient(email.trim().toLowerCase());
      setMode("Sent");
      count(preview ? 5 : 60);
      replay((n) => n + 1);
    } catch {
      setError("Couldn’t connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (busy) return;
    setError("");
    setPasswordError("");
    if (password !== confirm) {
      setMismatch(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (!preview) {
        if (!reset) return;
        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: reset.email, token: reset.token, password }),
        });
        if (!res.ok) {
          const data = await res.json();
          if (/expired|reset link|account not found/i.test(data.error)) setMode("Expired");
          else if (res.status === 400 && data.error) setPasswordError(data.error);
          else setError(data.error || "Couldn’t update your password. Please try again.");
          return;
        }
      }
      setMode("Updated");
      setPassword("");
      setConfirm("");
    } catch {
      setError("Couldn’t connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const titles: Record<string, string> = {
    Expired: "This link is no longer valid",
    Updated: "Password updated",
    Request: "Reset your password",
    Sent: "Check your email",
    Reset: "Choose a new password",
  };
  return (
    <AuthFrame
      title={titles[mode]}
      subtitle={mode === "Request" ? "We’ll send a reset link to your email" : undefined}
      preview={!!preview}
    >
      <form
        className="auth-stack auth-in"
        key={mode}
        onSubmit={(e) => {
          e.preventDefault();
          if (mode === "Reset") void save();
          else if (mode === "Request" || mode === "Sent") void send();
        }}
      >
        {mode === "Request" && (
          <>
            <LabelInput
              size="auth"
              label="Email address"
              type="email"
              autoComplete="email"
              name="email"
              locked={busy}
              required
              fullWidth
              accent={coral}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
              onBlur={() => setEmail(email.trim().toLowerCase())}
            />
            {error && <InlineAlert kind="danger">{error}</InlineAlert>}
            <Button
              variant="primary"
              type="submit"
              style={primary}
              size="lg"
              loading={busy}
              disabled={!email.trim() || waiting}
            >
              {waiting ? "Try again in " + seconds + "s" : "Send reset link"}
            </Button>
          </>
        )}
        {mode === "Sent" && (
          <>
            <svg
              key={revision}
              className="auth-letter"
              aria-hidden
              width="74"
              height="64"
              viewBox="0 0 74 64"
              fill="#fff1ec"
              stroke="#ea6242"
              strokeWidth="1.6"
              strokeLinejoin="round"
            >
              <path d="M9 26 37 7l28 19v31H9Z" />
              <g>
                <rect x="17" y="8" width="40" height="40" rx="5" fill="white" />
                <path d="M26 18h22m-22 6h15" strokeLinecap="round" />
              </g>
              <path d="M9 26l28 18 28-18v27a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4Z" />
              <path d="M10 56l21-16m12 0 21 16" />
            </svg>
            <p className="auth-note" role="status">
              If there’s an account for <strong>{email}</strong>, a reset link is on its way. It expires in
              one hour.
            </p>
            {error && <InlineAlert kind="danger">{error}</InlineAlert>}
            <Button variant="secondary" type="submit" size="lg" loading={busy} disabled={seconds > 0}>
              {seconds ? "Resend in " + seconds + "s" : "Resend email"}
            </Button>
            <button
              type="button"
              className="auth-link"
              disabled={busy}
              onClick={() => {
                setError("");
                setMode("Request");
              }}
            >
              Change email address
            </button>
          </>
        )}
        {mode === "Expired" && (
          <>
            <p className="auth-note">Request a fresh link to reset your password.</p>
            <Button
              type="button"
              variant="primary"
              style={primary}
              size="lg"
              onClick={() => {
                setMode("Request");
                setError("");
              }}
            >
              Request a new link
            </Button>
          </>
        )}
        {mode === "Reset" && (
          <>
            <div className="auth-password">
              <LabelInput
                size="auth"
                field="Password"
                label="New password"
                name="password"
                autoComplete="new-password"
                required
                fullWidth
                accent={coral}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setPasswordError("");
                  setMismatch(false);
                  setError("");
                }}
              />
              {passwordError ? (
                <Feedback>{passwordError}</Feedback>
              ) : (
                <PasswordStrength password={password} guided />
              )}
            </div>
            <LabelInput
              size="auth"
              field="Password"
              label="Confirm password"
              name="confirm"
              autoComplete="new-password"
              required
              fullWidth
              accent={coral}
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                setMismatch(false);
                setError("");
              }}
            />
            {mismatch && <Feedback>Passwords don’t match.</Feedback>}
            {error && <InlineAlert kind="danger">{error}</InlineAlert>}
            <Button
              type="submit"
              variant="primary"
              style={primary}
              size="lg"
              disabled={password.length < 10 || !confirm}
              loading={busy}
            >
              Update password
            </Button>
          </>
        )}
        {mode === "Updated" && (
          <>
            <div className="auth-success">
              <Tick />
            </div>
            <p className="auth-note">You can now sign in with your new password.</p>
          </>
        )}
        <Link
          href="/login"
          className={mode === "Updated" ? "auth-return" : "auth-note"}
          onClick={(e) => {
            if (preview) e.preventDefault();
          }}
        >
          {mode === "Updated" ? "Sign in" : "Back to sign in"}
        </Link>
      </form>
    </AuthFrame>
  );
}
