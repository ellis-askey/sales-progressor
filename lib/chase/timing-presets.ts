// Timing choices shared by the settings editor and signed-in approval previews.
export const MIN_GRACE = 1;
export const MIN_REPEAT = 2;
export const ESC_MIN = 1;
export const ESC_MAX = 6;

export const PRESETS = [
  { key: "responsive", name: "Responsive", mult: 0.75, esc: 2, weeks: 11, dots: 5, desc: "Quicker follow-ups for clients who tend to respond promptly." },
  { key: "steady",     name: "Steady",     mult: 1,    esc: 2, weeks: 12, dots: 4, desc: "A balanced approach for most sales, with two reminders before it comes back to you." },
  { key: "gentle",     name: "Gentle",     mult: 1.35, esc: 3, weeks: 14, dots: 3, desc: "More time between reminders for clients who prefer a lighter touch." },
] as const;
export type PresetKey = (typeof PRESETS)[number]["key"];

export const scaleVal = (base: number, mult: number, floor: number) => Math.max(floor, Math.round(base * mult));
