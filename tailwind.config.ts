import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    // Vendored uiarc /dev gallery components use CSS modules, not Tailwind
    // utilities — exclude them so Tailwind's file-watcher never scans the churny
    // folder (it was ENOENT-ing there and taking down globals.css / the app).
    "!./components/arc/**",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    // Auth route handlers have no UI classes and need no Tailwind scan.
    "!./app/api/auth/**",
  ],
  theme: {
    extend: {
      // Definitive breakpoint scale (Dimensions & Responsiveness). Tailwind's
      // defaults already match the agreed ranges (sm 640 / md 768 / lg 1024 /
      // xl 1280 / 2xl 1536); we add 3xl for controlled expansion at 1920+.
      // Full spec: /dev/components/align/dimensions. Shell chrome uses these
      // VIEWPORT breakpoints; components inside a column use CONTAINER queries.
      screens: { "3xl": "1920px" },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "monospace"],
      },
      colors: {
        sp: {
          bg:               "#eef2f8",
          sidebar:          "rgba(255,255,255,0.92)",
          card:             "#ffffff",
          "card-hover":     "#f7f9fc",
          border:           "#e4e9f0",
          brand:            "#3b82f6",
          "brand-hover":    "#2563eb",
          "brand-light":    "#eff6ff",
          "text-primary":   "#111827",
          "text-secondary": "#4b5563",
          "text-muted":     "#9ca3af",
        },
        // Agent warm light system — mirrors --agent-* CSS variables in agent-system.css
        agent: {
          "bg-base":       "#FFF5EC",
          "bg-mid":        "#FFE8D4",
          "bg-warm":       "#FFDABD",
          "bg-deep":       "#FFCBA4",
          "bg-paper":      "#FFFBF5",
          "text-primary":  "#2D1810",
          "text-secondary":"#5A3A28",
          "text-tertiary": "#7A4A2E",
          "coral":         "#FF8A65",
          "coral-deep":    "#FF6B4A",
          "coral-dark":    "#E55B3D",
          "coral-light":   "#FFB18F",
          "coral-pale":    "#FFD4C2",
          "success":       "#1F8A4A",
          "warning":       "#C97D1A",
          "danger":        "#C73E3E",
          "info":          "#3D7AB8",
        },
      },
      boxShadow: {
        card:  "0 1px 3px rgba(0,0,0,0.05), 0 6px 20px rgba(0,0,0,0.04)",
        glass: "0 1px 1px rgba(0,0,0,0.02), 0 4px 16px rgba(0,0,0,0.06), 0 16px 40px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.8)",
        panel: "0 8px 32px rgba(0,0,0,0.08), 0 2px 8px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.9)",
        sidebar: "2px 0 20px rgba(0,0,0,0.05), 1px 0 0 rgba(228,233,240,0.5)",
      },
    },
  },
  plugins: [],
};

export default config;
