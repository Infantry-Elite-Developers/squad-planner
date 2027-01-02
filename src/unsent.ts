const KEY = "sqp:unsent";

export function readUnsent(room: string, user: string): Uint8Array | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (s?.room !== room || s.user !== user) return null;
    return Uint8Array.from(atob(s.doc), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export function keepUnsent(room: string, user: string, doc: Uint8Array) {
  let s = "";
  for (const b of doc) s += String.fromCharCode(b);
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ room, user, doc: btoa(s) }));
  } catch {
    return;
  }
}

export function dropUnsent() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    return;
  }
}
