export type Me = {
  id: string;
  name: string;
  avatar: string | null;
  admin: boolean;
  clan: boolean;
  staff?: boolean;
};

const NEXT = "sqp:next";

export async function getMe(tries = 3): Promise<Me | null | "off"> {
  try {
    const r = await fetch("/api/me");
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

export function login() {
  try {
    sessionStorage.setItem(NEXT, location.hash);
  } finally {
    location.href = "/api/auth/login";
  }
}

export function restore() {
  try {
    const h = sessionStorage.getItem(NEXT);
    sessionStorage.removeItem(NEXT);
    if (h && !location.hash)
      history.replaceState(null, "", location.pathname + h);
  } catch {
    return;
  }
}

export async function logout() {
  await fetch("/api/auth/logout", { method: "POST" });
  location.reload();
}

export const avatar = (m: { id: string; avatar: string | null }) =>
  m.avatar
    ? `https://cdn.discordapp.com/avatars/${m.id}/${m.avatar}.png?size=64`
    : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(m.id) >> 22n) % 6n)}.png`;
