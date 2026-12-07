"use client";

// AcceptanceStandard — the compact "definition of done" block on the Design
// Alignment landing. It states the four guarantees, shows the lifecycle, honest
// programme counts (never a single misleading "percent approved"), and links to the
// full authoritative checklist. Detailed per-component results live on demand in the
// acceptance page + the coverage register — the gallery itself stays clean.

import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react";
import { LIFECYCLE } from "./acceptance";
import { ACCEPTANCE_CHECKLIST, autoEnforceableCount, ACCEPTANCE_VERSION } from "./acceptance";
import { acceptanceSummary } from "./acceptance-registry";

export function AcceptanceStandard() {
  const s = acceptanceSummary();
  const auto = autoEnforceableCount();
  return (
    <div className="da-accept">
      <div className="da-sectlabel">Component acceptance standard</div>
      <div className="da-accept-card">
        <p className="da-accept-lede">
          Our permanent definition of done. Sign-off guarantees four things: <b>Rules</b> (every applicable design rule followed),
          <b> Components</b> (every underlying element is the canonical implementation, registered here), <b>States</b> (every
          applicable state, interaction, animation + responsive behaviour verified) and <b>Functionality</b> (correctly integrated,
          no regressions). It references the authoritative rules — when a rule changes, the applicable checks change with it.
        </p>
        <div className="da-accept-lifecycle">
          {LIFECYCLE.map((l, i) => (
            <span key={l.id} className="da-accept-stage" title={l.desc}>
              <span className="da-accept-stage-n">{i + 1}</span>{l.label}
            </span>
          ))}
        </div>
        <div className="da-accept-foot">
          <span className="da-accept-counts">
            {s.components} components tracked · <b>{s.signedOff} signed off</b> · {s.groupVerified}/{s.groupCells} group checks verified · {auto}/{ACCEPTANCE_CHECKLIST.length} requirements auto-enforceable
          </span>
          <Link href="/dev/components/align/acceptance" className="da-accept-link">
            The full checklist + baseline <ArrowRight size={14} />
          </Link>
        </div>
        <p className="da-accept-note">Inventory, visual approval, technical verification and final sign-off are tracked separately — never collapsed into one percentage. Version {ACCEPTANCE_VERSION}.</p>
      </div>
    </div>
  );
}
