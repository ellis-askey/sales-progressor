"use client";

import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/arc/button/button";
import { checkCompliance, type Violation } from "@/app/dev/components/align/standards";

export function CanonicalCompliance({ children }: { children: ReactNode }) {
  const preview = useRef<HTMLDivElement>(null);
  const [results, setResults] = useState<Violation[] | null>(null);

  return <div className="space-y-3">
    <div ref={preview}>{children}</div>
    <Button size="sm" variant="secondary" onClick={() => {
      if (preview.current) setResults(checkCompliance(preview.current));
    }}>Run automated checks</Button>
    {results && <div role="status" className="space-y-2 text-sm">
      <p>{results.length ? `${results.length} findings in this render` : "No automated deviations detected in this render"}. Manual verification is recorded separately.</p>
      {results.map((result, index) => <p key={`${result.ruleId}-${index}`}>
        <b>{result.rule}</b> · Expected {result.expected}. Actual {result.actual}. {result.origin}
        {result.exception && <span> Possible exception: {result.exception}</span>}
      </p>)}
    </div>}
  </div>;
}
