"use client";

// The dictation control: a bare mic that becomes a live voice-memo waveform with
// a stop button while recording. Presentational — pass it the controls from a
// useDictation hook. Hidden entirely on browsers without SpeechRecognition.
// Prototyped at /dev/voice-dictation.

import { useEffect, useRef, useState } from "react";
import { AnchoredPanel } from "@/components/ui/Popover";
import { InfoTip } from "@/components/ui/InfoTip";
import type { DictationControls } from "./useDictation";

function MicIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0M12 17v5" />
    </svg>
  );
}

// The blocked mic — the mic glyph with a diagonal line through it, so a refused
// microphone reads as "off" at a glance rather than looking identical to idle.
function MicSlashIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0M12 17v5" /><path d="M4 3l16 18" />
    </svg>
  );
}

// Permission refused: a browser will NOT re-prompt once the mic is blocked, so
// tapping can't re-open the native dialog. Instead the blocked mic opens a short
// tip pointing the user to the one real way back (the site settings padlock).
function DeniedMic({ color, size }: { color: string; size: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <span ref={ref} className="dm-wrap">
      <button type="button" className="dm-mic dm-mic-denied" style={{ color }} aria-label="Microphone blocked" title="Microphone blocked"
        onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((v) => !v)}>
        <MicSlashIcon size={size} />
      </button>
      <AnchoredPanel anchorRef={ref} open={open} onClose={() => setOpen(false)} placement="top-end" width={250} bare zIndex={2200}>
        <div className="dm-tips">
          <div className="dm-tips-h">Microphone access blocked</div>
          <p className="dm-tips-p" style={{ margin: 0 }}>To use voice typing, allow microphone access in your browser&rsquo;s site settings, then refresh the page.</p>
        </div>
      </AnchoredPanel>
    </span>
  );
}

// The "i" beside the mic: tap for the spoken-command cheatsheet. Dictation
// understands these words as punctuation / breaks (see applySpokenPunctuation).
const TIP_WORDS = ["new line", "new paragraph", "full stop", "comma", "question mark", "exclamation mark"];

// The "i" beside the mic is the canonical InfoTip; only the tip BODY is
// dictation-specific (the spoken-punctuation cheatsheet).
function DictationTips() {
  return (
    <InfoTip label="Dictation tips" width={244}>
      <div className="dm-tips-h">Speak punctuation and breaks</div>
      <p className="dm-tips-p">While dictating, just say the word:</p>
      <ul className="dm-tips-list">
        {TIP_WORDS.map((t) => <li key={t}>&ldquo;{t}&rdquo;</li>)}
      </ul>
    </InfoTip>
  );
}

// Live voice-memo waveform: thin bars mirrored around the centre, streaming with
// loudness (RMS off the time-domain signal). Quiet sits as dots on the line.
function Waveform({ analyser, color, width, height }: { analyser: AnalyserNode | null; color: string; width: number; height: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const samplesRef = useRef<number[]>([]);
  const smoothRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const BARS = 52;
    if (samplesRef.current.length !== BARS) samplesRef.current = new Array(BARS).fill(0);
    const time = analyser ? new Uint8Array(analyser.fftSize) : null;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width, h = rect.height;
      ctx.clearRect(0, 0, w, h);
      let level = 0;
      if (analyser && time) {
        analyser.getByteTimeDomainData(time);
        let sum = 0;
        for (let i = 0; i < time.length; i++) { const x = (time[i] - 128) / 128; sum += x * x; }
        level = Math.sqrt(sum / time.length);
      }
      smoothRef.current += (level - smoothRef.current) * 0.55;
      const s = Math.min(1, smoothRef.current * 2.6);
      const samples = samplesRef.current;
      samples.push(s);
      if (samples.length > BARS) samples.shift();
      const gap = 2;
      const barW = Math.max(2, (w - gap * (BARS - 1)) / BARS);
      const cy = h / 2;
      const minH = barW;
      for (let i = 0; i < BARS; i++) {
        const v = samples[i] ?? 0;
        const bh = Math.max(minH, v * h * 0.96);
        const x = i * (barW + gap);
        const y = cy - bh / 2;
        ctx.globalAlpha = 0.28 + 0.72 * Math.min(1, v * 1.3);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, bh, barW / 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      rafRef.current = requestAnimationFrame(render);
    };
    rafRef.current = requestAnimationFrame(render);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", resize);
    };
  }, [analyser, color]);

  return <canvas ref={canvasRef} style={{ width, height, display: "block" }} />;
}

// One-time stylesheet for the control (keyframe + classes).
const DM_CSS = `
.dm-wrap{display:inline-flex;align-items:center;gap:1px;}
/* Circular hover wash to match the canonical icon button (agent-icon-btn):
   the icon stays small, the soft circle only appears on hover. */
.dm-mic{border:0;background:transparent;cursor:pointer;padding:5px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;transition:background .15s ease;}
.dm-mic:hover{background:color-mix(in srgb, currentColor 12%, transparent);}
.dm-mic-denied{opacity:.75;}
/* The "i" button lives in the canonical InfoTip component now (.ui-infotip-btn).
   Tips popover body-portals into .ui-pop (outside --agent-* scope), so colour
   off --ui-ink like the other popovers do. */
.dm-tips{padding:11px 13px;}
.dm-tips-h{font-size:12px;font-weight:700;color:rgb(var(--ui-ink,45,24,16));margin-bottom:5px;}
.dm-tips-p{margin:0 0 8px;font-size:11.5px;color:rgba(var(--ui-ink,45,24,16),.6);line-height:1.4;}
.dm-tips-list{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:5px;}
.dm-tips-list li{font-size:11px;font-weight:600;color:rgba(var(--ui-ink,45,24,16),.8);background:rgba(var(--ui-ink,45,24,16),.07);border-radius:6px;padding:3px 8px;}
.dm-rec{display:inline-flex;align-items:center;gap:9px;}
.dm-stop{position:relative;width:24px;height:24px;border-radius:50%;border:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}
.dm-stop-sq{width:8px;height:8px;border-radius:2.5px;background:#fff;}
.dm-stop::before{content:"";position:absolute;inset:-4px;border-radius:50%;border:2px solid currentColor;opacity:.4;animation:dm-ring 1.5s ease-out infinite;}
@keyframes dm-ring{0%{transform:scale(.72);opacity:.55}100%{transform:scale(1.45);opacity:0}}
.dm-wave{display:inline-flex;align-items:center;}
`;

function useDictationCss() {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById("dictation-mic-css")) return;
    const el = document.createElement("style");
    el.id = "dictation-mic-css";
    el.textContent = DM_CSS;
    document.head.appendChild(el);
  }, []);
}

export function DictationMic({
  controls,
  // Idle mic reads as a quiet neutral icon (shaded, not the "horrible faded
  // orange"); its hover wash follows this colour. The live waveform/stop below
  // keeps the coral accent so recording still stands out.
  color = "var(--agent-text-muted, #9a8a7f)",
  waveColor = "#F04E2C",
  size = 18,
  waveWidth = 132,
  waveHeight = 28,
}: {
  controls: DictationControls;
  color?: string;
  waveColor?: string;
  size?: number;
  waveWidth?: number;
  waveHeight?: number;
}) {
  useDictationCss();
  const { status, analyser, toggle } = controls;

  // No SpeechRecognition (e.g. Firefox): hide the control entirely rather than
  // show a dead button.
  if (status === "unsupported") return null;

  // Permission refused: show the blocked mic (slashed) with a tap-to-read tip,
  // rather than falling through to the idle mic that looks ready to use.
  if (status === "denied") return <DeniedMic color={color} size={size} />;

  if (status === "listening") {
    return (
      <span className="dm-rec">
        <button type="button" className="dm-stop" style={{ background: waveColor, color: waveColor }} aria-label="Stop voice typing" title="Stop"
          onMouseDown={(e) => e.preventDefault()} onClick={toggle}>
          <span className="dm-stop-sq" />
        </button>
        <span className="dm-wave" style={{ color: waveColor }}>
          <Waveform analyser={analyser} color={waveColor} width={waveWidth} height={waveHeight} />
        </span>
      </span>
    );
  }

  return (
    <span className="dm-wrap">
      <button type="button" className="dm-mic" style={{ color }} aria-label="Voice type" title="Voice type"
        onMouseDown={(e) => e.preventDefault()} onClick={toggle}>
        <MicIcon size={size} />
      </button>
      <DictationTips />
    </span>
  );
}
