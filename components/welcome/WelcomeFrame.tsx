"use client";
import React, { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { revealTheme } from "@/components/ui/theme-reveal";
import { createWelcomeStage } from "./WelcomeStage";
import type { WelcomeIntent } from "@/lib/welcome/model";
import type { Example } from "@/lib/email/welcome-examples";
import "@/components/futureglass/action-glass.css";

// A same-origin document keeps the room, animation clock, theme and WebGL
// lifetime separate from the shell. We render the app's actual React controls
// into it. No account, preference or document data goes into a URL or srcDoc.
export interface StageActions {
  identity: { name: string; first: string; company: string; role: string; org: boolean; logoUrl?: string | null; logoTile?: string | null };
  mask: number;
  offer: boolean;
  firstClient: boolean;
  needsClientFee?: boolean;
  manage: boolean;
  replay?: boolean;
  greeting?: string;
  outro?: string;
  accountEmail?: string;
  verified?: boolean;
  leave: (intent: WelcomeIntent, mask?: number) => void;
  confirm?: (mask: number) => Promise<boolean>;
  draft?: (mask: number) => void;
  test?: (id: Example) => Promise<string | null>;
  preview?: (id: Example) => Promise<{ html: string; subject: string; from: string }>;
  lookup?: (q: string) => Promise<{street: string; town: string}[]>;
  fixture?: boolean;
  fixtures?: unknown;
  letters?: unknown;
  restart: () => void;
}
interface Props {
  actions: StageActions;
  start: string;
  dark?: boolean;
  review?: string;
  onLoaded?: () => void;
  onError: () => void;
  persist?: (url: string) => void;
  onThemeChange?: (dark: boolean) => void;
}
function load(doc: Document, name: string) {
  return new Promise<void>((resolve, reject) => {
    const script = doc.createElement("script");
    script.src = "/welcome/" + name + ".js";
    script.onload = () => resolve();
    script.onerror = reject;
    doc.head.append(script);
  });
}
class StageBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.error("Welcome view error", error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
export default function WelcomeFrame(props: Props) {
  const [options] = useState(props);
  const [ready, renderStage] = useState<{ Cast: ComponentType; node: HTMLElement } | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [srcDoc] = useState(() => {
    if (typeof document === "undefined") return "";
    const { dark, review, actions } = options;
    const theme =
      dark ??
      (document.querySelector(".agent-shell-root")?.getAttribute("data-theme") === "dark" ||
        document.documentElement.classList.contains("dark"));
    const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'))
      .filter((a) => new URL(a.href).origin === location.origin)
      .map((a) => a.outerHTML)
      .join("");
    const styles = [
      "stage",
      "trust",
      "coda",
      "first",
      ...(actions.fixture ? ["journey", ...(review !== undefined ? ["desk"] : [])] : []),
      "finish",
      "polish",
    ];
    return (
      '<!doctype html><html lang="en-GB" data-theme="' +
      (theme ? "dark" : "light") +
      '"><head><meta name="theme-color" content="#fbf6f2"><title>Welcome to TSP</title>' +
      links +
      styles.map((s) => '<link rel="stylesheet" href="/welcome/' + s + '.css">').join("") +
      '</head><body><div id="room" aria-hidden="true"><div></div></div><div id="app"></div></body></html>'
    );
  });
  useEffect(() => {
    const el = frame.current;
    if (!el || !srcDoc) return;
    let disposed = false;
    const { actions, start, onError, review, persist } = options;
    async function init() {
      const win = el?.contentWindow,
        doc = win?.document;
      const node = doc?.getElementById("app");
      if (!win || !doc || !node || disposed) return;
      try {
        Object.assign(win, {
          startView: start,
          revealTheme,
          onWelcomeTheme: options.onThemeChange,
          walkUser: actions.identity,
          reviewQuery: review,
          persistFrame: persist,
          letters: actions.letters,
          exitAfterFilm: actions.replay || !actions.manage ? () => actions.leave({ kind: "hub" }) : undefined,
        });
        await Promise.all(["theme", "material", "exchange"].map((n) => load(doc, n)));
        if (disposed) return;
        if (actions.fixture && review !== undefined) await load(doc, "desk");
        if (!disposed) renderStage({ Cast: createWelcomeStage(win, actions), node });
      } catch (error) {
        if (!disposed) {
          console.error("Welcome stage could not open", error);
          onError();
        }
      }
    }
    el.onload = init;
    el.srcdoc = srcDoc;
    const timeout = setTimeout(() => {
      if (!disposed && !el.contentDocument?.querySelector("#world.ready")) onError();
    }, 15000);
    return () => {
      disposed = true;
      clearTimeout(timeout);
      el.onload = null;
    };
  }, [srcDoc, options]);
  useEffect(() => {
    if (!ready || props.dark === undefined) return;
    const win = frame.current?.contentWindow as (Window & { setTheme?: (dark: boolean) => void }) | null;
    if (win && (win.document.documentElement.dataset.theme === "dark") !== props.dark) win.setTheme?.(props.dark);
  }, [ready, props.dark]);
  useEffect(() => {
    if (!ready) return;
    let disposed = false;
    const doc = ready.node.ownerDocument;
    const reveal = () => {
      if (disposed || !doc.querySelector("#world.ready")) return;
      observer.disconnect();
      setLoaded(true);
      options.onLoaded?.();
    };
    const observer = new MutationObserver(reveal);
    const t = setTimeout(() => {
      load(doc, "scene").then(
        () => {
          if (!disposed) {
            observer.observe(ready.node, { attributes: true, subtree: true, attributeFilter: ["class"] });
            reveal();
          }
        },
        () => {
          if (!disposed) options.onError();
        },
      );
    }, 0);
    return () => {
      disposed = true;
      observer.disconnect();
      clearTimeout(t);
    };
  }, [ready, options]);
  return (
    <StageBoundary onError={options.onError}>
      <iframe
        ref={frame}
        title="Welcome to The Sales Progressor"
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          border: 0,
          opacity: loaded ? 1 : 0,
          transition: "opacity 160ms ease",
        }}
      />
      {ready && createPortal(<ready.Cast />, ready.node)}
    </StageBoundary>
  );
}
