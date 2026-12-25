// Password strength meter for the auth pages (register, invited-password,
// reset-password). Only ever shown once the user reaches the 10-char minimum
// (the shared minimum across all three forms).
// Scored from character variety + length, drawn as four bars in the warm palette.

function scorePassword(pw: string): 1 | 2 | 3 | 4 {
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].reduce((n, re) => n + (re.test(pw) ? 1 : 0), 0);
  let s = 1; // Weak — meets the 10-char minimum
  if (classes >= 2 && pw.length >= 10) s = 2; // Fair
  if (classes >= 3 && pw.length >= 10) s = 3; // Good
  if (classes >= 4 && pw.length >= 12) s = 4; // Strong
  return s as 1 | 2 | 3 | 4;
}

const STRENGTH = {
  1: { label: "Weak", color: "#D9682F" },
  2: { label: "Fair", color: "#E0942E" },
  3: { label: "Good", color: "#6FA03A" },
  4: { label: "Strong", color: "#2F9E6B" },
} as const;

export function PasswordStrength({ password, guided = false }: { password: string; guided?: boolean }) {
  if (guided) {
    const enough = password.length >= 10;
    const score = scorePassword(password);
    return (
      <div className="auth-meter" data-short={!!password && !enough}>
        <div>
          <div className="auth-meter-line">
            <span>
              {enough && (
                <svg
                  className="auth-tick"
                  style={{ display: "inline", marginRight: 4 }}
                  aria-hidden
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#268851"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path pathLength="1" d="M4 12l5 5L20 6" />
                </svg>
              )}
              At least 10 characters
            </span>
            <span>{enough ? STRENGTH[score].label : password.length + "/10"}</span>
          </div>
          <div className="auth-meter-track">
            <i
              style={{
                transform: "scaleX(" + (enough ? score / 4 : password.length / 40) + ")",
                background: STRENGTH[score].color,
              }}
            />
          </div>
        </div>
      </div>
    );
  }
  if (password.length < 10) return null;
  const score = scorePassword(password);
  const meta = STRENGTH[score];
  return (
    <div style={{ marginTop: "8px", display: "flex", alignItems: "center", gap: "12px" }} aria-live="polite">
      <div style={{ display: "flex", gap: "4px", flex: 1 }}>
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            style={{
              flex: 1,
              height: "4px",
              borderRadius: "2px",
              background: i <= score ? meta.color : "rgba(61,31,14,0.12)",
              transition: "background 0.2s ease",
            }}
          />
        ))}
      </div>
      <span
        style={{ fontSize: "12px", color: meta.color, fontWeight: 600, minWidth: 48, textAlign: "right" }}
        aria-label={`Password strength: ${meta.label}`}
      >
        {meta.label}
      </span>
    </div>
  );
}
