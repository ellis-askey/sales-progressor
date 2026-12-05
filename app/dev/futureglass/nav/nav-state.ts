// nav-state.ts — the prototype navigation state machine.
//
// Treats the sidebar as ONE architecture with a small, explicit state, not a
// bag of booleans. The crux is the distinction the brief calls for: the user's
// PREFERRED base state (compact / expanded / contextual / collapsed) vs a
// TEMPORARY interaction layered on top (search, a menu). Temporary states
// restore the preferred state when they conclude.
//
// Designed so it could later carry real routing: `section`/`item` map cleanly
// to URL segments, and the reducer is pure, so a URL<->state sync can wrap it
// without a rewrite.

export type NavMode = "compact" | "expanded" | "contextual" | "collapsed";
export type NavOverlay = null | "search" | "profile" | "workspace";

export type NavState = {
  /** The user's chosen base layout — what we restore to after a temporary interaction. */
  mode: NavMode;
  /** A temporary interaction layered over `mode`. Null when none is active. */
  overlay: NavOverlay;
  /** The base mode to restore to when a temporary overlay closes. */
  restoreMode: NavMode;
  /** Which primary section is selected (drives the active indicator + content). */
  section: string;
  /** Within a section, the selected leaf item (secondary nav / content). */
  item: string | null;
  /** The section whose contextual secondary nav is shown (contextual mode). */
  contextSection: string | null;
  /** Expanded disclosure groups in the expanded sidebar (e.g. "automations"). */
  openGroups: string[];
  /** Live search query (prototype-only; no production side effects). */
  query: string;
};

export type NavAction =
  | { type: "SET_MODE"; mode: NavMode }
  | { type: "OPEN_SEARCH" }
  | { type: "CLOSE_SEARCH" }
  | { type: "SET_QUERY"; query: string }
  | { type: "OPEN_MENU"; menu: "profile" | "workspace" }
  | { type: "CLOSE_MENU" }
  | { type: "SELECT_SECTION"; section: string; hasContext?: boolean }
  | { type: "SELECT_ITEM"; item: string }
  | { type: "ENTER_CONTEXT"; section: string }
  | { type: "EXIT_CONTEXT" }
  | { type: "TOGGLE_GROUP"; group: string }
  | { type: "RESET"; initial: NavState };

export function makeInitialState(mode: NavMode = "expanded"): NavState {
  return {
    mode,
    overlay: null,
    restoreMode: mode,
    section: "hub",
    item: null,
    contextSection: mode === "contextual" ? "account" : null,
    openGroups: ["secondary"],
    query: "",
  };
}

export function navReducer(state: NavState, action: NavAction): NavState {
  switch (action.type) {
    case "SET_MODE": {
      // A deliberate base-state change also becomes the new restore target.
      return {
        ...state,
        mode: action.mode,
        restoreMode: action.mode,
        overlay: null,
        contextSection: action.mode === "contextual" ? (state.contextSection ?? "account") : null,
      };
    }

    case "OPEN_SEARCH": {
      // Search is temporary: remember where to go back to, and surface the field
      // by widening to at least the expanded rail if we're icon-only.
      if (state.overlay === "search") return state;
      const needsWidth = state.mode === "compact" || state.mode === "collapsed";
      return {
        ...state,
        overlay: "search",
        restoreMode: state.mode,
        mode: needsWidth ? "expanded" : state.mode,
        query: "",
      };
    }

    case "CLOSE_SEARCH": {
      if (state.overlay !== "search") return state;
      return { ...state, overlay: null, mode: state.restoreMode, query: "" };
    }

    case "SET_QUERY":
      return { ...state, query: action.query };

    case "OPEN_MENU":
      return { ...state, overlay: action.menu };

    case "CLOSE_MENU":
      return state.overlay === "profile" || state.overlay === "workspace"
        ? { ...state, overlay: null }
        : state;

    case "SELECT_SECTION": {
      // Selecting a section that owns a contextual nav slides us into contextual
      // mode (unless the user's base is the full expanded sidebar, which shows
      // nested groups inline instead).
      const next: NavState = { ...state, section: action.section, item: null, overlay: null };
      if (action.hasContext && state.mode !== "expanded") {
        next.mode = "contextual";
        next.contextSection = action.section;
        next.restoreMode = state.restoreMode === "expanded" ? "expanded" : "contextual";
      }
      return next;
    }

    case "SELECT_ITEM":
      return { ...state, item: action.item, overlay: null };

    case "ENTER_CONTEXT":
      return {
        ...state,
        mode: "contextual",
        contextSection: action.section,
        section: action.section,
        overlay: null,
      };

    case "EXIT_CONTEXT":
      // Leaving a contextual section returns to the user's preferred base.
      return {
        ...state,
        mode: state.restoreMode === "contextual" ? "collapsed" : state.restoreMode,
        contextSection: null,
        overlay: null,
      };

    case "TOGGLE_GROUP": {
      const open = state.openGroups.includes(action.group);
      return {
        ...state,
        openGroups: open
          ? state.openGroups.filter((g) => g !== action.group)
          : [...state.openGroups, action.group],
      };
    }

    case "RESET":
      return action.initial;

    default:
      return state;
  }
}

/** Whether the primary surface is currently icon-only (rail) vs label-bearing. */
export function isRail(state: NavState): boolean {
  return state.mode === "compact" || state.mode === "collapsed" || state.mode === "contextual";
}
