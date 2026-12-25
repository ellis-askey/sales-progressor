"use client";
import { useState, useRef, useId, type CSSProperties } from "react";
import { FolderOpen, CaretDown } from "@phosphor-icons/react";
import { FutureGlassSelect } from "@/components/ui/Select";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { useClientReducedMotion } from "./useClientMotion";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import "./first-client.css";
export const ROSTER: {
  name: string;
  agency: string;
  sales: number;
  img: string;
}[] = [
  {
    name: "Alex Turner",
    agency: "Riverside Estates",
    sales: 28,
    img: "/clients-preview/riverside.png",
  },
  {
    name: "Emma Collins",
    agency: "Birchwood Homes",
    sales: 17,
    img: "/clients-preview/birchwood.png",
  },
  {
    name: "Daniel Carter",
    agency: "Maple & Co",
    sales: 9,
    img: "/clients-preview/maple.png",
  },
];
const tones = ["#35669d", "#28765f", "#bc623d"];
export function ExamplePortfolio({
  address = { existing: false, agency: "", agent: "", email: "" },
}: {
  address?: { existing: boolean; agency: string; agent: string; email: string };
} = {}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { isNight } = usePortalTheme();
  const [expanded, setExpanded] = useState(false);
  const [scope, setScope] = useState("");
  const reduced = useClientReducedMotion();
  const { existing, agency, agent, email } = address;
  const empty = !agency && !agent && !email;
  const selected = ROSTER.find((row) => row.agency === scope);
  const total = ROSTER.reduce((sum, row) => sum + row.sales, 0);
  const visible = selected ? selected.sales : total;
  return (
    <div className="fi-side" data-night={isNight}>
      <section
        className="fi-letter"
        data-route={existing ? "connect" : "invite"}
        data-empty={empty}
        aria-label={
          existing ? "Connection request preview" : "Invitation preview"
        }
      >
        <svg
          className="fi-paper"
          viewBox="0 0 480 180"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path fill="var(--fi-base)" d="M0 0H480V180H0Z" />
          <path
            fill="var(--fi-front)"
            d="M0 180 218 87Q240 77 262 87L480 180Z"
          />
          <path
            fill="none"
            stroke="currentColor"
            strokeOpacity=".085"
            vectorEffect="non-scaling-stroke"
            d="M0 180 173 106M480 180 307 106"
          />
          <g className="fi-flap">
            <path
              fill="currentColor"
              opacity=".035"
              d="M0 0 218 105Q240 116 262 105L480 0Z"
            />
            <path
              fill="var(--fi-flap)"
              stroke="currentColor"
              strokeOpacity=".1"
              vectorEffect="non-scaling-stroke"
              d="M-2 -2 218 99Q240 110 262 99L482 -2Z"
            />
          </g>
        </svg>
        <svg className="fi-stamp" viewBox="0 0 64 76" aria-hidden="true">
          <defs>
            <mask id={id + "-stamp"}>
              <rect x="5" y="5" width="54" height="66" fill="white" />
              {Array.from({ length: 9 }, (_, i) => (
                <g key={i}>
                  <circle cx={8 + i * 6} cy="5" r="1.45" />
                  <circle cx={8 + i * 6} cy="71" r="1.45" />
                </g>
              ))}
              {Array.from({ length: 11 }, (_, i) => (
                <g key={i}>
                  <circle cx="5" cy={8 + i * 6} r="1.45" />
                  <circle cx="59" cy={8 + i * 6} r="1.45" />
                </g>
              ))}
            </mask>
          </defs>
          <rect
            width="64"
            height="76"
            fill="currentColor"
            mask={`url(#${id}-stamp)`}
          />
          <g
            fill="none"
            stroke="var(--fi-base)"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="11" y="11" width="42" height="54" opacity=".65" />
            <path
              strokeWidth="1.8"
              d="M16 36 32 22 48 36M19 34V51H45V34M28 51V40H36V51M39 28V22H43V32M16 56H48"
            />
            {existing && (
              <path strokeWidth="1.5" d="M22 40h3v4h-3zM39 40h3v4h-3z" />
            )}
          </g>
        </svg>
        <div
          className="fi-address"
          key={existing ? "connection" : "invitation"}
        >
          <span className="fi-kind">
            {existing ? "Connection request" : "Personal invitation"}
          </span>
          {empty ? (
            <span className="fi-prompt">
              {existing
                ? "Check the agency’s email here."
                : "Check the recipient as you type."}
            </span>
          ) : (
            <>
              {!existing && agent && <strong dir="auto">{agent}</strong>}
              {email && (
                <span className="fi-email" dir="auto">
                  {email}
                </span>
              )}
              {!existing && agency && (
                <span className="fi-agency" dir="auto">
                  {agency}
                </span>
              )}
            </>
          )}
        </div>
      </section>
      {existing && (
        <p className="fi-next">
          Eligible agencies receive a request for director approval.
        </p>
      )}
      <section
        className="fi-book"
        onKeyDown={(event) => {
          if (event.key === "Escape" && expanded && !event.defaultPrevented) {
            setExpanded(false);
            trigger.current?.focus();
          }
        }}
      >
        <button
          className="fi-toggle"
          type="button"
          ref={trigger}
          aria-expanded={expanded}
          aria-controls={id + "-book"}
          onClick={() => setExpanded((value) => !value)}
        >
          <FolderOpen size={20} aria-hidden="true" />
          <span>
            Example portfolio
            <small>Fictional sales kept separate from your book</small>
          </span>
          <CaretDown size={16} aria-hidden="true" />
        </button>
        <div
          className="fi-reveal"
          id={id + "-book"}
          data-open={expanded}
          inert={!expanded}
        >
          <div>
            <div className="fi-content">
              <FutureGlassSelect
                density="standard"
                label="View the example as"
                value={scope}
                onChange={setScope}
                options={[
                  { value: "", label: "All agencies" },
                  ...ROSTER.map((row) => ({
                    value: row.agency,
                    label: row.agency,
                  })),
                ]}
              />
              <span className="sr-only" role="status">
                {expanded
                  ? (scope || "All agencies") + " " + visible + " active sales"
                  : ""}
              </span>
              <div>
                <div className="fi-total">
                  <strong>
                    <span aria-hidden="true">
                      <AnimatedNumber
                        value={visible}
                        duration={
                          reduced ? 0 : motionTokens.duration.considered * 1000
                        }
                      />
                    </span>
                  </strong>
                  <div key={scope}>
                    Active sales
                    <small>
                      {selected
                        ? `Visible to ${selected.name} at ${selected.agency}`
                        : "Across all example agencies"}
                    </small>
                  </div>
                </div>
                <div
                  className="fi-list"
                  data-open={!selected}
                  inert={!!selected}
                >
                  <div>
                    <p className="fi-caption">Share of example active sales</p>
                    {ROSTER.map((row, index) => (
                      <div
                        className="fi-row"
                        key={row.agency}
                        style={
                          {
                            "--step":
                              (index + 1) * motionTokens.stagger.item + "s",
                          } as CSSProperties
                        }
                      >
                        <div
                          className="fi-mark"
                          aria-hidden="true"
                          style={
                            {
                              "--fi-tone": tones[index % tones.length],
                            } as CSSProperties
                          }
                        >
                          {row.agency
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((word) => word.charAt(0))
                            .join("")}
                        </div>
                        <div className="fi-detail">
                          <strong>{row.agency}</strong>
                          <small>{row.name}</small>
                        </div>
                        <b>{row.sales.toLocaleString("en-GB")}</b>
                        <div className="fi-track" aria-hidden="true">
                          <i
                            style={{
                              width: `${total ? (row.sales / total) * 100 : 0}%`,
                              backgroundColor: tones[index % tones.length],
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                {selected && (
                  <p className="fi-caption">
                    Only this agency’s sales are visible in its view.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
