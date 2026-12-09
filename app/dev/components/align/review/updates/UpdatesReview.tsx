"use client";

import { useEffect, useState } from "react";
import { UpdatesSpecimen } from "../../library/UpdatesSpecimen";
import { applyAgreedTokens } from "../../standards";

export function UpdatesReview() {
  const [dark, setDark] = useState(false);
  const [reduced, setReduced] = useState(false);
  const theme = dark ? "dark" : "sunset";
  useEffect(() => {
    const root = document.documentElement;
    const priorTheme = root.getAttribute("data-theme");
    const priorMotion = root.getAttribute("data-rm");
    root.setAttribute("data-theme", theme);
    if (reduced) root.setAttribute("data-rm", "1"); else root.removeAttribute("data-rm");
    return () => {
      if (priorTheme === null) root.removeAttribute("data-theme"); else root.setAttribute("data-theme", priorTheme);
      if (priorMotion === null) root.removeAttribute("data-rm"); else root.setAttribute("data-rm", priorMotion);
    };
  }, [theme, reduced]);
  return <div className="agent-shell-root" data-appearance="futureglass" data-theme={theme}
    style={{ ...applyAgreedTokens(theme), minHeight: "100vh", padding: 20, background: "var(--agent-bg, var(--agent-surface-elevated))" }}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
      <a href="/dev/components/align#align-compositions">Back to Alignment</a>
      <button type="button" className="agent-hover-link agent-hover-link--action" aria-pressed={dark} onClick={() => setDark(value => !value)}>Dark theme</button>
      <button type="button" className="agent-hover-link agent-hover-link--action" aria-pressed={reduced} onClick={() => setReduced(value => !value)}>Reduced motion</button>
    </div>
    <UpdatesSpecimen reducedMotion={reduced} />
  </div>;
}
