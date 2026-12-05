// Pure request classifier for the /dev/components SafePreviewGuard. Extracted
// from the guard so it can be unit-tested in isolation (no React, no window, no
// network). See SafePreviewGuard.tsx for the full rationale + limitations.

export type BlockKind = "server-action" | "mutating-api" | "external";
export type Classified = { block: false } | { block: true; kind: BlockKind };

export function headerHas(headers: HeadersInit | undefined, name: string): boolean {
  if (!headers) return false;
  const lc = name.toLowerCase();
  if (headers instanceof Headers) return headers.has(name);
  if (Array.isArray(headers)) return headers.some(([k]) => k.toLowerCase() === lc);
  return Object.keys(headers).some((k) => k.toLowerCase() === lc);
}

/**
 * Decide whether a request must be blocked, given the resolved url, method,
 * whether it carries a server-action header, and the page's own origin.
 * Blocks: server actions (Next-Action header), cross-origin requests, and
 * mutating (non-GET/HEAD/OPTIONS) same-origin /api/** calls. Allows reads.
 */
export function classifyRequest(url: string, method: string, hasNextAction: boolean, currentOrigin: string): Classified {
  const m = (method || "GET").toUpperCase();
  let origin: string | null = null;
  let path = "";
  try {
    const u = new URL(url, currentOrigin || "http://localhost");
    origin = u.origin;
    path = u.pathname;
  } catch {
    path = url; // relative/opaque → treat as same-origin path
  }
  if (hasNextAction) return { block: true, kind: "server-action" };
  if (origin && currentOrigin && origin !== currentOrigin) return { block: true, kind: "external" };
  const isMutating = m !== "GET" && m !== "HEAD" && m !== "OPTIONS";
  if (isMutating && path.startsWith("/api")) return { block: true, kind: "mutating-api" };
  return { block: false };
}
