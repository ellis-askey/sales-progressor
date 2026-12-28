import { useLayoutEffect, useState, useRef } from "react";
import { LinkSimple, CaretLeft, CaretRight, Compass, PencilSimple } from "@phosphor-icons/react";
import { ico } from "./preview";
import { HomeImage } from "./chain";
import { linkTitle } from "./business";
function arrange(list, width, height) {
  const cols = Math.max(
    1,
    Math.min(5, Math.floor(width / 92), Math.ceil(Math.sqrt((list.length * width) / height))),
  );
  const rows = Math.ceil(list.length / cols);
  const pins = list.map((n, i) => {
    const row = Math.floor(i / cols);
    const col = row % 2 ? cols - (i % cols) - 1 : i % cols;
    return {
      n,
      i,
      name: n.pc || n.town || n.street || String(i + 1),
      x: ((col + 0.5) * width) / cols,
      y: 50 + (row + 0.5) * Math.max(103, (height - 54) / rows),
    };
  });
  return { pins, far: false };
}
export function Survey({ list, chosen, pick, edit, locked, toList }) {
  const box = useRef(null),
    [size, V] = useState([410, 435]);
  useLayoutEffect(() => {
    const ob = new ResizeObserver(([e]) => {
      const { width: w2, height: h2 } = e.contentRect;
      if (w2 && h2) V([w2, h2]);
    });
    ob.observe(box.current);
    return () => ob.disconnect();
  }, []);
  const [w, h] = size,
    { pins, far } = arrange(list, w, h);
  const selected = pins.find((t) => t.n.uid === chosen.uid);
  const absent = list.length - pins.length;
  const nav = (dir) => pick(list[(list.indexOf(chosen) + dir + list.length) % list.length].uid);
  const route = (a, b) =>
    "M" +
    a.x +
    " " +
    a.y +
    " Q" +
    ((a.x + b.x) / 2 + (a.y - b.y) * 0.14) +
    " " +
    ((a.y + b.y) / 2 + (b.x - a.x) * 0.14) +
    " " +
    b.x +
    " " +
    b.y;
  return (
    <div className="ch-map" aria-label="Chain order">
      <div className="map-stage" ref={box}>
        <div className="compass">
          {ico(Compass, 19)}
          <span>Chain order</span>
        </div>
        <svg className="stitches" fill="none" width="100%" height="100%" aria-hidden>
          {pins.map(
            (p, i) =>
              i > 0 &&
              pins[i - 1].i === p.i - 1 && (
                <g
                  key={p.n.uid + pins[i - 1].n.uid}
                  className={chosen === p.n || chosen === pins[i - 1].n ? "lit" : ""}
                >
                  <path d={route(pins[i - 1], p)} strokeWidth={5} stroke="var(--road)" />
                  <path d={route(pins[i - 1], p)} strokeWidth={2} strokeDasharray="4 5" strokeLinecap="round" />
                </g>
              ),
          )}
        </svg>
        {pins.map(({ x, y, name, n, i }) => (
          <button
            type="button"
            aria-pressed={chosen.uid === n.uid}
            aria-label={"Show " + linkTitle(n)}
            key={n.uid}
            className="ch-pin"
            onClick={() => pick(n.uid)}
            style={{ left: x, top: y }}
          >
            <span>
              <HomeImage n={n} />
              <b>{i + 1}</b>
            </span>
            <small>{name}</small>
          </button>
        ))}
        {absent > 0 && (
          <span className="unaligned">{absent === list.length ? "No links yet" : absent + " off map"}</span>
        )}
      </div>
      <div className="map-note">
        <div className="focus-line">
          {list.length > 1 && (
            <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="Previous property" onClick={() => nav(-1)}>
              {ico(CaretLeft, 18)}
            </button>
          )}
          <div key={chosen.uid} className="focus-note">
            <strong>{linkTitle(chosen)}</strong>
            <small>
              {chosen.uid === "home"
                ? "This sale"
                : chosen.kind === "file"
                  ? chosen.stage
                  : chosen.agent || chosen.firm || "Other agent"}
              {!selected ? " · Location unavailable" : ""}
            </small>
          </div>
          {list.length > 1 && (
            <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="Next property" onClick={() => nav(1)}>
              {ico(CaretRight, 18)}
            </button>
          )}
        </div>
        {!locked && (
          <div className="map-links">
            {chosen.uid !== "home" && (
              <button className="textact" onClick={() => edit({ item: chosen, side: chosen.side })}>
                {ico(PencilSimple, 16)}
                {chosen.kind === "file" ? "View link" : "Edit link"}
              </button>
            )}
            <button className="textact list-back" onClick={toList}>
              {ico(LinkSimple, 16)}Show in chain
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
