"use client";

import { useRouter } from "next/navigation";
import { GlassStyles, GlassTabs } from "@/app/dev/futureglass/liquid-glass";

const options = [
  { value: "components", label: "Components" },
  { value: "design-rules", label: "Design rules" },
  { value: "acceptance", label: "Acceptance" },
] as const;

export type CanonicalView = typeof options[number]["value"];

export function CanonicalViews({ view }: { view: CanonicalView }) {
  const router = useRouter();
  return (
    <nav aria-label="Canonical views">
      <GlassStyles />
      <GlassTabs futureGlass aria-label="Canonical view" value={view} options={options}
        onValueChange={(next) => {
          if (next !== view) router.push(next === "components" ? "/dev/canonical" : `/dev/canonical?view=${next}`);
        }} />
    </nav>
  );
}
