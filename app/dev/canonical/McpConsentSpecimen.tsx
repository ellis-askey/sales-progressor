import { OPTIONAL_SCOPES } from "@/lib/mcp/oauth/permissions";
import { connectionReviewPage } from "@/lib/mcp/http/approval-shell";

export function McpConsentSpecimen() {
  return <div className="grid gap-3 lg:grid-cols-2">
    {[false, true].map(write => <iframe
      key={String(write)} sandbox="" title={write ? "Read and change sales" : "Read sales only"}
      className="w-full rounded-xl border-0" height="960"
      srcDoc={connectionReviewPage({
        name: "Example Professional", destination: "https://assistant.example.invalid", write, staging: write, options: write ? OPTIONAL_SCOPES : [],
      })}
    />)}
  </div>;
}
