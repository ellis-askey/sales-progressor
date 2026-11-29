"use client";

// Command Centre MCP control + visibility surface (ADR-020/021/022). Utilitarian, in the
// Command Centre style. Every button calls a server action that re-enforces superadmin
// server-side — the UI is a convenience, not the gate.

import { useState, useTransition } from "react";
import {
  setMcpGlobalEnabledAction, setMcpDeliveryModeAction, emergencySuspendMcpAction, resumeMcpAction,
  setAgencyMcpEnabledAction, setUserMcpEnabledAction, revokeMcpConnectionAction, revokeAllMcpConnectionsForUserAction,
} from "@/app/actions/mcp-admin";

type Agency = { id: string; name: string };
type User = { id: string; name: string; email: string };
type Conn = { id: string; userId: string | null; clientId: string; realm: string; createdAt: string; revokedAt: string | null };
type Approval = { id: string; status: string; actor_user_id: string; created_at: string };
type Audit = { tool: string; action: string; outcome: string; actor_user_id: string; created_at: string };
type Effect = { effect_kind: string; status: string; transaction_id: string; last_error: string | null };

export function McpControlPanel(props: {
  settings: { mcpEnabled: boolean; mcpDeliveryMode: string };
  agencies: Agency[]; users: User[]; connections: Conn[]; approvals: Approval[]; audit: Audit[]; effects: Effect[];
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string>("");
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, label: string) =>
    start(async () => { const r = await fn(); setMsg(r.ok ? `${label} ✓` : `${label} failed: ${r.error ?? "error"}`); });

  const S = props.settings;
  const box: React.CSSProperties = { border: "1px solid #262626", borderRadius: 8, padding: 16, marginBottom: 16, background: "#0f0f0f" };
  const h: React.CSSProperties = { fontSize: 13, textTransform: "uppercase", letterSpacing: ".06em", color: "#8a8a8a", margin: "0 0 10px" };
  const btn: React.CSSProperties = { border: "1px solid #333", background: "#171717", color: "#e5e5e5", borderRadius: 6, padding: "6px 12px", fontSize: 13, cursor: "pointer", marginRight: 8 };
  const danger: React.CSSProperties = { ...btn, borderColor: "#5b1a1a", color: "#f0a0a0" };
  const live: React.CSSProperties = { ...btn, borderColor: "#1a5b2a", color: "#8ae0a0" };
  const row: React.CSSProperties = { display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderTop: "1px solid #1c1c1c", fontSize: 13, color: "#cfcfcf" };

  return (
    <div style={{ color: "#e5e5e5", maxWidth: 920 }}>
      <h1 style={{ fontSize: 20, margin: "0 0 4px" }}>MCP (Connected Intelligence) controls</h1>
      <p style={{ color: "#8a8a8a", fontSize: 13, margin: "0 0 20px" }}>Server-enforced runtime controls. Default-deny: a user can connect only when global, their agency, and their user are all enabled.</p>
      {msg && <p style={{ color: "#c9b58a", fontSize: 13 }}>{msg}</p>}

      <div style={box}>
        <p style={h}>Global availability {pending ? "· …" : ""}</p>
        <p style={{ fontSize: 14, margin: "0 0 10px" }}>Status: <b style={{ color: S.mcpEnabled ? "#8ae0a0" : "#f0a0a0" }}>{S.mcpEnabled ? "ENABLED" : "SUSPENDED (default-deny)"}</b></p>
        <button style={btn} disabled={pending} onClick={() => run(() => setMcpGlobalEnabledAction(!S.mcpEnabled), S.mcpEnabled ? "Disable MCP" : "Enable MCP")}>{S.mcpEnabled ? "Disable" : "Enable"} MCP globally</button>
        <button style={danger} disabled={pending} onClick={() => run(() => emergencySuspendMcpAction(), "Emergency suspend")}>Emergency suspend</button>
        <button style={live} disabled={pending} onClick={() => run(() => resumeMcpAction(), "Resume")}>Resume</button>
      </div>

      <div style={box}>
        <p style={h}>Communication delivery mode</p>
        <p style={{ fontSize: 14, margin: "0 0 10px" }}>MCP-originated comms: <b style={{ color: S.mcpDeliveryMode === "live" ? "#8ae0a0" : "#c9b58a" }}>{S.mcpDeliveryMode === "live" ? "LIVE (delivering)" : "INTERCEPT (held)"}</b> · non-production always intercepts</p>
        <button style={btn} disabled={pending} onClick={() => run(() => setMcpDeliveryModeAction("intercept"), "Set intercept")}>Intercept</button>
        <button style={live} disabled={pending} onClick={() => run(() => setMcpDeliveryModeAction("live"), "Set live")}>Go live</button>
      </div>

      <div style={box}>
        <p style={h}>Enabled agencies ({props.agencies.length})</p>
        {props.agencies.map((a) => (
          <div key={a.id} style={row}><span style={{ flex: 1 }}>{a.name}</span><button style={btn} disabled={pending} onClick={() => run(() => setAgencyMcpEnabledAction(a.id, false), "Disable agency")}>Disable</button></div>
        ))}
        {props.agencies.length === 0 && <p style={{ color: "#6a6a6a", fontSize: 13 }}>None enabled.</p>}
      </div>

      <div style={box}>
        <p style={h}>Enabled users ({props.users.length})</p>
        {props.users.map((u) => (
          <div key={u.id} style={row}><span style={{ flex: 1 }}>{u.name} · {u.email}</span>
            <button style={btn} disabled={pending} onClick={() => run(() => setUserMcpEnabledAction(u.id, false), "Disable user")}>Disable</button>
            <button style={danger} disabled={pending} onClick={() => run(() => revokeAllMcpConnectionsForUserAction(u.id), "Revoke all")}>Revoke all connections</button>
          </div>
        ))}
        {props.users.length === 0 && <p style={{ color: "#6a6a6a", fontSize: 13 }}>None enabled.</p>}
      </div>

      <div style={box}>
        <p style={h}>Active connections ({props.connections.filter((c) => !c.revokedAt).length})</p>
        {props.connections.map((c) => (
          <div key={c.id} style={row}>
            <span style={{ flex: 1 }}>{c.realm} · user {c.userId?.slice(0, 8) ?? "?"} · {new Date(c.createdAt).toLocaleString()} {c.revokedAt ? "· REVOKED" : ""}</span>
            {!c.revokedAt && <button style={danger} disabled={pending} onClick={() => run(() => revokeMcpConnectionAction(c.id), "Revoke connection")}>Revoke</button>}
          </div>
        ))}
        {props.connections.length === 0 && <p style={{ color: "#6a6a6a", fontSize: 13 }}>No connections.</p>}
      </div>

      <div style={box}>
        <p style={h}>Pending &amp; recent approvals ({props.approvals.length})</p>
        {props.approvals.map((a) => (<div key={a.id} style={row}><span style={{ flex: 1 }}>{a.status.toUpperCase()} · actor {a.actor_user_id.slice(0, 8)} · {new Date(a.created_at).toLocaleString()}</span></div>))}
        {props.approvals.length === 0 && <p style={{ color: "#6a6a6a", fontSize: 13 }}>None.</p>}
      </div>

      <div style={box}>
        <p style={h}>Failed / held confirmation effects ({props.effects.length})</p>
        {props.effects.map((e, i) => (<div key={i} style={row}><span style={{ flex: 1 }}>{e.status.toUpperCase()} · {e.effect_kind} · sale {e.transaction_id.slice(0, 8)} {e.last_error ? `· ${e.last_error.slice(0, 60)}` : ""}</span></div>))}
        {props.effects.length === 0 && <p style={{ color: "#6a6a6a", fontSize: 13 }}>None.</p>}
      </div>

      <div style={box}>
        <p style={h}>Recent MCP activity (audit, {props.audit.length})</p>
        {props.audit.map((a, i) => (<div key={i} style={row}><span style={{ flex: 1 }}>{a.action} · {a.outcome} · actor {a.actor_user_id.slice(0, 8)} · {new Date(a.created_at).toLocaleString()}</span></div>))}
        {props.audit.length === 0 && <p style={{ color: "#6a6a6a", fontSize: 13 }}>None.</p>}
      </div>
    </div>
  );
}
