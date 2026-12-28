/** Shared route and lazy chunk fallback. Keep the start of the journey in place on slow connections. */
export default function SaleLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[180] grid place-items-center"
      style={{ backgroundColor: "var(--agent-bg-base, #fcf9f7)", color: "var(--agent-text-primary,#231f1b)" }}
    >
      <div className="flex flex-col items-center gap-4">
        <img className="motion-safe:animate-pulse" width="78" height="78" alt="" src="/welcome/2-0.png" />
        <span className="text-sm font-medium">Preparing your property file…</span>
      </div>
    </div>
  );
}
