import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { check, type DB } from "./access";
import { seal, unseal } from "./records";
import { pilotOrigin, pilotUser } from "./pilot";

export const providers = z.enum(["google", "outlook", "zoom"]);
export type ProviderName = z.infer<typeof providers>;
const credential = z.object({
  access: z.string().min(1),
  refresh: z.string().min(1),
  until: z.number(),
  owner: z.string().min(1),
  email: z.string().email(),
  calendars: z.array(z.object({ key: z.string(), id: z.string(), name: z.string() })),
});
export type Credential = z.infer<typeof credential>;
const random = () => randomBytes(32).toString("base64url");
export const credentialScope = (host: string, p: ProviderName) => "appointments:staging:" + host + ":" + p;
export function readCredential(host: string, p: ProviderName, bytes: Uint8Array) {
  check(pilotUser(host), "disabled");
  return credential.parse(JSON.parse(unseal(credentialScope(host, p), bytes)));
}
export const apiBase = {
  google: "https://www.googleapis.com/calendar/v3",
  outlook: "https://graph.microsoft.com/v1.0",
  zoom: "https://api.zoom.us/v2",
};
export function config(p: ProviderName) {
  const tenant = process.env.APPOINTMENT_MICROSOFT_TENANT_ID || process.env.AZURE_AD_TENANT_ID || "common";
  const ms = "https://login.microsoftonline.com/" + encodeURIComponent(tenant) + "/oauth2/v2.0/";
  const opts = {
    google: {
      client: process.env.APPOINTMENT_GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID,
      secret: process.env.APPOINTMENT_GOOGLE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET,
      authorize: "https://accounts.google.com/o/oauth2/v2/auth",
      token: "https://oauth2.googleapis.com/token",
      scope:
        "https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly",
    },
    outlook: {
      client: process.env.APPOINTMENT_MICROSOFT_CLIENT_ID || process.env.AZURE_AD_CLIENT_ID,
      secret: process.env.APPOINTMENT_MICROSOFT_CLIENT_SECRET || process.env.AZURE_AD_CLIENT_SECRET,
      authorize: ms + "authorize",
      token: ms + "token",
      scope: "offline_access User.Read Calendars.ReadWrite",
    },
    zoom: {
      client: process.env.APPOINTMENT_ZOOM_CLIENT_ID,
      secret: process.env.APPOINTMENT_ZOOM_CLIENT_SECRET,
      authorize: "https://zoom.us/oauth/authorize",
      token: "https://zoom.us/oauth/token",
      scope: "",
    },
  }[p];
  check(opts.client && opts.secret, "disabled");
  return {
    ...opts,
    client: opts.client,
    secret: opts.secret,
    redirect: pilotOrigin + "/api/integrations/appointments/callback/" + p,
  };
}
export function consent(host: string, provider: ProviderName, version: number, video: boolean) {
  check(pilotUser(host), "disabled");
  const c = config(provider),
    state = random(),
    verifier = random();
  const params = new URLSearchParams({
    response_type: "code",
    client_id: c.client,
    redirect_uri: c.redirect,
    state,
  });
  if (provider !== "zoom") {
    params.set("scope", c.scope);
    params.set("code_challenge", createHash("sha256").update(verifier).digest("base64url"));
    params.set("code_challenge_method", "S256");
    params.set("prompt", provider === "google" ? "consent" : "select_account");
  }
  if (provider === "google") params.set("access_type", "offline");
  const cookie = seal(
    "appointments:oauth:" + host,
    JSON.stringify({ state, verifier, provider, version, video, until: Date.now() + 600000 }),
  ).toString("base64url");
  return { cookie, url: c.authorize + "?" + params };
}
export function verifyConsent(host: string, p: ProviderName, state: string, cookie: string) {
  check(pilotUser(host) && state && cookie, "denied");
  const data = z
    .object({
      state: z.string(),
      verifier: z.string(),
      provider: providers,
      version: z.int(),
      video: z.boolean(),
      until: z.number(),
    })
    .parse(JSON.parse(unseal("appointments:oauth:" + host, Buffer.from(cookie, "base64url"))));
  check(data.provider === p && data.state === state && data.until > Date.now(), "denied");
  return data;
}

async function exchange(p: ProviderName, body: Record<string, string>) {
  const c = config(p);
  const headers: Record<string, string> = {};
  if (p === "zoom")
    headers.Authorization = "Basic " + Buffer.from(c.client + ":" + c.secret).toString("base64");
  else Object.assign(body, { client_id: c.client, client_secret: c.secret });
  const r = await fetch(c.token, {
    method: "POST",
    body: new URLSearchParams(body),
    headers,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5500),
  });
  check(r.ok, r.status === 400 || r.status === 401 ? "expired" : "review");
  const v = z
    .object({
      access_token: z.string().min(1),
      refresh_token: z.string().optional(),
      expires_in: z.coerce.number().positive(),
    })
    .parse(await r.json());
  const refresh = v.refresh_token || body.refresh_token;
  check(refresh, "expired");
  return { access: v.access_token, refresh, until: Date.now() + v.expires_in * 1000 };
}
export async function api(p: ProviderName, access: string, path: string, method = "GET", data?: unknown) {
  check(path.startsWith("/") && !path.startsWith("//"), "invalid");
  const r = await fetch(apiBase[p] + path, {
    method,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: {
      Authorization: "Bearer " + access,
      "Content-Type": "application/json",
      ...(p === "outlook" ? { Prefer: 'outlook.timezone="UTC", IdType="ImmutableId"' } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (method === "DELETE" && (r.status === 404 || r.status === 410)) return null;
  check(r.ok, r.status === 401 ? "expired" : "review");
  return r.status === 204 ? null : await r.json();
}
export async function exchangeConsent(p: ProviderName, code: string, verifier: string): Promise<Credential> {
  const token = await exchange(p, {
    grant_type: "authorization_code",
    code,
    redirect_uri: config(p).redirect,
    ...(p === "zoom" ? {} : { code_verifier: verifier }),
  });
  const profile =
    p === "google"
      ? await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
          headers: { Authorization: "Bearer " + token.access },
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(5000),
        }).then(async (r) => {
          check(r.ok, "denied");
          return r.json();
        })
      : await api(p, token.access, p === "zoom" ? "/users/me" : "/me?$select=id,mail,userPrincipalName");
  check(p !== "google" || profile.verified_email === true, "denied");
  const calendars: Credential["calendars"] = [];
  if (p !== "zoom") {
    let path =
      p === "google"
        ? "/users/me/calendarList?maxResults=250&minAccessRole=reader"
        : "/me/calendars?$select=id,name,isDefaultCalendar,canEdit,owner&$top=100";
    for (let i = 0; path && i < 10; i++) {
      const page = await api(p, token.access, path);
      for (const c of p === "google" ? page.items : page.value) {
        const primary = p === "google" ? c.primary : c.isDefaultCalendar;
        if (primary) check(p === "google" ? ["owner", "writer"].includes(c.accessRole) : c.canEdit, "denied");
        if (
          p === "outlook" &&
          !primary &&
          c.owner?.address?.toLowerCase() !== (profile.mail || profile.userPrincipalName)?.toLowerCase()
        )
          continue;
        calendars.push({
          key: primary ? "primary" : createHash("sha256").update(c.id).digest("hex"),
          id: c.id,
          name: c.summary || c.name || "Calendar",
        });
      }
      const next = page["@odata.nextLink"];
      if (next) check(next.startsWith(apiBase.outlook + "/"), "review");
      path =
        p === "outlook"
          ? next?.slice(apiBase.outlook.length) || ""
          : page.nextPageToken
            ? "/users/me/calendarList?maxResults=250&minAccessRole=reader&pageToken=" +
              encodeURIComponent(page.nextPageToken)
            : "";
    }
    check(!path && calendars.some((c) => c.key === "primary"), "review");
  }
  return credential.parse({
    ...token,
    owner: profile.id,
    email: profile.email || profile.mail || profile.userPrincipalName,
    calendars,
  });
}

export async function liveCredential(db: DB, host: string, p: ProviderName) {
  check(pilotUser(host), "denied");
  const where = { hostUserId_provider: { hostUserId: host, provider: p } };
  const row = await db.appointmentConnection.findUniqueOrThrow({ where });
  check(row.state === "ready" && row.credentials, "expired");
  const c = readCredential(host, p, row.credentials);
  if (c.until > Date.now() + 90000) return c;
  const refreshed = {
    ...c,
    ...(await exchange(p, { grant_type: "refresh_token", refresh_token: c.refresh })),
  };
  await db.appointmentConnection.update({
    where: { ...where, version: row.version },
    data: {
      credentials: seal(credentialScope(host, p), JSON.stringify(refreshed)),
    },
  });
  return refreshed;
}
