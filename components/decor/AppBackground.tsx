"use client";
// App-wide backdrop. Static images — a light one in light mode, a dark one in dark
// mode — replacing the former WebGL iridescence / northern-lights aurora (and its
// topbar intensity toggle, now removed). Mounted once per layout (fixed, -z-10) so
// it sits behind every page and persists across navigation. Watches <html
// data-theme> so a mid-session theme flip swaps the image without a reload.
import { useEffect, useState, type ReactNode } from "react";

const Wrap: React.FC<{ children: ReactNode }> = ({ children }) => (
  <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
    {children}
  </div>
);

function useIsDarkTheme(): boolean {
  const read = () => {
    if (typeof document === "undefined") return false;
    return document.documentElement.dataset.theme === "dark";
  };
  const [isDark, setIsDark] = useState(read);
  useEffect(() => {
    const obs = new MutationObserver(() => setIsDark(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    setIsDark(read());
    return () => obs.disconnect();
  }, []);
  return isDark;
}

// Kept for backward-compat with callers that still pass colour props (e.g. the
// /dev background studio). Ignored now that the backdrop is a static image.
export type AuroraColours = { light?: [string, string]; dark?: [string, string] };
export const DEFAULT_AURORA_LIGHT: [string, string] = ["#ffffff", "#ffffff"];
export const DEFAULT_AURORA_DARK: [string, string] = ["#5b8cff", "#a8ff60"];

export function AppBackground(_colours: AuroraColours = {}) {
  const isDark = useIsDarkTheme();

  // Hydration guard: the theme is read from the DOM (set pre-paint by
  // ThemeModeBoot), so defer to the client to avoid an SSR/client variant
  // mismatch. The body's own background is the designed first-frame fallback.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const src = isDark ? "/app-bg-dark.png" : "/app-bg-light.png";
  return (
    <Wrap>
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `url(${src})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      />
    </Wrap>
  );
}

export default AppBackground;
