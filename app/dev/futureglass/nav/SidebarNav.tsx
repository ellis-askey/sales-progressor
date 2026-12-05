"use client";

// SidebarNav — one navigation architecture rendered across four states
// (compact rail · expanded sidebar · contextual secondary · collapsed rail),
// plus temporary search and menu interactions. Geometry and shared elements
// animate with motion/react (framer 11): the surface width springs, the active
// pill glides via layoutId, the search icon morphs into the field via layoutId,
// and the contextual panel grows out of the primary. CSS glass = material.

import { useEffect, useRef, type Dispatch } from "react";
import { MotionConfig, LayoutGroup, motion, AnimatePresence } from "motion/react";
import {
  MagnifyingGlass,
  CaretDown,
  CaretRight,
  SidebarSimple,
  Plus,
  GearSix,
  CreditCard,
  SignOut,
  Lightning,
  type Icon,
} from "@phosphor-icons/react";
import {
  NAV_GROUPS,
  RECENT,
  CONTEXTS,
  QUICK_NAV,
  SEARCH_CORPUS,
  WORKSPACE,
  CREDITS,
  type NavLeaf,
} from "./nav-data";
import { type NavState, type NavAction, isRail } from "./nav-state";

const SPRING = { type: "spring" as const, stiffness: 420, damping: 38, mass: 0.9 };
const SPRING_SOFT = { type: "spring" as const, stiffness: 320, damping: 34 };
const RAIL_W = 60;
const EXPANDED_W = 268;
const CTX_W = 236;

export type Profile = { name: string; email: string; role: string; image: string };

export function SidebarNav({
  state,
  dispatch,
  profile,
}: {
  state: NavState;
  dispatch: Dispatch<NavAction>;
  profile: Profile;
}) {
  const rail = isRail(state);
  const expanded = state.mode === "expanded";
  const fullHeight = state.mode !== "compact";
  const searching = state.overlay === "search";
  const width = expanded ? EXPANDED_W : RAIL_W;

  const searchInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (searching) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [searching]);

  const results = searching && state.query.trim().length >= 1
    ? SEARCH_CORPUS.filter((r) =>
        (r.title + " " + r.sub).toLowerCase().includes(state.query.trim().toLowerCase()),
      )
    : [];

  return (
    <MotionConfig transition={SPRING} reducedMotion="user">
      <LayoutGroup id="nvx">
        <div className="nvx-row" style={{ display: "flex", gap: "var(--nvx-gap)", height: "100%", alignItems: "flex-start" }}>
          {/* ── Primary surface ─────────────────────────────────────────── */}
          <motion.aside
            layout
            className="nvx-surface nvx-primary"
            animate={{ width }}
            transition={SPRING}
            style={{ height: fullHeight ? "100%" : "auto", flex: "none" }}
            aria-label="Primary navigation"
          >
            {/* Header: workspace chip / logo + panel toggle */}
            <div className="nvx-head" style={{ padding: expanded ? "10px 10px 6px" : "10px 0 6px", display: "flex", alignItems: "center", justifyContent: expanded ? "space-between" : "center", gap: 8 }}>
              <button
                className="nvx-ws"
                onClick={() => dispatch({ type: state.overlay === "workspace" ? "CLOSE_MENU" : "OPEN_MENU", menu: "workspace" } as NavAction)}
                style={{ display: "flex", alignItems: "center", gap: 9, background: "transparent", border: 0, cursor: "pointer", padding: expanded ? "4px 6px" : 0, borderRadius: 9, minWidth: 0 }}
                aria-haspopup="menu"
              >
                <motion.span layout="position" className="nvx-logo" aria-hidden>
                  <Lightning weight="fill" size={15} />
                </motion.span>
                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.span
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -4 }}
                      transition={{ duration: 0.16 }}
                      style={{ display: "flex", flexDirection: "column", minWidth: 0, lineHeight: 1.15, alignItems: "flex-start" }}
                    >
                      <span style={{ fontSize: 13.5, fontWeight: 650, color: "var(--nvx-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 150 }}>{WORKSPACE.name}</span>
                      <span style={{ fontSize: 11, color: "var(--nvx-text-3)", whiteSpace: "nowrap" }}>{WORKSPACE.sub}</span>
                    </motion.span>
                  )}
                </AnimatePresence>
                {expanded && <CaretDown size={13} color="var(--nvx-text-3)" style={{ flex: "none" }} />}
              </button>
              {expanded && (
                <button className="nvx-iconbtn" aria-label="Collapse" onClick={() => dispatch({ type: "SET_MODE", mode: "collapsed" })}>
                  <SidebarSimple size={17} />
                </button>
              )}
            </div>

            {/* Search (shared-element: icon ⇄ field) */}
            <div style={{ padding: expanded ? "4px 10px 8px" : "4px 0 8px", display: "flex", justifyContent: "center" }}>
              <motion.button
                layoutId="nvx-search"
                layout
                onClick={() => dispatch({ type: searching ? "CLOSE_SEARCH" : "OPEN_SEARCH" })}
                className={expanded ? "nvx-field" : "nvx-item nvx-rail-item"}
                style={{ width: expanded ? "100%" : undefined, border: 0, cursor: "text", font: "inherit", color: "var(--nvx-text-3)" }}
                aria-label="Search"
              >
                <MagnifyingGlass size={16} style={{ flex: "none" }} />
                {expanded && (
                  <AnimatePresence mode="wait" initial={false}>
                    {searching ? (
                      <motion.input
                        key="input"
                        ref={searchInputRef}
                        value={state.query}
                        onChange={(e) => dispatch({ type: "SET_QUERY", query: e.target.value })}
                        onClick={(e) => e.stopPropagation()}
                        placeholder="Search files, clients, solicitors…"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.12 }}
                        style={{ flex: 1, minWidth: 0, background: "transparent", border: 0, outline: 0, color: "var(--nvx-text)", fontSize: 13 }}
                      />
                    ) : (
                      <motion.span key="ph" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} style={{ flex: 1, textAlign: "left" }}>
                        Search
                      </motion.span>
                    )}
                  </AnimatePresence>
                )}
                {expanded && !searching && (
                  <span className="nvx-kbd"><span>⌘</span><span>K</span></span>
                )}
              </motion.button>
            </div>

            {/* Body: search results OR nav list */}
            <div className="nvx-scroll" style={{ flex: 1, minHeight: 0, overflow: expanded ? "hidden auto" : "visible", padding: expanded ? "0 10px" : "0 0", display: "flex", flexDirection: "column", gap: 2 }}>
              <AnimatePresence mode="popLayout" initial={false}>
                {searching ? (
                  <motion.div key="results" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.16 }}>
                    <SearchResults query={state.query} results={results} onPick={() => dispatch({ type: "CLOSE_SEARCH" })} />
                  </motion.div>
                ) : (
                  <motion.div key="nav" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    {NAV_GROUPS.map((group) => (
                      <NavSection key={group.id} group={group} expanded={expanded} state={state} dispatch={dispatch} />
                    ))}
                    {expanded && (
                      <>
                        <div className="nvx-grouplabel" style={{ marginTop: 12, marginBottom: 4 }}>Recent</div>
                        {RECENT.map((it) => (
                          <NavItemView key={it.id} item={it} expanded={expanded} active={state.item === it.id} onClick={() => dispatch({ type: "SELECT_ITEM", item: it.id })} layoutGroup="recent" />
                        ))}
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Footer: credits + profile */}
            <div style={{ padding: expanded ? "8px 10px 10px" : "8px 0 10px", display: "flex", flexDirection: "column", gap: 8 }}>
              <AnimatePresence initial={false}>
                {expanded && !searching && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.18 }} style={{ overflow: "hidden" }}>
                    <div style={{ padding: "4px 6px 8px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--nvx-text-3)", marginBottom: 5 }}>
                        <span>{CREDITS.label}</span><span>{CREDITS.used.toLocaleString()}/{CREDITS.total.toLocaleString()}</span>
                      </div>
                      <div className="nvx-meter"><i style={{ width: `${(CREDITS.used / CREDITS.total) * 100}%` }} /></div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <ProfileControl expanded={expanded} profile={profile} open={state.overlay === "profile"} dispatch={dispatch} />
            </div>

            {/* Workspace menu */}
            <AnimatePresence>
              {state.overlay === "workspace" && (
                <Menu origin={expanded ? "top-left" : "left"} onClose={() => dispatch({ type: "CLOSE_MENU" })} style={expanded ? { top: 52, left: 10 } : { top: 46, left: RAIL_W + 8 }}>
                  <div style={{ padding: "6px 9px 4px", fontSize: 11, color: "var(--nvx-text-3)" }}>Workspace</div>
                  <button className="nvx-menu-item" data-active="true"><span className="nvx-logo" style={{ width: 20, height: 20 }}><Lightning weight="fill" size={12} /></span>{WORKSPACE.name}</button>
                  <div className="nvx-divider" />
                  <button className="nvx-menu-item"><GearSix size={16} />Workspace settings</button>
                  <button className="nvx-menu-item"><Plus size={16} />Invite a teammate</button>
                </Menu>
              )}
            </AnimatePresence>
          </motion.aside>

          {/* ── Contextual secondary panel ──────────────────────────────── */}
          <AnimatePresence initial={false} mode="popLayout">
            {state.mode === "contextual" && state.contextSection && CONTEXTS[state.contextSection] && (
              <ContextualPanel key={state.contextSection} ctxId={state.contextSection} state={state} dispatch={dispatch} />
            )}
          </AnimatePresence>
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
}

// ── Nav section (group) ───────────────────────────────────────────────────
function NavSection({ group, expanded, state, dispatch }: { group: (typeof NAV_GROUPS)[number]; expanded: boolean; state: NavState; dispatch: Dispatch<NavAction> }) {
  const collapsibleOpen = !group.collapsible || state.openGroups.includes(group.id);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {expanded && group.id !== "main" && (
        <button
          className="nvx-grouplabel"
          onClick={() => group.collapsible && dispatch({ type: "TOGGLE_GROUP", group: group.id })}
          style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 12, marginBottom: 4, background: "transparent", border: 0, cursor: group.collapsible ? "pointer" : "default", width: "fit-content" }}
        >
          {group.collapsible && <motion.span animate={{ rotate: collapsibleOpen ? 90 : 0 }} transition={{ duration: 0.18 }} style={{ display: "inline-flex" }}><CaretRight size={11} /></motion.span>}
          {group.label}
        </button>
      )}
      {(!group.collapsible || collapsibleOpen || !expanded) &&
        group.items.map((it) => (
          <NavItemView
            key={it.id}
            item={it}
            expanded={expanded}
            active={state.section === it.id}
            onClick={() =>
              it.context
                ? dispatch({ type: "SELECT_SECTION", section: it.id, hasContext: true })
                : dispatch({ type: "SELECT_SECTION", section: it.id })
            }
          />
        ))}
    </div>
  );
}

// ── Nav item ──────────────────────────────────────────────────────────────
function NavItemView({ item, expanded, active, onClick, layoutGroup = "primary" }: { item: NavLeaf; expanded: boolean; active: boolean; onClick: () => void; layoutGroup?: string }) {
  const Ico = item.icon as Icon;
  return (
    <motion.button
      layout
      onClick={onClick}
      data-active={active}
      className={expanded ? "nvx-item" : "nvx-item nvx-rail-item"}
      aria-current={active ? "page" : undefined}
    >
      {active && <motion.span layoutId={`nvx-active-${layoutGroup}`} className="nvx-active-pill" transition={SPRING} />}
      <span className="nvx-ico"><Ico size={18} weight={active ? "fill" : "regular"} /></span>
      {expanded ? (
        <>
          <motion.span className="nvx-label" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18, delay: 0.02 }}>{item.label}</motion.span>
          {item.badge ? <span className="nvx-badge" style={{ position: "relative", zIndex: 1 }}>{item.badge}</span> : null}
          {item.dot ? <span className="nvx-dot" style={{ position: "relative", zIndex: 1 }} /> : null}
        </>
      ) : (
        <>
          {item.badge ? <span className="nvx-badge" style={{ position: "absolute", top: 3, right: 3, minWidth: 15, height: 15, fontSize: 9.5, zIndex: 2 }}>{item.badge}</span> : null}
          {item.dot ? <span className="nvx-dot" style={{ position: "absolute", top: 7, right: 9, zIndex: 2 }} /> : null}
          <span className="nvx-tip">{item.label}</span>
        </>
      )}
    </motion.button>
  );
}

// ── Contextual panel ──────────────────────────────────────────────────────
function ContextualPanel({ ctxId, state, dispatch }: { ctxId: string; state: NavState; dispatch: Dispatch<NavAction> }) {
  const ctx = CONTEXTS[ctxId];
  return (
    <motion.aside
      className="nvx-surface"
      initial={{ opacity: 0, x: -14, width: 0 }}
      animate={{ opacity: 1, x: 0, width: CTX_W }}
      exit={{ opacity: 0, x: -14, width: 0 }}
      transition={SPRING_SOFT}
      style={{ height: "100%", flex: "none", overflow: "hidden" }}
      aria-label={`${ctx.title} navigation`}
    >
      <div style={{ width: CTX_W, display: "flex", flexDirection: "column", height: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 14px 8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <button className="nvx-iconbtn" onClick={() => dispatch({ type: "EXIT_CONTEXT" })} aria-label="Back" style={{ width: 24, height: 24 }}>
              <CaretRight size={14} style={{ transform: "rotate(180deg)" }} />
            </button>
            <span style={{ fontSize: 14, fontWeight: 650, color: "var(--nvx-text)" }}>{ctx.title}</span>
          </div>
          <button className="nvx-iconbtn" aria-label="Add" style={{ width: 24, height: 24 }}><Plus size={15} /></button>
        </div>
        <div className="nvx-scroll" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "0 10px 12px", display: "flex", flexDirection: "column", gap: 2 }}>
          {ctx.groups.map((g, gi) => (
            <div key={gi} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {g.label && <div className="nvx-grouplabel" style={{ marginTop: gi ? 12 : 4, marginBottom: 4 }}>{g.label}</div>}
              {g.items.map((it) => (
                <NavItemView key={it.id} item={it} expanded active={state.item === it.id} onClick={() => dispatch({ type: "SELECT_ITEM", item: it.id })} layoutGroup="ctx" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </motion.aside>
  );
}

// ── Search results ────────────────────────────────────────────────────────
function SearchResults({ query, results, onPick }: { query: string; results: typeof SEARCH_CORPUS; onPick: () => void }) {
  if (!query.trim()) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <div className="nvx-grouplabel" style={{ marginBottom: 4 }}>Go to</div>
        {QUICK_NAV.map((q) => {
          const Ico = q.icon as Icon;
          return (
            <button key={q.id} className="nvx-item" onClick={onPick}>
              <span className="nvx-ico"><Ico size={17} /></span>
              <span className="nvx-label">{q.label}</span>
            </button>
          );
        })}
      </div>
    );
  }
  if (!results.length) return <div style={{ padding: "18px 10px", fontSize: 12.5, color: "var(--nvx-text-3)" }}>No matches for “{query}”.</div>;
  const groups = ["File", "Client", "Solicitor"] as const;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {groups.map((k) => {
        const rs = results.filter((r) => r.kind === k);
        if (!rs.length) return null;
        return (
          <div key={k} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <div className="nvx-grouplabel" style={{ marginTop: 8, marginBottom: 4 }}>{k}s</div>
            {rs.map((r) => (
              <button key={r.id} className="nvx-item" style={{ height: "auto", padding: "7px 9px" }} onClick={onPick}>
                <span style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 13, fontWeight: 550, color: "var(--nvx-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.title}</span>
                  <span style={{ fontSize: 11.5, color: "var(--nvx-text-3)" }}>{r.sub}</span>
                </span>
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}

// ── Profile control + menu ────────────────────────────────────────────────
function ProfileControl({ expanded, profile, open, dispatch }: { expanded: boolean; profile: Profile; open: boolean; dispatch: Dispatch<NavAction> }) {
  const initials = profile.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "Y";
  const Avatar = (
    <span className="nvx-avatar" style={{ display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700, color: "var(--nvx-text-2)", overflow: "hidden" }}>
      {profile.image ? <img src={profile.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : initials}
    </span>
  );
  return (
    <div style={{ position: "relative" }}>
      <motion.button
        layout
        className={expanded ? "nvx-profile" : "nvx-item nvx-rail-item"}
        onClick={() => dispatch({ type: open ? "CLOSE_MENU" : "OPEN_MENU", menu: "profile" } as NavAction)}
        aria-haspopup="menu"
        style={expanded ? undefined : { width: 40, height: 40 }}
      >
        {Avatar}
        {expanded && (
          <>
            <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1, lineHeight: 1.2 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--nvx-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{profile.name}</span>
              <span style={{ fontSize: 11, color: "var(--nvx-text-3)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{profile.email || profile.role}</span>
            </motion.span>
            <CaretDown size={13} color="var(--nvx-text-3)" />
          </>
        )}
        {!expanded && <span className="nvx-tip">{profile.name}</span>}
      </motion.button>
      <AnimatePresence>
        {open && (
          <Menu origin="bottom" onClose={() => dispatch({ type: "CLOSE_MENU" })} style={expanded ? { bottom: 50, left: 0, right: 0 } : { bottom: 0, left: RAIL_W + 8 }}>
            <div style={{ padding: "6px 9px 7px" }}>
              <div style={{ fontSize: 13, fontWeight: 650, color: "var(--nvx-text)" }}>{profile.name}</div>
              <div style={{ fontSize: 11.5, color: "var(--nvx-text-3)" }}>{profile.role}</div>
            </div>
            <div className="nvx-divider" />
            <button className="nvx-menu-item"><GearSix size={16} />Account</button>
            <button className="nvx-menu-item"><CreditCard size={16} />Billing</button>
            <div className="nvx-divider" />
            <button className="nvx-menu-item"><SignOut size={16} />Sign out</button>
          </Menu>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Menu popover ──────────────────────────────────────────────────────────
function Menu({ children, onClose, style, origin }: { children: React.ReactNode; onClose: () => void; style?: React.CSSProperties; origin: "top-left" | "bottom" | "left" }) {
  const originTransform = origin === "bottom" ? "bottom center" : origin === "left" ? "left center" : "top left";
  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 65 }} aria-hidden />
      <motion.div
        className="nvx-menu"
        role="menu"
        initial={{ opacity: 0, scale: 0.94, y: origin === "bottom" ? 6 : -4 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: origin === "bottom" ? 6 : -4 }}
        transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
        style={{ transformOrigin: originTransform, ...style }}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </motion.div>
    </>
  );
}
