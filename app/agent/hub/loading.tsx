import { FirstLookSkeleton } from "@/components/agent/empty-state/FirstLookSkeleton";

// Neutral card shapes while the Hub checks whether any sales exist.
export default function HubLoading() {
  return (
    <div className="agent-shell-aligned" data-hub-loading style={{ minHeight: "100vh" }}>
      <div className="hub-content-pad" style={{ padding: "0 32px 24px", display: "flex" }}>
        <FirstLookSkeleton hub />
      </div>
    </div>
  );
}
