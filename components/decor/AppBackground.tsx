"use client";
// App-wide backdrop: static images, responsive by breakpoint (desktop / tablet /
// mobile) and theme (light / dark). All driven by CSS (`.app-bg-layer` in
// app/globals.css) off <html data-theme> + media queries, so it's SSR-safe with no
// JS. Mounted once per layout (fixed, -z-10) so it sits behind every page. Replaced
// the former WebGL iridescence / aurora (and its topbar intensity toggle).

// Kept for backward-compat with callers that still pass colour props (e.g. the
// /dev background studio). Ignored now that the backdrop is a static image.
export type AuroraColours = { light?: [string, string]; dark?: [string, string] };
export const DEFAULT_AURORA_LIGHT: [string, string] = ["#ffffff", "#ffffff"];
export const DEFAULT_AURORA_DARK: [string, string] = ["#5b8cff", "#a8ff60"];

export function AppBackground(_colours: AuroraColours = {}) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="app-bg-layer absolute inset-0" />
    </div>
  );
}

export default AppBackground;
