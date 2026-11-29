// ESM hooks: neutralise the RSC bundler markers `server-only` / `client-only` so the
// LIVE MCP server (under tsx) can execute the confirmation chain, which imports them
// transitively and would otherwise throw outside a Next.js/RSC bundle.
//
// tsx pre-resolves bare specifiers to absolute paths during transform, so a `resolve`
// hook matching the bare name can miss — the authoritative interception is the `load`
// hook keyed on the resolved package path. Jest does the same via moduleNameMapper.

const isMarker = (s) => /[\\/]node_modules[\\/](server-only|client-only)[\\/]/.test(s);

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only" || specifier === "client-only") {
    return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (isMarker(url)) {
    return { format: "module", source: "export {};", shortCircuit: true };
  }
  return nextLoad(url, context);
}
