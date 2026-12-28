import { useLayoutEffect, useRef, useState } from "react";
import { Portrait, SceneImage, ico } from "./preview";
import { peopleOf } from "./file-model";
import { Pause, Play, X } from "@phosphor-icons/react";
import { HomeImage } from "./chain";
import { responsibility, branch } from "./business";
import { held } from "./post";
const clamp = (n) => Math.max(0, Math.min(1, n)),
  mix = (a, b, t) => a + (b - a) * t;
const ramp = (a, b, t) => clamp((t - a) / (b - a));
const ease = (x) => x * x * x * (10 + x * (6 * x - 15));
const spring = (x) => 1 - Math.exp(-6.65 * x) * (Math.cos(7.3 * x) + 0.71 * Math.sin(7.3 * x));
const arc = (a, b, c, d, t) => mix(mix(mix(a, b, t), mix(b, c, t), t), mix(mix(b, c, t), mix(c, d, t), t), t);
const { sin, cos, PI } = Math;
const move = (n, x, y, r, angle = 0, scale = 1) => {
  n.style.transform =
    "translate3d(" +
    x +
    "px," +
    y +
    "px,0) translate(-50%,-50%) rotate(" +
    angle +
    "deg) scale(" +
    r +
    "," +
    r * scale +
    ")";
};
const mid = (r, h) => (h ? r.top + r.height / 2 : r.left + r.width / 2);
function companions(d) {
  const list = [];
  for (const side of ["buyer", "seller"]) {
    const ids = peopleOf(d, side);
    const peers = branch(d, side === "buyer" ? "down" : "up");
    if (ids.length) list.push({ ids, id: side });
    if (peers.length) list.push({ homes: peers, id: side + "-home" });
  }
  return list;
}
export function Launch({ request, c, reduced, arrived, landed, replay }) {
  const { d, night, entry, scene } = c,
    hub = entry === "welcome";
  const root = useRef(null),
    seeking = useRef(false),
    progress = useRef(0),
    [paused, pause] = useState(false);
  const [line, say] = useState("Adding sale…");
  const list = companions(d),
    controls = useRef(null),
    text = useRef(null),
    anim = useRef(null);
  const time = hub ? 2810 : 1840,
    suspended = held(c);
  const label =
    request.label ||
    (suspended
      ? "Saved on hold"
      : c.prior
        ? "New buyer added"
        : c.out
          ? "Handed to " + responsibility(c).name
          : "Sale added");
  useLayoutEffect(() => {
    const host = root.current,
      el = (s) => host.querySelector(s),
      hero = el(".p4-move-pic"),
      backdrop = el(".p4-stage-bg"),
      sweep = el(".p4-flash"),
      check = el(".p4-ink"),
      copy = el(".p4-stage-title"),
      orb = el(".p4-liquid");
    const glyph = check.querySelector("path"),
      trace = check.querySelector("circle"),
      cv = orb.querySelector("canvas"),
      pen = cv.getContext("2d");
    const actors = [...host.querySelectorAll(".p4-actor")],
      paths = [...host.querySelectorAll(".p4-fibre")],
      warm = el(".p4-aura"),
      pad = el(".p4-replay"),
      v = el("svg.p4-web");
    const arcLength = trace.getTotalLength(),
      penLength = glyph.getTotalLength();
    const leader = el(".p41-leader"),
      halo = el(".p41-seal-light"),
      stroke = el(".p41-stroke");
    trace.style.strokeDasharray = String(arcLength);
    glyph.style.strokeDasharray = String(penLength);
    const direct = scene.current,
      source = document.querySelector("#current canvas");
    let destination, target;
    let raf = 0,
      start = 0,
      stop = false,
      ret = null,
      t = 0,
      route = null,
      w = 0,
      h = 0,
      tick = 0,
      deliver = false,
      lastUpdate = "",
      lastFrame = -90,
      elapsed = 0,
      log = 0;
    const status = (msg) => {
      if (lastUpdate !== msg) {
        lastUpdate = msg;
        say(msg);
      }
    };
    const glass = (x, y, r, t2, u, angle, press, burst) => {
      move(orb, x, y, r / 180, 0);
      if (!direct?.gpu || !source) {
        orb.dataset.photo = "1";
        return;
      }
      if (elapsed - lastFrame < 18 && elapsed >= lastFrame) return;
      lastFrame = elapsed;
      try {
        const skim = 0.08 * press + 0.12 * u + 0.8 * burst;
        direct.gpu.draw(
          {
            t: 1.85 + t2 * 25e-4 + 1.3 * u,
            day: !night,
            work: 0.16 * press * (1 - burst),
            gather: 0.22 + 0.24 * press + 0.51 * burst,
            alert: 0,
            letter: 0,
            clock: 0,
            angle,
            wind: 0.3,
            funnel: 1,
            rise: 1,
            hands: 6 * PI,
            flight: 0,
            reach: [cos(angle), -sin(angle), 0.42 * (1 - u), 0.3 * sin(t2 * 6e-3)],
            response: [0.3, 0, burst, 0.1],
            skim: [skim, 0.12 * sin(t2 * 4e-3), burst],
          },
          { sx: 0, sy: 0, sh: 0, x: 0, y: 0, h: 0, pulse: 0, turn: -0.22 + 0.65 * u, pitch: sin(t2 * 3e-3) * 0.35 },
        );
        pen.clearRect(0, 0, 320, 320);
        pen.drawImage(source, 0, 0, 320, 320);
      } catch {
        orb.dataset.photo = "1";
      }
    };
    function measure() {
      w = host.clientWidth;
      h = host.clientHeight;
      destination = document.querySelector(".p4-destination");
      target = destination?.querySelector("[data-destination]");
      route = target?.getBoundingClientRect();
    }
    measure();
    const incoming = document.querySelector(".p4-surface"),
      original = incoming?.querySelector("[data-from]");
    if (replay && incoming) {
      incoming.querySelector(".p4-scroll").scrollTop = request.offset || 0;
      request.photo = original?.getBoundingClientRect();
      request.button = incoming.querySelector(".p41-go")?.getBoundingClientRect();
    }
    if (original) original.style.visibility = "hidden";
    let observer = new ResizeObserver(() => {
      measure();
      if (replay && seeking.current) draw();
    });
    observer.observe(host);
    const draw = () => {
      if (!w || !h) return;
      const k = (t * 2310) / time,
        s = (a, b) => ease(ramp(a, b, k));
      if (!route && deliver) measure();
      if (destination) {
        destination.toggleAttribute("data-settling", k >= 1930);
        destination.toggleAttribute("data-photo-ready", k >= 2100);
      }
      const startPic = request.photo;
      const inSight = startPic && startPic.top > 48 && startPic.bottom < h - 98;
      const z = Math.min(1.13, w / 395, h / 675),
        cx = w * 0.5,
        cy = h * 0.458,
        side = Math.round(142 * z);
      const ax = inSight ? mid(startPic, 0) : cx,
        ay = inSight ? mid(startPic, 1) : cy + 80 * z;
      const rise = s(0, 653),
        travel = route ? s(1600, 2285) : 0,
        give = route ? 1 - s(1610, 1890) : 1;
      const hold = Math.max(0, elapsed - t);
      const breathing = sin(hold * 3e-3) * 3 * z * s(470, 840) * (1 - s(860, 1210));
      const box = route || { left: cx - side / 2, top: cy - side / 2, width: side, height: side };
      const targetX = mid(box, 0),
        targetY = mid(box, 1);
      const x =
        mix(ax, cx, rise) -
        Math.min(43, w * 0.07) * sin(PI * rise) +
        (targetX - cx) * travel +
        sin(travel * PI) * (targetX < cx ? -14 : 14);
      const y =
        mix(ay, cy, rise) - sin(PI * rise) * 18 + breathing + (targetY - cy) * travel - 23 * sin(PI * travel);
      const expand = (spring(ramp(0, 715, k)) - rise) * 9;
      const dx = mix(mix(inSight ? startPic.width : side * 0.72, side, rise) + expand, box.width, travel);
      const dy = mix(mix(inSight ? startPic.height : side * 0.72, side, rise) + expand, box.height, travel);
      const angle = sin(PI * rise) * -5 + sin(PI * travel) * 2.4;
      hero.style.width = dx + "px";
      hero.style.height = dy + "px";
      hero.style.borderRadius = mix(mix(18, 33, rise) * z, hub ? 19 : 22, travel) + "px";
      hero.style.opacity = (inSight ? 1 : s(0, 240)) * (route ? 1 - s(2120, 2270) : 1);
      move(hero, x, y, 1, angle);
      hero.style.setProperty("--seal", String((1 - travel) * s(80, 650)));
      hero.style.setProperty("--tilt", 3.5 * sin(rise * PI) + "deg");
      const bright = s(440, 1130);
      sweep.style.transform = "translateX(" + mix(-140, 165, bright) + "%) skewX(-22deg)";
      const fog = s(8, 415) * (route ? 1 - s(1610, 2270) : 1);
      backdrop.style.opacity = fog;
      if (incoming) {
        incoming.style.opacity = String(1 - s(0, 390));
        incoming.style.transform = "translateY(" + rise * 10 + "px) scale(" + (1 - rise * 0.025) + ")";
      }
      const fromX = request.button ? mid(request.button, 0) : cx + 59 * z,
        fromY = request.button ? mid(request.button, 1) : cy + 202 * z;
      const release = s(862, 1170),
        float = s(520, 798) * (1 - release);
      const seep = s(70, 515),
        pulse = sin(hold * 28e-4) * float;
      const orbit = (n) => {
        const lift = ease(ramp(0, 706, n));
        const f = ease(ramp(480, 1120, n)),
          theta = (-0.69 + f * 0.91) * PI;
        const dist = mix(112, 83, f);
        return [
          mix(fromX, cx + z * (dist * cos(theta) + 5 * pulse), lift) - z * 117 * sin(lift * PI),
          mix(fromY, cy + z * (dist * sin(theta) + 4 * pulse), lift) - 24 * z * sin(lift * PI),
        ];
      };
      const [px, py] = orbit(k),
        [lx, ly] = orbit(k - 55);
      const alpha = s(0, 132) * (1 - s(991, 1195));
      orb.style.opacity = alpha;
      orb.style.zIndex = k < 425 ? "1" : "4";
      hero.style.zIndex = "2";
      if (alpha > 2e-3)
        glass(
          px,
          py,
          z * (74 + seep * 47 - 76 * release),
          elapsed,
          s(427, 1120),
          Math.atan2(py - ly, px - lx),
          seep,
          release,
        );
      let ribbon = "";
      for (let j = 0; j <= 12; j++) {
        const depth = mix(38, 88, s(540, 755));
        const [u, v2] = orbit(k - depth + (j * depth) / 12);
        ribbon += (j ? " L" : "M") + u + " " + v2;
      }
      leader.setAttribute("d", ribbon);
      leader.style.opacity = String(0.38 * alpha * (1 - float));
      const scale = spring(ramp(998, 1445, k));
      const sealX = x + dx * 0.415,
        sealY = y + dy * 0.405;
      move(check, sealX, sealY, Math.max(1e-3, scale * z * (1 - s(1590, 1880))));
      check.style.opacity = s(994, 1105) * (route ? 1 - s(1610, 1820) : 1);
      trace.style.strokeDashoffset = String(arcLength * (1 - s(1040, 1340)));
      const ink = ramp(1200, 1480, k);
      const line2 =
        ink < 0.33 ? 0.34 * (ink / 0.33) ** 1.55 : 0.34 + 0.66 * (1 - (1 - (ink - 0.33) / 0.67) ** 1.68);
      glyph.style.strokeDashoffset = String(penLength * (1 - line2));
      glyph.style.opacity = ink > 0 ? "1" : "0";
      const endpoint = glyph.getPointAtLength(penLength * line2);
      stroke.setAttribute("cx", endpoint.x);
      stroke.setAttribute("cy", endpoint.y);
      stroke.style.opacity = String(s(1220, 1275) * (1 - s(1460, 1530)));
      const gleam = s(1170, 1660);
      halo.style.opacity = String(Math.sin(PI * gleam) * 0.75);
      halo.style.transform = "translate3d(" + (gleam * 140 - 112) + "%,0,0) rotate(28deg)";
      move(copy, cx, cy + side * 0.5 + 49 * z + 16 * (1 - rise) - 12 * (1 - give), 1);
      copy.style.opacity = s(260, 610) * give;
      warm.style.opacity = s(100, 550) * (1 - s(1190, 1810));
      move(warm, cx, cy, z * (0.9 + 0.13 * sin(elapsed * 5e-3)));
      actors.forEach((node, i) => {
        const who = list[i],
          left = who.id.startsWith("buyer"),
          sg = left ? -1 : 1,
          home = !!who.homes;
        const stacked = (who.ids || who.homes).length > 1;
        const lag = (left ? 0 : 43) + (home ? 61 : 0);
        const appear = ramp(358 + lag, 812 + lag, k),
          depart = s(930 + lag * 0.76, 1328 + lag * 0.86);
        const radial = spring(appear) * (1 - depart);
        const tip = sg * z * (home ? 119 : 125);
        const safe = z * (stacked ? 38 : 32);
        const centreX = Math.max(safe, Math.min(w - safe, x + tip * radial - 10 * z * sg * sin(PI * depart)));
        const centreY =
          y +
          z * (home ? 48 : -45) * radial +
          z * 21 * sin(PI * appear) * sg +
          sin(3e-3 * elapsed + i * 3) * 2 * z +
          16 * sg * z * sin(PI * depart);
        move(node, centreX, centreY, z * (0.48 + 0.52 * radial), home ? sg * (stacked ? 3 : 6) * radial : 0);
        const a = clamp(appear * 2) * (1 - depart);
        node.style.opacity = String(a);
        const path = paths[i],
          bend = sg * z * (home ? -21 : 19) * sin(radial * 2.1);
        path.setAttribute(
          "d",
          "M" +
            (x + sg * z * 54) +
            " " +
            (y + (home ? 1 : -1) * z * 19) +
            " Q" +
            (x + sg * 104 * z * radial) +
            " " +
            (y + bend + (home ? 1 : -1) * z * 16) +
            " " +
            centreX +
            " " +
            centreY,
        );
        path.style.opacity = String(0.79 * a);
      });
      if (controls.current) {
        controls.current.value = String(Math.round(t));
        text.current.textContent = (t / 1e3).toFixed(2) + "s";
      }
    };
    function next(now) {
      if (stop) return;
      if (!start) start = now;
      const dt = Math.min(Math.max(0, now - start), 135);
      start = now;
      if (dt > 74 && ++log === 2) direct?.gpu?.reduce(true);
      if (!seeking.current) {
        elapsed += dt;
        t += dt;
      } else if (deliver) {
        raf = requestAnimationFrame(next);
        return;
      }
      const dwell = (time * 810) / 2310;
      if (!ret && t > dwell) t = dwell;
      if (ret && !ret.record) {
        if (elapsed >= Math.min(460, dwell) || reduced) {
          arrived(ret);
          return;
        }
      }
      if (ret?.record && !deliver && (reduced || replay || elapsed > 440)) {
        deliver = true;
        arrived(ret);
        requestAnimationFrame(measure);
      }
      if (reduced) {
        if (deliver) {
          status(label);
          landed();
          return;
        }
        status("Adding sale…");
        backdrop.style.opacity = "1";
        copy.style.opacity = "1";
        move(copy, w / 2, h / 2 + 70, 1);
        hero.style.opacity = "1";
        move(hero, w / 2, h / 2 - 36, 1);
      } else {
        progress.current = clamp(t / time);
        status(
          deliver && t >= time * 0.53
            ? ret?.record?.chainFailed || ret?.record?.failed?.length || ret?.record?.incomplete
              ? "Sale saved"
              : label
            : elapsed > 1800
              ? "Still saving your sale…"
              : "Adding sale…",
        );
        draw();
        if (t >= time && deliver && !seeking.current) {
          status(hub ? "Opening your Hub…" : "Opening your property file…");
          landed();
          return;
        }
      }
      raf = requestAnimationFrame(next);
    }
    anim.current = (ms) => {
      t = ms;
      elapsed = ms;
      lastFrame = -90;
      status(t >= time * 0.53 ? label : "Adding sale…");
      measure();
      draw();
    };
    request.result
      .then((res) => {
        ret = res;
      })
      .catch(() => (ret = { error: "storage" }));
    raf = requestAnimationFrame(next);
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      destination?.removeAttribute("data-settling");
      destination?.removeAttribute("data-photo-ready");
      if (original) original.style.visibility = "";
      if (incoming) {
        incoming.style.opacity = "";
        incoming.style.transform = "";
      }
    };
  }, []);
  return (
    <div ref={root} className="p4-launch" data-replay={replay || void 0}>
      <div className="p4-stage-bg" />
      <div className="p4-aura" />
      <svg className="p4-web" aria-hidden="true" width="100%" height="100%">
        <defs>
          <linearGradient id="p4silk" x2="1" y2=".4">
            <stop stopColor="#f89b67" />
            <stop offset=".52" stopColor="#d7b1fd" />
            <stop offset="1" stopColor="#569ce2" />
          </linearGradient>
        </defs>
        <path className="p41-leader" stroke="url(#p4silk)" strokeLinecap="round" strokeWidth="2.3" fill="none" />
        {list.map((n) => (
          <path className="p4-fibre" stroke="url(#p4silk)" fill="none" strokeWidth="2" key={n.id} />
        ))}
      </svg>
      <div className="p4-liquid">
        <canvas width="320" height="320" />
        <img src="/welcome/2-0.png" alt="" />
      </div>
      {list.map((who) => (
        <div key={who.id} className="p4-actor" aria-hidden data-many={(who.ids || who.homes).length > 1 || void 0}>
          {who.ids
            ? who.ids.slice(0, 2).map((k) => <Portrait key={k} d={d} k={k} size={who.ids.length > 1 ? 37 : 46} />)
            : who.homes.slice(0, 2).map((n) => <HomeImage n={n} key={n.uid} />)}
          {(who.homes || who.ids).length > 2 && <small>+{(who.homes || who.ids).length - 2}</small>}
        </div>
      ))}
      <div className="p4-move-pic">
        <div>
          <SceneImage d={d} />
          <span className="p4-flash" />
        </div>
      </div>
      <div className="p4-ink" data-held={suspended || void 0}>
        <i className="p41-seal-light" />
        <svg
          viewBox="0 0 44 44"
          aria-hidden
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.35"
        >
          <circle cx="22" cy="22" r="17.7" transform="rotate(-98 22 22)" />
          <path d={suspended ? "M22 12 V22 L28 26" : "M13.8 21.5 L19.6 27.3 L31 15.8"} strokeWidth="3.1" />
          <ellipse className="p41-stroke" rx="1.9" ry="1.9" stroke="none" fill="currentColor" />
        </svg>
      </div>
      <div className="p4-stage-title">
        <strong>{d.street}</strong>
        <div role="status">
          <span key={line}>{line}</span>
        </div>
      </div>
      {replay && !reduced && (
        <div className="p4-replay">
          <button
            type="button"
            aria-label={paused ? "Play" : "Pause"}
            onClick={() => {
              seeking.current = !paused;
              pause(!paused);
            }}
          >
            {ico(paused ? Play : Pause, 20)}
          </button>
          <input
            ref={controls}
            type="range"
            min="0"
            max={time}
            step="1"
            aria-label="Creation timeline"
            onInput={(e) => {
              seeking.current = true;
              pause(true);
              anim.current(+e.currentTarget.value);
            }}
          />
          <span ref={text} />
          <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="End replay" onClick={landed}>
            {ico(X, 21)}
          </button>
        </div>
      )}
    </div>
  );
}
