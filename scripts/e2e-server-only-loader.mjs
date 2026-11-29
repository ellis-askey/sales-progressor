// scripts/e2e-server-only-loader.mjs
//
// Neutralises the RSC bundler markers `server-only` / `client-only` so the LIVE MCP
// server (run under tsx) can execute the confirmation chain — which imports them
// transitively and would otherwise throw outside a Next.js/RSC bundle. They are CJS
// packages loaded via `require`, so the authoritative interception is the CJS loader
// patch below (the ESM hook is belt-and-braces for any pure-ESM path). Loaded via
// `--import` after tsx. Jest achieves the same via moduleNameMapper. Dev tooling only.

import { register } from "node:module";
import Module from "node:module";

// CJS interception (main thread): return an empty module for the markers instead of
// letting server-only's index.js throw.
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "server-only" || request === "client-only") return {};
  return originalLoad.call(this, request, parent, isMain);
};

// ESM interception (off-thread), belt-and-braces for any import that stays ESM.
register(new URL("./e2e-server-only-hook.mjs", import.meta.url));
