import { makeCurrent } from "./presence";
export const FINISH = 6650,
  QUICK = 2790;
export const marks = (d = FINISH) =>
  d === QUICK ? [0, 230, 575, 880, 1250, QUICK] : [0, 560, 1080, 2180, 3770, FINISH];
const $ = (id) => document.getElementById(id);
const mix = (a, b, f) => a + (b - a) * f;
const sat = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const softer = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const { sin, cos, PI } = Math;
const clamp = (a, t, b) => Math.max(a, Math.min(t, b));
const eased = (x, y, t) => smooth(sat((t - x) / (y - x)));
const easeOut = (x) => 1 - (1 - x) ** 3;
const pop = (x) => 1 - (1 + 6 * x) * Math.exp(-8 * x) * (1 - x);
const point = (s, a = 0.5, b = 0.5) => [s.l + a * s.w, s.t + b * s.h];
const blend = ([x, y], [a, b], t, ax = 0, ay = 0) => [
  mix(x, a, t) + 4 * t * (1 - t) * ax,
  mix(y, b, t) + 4 * t * (1 - t) * ay,
];
const move = (x, y, z = 0) => "translate3d(" + x + "px," + y + "px," + z + "px)";
const pose = (x, y, w, h, scale, rot = 0, rx = 0, ry = 0) =>
  move(x - w / 2, y - h / 2) +
  " perspective(1240px) rotateZ(" +
  rot +
  "deg) rotateX(" +
  rx +
  "deg) rotateY(" +
  ry +
  "deg) scale(" +
  scale +
  ")";
const css = (n, style) => {
  if (n) Object.assign(n.style, style);
};
const fade = (n, x) => {
  if (n) n.style.opacity = "" + sat(x);
};
const lift = (n, u, delta) => css(n, { opacity: sat(u), transform: move(0, (1 - u) * delta) });
const zero = { x: 0, y: 0, h: 0, sx: 0, sy: 0, sh: 0, pulse: 0, turn: 0, pitch: 0 };
function course(t, keys) {
  let j = 1;
  while (j < keys.length - 1 && t > keys[j][0]) j++;
  const a = keys[j - 1],
    b = keys[j],
    c = keys[j - 2] || a,
    d = keys[j + 1] || b,
    span = b[0] - a[0];
  const u = sat((t - a[0]) / Math.max(1, span)),
    l = smooth(u);
  const calc = (i, velocity = false) => {
    let v = (((b[i] - c[i]) * span) / (b[0] - c[0])) * (a[4] ?? 0.8),
      w = (((d[i] - a[i]) * span) / (d[0] - a[0])) * (b[4] ?? 0.8);
    return velocity
      ? ((b[i] - a[i]) * 6 * u * (1 - u) + v * (1 - 4 * u + 3 * u * u) + w * (3 * u * u - 2 * u)) / span
      : mix(a[i], b[i], l) + v * u * (1 - u) ** 2 - w * u * u * (1 - u);
  };
  let dx = calc(1, true),
    dy = calc(2, true);
  return [calc(1), calc(2), calc(3), Math.atan2(dy, dx), Math.min(1, Math.hypot(dx, dy) * 1.28)];
}
const hidden = (n) => {
  if (n) n.style.opacity = "0";
};
const realPage = (sheet, w = 340, h = 454) => {
  const ratio = sheet ? sheet.w / sheet.h : w / h;
  const a = Math.min(w, h * ratio),
    b = a / ratio;
  return { l: (w - a) / 2, t: (h - b) / 2, w: a, h: b };
};
const onPage = (a, tag) => {
  const b = realPage(a.pages?.[tag?.p || 0]);
  return {
    l: b.l + (tag?.x || 0) * b.w,
    t: b.t + (tag?.y || 0) * b.h,
    w: (tag?.w || 0.05) * b.w,
    h: (tag?.h || 0.023) * b.h,
  };
};
const cols = ["buyer", "buyer2", "buyer3", "buyer4", "seller", "seller2", "seller3", "seller4"];
export class Director {
  duration = FINISH;
  join = null;
  shortcut = false;
  source = null;
  data = null;
  trim = 1;
  speed = 1;
  reduced = false;
  state = "home";
  ms = 0;
  clock = 0;
  last = 0;
  raf = 0;
  gpu = null;
  report = -100;
  since = 0;
  pointer = [0, 0];
  aim = [0, 0];
  hard = 0;
  timeSeed = 1.2;
  roll = 0;
  intro = 0;
  constructor(callbacks) {
    this.cb = callbacks;
    this.reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
    this.measure();
    addEventListener("resize", this.size);
    document.addEventListener("visibilitychange", this.visible);
    $("heroTarget").addEventListener("pointermove", this.hover);
    $("heroTarget").addEventListener("pointerleave", this.away);
    $("heroTarget").addEventListener("pointercancel", this.away);
    const cv = $("current").querySelector("canvas");
    cv.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.gpu = null;
      fade(cv, 0);
      fade(cv.nextElementSibling, 1);
    });
    cv.addEventListener("webglcontextrestored", this.initGL);
    document.fonts.ready.then(() => {
      if (!this.stopped) this.size();
    });
    requestAnimationFrame(() => requestAnimationFrame(this.initGL));
  }
  initGL = () => {
    if (this.stopped) return;
    try {
      const cv = $("current").querySelector("canvas");
      this.gpu = makeCurrent(cv);
      if (this.gpu) {
        this.gpu.reduce(false);
        this.redraw();
      }
    } catch {
      this.gpu = null;
    }
  };
  hover = (e) => {
    if (this.state !== "home" || this.reduced) return;
    const r = $("heroTarget").getBoundingClientRect();
    this.aim = [(e.clientX - r.x) / r.width - 0.6, (e.clientY - r.y) / r.height - 0.34];
  };
  away = () => {
    this.aim = [0, 0];
  };
  visible = () => {
    this.last = 0;
    this.redraw();
  };
  size = () => {
    this.measure();
    this.redraw();
  };
  measure() {
    const root = $("space").getBoundingClientRect();
    const dim = (id, sel = "") => {
      const n = sel ? $(id)?.querySelector(sel) : $(id);
      if (!n) return { l: 0, t: 0, w: 0, h: 0 };
      let r = n.getBoundingClientRect();
      return { l: r.left - root.x, t: r.top - root.y, w: r.width, h: r.height };
    };
    this.b = {
      hero: dim("heroTarget"),
      page: dim("pageTarget"),
      cover: dim("cover"),
      rail: dim("railtarget"),
      chip: dim("original"),
      buyer: dim("buyer", ".identity"),
      seller: dim("seller", ".identity"),
      q: dim("question"),
    };
    this.b.money = [dim("money", "button:first-child b"), dim("money", "button:last-child b")];
    this.b.title = dim("propertyTitle", "button");
    this.b.numberSize = parseFloat(getComputedStyle($("money").querySelector("b")).fontSize);
    this.b.titleSize = parseFloat(getComputedStyle($("propertyTitle")).fontSize);
    this.b.box = dim("result", ".filedata");
    this.b.names = Object.fromEntries(cols.map((k) => [k, dim(k, ".rolename strong")]));
    this.b.facts = Object.fromEntries(
      ["buyer", "buyer2", "buyer3", "buyer4", "seller", "seller2", "seller3", "seller4"].map((k) => [
        k,
        dim(k, ".identity"),
      ]),
    );
    this.W = root.width;
    this.H = root.height;
  }
  top() {
    $("scroller").scrollTop = 0;
  }
  home() {
    this.top();
    this.ms = 0;
    this.state = "home";
    this.shortcut = false;
    this.join = null;
    this.aim = [0, 0];
    this.intro = 0;
    this.trim = 1;
    this.redraw();
  }
  wait() {
    this.top();
    this.ms = this.reduced ? 1070 : 0;
    this.state = "wait";
    this.timeSeed = this.clock + 1.2;
    this.redraw();
  }
  start(reduced = false, elapsed = 0) {
    let waiting = this.state === "wait";
    this.shortcut = waiting && elapsed >= 2300;
    this.join = waiting && this.ms > 285 ? { ...this.lastPoint, begin: this.clock } : null;
    this.trim = 1;
    this.ms = waiting
      ? Math.min(this.ms * (this.duration === QUICK ? 0.36 : 1), this.duration === QUICK ? 310 : 802)
      : 0;
    if (waiting && elapsed >= 2300) {
      this.ms = this.duration === QUICK ? 920 : 3180;
      this.trim = this.duration === QUICK ? 1.11 : 1.75;
    } else if (waiting && elapsed > 700) {
      this.trim = this.duration === QUICK ? 1.31 : Math.min(1.68, 1 + elapsed / 2900);
    }
    this.timeSeed = this.clock + 1.2 - this.ms / 1e3;
    this.state = "play";
    this.last = 0;
    this.report = -100;
    if (reduced) return this.skip();
    this.redraw();
  }
  pause() {
    if (this.state === "play") {
      this.state = "hold";
      this.cb.position(Math.round(this.ms));
      this.redraw();
    }
  }
  resume() {
    this.state = "play";
    this.last = 0;
    this.redraw();
  }
  seek(t) {
    this.top();
    this.join = null;
    this.shortcut = false;
    this.trim = 1;
    this.state = "hold";
    this.ms = t;
    this.last = 0;
    this.redraw();
  }
  plain() {
    this.top();
    this.join = null;
    this.state = "end";
    this.ms = this.duration;
    this.redraw();
  }
  skip() {
    this.plain();
    this.cb.finish();
  }
  destroy() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    removeEventListener("resize", this.size);
    document.removeEventListener("visibilitychange", this.visible);
    $("heroTarget")?.removeEventListener("pointermove", this.hover);
    $("heroTarget")?.removeEventListener("pointerleave", this.away);
    $("heroTarget")?.removeEventListener("pointercancel", this.away);
  }
  redraw = () => {
    if (this.stopped) return;
    this.paint();
    this.schedule();
  };
  schedule() {
    if (
      !this.raf &&
      !document.hidden &&
      (this.state === "play" || (!this.reduced && (this.state === "home" || this.state === "wait")))
    ) {
      this.raf = requestAnimationFrame(this.frame);
    }
  }
  frame = (now) => {
    this.raf = 0;
    if (this.stopped || document.hidden) return;
    if (
      (this.state === "home" || this.state === "wait") &&
      document.querySelector("dialog[open]") &&
      !$("finder-lens")
    ) {
      this.last = 0;
      this.schedule();
      return;
    }
    let dt = this.last ? now - this.last : 16;
    const frameCap = this.state === "wait" && this.ms >= 1050 ? 100 : this.state === "home" ? 31 : 14;
    if (this.last && dt < frameCap) {
      this.schedule();
      return;
    }
    if (dt > 48 && dt < 450 && this.state !== "wait") this.hard++;
    if (this.hard >= 6) this.gpu?.reduce(true);
    this.last = now;
    dt = Math.min(dt, 132);
    this.clock += dt / 1e3;
    this.intro += dt;
    if (this.state === "play") {
      this.ms +=
        dt * this.speed * this.trim * (this.join ? mix(0.12, 1, eased(0, 0.28, this.clock - this.join.begin)) : 1);
      if (this.ms >= this.duration) return this.skip();
      if ($("tsp").dataset.review && this.ms > this.report + 47) {
        this.report = this.ms;
        this.cb.position(Math.round(this.ms));
      }
    } else if (this.state === "wait") this.ms = Math.min(1070, this.ms + dt);
    this.pointer = this.pointer.map((p, i) => mix(p, this.aim[i], 1 - Math.exp(-dt / 110)));
    this.paint();
    this.schedule();
  };
  paint() {
    if (!this.source) return;
    const src = this.source,
      refs = src.refs || {},
      paper = $("paper"),
      print = $("print"),
      glint = $("current"),
      wait = this.state === "wait",
      idle = this.state === "home";
    const { hero: h, page: p, cover: c, rail, chip, box, q, facts } = this.b;
    const quick = this.duration === QUICK && !wait;
    const x = this.ms;
    const t = quick
      ? x < 362
        ? (x * 930) / 362
        : x < 967
          ? 930 + ((x - 362) * 2210) / 605
          : x < 1400
            ? 3140 + ((x - 967) * 800) / 433
            : x < 2405
              ? 3940 + ((x - 1400) * 1890) / 1005
              : 5830 + ((x - 2405) * 820) / 385
      : x;
    const s = (a, b) => eased(a, b, t),
      span = (a, b, g, k) => s(a, b) * (1 - s(g, k));
    const dark = document.querySelector(".sale-intake")?.dataset.theme === "dark";
    const ongoing = idle || wait,
      phase = ongoing ? this.clock + 1.2 : this.timeSeed + x / 1e3;
    const still = this.reduced && ongoing,
      breath = still ? 0 : sin(phase * 1.89);
    const [mx, my] = this.pointer,
      open = s(0, 810),
      rest = 1 - open,
      pull = s(3830, 5020),
      body = s(4210, 5470);
    const hero = point(h, 0.392, 0.493),
      centre = point(p);
    const desk = rail.w > 0;
    const dock = desk ? point(rail) : chip.w ? point(chip) : point(c, 0.18, 0.18);
    const tilt = rest * (-8.6 + breath * 0.87 + mx * 4);
    const turn = tilt + sin(pull * PI) * (desk ? -7 : -12);
    const [px, py] = blend(
      blend([hero[0] + mx * 10, hero[1] + breath * 3 + my * 10], centre, open, -18, -12),
      dock,
      pull,
      desk ? -15 : -52,
      desk ? -36 : 27,
    );
    const width = mix(mix(h.w * 0.59, p.w, open), desk ? rail.w : 45, pull) / 340;
    const shift = (rx, ry) => [px + (rx - 170) * width, py + (ry - 227) * width];
    const sheetDim = (k) => onPage(src, refs[k]);
    const to = (k, a = 0.5, b = 0.5) => shift(...point(sheetDim(k), a, b));
    const people = cols
      .filter((k) => src[k] && refs[k]?.h)
      .sort((a, b) => refs[a].p - refs[b].p || refs[a].y - refs[b].y);
    const detail = ["street", "price", "tenure"].filter((k) => src[k] && refs[k]?.h);
    const homeMark = refs.photo ? "photo" : refs.street?.h ? "street" : detail[0] || people[0];
    const startPoint = point(h, 0.755, 0.235);
    const heroPos = [startPoint[0] + mx * 26 + 5 * breath, startPoint[1] + my * 23 + 4 * breath];
    const size = mix(h.w * 0.52, 147, s(0, 800)),
      r = Math.min(p.w / 340, p.h / 454),
      step = 1340 / Math.max(1, people.length);
    const keys = [
      [0, ...heroPos, size, 0.1],
      [
        380,
        mix(heroPos[0], centre[0] + p.w * 0.34, 0.64),
        mix(heroPos[1], centre[1] - p.h * 0.38, 0.75) - 26,
        162,
        1.22,
      ],
    ];
    let depth = 0,
      focus = null,
      pageNo = 0,
      oldPage = 0,
      pageFade = 1;
    const capture = (k, a, b) => {
      const rect = sheetDim(k),
        active = refs[k],
        v = clamp(146, rect.w * 3.48, 228) * r;
      const arrival = a - 204;
      if (t >= arrival && pageNo !== active.p) {
        oldPage = pageNo;
        pageNo = active.p;
        pageFade = s(arrival, a + 4);
      }
      const weight = span(a - 200, a - 9, b + 14, b + 226);
      if (weight > depth) {
        focus = k;
        depth = weight;
      }
      const prior = keys[keys.length - 1][0],
        wide = rect.w > 85;
      const left = wide ? Math.max(0.14, Math.min(0.38, 38 / rect.w)) : 0.48;
      const right = wide ? 1 - left : 0.53;
      const start = Math.max(prior + 22, a);
      const glance = b - start > 197 && wide;
      keys.push([start, ...to(k, left, 0.45), v * 0.98, 0.075]);
      if (glance) keys.push([b - 62, ...to(k, Math.min(0.96, right + 0.025), 0.55), v * 1.052, 0.13]);
      keys.push([b, ...to(k, right, 0.5), v * 1.01, 0.065]);
    };
    if (!quick && !wait) {
      const count = detail.length;
      const slot = 1180 / Math.max(1, count);
      detail.forEach((k, i) => capture(k, 805 + i * slot, 805 + (i + 1) * slot - 144));
      people.forEach((k, i) => capture(k, 2110 + i * step, 2110 + (i + 1) * step - Math.min(245, step * 0.42)));
    } else if (!wait) {
      const k = detail[0] || people[0];
      if (k) capture(k, 870, 2110);
      const last = people[people.length - 1];
      if (last && last !== k) capture(last, 2550, 3090);
    }
    if (wait || (!detail.length && !people.length)) {
      depth = 0;
      keys.push(
        [800, centre[0] + p.w * 0.32, centre[1] - p.h * 0.32, 129, 0.34],
        [1600, centre[0] + p.w * 0.38, centre[1] + p.h * 0.18, 103, 0.8],
      );
    }
    const homePage = refs[homeMark]?.p || 0;
    if (t >= 3410 && pageNo !== homePage) {
      oldPage = pageNo;
      pageNo = homePage;
      pageFade = s(3410, 3650);
    }
    const plate = homeMark ? onPage(src, refs[homeMark]) : { l: 100, t: 100, w: 140, h: 60 };
    const mark = point(plate);
    const birth = [centre[0] + (mark[0] - 170) * r, centre[1] + (mark[1] - 227) * r];
    const press = span(3370, 3718, 3890, 4270);
    const throat = point(c, 0.814, 0.16);
    const pin = s(3600, 3780) * (1 - s(3850, 4210)),
      recoil = sin(PI * s(3860, 4480));
    const frame = s(3840, 4950),
      lag = sin(PI * s(3790, 4380));
    const hinge = blend(birth, point(c), frame, desk ? 23 : 12, desk ? -43 : -30);
    hinge[1] += pin * 5.4 - recoil * 15;
    hinge[0] += lag * (desk ? 6 : -5);
    const subjects = cols.filter((k) => facts[k].w);
    const when = (i) => 5650 + i * Math.min(249, 710 / Math.max(subjects.length - 1, 1));
    const lastBeat = when(Math.max(0, subjects.length - 1));
    let seal = 0;
    const foot = facts[subjects[subjects.length - 1]];
    const end = foot ? point(foot) : point(box, 0.15, 0.89);
    keys.push(
      [3700, birth[0], birth[1] + 1, 126 * r, 0.04],
      [3800, birth[0] + 1, birth[1] + 6, 109 * r, 0.01],
      [3950, birth[0] + (desk ? 8 : -3), birth[1] - 15, 113 * r, 0.54],
      [4180, ...blend(birth, throat, 0.42, 12, -33), 105, 1.09],
      [4600, ...throat, 116, 1.18],
      [4830, ...point(c, 0.89, 0.72), 97, 0.99],
      [5110, ...point(c, 0.69, 1.025), 69, 0.98],
      [5340, c.l + c.w * 0.35, facts.buyer.t - 24, 67, 1.12],
    );
    subjects.forEach((k, i) => {
      const a = when(i),
        anchor = point(facts[k]);
      const last = i === subjects.length - 1;
      keys.push([a - 41, ...anchor, 87, 0.07], [a + 39, ...anchor, 88, 0.02]);
      const weight = last ? s(a - 133, a - 39) : span(a - 136, a - 41, a + 33, a + 137);
      seal = Math.max(seal, weight);
    });
    keys.push([lastBeat + 156, ...end, 89, 0.14], [6650, ...end, 123, 0]);
    let [cx, cy, sz, angle, velocity] = course(t, keys);
    if (wait) {
      const w = s(640, 1070);
      cx += w * (cos(phase * 1.7) * 18 - 11);
      cy += w * 10 * breath;
      sz += w * 8 * breath;
    }
    if (wait) this.lastPoint = { cx, cy, sz };
    if (this.join) {
      const ratio = eased(0, 0.29, this.clock - this.join.begin);
      depth *= ratio;
      cx = mix(this.join.cx, cx, ratio);
      cy = mix(this.join.cy, cy, ratio) - sin(PI * ratio) * 21;
      sz = mix(this.join.sz, sz, ratio);
      if (ratio === 1) this.join = null;
    }
    if (this.shortcut) depth = 0;
    const skim = Math.max(depth * (quick ? 0.84 : 1), seal),
      strength = 1 - s(lastBeat + 55, lastBeat + 394);
    const contact = span(3610, 3740, 3750, 3930);
    const pressure = Math.max(depth, press, span(5510, 5680, 5930, 6130) * 0.65);
    fade($("worklight"), Math.max(open * 0.59, s(3530, 4950)));
    fade($("landing"), 1 - s(0, 305));
    fade($("reading"), span(430, 840, 3480, 3900));
    const phrase = $("phrase");
    if (!wait) {
      const isName = t >= 1950,
        msg = isName
          ? people.length
            ? "Matching people to the sale"
            : "Preparing the file"
          : detail.length
            ? "Reading the property details"
            : "Checking the memorandum";
      if (phrase.textContent !== msg) phrase.textContent = msg;
      lift(phrase, quick || this.shortcut ? 0 : 1 - span(1740, 1949, 1950, 2130), 5);
    } else lift(phrase, 1, 0);
    const fades = desk ? 1 - s(4550, 5150) : 1 - s(3870, 4710);
    const deform = sin(open * PI);
    fade($("artwork"), t >= FINISH ? 0 : 1);
    css(paper, {
      opacity: fades,
      transform: pose(
        px,
        py,
        340,
        454,
        width * (1 - contact * 0.016),
        turn,
        6 * rest + deform * -10 + sin(pull * PI) * 19,
        7 * rest + sin(pull * PI) * -19,
      ),
    });
    css($("ground"), {
      opacity: 0.68 * fades,
      transform: pose(px, py + width * 219 + 12, 320, 52, width * (1 - 0.21 * deform)),
    });
    css($("foil"), {
      opacity: 0.6 * deform + 0.5 * pin,
      transform: move(-400 + 810 * (t < 3700 ? open : frame), 0),
    });
    for (const leaf of paper.querySelectorAll(".sheet-print")) {
      const i = Number(leaf.dataset.page);
      const blend2 =
        (i === pageNo ? pageFade : i === oldPage ? 1 - pageFade : 0) * (1 - 0.86 * span(3690, 4020, 4380, 5e3));
      css(leaf, { opacity: blend2, transform: move(0, i === pageNo ? (1 - pageFade) * 9 : -pageFade * 7) });
    }
    const lx = 170 + (cx - px) / width,
      ly = 227 + (cy - py) / width;
    const mag = $("loupe"),
      face = mag.firstElementChild,
      sheet = src.pages?.[pageNo];
    const rim = 0.994 * depth * (0.25 + 0.75 * pageFade) * (1 - s(3420, 3560));
    css($("lenswash"), { opacity: 0.72 * depth + 0.53 * press, transform: move(lx - 102, ly - 68) });
    const scale = sz / width,
      lw = scale * 0.499,
      lh = scale * 0.262,
      z = 1 + 0.34 * depth;
    if (sheet && this.lensSource !== sheet) {
      face.src = sheet.src;
      this.lensSource = sheet;
    }
    if (!sheet && this.lensSource) {
      face.removeAttribute("src");
      this.lensSource = null;
    }
    css(mag, {
      opacity: sheet ? rim : 0,
      width: lw + "px",
      height: lh + "px",
      transform: move(lx - lw / 2, ly - lh / 2),
    });
    css(face, { transform: move(lw / 2 - lx * z, lh / 2 - ly * z) + " scale(" + z + ")" });
    css($("ripple"), {
      opacity: span(3700, 3800, 3880, 4170) * 0.82,
      transform: pose(mark[0], mark[1], 100, 100, 0.12 + s(3680, 4240) * 2.8),
    });
    const pinprint = point(h, 0.662, 0.67),
      settle = s(25, 827);
    const startSize = [h.w * 0.53, h.w * 0.398];
    const floats = [pinprint[0] - mx * 16, pinprint[1] - my * 11 - 4 * breath];
    const printXY = t < 2e3 ? blend(floats, birth, settle, 22, -17) : hinge;
    const land = s(3840, 4940);
    const widthStart = src.photo ? plate.w * r : 99 * r,
      heightStart = src.photo ? plate.h * r : 26 * r;
    const landingSize = [c.w, c.h];
    const pw =
      mix(mix(startSize[0], widthStart, settle), landingSize[0], s(3840, 4940)) * (1 + 0.039 * pin + 0.028 * lag);
    const ph =
      mix(mix(startSize[1], heightStart, settle), landingSize[1], src.photo ? land : s(3710, 4850)) *
      (1 - 0.054 * pin + 0.06 * recoil);
    const offset = 6.6 * rest + 4 * pin;
    const bevel = mix(mix(10, 2, open), 22, land);
    const liftPrint = span(3700, 4100, 4500, 4970);
    const paperTint = 1 - s(698, 908) + span(3600, 3750, 4980, 5120);
    const isPhoto = src.photo && src.photo === this.data.photo && refs.photo;
    css($("impression"), {
      width: plate.w + "px",
      height: plate.h + "px",
      transform: move(plate.l, plate.t),
      opacity: isPhoto ? span(3650, 3730, 4560, 4890) : 0,
    });
    const specimen = $("photograph");
    if (specimen && isPhoto) {
      const a = refs.photo;
      css(specimen, {
        width: 100 / a.w + "%",
        height: 100 / a.h + "%",
        left: (-100 * a.x) / a.w + "%",
        top: (-100 * a.y) / a.h + "%",
        opacity: span(378, 748, 3750, 4210),
      });
    }
    css(print, {
      opacity: src.id === "wait" ? 0 : paperTint,
      transform: pose(
        ...printXY,
        pw,
        ph,
        1,
        (8.35 - 0.88 * breath - mx * 4) * rest + liftPrint * (desk ? -5.2 : 4.8) - lag * 3.7,
        -5 * rest + pin * 4 + recoil * 14 - lag * 8,
        5 * rest + liftPrint * (desk ? -12 : 11) + lag * (desk ? -8 : 7),
      ),
      width: pw + "px",
      height: ph + "px",
      borderRadius:
        bevel + "px " + bevel + "px " + bevel * (1 - s(4450, 4950)) + "px " + bevel * (1 - s(4450, 4950)) + "px",
      boxShadow:
        "0 1px 3px rgb(44 26 47 / " +
        0.18 * (pin + rest) +
        "),0 " +
        (5 + 13 * pin + 5 * rest) +
        "px " +
        (9 + 30 * pin + 14 * rest) +
        "px rgb(47 30 47 / " +
        (0.23 * rest + 0.33 * liftPrint) +
        ")",
    });
    css(print.firstElementChild, { inset: offset + "px", borderRadius: "inherit" });
    css($("reflection"), {
      opacity: 0.55 * rest + liftPrint * 0.8,
      backgroundPosition: mix(100, -50, frame) + "% 55%",
    });
    const backing = $("stock"),
      slip = s(3920, 4660);
    const fullHeight = this.b.money[0].t + this.b.money[0].h + 22 - box.t + 12 * (1 - s(4470, 4770));
    css(backing, {
      width: box.w + "px",
      height: fullHeight + "px",
      opacity: span(3990, 4420, 4660, 4940),
      transform: pose(
        ...blend(hinge, [box.l + box.w / 2, box.t + fullHeight / 2], slip, 0, 16),
        box.w,
        fullHeight,
        mix(0.31, 1, slip),
        (1 - slip) * (desk ? -3.5 : 4),
        0,
        (1 - slip) * 7,
      ),
    });
    fade($("result"), s(4660, 4940));
    const stack = $("result").querySelector(".filedata");
    css(stack, {
      clipPath:
        body >= 1 ? "none" : "inset(0 0 " + (1 - body) * (1 - c.h / Math.max(c.h, box.h)) * 100 + "% 0 round 22px)",
    });
    fade($("still"), s(4800, 4990));
    css($("edgeLight"), {
      opacity: span(4830, 5010, 5120, 5380) * 0.42,
      transform: move(c.w * (1.05 - s(4770, 5460) * 1.76), 0),
    });
    fade($("coverInk"), s(4770, 4980));
    fade($("rail"), s(4660, 5040));
    const ink = [$("propertyTitle").querySelector("button"), ...$("money").querySelectorAll("b")];
    ["street", "price", "tenure"].forEach((k, j) => {
      const box2 = j ? this.b.money[j - 1] : this.b.title;
      const a = j === 0 ? 3780 : j === 1 ? 3680 : 3775,
        b = j === 0 ? 4985 : j === 1 ? 5060 : 5110,
        n = $("move-" + k),
        u = s(a, b);
      const [tx, ty] = point(box2, 0, 0.5),
        rect = sheetDim(k);
      const [ix, iy] = point(rect, 0, 0.5),
        ar = centre[0] + (ix - 170) * r,
        br = centre[1] + (iy - 227) * r;
      const f = j ? this.b.numberSize : this.b.titleSize;
      const show =
        src[k] &&
        src[k] === this.data[k] &&
        refs[k]?.p === homePage &&
        n?.textContent.length < 23 &&
        box2.h < 44 &&
        (!quick || j === 0 || j === 1);
      const rise = j ? 1 - (1 - u) ** 1.32 : softer(u);
      const coord = blend(
        [ar, br],
        [tx, ty],
        rise,
        j === 1 ? -26 : j === 2 ? 17 : -6,
        j === 1 ? 11 : j === 2 ? 16 : -17,
      );
      const alpha = show ? span(a, a + (j ? 232 : 235), b - 16, b + 14) : 0;
      const sourceRatio = Math.max(0.34, Math.min(0.77, (rect.h * r) / f));
      const focus2 = softer(sat(u * 1.84));
      const paperInk = j ? (dark ? (u < 0.68 ? "#221f1e" : "#fffaf5") : "#251e1e") : "#261f1e";
      css(n, {
        opacity: alpha,
        fontSize: f + "px",
        color: j ? paperInk : "color-mix(in srgb, white " + s(4080, 4320) * 100 + "%, " + paperInk + ")",
        filter: u < 0.62 ? "blur(" + 1.1 * (1 - focus2) + "px)" : "none",
        transform: move(coord[0], coord[1] - f * 0.56) + " scale(" + mix(sourceRatio, 1, softer(u)) + ")",
        textShadow:
          (j && u < 0.7) || (!j && t < 4170)
            ? "0 0 3px white, 0 0 6px white, 0 0 9px white"
            : "0 1px 6px " + (j ? "var(--card)" : "#20130c8f"),
      });
      fade(ink[j], show ? s(b - 40, b + 3) : s(b - 205, b + 20));
      const cut = $("capture-" + k);
      css(cut, {
        width: rect.w + 4 + "px",
        height: rect.h + 2 + "px",
        transform: move(rect.l - 1, rect.t - 1),
        opacity: show && pageNo === homePage ? span(a - 82, a + 96, a + 208, a + 463) * 0.88 : 0,
      });
    });
    const visible = cols.filter((k) => facts[k].w);
    visible.forEach((k, i) => {
      const tag = refs[k],
        idx = people.indexOf(k),
        rect = tag ? sheetDim(k) : null,
        dst = facts[k];
      const clip = $("cut-" + k),
        floating = $(k + "-pass"),
        who = $(k);
      const orig = !!(rect && idx >= 0 && floating && this.data[k] === src[k]);
      const arrive = when(i);
      const inputStart = idx < 0 ? 0 : 2110 + step * idx;
      const inkUp = span(inputStart - 45, inputStart + 100, inputStart + step * 0.73, inputStart + step);
      const label = this.b.names[k];
      const natural = orig && src[k].length < 25 && label.h < 29 && (!quick || i === 0) && i < 3;
      const liftStart = arrive - (quick ? 775 : 680);
      if (orig) {
        const u = s(liftStart, arrive - 30);
        const [ex, ey] = point(dst);
        const nameY = label.t + label.h * 0.5 - ey;
        const faceAlpha = s(liftStart + 65, arrive - 180);
        const [ox] = point(rect, 0, 0.5);
        const inkOrigin = centre[0] + (ox - 170) * r;
        const drift = clamp(-114, inkOrigin - ex, 112);
        const [fx, fy] = blend([ex + drift, ey - 22], [ex, ey], u, -7, 5);
        css(floating, {
          opacity: natural ? span(liftStart + 145, arrive - 215, arrive - 100, arrive + 40) : 0,
          transform:
            move(fx - 20, fy - 20) + " scale(" + mix(0.76, 1, u) + ") translateX(" + -10 * (1 - faceAlpha) + "px)",
        });
        css(floating.lastElementChild, { transform: move(0, nameY * u) });
        fade(floating.firstElementChild, faceAlpha);
        css(clip, {
          opacity: tag.p === pageNo && !quick ? inkUp * 0.66 : 0,
          width: rect.w + 9 + "px",
          height: rect.h + 5 + "px",
          transform: move(rect.l - 4, rect.t - 2),
        });
      } else {
        fade(clip, 0);
        fade(floating, 0);
      }
      const landAt = natural ? s(arrive - 100, arrive + 40) : s(arrive - 300, arrive + 23);
      fade(who, landAt);
      fade(who.querySelector(".rolename span"), s(arrive - 50, arrive + 145));
      lift(who.querySelector("small"), s(arrive - 30, arrive + 168), 4);
      css(who.querySelector(".refraction"), {
        opacity: span(arrive - 80, arrive + 48, arrive + 78, arrive + 316),
        transform: "scale(" + (0.85 + 0.45 * s(arrive - 56, arrive + 323)) + ")",
      });
    });
    const question = $("question");
    fade(question, s(5900, 6420));
    for (let i = 0; i < question.children.length; i++)
      lift(question.children[i], s(5880 + 80 * i, 6350 + 103 * i), 12);
    css($("caustic"), {
      opacity: strength * (0.42 + 0.38 * pressure) * (1 - skim * 0.82),
      transform: pose(cx + 3, cy + sz * (0.345 - 0.2 * pressure), 130, 70, sz / 190, 9 * breath),
    });
    css(glint, { opacity: strength, transform: pose(cx, cy, 220, 220, sz / 220) });
    css(glint.firstElementChild, { opacity: (1 - skim) * 0.75 });
    css($("optic-rim"), {
      opacity: this.gpu ? 0 : skim,
      transform: move(-53, -24) + " scaleY(" + (1 + 1.14 * seal) + ")",
    });
    if (!this.gpu && strength > 0) {
      css(glint.lastElementChild, {
        transform: "rotate(" + phase * 23 + "deg) scale(" + mix(1, 0.68, depth) + ")",
        opacity: 1 - skim,
      });
    }
    if (this.gpu && strength > 0) {
      if (wait && this.ms >= 1060 && this.lastPaint && this.clock - this.lastPaint < 0.095) return;
      this.lastPaint = this.clock;
      const d = {
        t: phase * 1.09 + 0.7 * s(0, 1180) + 1.12 * s(3550, 5330),
        day: !dark,
        work: 0.22 * pressure,
        gather: 0.32 * pressure,
        alert: 0,
        letter: 0,
        clock: 0,
        angle,
        wind: 0.21 * pressure,
        funnel: 1,
        rise: 1,
        hands: 6 * PI,
        flight: 0,
        reach: [cos(angle), -sin(angle), 0.37 * velocity, 0.16 * pressure],
        response: [pressure * 0.64, 0, 0, 0],
        skim: [skim, 0.06 * sin(phase * 3), seal],
      };
      try {
        this.gpu.draw(d, { ...zero, turn: mx * 0.42 * rest, pitch: my * 0.3 * rest });
        const finder = $("finder-lens");
        if (finder && idle) {
          const ctx = finder.getContext("2d");
          if (ctx) {
            ctx.clearRect(0, 0, 152, 152);
            ctx.drawImage(glint.querySelector("canvas"), 0, 0, 152, 152);
            finder.parentNode.dataset.live = "true";
          }
        }
        fade(glint.lastElementChild, 0);
        fade(glint.querySelector("canvas"), 1);
      } catch {
        this.gpu = null;
        fade(glint.lastElementChild, 1);
        fade(glint.querySelector("canvas"), 0);
      }
    }
  }
}
