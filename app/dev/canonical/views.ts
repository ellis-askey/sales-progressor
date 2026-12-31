// Plain, server-safe view definitions for the canonical surface. Kept OUT of the
// "use client" CanonicalViews.tsx on purpose: a server component (page.tsx) can't
// import a plain data value from a client module — Next turns it into a client
// reference, so `...CANONICAL_PAGE_VIEWS` would throw "not iterable" on the server.
// Both the server page and the client nav import these from here.

export const PAGE_VIEWS = [
  { value: "hub", label: "Hub" },
  ...(process.env.NODE_ENV === "development" ? [{ value: "appointments", label: "Appointments" } as const] : []),
  { value: "client-care", label: "Client care" },
  { value: "reminders", label: "Reminders" },
  { value: "enquiries", label: "Enquiries" },
  { value: "completions", label: "Completions" },
  { value: "todo", label: "To-Do" },
  { value: "updates", label: "Updates" },
  { value: "automated-emails", label: "Automated emails" },
  { value: "files", label: "Files" },
  { value: "chains", label: "Chains" },
  { value: "analytics", label: "Analytics" },
  { value: "clients", label: "Clients" },
] as const;

export const CANONICAL_PAGE_VIEWS = PAGE_VIEWS.map((v) => v.value);

export type CanonicalView =
  | "components"
  | "foundations"
  | "overlays"
  | "design-rules"
  | "acceptance"
  | (typeof PAGE_VIEWS)[number]["value"];
