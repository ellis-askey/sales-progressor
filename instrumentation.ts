// Next.js 15+ entry point for runtime instrumentation. The Sentry SDK
// uses this to register the right config file per runtime. Without this,
// only the client config loads.

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
    // Load the DB-backed UK bank-holiday snapshot into the in-process calendar
    // (lib/dates/closed-days.ts) ONCE per server instance, before any request runs
    // working-day math — the predicates are synchronous, so the active set must be
    // populated up front. This makes the DB the runtime source of truth across
    // every server consumer (reminders, predictions, forecasting, holds, comms)
    // from a single wiring point. Fail-safe: on any DB error the store keeps the
    // committed literal (correct through its coverage window) and never blocks boot.
    try {
      const { ensureBankHolidaysLoaded } = await import("@/lib/dates/bank-holidays-store.server");
      await ensureBankHolidaysLoaded();
    } catch {
      // Calendar load must never block server startup.
    }
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

// Sentry-specific: bubble React server-component render errors up to the
// SDK. Next.js 15 + Sentry 10 exposes captureRequestError as the named
// import we re-export under the framework hook name onRequestError.
import * as Sentry from "@sentry/nextjs";
export const onRequestError = Sentry.captureRequestError;
