import { saveRoom } from "./live";

export type Me = {
  id: string;
  name: string;
  avatar: string | null;
  admin: boolean;
  clan: boolean;
  watch?: boolean;
  staff?: boolean;
  translator?: boolean;
};

const NEXT = "sqp:next";
const ME_WAIT = 7000;

export async function getMe(tries = 3): Promise<Me | null | "off"> {
  try {
    const r = await fetch("/api/me", { signal: AbortSignal.timeout(ME_WAIT) });
    if (r.status === 401) return null;
    if (r.status === 429 && tries > 0) {
      await new Promise((ok) => setTimeout(ok, 1500));
      return getMe(tries - 1);
    }
    return r.ok ? ((await r.json()) as Me) : "off";
  } catch {
    return "off";
  }
}

const ua = navigator.userAgent;
const phone: "android" | "ios" | null = /Android/i.test(ua)
  ? "android"
  : /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
    ? "ios"
    : null;

let ask: (() => void) | null = null;

export const onLoginAsk = (f: () => void) => {
  ask = f;
  return () => {
    if (ask === f) ask = null;
  };
};

export function keepPlace() {
  try {
    sessionStorage.setItem(NEXT, location.hash);
  } catch {
    return;
  }
}

export function webLogin() {
  keepPlace();
  location.href = "/api/auth/login";
}

export function login() {
  if (phone && ask) ask();
  else webLogin();
}

export async function appLink(): Promise<string | null> {
  try {
    const r = await fetch("/api/auth/app", { method: "POST" });
    if (!r.ok) return null;
    const { query } = (await r.json()) as { query: string };
    const path = `-/oauth2/authorize?${query}`;
    if (phone !== "android") return `discord://${path}`;
    const web = encodeURIComponent(`https://discord.com/oauth2/authorize?${query}`);
    return `intent://${path}#Intent;scheme=discord;package=com.discord;S.browser_fallback_url=${web};end`;
  } catch {
    return null;
  }
}

export async function sendCode(code: string): Promise<"ok" | "wrong" | "expired" | "off"> {
  try {
    const r = await fetch("/api/auth/code", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
    if (r.ok) return "ok";
    return r.status === 400 ? "wrong" : r.status === 410 ? "expired" : "off";
  } catch {
    return "off";
  }
}

export function restore() {
  try {
    const h = sessionStorage.getItem(NEXT);
    sessionStorage.removeItem(NEXT);
    if (h && !location.hash) history.replaceState(null, "", location.pathname + h);
  } catch {
    return;
  }
}

export async function logout() {
  await fetch("/api/auth/logout", { method: "POST" });
  saveRoom(null);
  location.reload();
}

export const avatar = (m: { id: string; avatar: string | null }) =>
  m.avatar
    ? `https://cdn.discordapp.com/avatars/${m.id}/${m.avatar}.png?size=64`
    : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(m.id) >> 22n) % 6n)}.png`;
