"use client";

// /dev PROTOTYPE — agent-demo "Open the demo" warning.
// Self-contained: no external component imports, so it always renders in the bare
// /dev context. Previews the warning shown when an owner clicks "Open the demo".
// The real problem: opening the demo link signs THIS browser into a throwaway
// demo account (it reuses the real login cookie), trapping a logged-in owner in
// the demo until they log out/in. A new tab does NOT help (browser shares the
// login across tabs); only a private/incognito window has its own login.
// Nothing here is wired to the real server action — it's a visual + interaction
// proof only.

import { useState } from "react";

const CORAL = "#FF6B4A";
const CORAL_DEEP = "#E2452A";
const MOCK_URL = "https://portal.thesalesprogressor.co.uk/agent-demo/launch/eyJhbGciOi…";

function Primary({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        appearance: "none", border: "none", cursor: "pointer",
        padding: "8px 14px", borderRadius: 10, fontSize: 13, fontWeight: 650, color: "#fff",
        background: `linear-gradient(180deg, ${CORAL} 0%, ${CORAL_DEEP} 100%)`,
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.28), 0 4px 14px rgba(255,107,74,0.28)",
      }}
    >
      {children}
    </button>
  );
}
function Secondary({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        appearance: "none", cursor: "pointer",
        padding: "8px 14px", borderRadius: 10, fontSize: 13, fontWeight: 600,
        color: "#3a3631", background: "#fff", border: "1px solid rgba(0,0,0,0.14)",
      }}
    >
      {children}
    </button>
  );
}

function DemoLinkCard() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function copyForIncognito() {
    try {
      await navigator.clipboard.writeText(MOCK_URL);
      setNote("Link copied. Open a private / incognito window and paste it there to view the demo without affecting your account.");
    } catch {
      setNote("Couldn't copy automatically. Use “Copy a link to share” and paste it into a private window.");
    }
    setConfirmOpen(false);
  }
  function openHereAnyway() {
    setConfirmOpen(false);
    setNote("(In the real app this now opens the demo, signing this browser into it. To get back to your own account, log out and back in.)");
  }

  return (
    <div style={{ maxWidth: 440, padding: "18px 20px", borderRadius: 16, border: "1px solid rgba(0,0,0,0.10)", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "#1c1b1a" }}>Show an agent the experience</p>
      <p style={{ margin: "4px 0 14px", fontSize: 12.5, lineHeight: 1.5, color: "#6b6762" }}>
        Send a prospective agent a live, interactive example of the file they&rsquo;ll work. Every visitor gets their own sealed-off demo, so nothing they do touches real data.
      </p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Primary onClick={() => { setNote(null); setConfirmOpen(true); }}>Open the demo</Primary>
        <Secondary onClick={() => setNote("(Copies the shareable link — safe; send it to the agent.)")}>Copy a link to share</Secondary>
      </div>

      {note && (
        <p style={{ margin: "14px 0 0", fontSize: 12, lineHeight: 1.5, color: "#6b6762", background: "rgba(255,107,74,0.06)", border: "1px solid rgba(255,107,74,0.2)", borderRadius: 10, padding: "9px 11px" }}>{note}</p>
      )}

      {confirmOpen && (
        <div
          role="dialog" aria-modal="true" aria-label="Open the demo in this browser"
          onClick={() => setConfirmOpen(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(20,18,16,0.38)", display: "grid", placeItems: "center", padding: 20, zIndex: 50 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 420, background: "#fff", borderRadius: 16, padding: 22, boxShadow: "0 20px 60px -15px rgba(0,0,0,0.4)" }}>
            <h2 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 700, color: "#1c1b1a" }}>Open the demo in this browser?</h2>
            <p style={{ margin: "0 0 10px", fontSize: 13, lineHeight: 1.55, color: "#504b46" }}>
              Opening it here signs this browser in as a demo visitor, so you&rsquo;ll be signed out of your own account in this browser until you log back in.
            </p>
            <p style={{ margin: "0 0 10px", fontSize: 13, lineHeight: 1.55, color: "#504b46" }}>
              A new tab won&rsquo;t avoid this, because your browser shares the login across every tab. To view the demo without touching your account, open it in a <strong style={{ color: "#1c1b1a" }}>private / incognito window</strong>.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
              <Primary onClick={copyForIncognito}>Copy link for a private window</Primary>
              <Secondary onClick={openHereAnyway}>Open here anyway</Secondary>
            </div>
            <button type="button" onClick={() => setConfirmOpen(false)} style={{ marginTop: 12, background: "none", border: "none", padding: "4px 0", fontSize: 12.5, color: "#8a847d", cursor: "pointer" }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <div style={{ minHeight: "100vh", background: "#f4f2ef", padding: "40px 24px", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 440, margin: "0 auto 24px" }}>
        <h1 style={{ fontSize: 15, fontWeight: 700, color: "#1c1b1a", margin: "0 0 6px" }}>Prototype · Agent-demo &ldquo;Open the demo&rdquo; warning</h1>
        <p style={{ fontSize: 12.5, lineHeight: 1.55, color: "#6b6762", margin: 0 }}>
          Click <strong>Open the demo</strong> to see the warning. It steers to a private window (the only place the demo won&rsquo;t take over your real login) and still lets you open it here if you want. Not wired to anything yet.
        </p>
      </div>
      <div style={{ display: "grid", placeItems: "center" }}>
        <DemoLinkCard />
      </div>
    </div>
  );
}
