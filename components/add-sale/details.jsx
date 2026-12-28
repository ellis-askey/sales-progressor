import { useId } from "react";
export function PlanIllustration({ kind }) {
  const id = "folio" + useId().replace(/[^a-z0-9]/gi, "");
  const wash = "url(#" + id + "-paper)",
    edge = "url(#" + id + "-rim)";
  const note = (front = false) => (
    <g>
      <rect x="8" y="14" width="52" height="31" rx="4" fill={wash} stroke={edge} />
      <path d="M15 17H53q0 4 4 4v17q-4 0-4 4H15q0-4-4-4V21q4 0 4-4Z" opacity=".45" strokeWidth=".7" />
      {[0, 1].map((i) => (
        <g key={i} transform={"translate(" + (i ? 49 : 19) + " 29.5)"}>
          {Array.from({ length: 10 }, (_, k) => (
            <ellipse key={k} rx="4" ry="6.3" strokeWidth=".45" opacity=".23" transform={"rotate(" + k * 18 + ")"} />
          ))}
        </g>
      ))}
      <ellipse cx="34" cy="29.5" rx="10" ry="12" fill={wash} strokeWidth=".8" />
      {front && (
        <path
          className="draught"
          pathLength="1"
          d="M38 25.7c-1.7-4.3-7.5-2.8-6.2 2.8q1.5 6-2 7h9m-9.4-6.2h7"
          strokeWidth="2"
        />
      )}
    </g>
  );
  const home = (x, y, lit) => (
    <g transform={"translate(" + x + " " + y + ")"}>
      <path d="M2 13v18h24V13L14 3Z" fill={wash} stroke={edge} />
      <path d="M19 7V3h4v8m-23 3L14 1l14 13" strokeWidth="2.15" />
      <path d="M7 30v-9h6v9M18 21h4v5h-4zm-8-9h8v5h-8zm4 0v5" strokeWidth="1" fill={lit ? "#ffdb9d" : "none"} />
    </g>
  );
  return (
    <svg
      viewBox="0 0 76 66"
      className={"study " + kind}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <linearGradient id={id + "-paper"} x1=".25" x2=".8" y2="1">
          <stop stopColor="var(--paper-hi)" />
          <stop offset="1" stopColor="var(--paper-lo)" />
        </linearGradient>
        <linearGradient id={id + "-rim"} x1="0" y1="0" x2=".75" y2=".8">
          <stop stopColor="currentColor" stopOpacity=".48" />
          <stop offset="1" stopColor="currentColor" />
        </linearGradient>
      </defs>
      {kind === "loan" ? (
        <>
          <g className="rear" transform="rotate(12 46 34)">
            <rect x="32" y="7" width="31" height="42" fill={wash} rx="4" stroke={edge} />
            <path d="M39 14h15m-15 4h18m-18 4h18m-18 4h12" opacity=".5" />
          </g>
          <g className="front">
            <path d="M12 26H58V51H12Z" fill={wash} fillOpacity=".92" stroke="none" />
            {[15, 27, 39, 51].map((x, i) => (
              <g key={x} style={{ "--beat": 130 + i * 58 + "ms" }} className="pillar">
                <rect x={x} y="27" width="4.8" height="20" rx="1.6" fill={wash} />
                <path d={"M" + (x - 1) + " 28h7M" + (x - 1) + " 47h7"} />
              </g>
            ))}
            <path d="M9 24L35 10l26 14v3H9zM12 48h46v4H12zm-3 4h52v4H9z" fill={wash} stroke={edge} />
            <path d="M17 23l18-9.6L53 23" opacity=".5" strokeWidth=".88" />
            <circle cx="35" cy="20" r="2.4" fill="currentColor" stroke="none" />
            <path className="draught" d="M6 56h57" pathLength="1" strokeWidth="2" />
          </g>
        </>
      ) : kind === "cash" ? (
        <>
          <g className="rear">
            <g transform="translate(1 -1) rotate(-14 32 34)">{note()}</g>
          </g>
          <g className="front">
            <g transform="translate(6 8) rotate(9 34 28)">{note(true)}</g>
          </g>
        </>
      ) : kind === "linked" ? (
        <>
          <g className="rear">{home(5, 8, false)}</g>
          <g className="front">{home(42, 24, true)}</g>
          <g className="draught" pathLength="1">
            <path pathLength="1" d="M19 43v3q0 6 6 6h11m20-31v-2q0-6-6-6H38" strokeDasharray="2.2 3" />
          </g>
          <g transform="translate(37 34) rotate(-40)">
            <g className="knot" strokeWidth="2.6">
              <rect x="-11" y="-4" width="14" height="8" rx="4" fill={wash} />
              <path d="M0 4h7a4 4 0 000-8H0a4 4 0 000 8" />
            </g>
          </g>
        </>
      ) : (
        <>
          <g className="rear">
            <path d="M10 48V14q0-3 4-3h14l5 6h26q4 0 4 4v27Z" fill={wash} />
          </g>
          <g className="front" transform="rotate(7 40 23)">
            <rect x="23" y="7" width="32" height="42" rx="3" fill={wash} />
            <path d="M29 14h12m-12 5h19m-19 4h15" opacity=".65" />
          </g>
          <path d="M10 53l-3-22q-.5-4 4-4h52q4 0 3 4l-3 22q-.5 3-4 3H14q-4 0-4-3Z" fill={wash} stroke={edge} />
          <path className="draught" pathLength="1" d="M28 45l9-8 9 8m-15-2v7h12v-7m-7 7v-4h2v4" />
        </>
      )}
    </svg>
  );
}
export function Discovery() {
  return (
    <div className="finding finder" role="status">
      <div aria-hidden="true">
        <img alt="" src="/welcome/2-0.png" />
        <canvas id="finder-lens" width="152" height="152" />
      </div>
      Looking up addresses…
    </div>
  );
}
export function Facade({ pc = "", town = "", compact = false }) {
  const uid = "street" + useId().replace(/[^a-z0-9]/gi, "");
  const ink = (id) => "url(#" + uid + id + ")";
  const day = ["#a6bdd0", "#e8d9ce", "#feebd0", "#ffe5bf"];
  const panes = (x, y, w = 24, h = 42) => (
    <g transform={"translate(" + x + " " + y + ")"}>
      <rect x="-1" y="-3" width={w + 2} height={h + 5} fill="#dfd6ca" stroke="#d6cab6" />
      <rect width={w} height={h} fill={ink("glass")} stroke="#f5e9d6" strokeWidth="1.4" />
      <path d={"M0 " + h * 0.34 + "h" + w + "M" + w * 0.5 + " 0v" + h} stroke="#f9eee0" strokeWidth="1.65" />
      <path d={"M-4 " + (h + 2) + "h" + (w + 8)} stroke="#fff6e4" strokeWidth="3.1" />
    </g>
  );
  const house = (i) => (
    <g key={i} transform={"translate(" + (i * 150 - 30) + " 0)"}>
      <path d="M11 100V49h18v45" fill="#a36c56" />
      <path d="M9 48h22m-17-1v-9m12 9v-9" strokeWidth="6" stroke="#805746" />
      <path d="M0 135L22 72H123l27 63Z" fill={ink("roof")} />
      <path d="M0 135H150V292H0Z" fill={i % 2 ? "#c38f72" : "#e1c0a1"} />
      <path d="M0 135H150V292H0Z" fill={ink("brick")} />
      <path d="M0 135h150v9H0z" fill="#402930" opacity=".2" />
      <path d="M0 135h150" stroke="#f4e6d0" strokeWidth="5" />
      <path d="M50 141L96 74l46 67v48H50Z" fill="#eadcca" />
      <path d="M55 134l41-55 42 55z" fill="#d4c0aa" />
      <path d="M96 81v52m-27 0 27-22 27 22M61 133h70" stroke="#78554a" strokeWidth="3" fill="none" />
      <path d="M44 143l52-71 52 71m-106-7 54-72 54 72" stroke="#523f3e" strokeWidth="4" fill="none" />
      <path d="M44 138l52-70 51 70" stroke="#fff0db" strokeWidth="5" fill="none" />
      {panes(15, 151, 24, 30)}
      <path d="M4 291V224a23 23 0 0 1 46 0v67" fill="#855e50" />
      <path d="M9 291V224a18 18 0 0 1 36 0v67" fill="#2f4451" />
      <path d="M11 225h32M27 208v16M13 214l14 11 15-12" stroke="#dacaae" strokeWidth="2" fill="none" />
      <path d="M54 285V155l12-16h60l12 16v130Z" fill="#f2e5d4" />
      <path d="M54 285V155l12-16v146M138 285V155l-12-16v146" fill="#d5bda5" />
      {[144, 212].map((y) => (
        <g key={y}>
          {panes(71, y, 23, 43)}
          {panes(98, y, 23, 43)}
          {panes(56, y + 3, 11, 40)}
          {panes(125, y + 3, 11, 40)}
        </g>
      ))}
      <path d="M50 204l8-13h76l8 13z" fill={ink("roof")} stroke="#816454" strokeWidth="1" />
      <path d="M49 205h94" stroke="#f9f1dc" strokeWidth="4" />
    </g>
  );
  return (
    <svg
      className={"facade" + (compact ? " slim" : "")}
      viewBox="0 0 640 300"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={uid + "sky"} x1=".28" y1="0" x2=".74" y2="1">
          {day.map((stopColor, i) => (
            <stop key={i} offset={i / 3} stopColor={stopColor} />
          ))}
        </linearGradient>
        <linearGradient id={uid + "glass"} x1="0" x2=".45" y2="1">
          <stop stopColor="#61788a" />
          <stop offset=".44" stopColor="#a4b8b8" />
          <stop offset="1" stopColor="#565361" />
        </linearGradient>
        <pattern id={uid + "brick"} width="18" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 0h18M0 4h18M9 0v4M0 4v4" stroke="#945b44" strokeWidth=".7" opacity=".27" />
        </pattern>
        <pattern
          id={uid + "roof"}
          width="14"
          height="7"
          patternUnits="userSpaceOnUse"
          patternTransform="skewX(-10)"
        >
          <rect width="14" height="7" fill="#675657" />
          <path d="M1 0v7M8 0v7M0 6h14" stroke="#483d3e" fill="none" opacity=".43" />
        </pattern>
        <radialGradient id={uid + "sun"}>
          <stop stopColor="#fff7d4" stopOpacity=".86" />
          <stop offset="1" stopColor="#ffcea2" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="640" height="300" fill={ink("sky")} />
      <path d="M0 120Q77 34 180 72T337 31L640 72V300H0" fill="#ede7da" opacity=".28" />
      <g className="terrace" transform={"translate(" + (((pc + town).length % 3) * 19 - 14) + " 7)"}>
        {[0, 1, 2, 3, 4].map(house)}
      </g>
      <circle cx="154" cy="35" r="213" fill={ink("sun")} />
      <g fill="#354e4a">
        {Array.from({ length: 37 }, (_, i) => (
          <circle key={i} cx={i * 19} cy={288 + 14 * Math.sin(i * 4)} r={20 + 12 * Math.cos(i * 2)} opacity=".89" />
        ))}
      </g>
    </svg>
  );
}
