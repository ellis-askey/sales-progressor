"use client";

import { TypographySpec } from "@/app/dev/components/align/typography/TypographySpec";
import { ColourSpec } from "@/app/dev/components/align/colour/ColourSpec";
import { SpacingSpec } from "@/app/dev/components/align/spacing/SpacingSpec";
import { SurfacesSpec } from "@/app/dev/components/align/surfaces/SurfacesSpec";
import { IconographySpec } from "@/app/dev/components/align/iconography/IconographySpec";
import { DimensionsSpec } from "@/app/dev/components/align/dimensions/DimensionsSpec";
import { useCanonicalTheme } from "./CanonicalTheme";
import "./canonical-rules.css";

const specs = {
  typography: TypographySpec,
  colour: ColourSpec,
  spacing: SpacingSpec,
  surfaces: SurfacesSpec,
  dimensions: DimensionsSpec,
};

export function RuleSpecimen({ discipline, iconographyDecision }: {
  discipline: string;
  iconographyDecision?: { status: string; note?: string };
}) {
  const theme = useCanonicalTheme();
  if (discipline === "iconography") return <div className="canonical-rule-spec"><IconographySpec decision={iconographyDecision} embeddedTheme={theme} /></div>;
  const Spec = specs[discipline as keyof typeof specs];
  return Spec ? <div className="canonical-rule-spec"><Spec embeddedTheme={theme} /></div> : null;
}
