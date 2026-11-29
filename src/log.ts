const seen = new Set<string>();
let left = 20;

export const recent: { at: number; text: string }[] = [];

const where = (stack?: string) => {
  const line = stack?.split("\n").find((l) => /:\d+:\d+/.test(l)) ?? "";
  const m = /([^/\\(\s?]+)(?:\?[^\s:]*)?:(\d+):\d+\)?\s*$/.exec(line);
  return m ? ` (${m[1]}:${m[2]})` : "";
};

export function report(kind: string, msg: string, stack?: string) {
  recent.push({ at: Date.now(), text: `${msg}${where(stack)}`.slice(0, 280) });
  if (recent.length > 5) recent.shift();
  const key = `${kind}:${msg}`;
  if (seen.has(key) || left <= 0) return;
  seen.add(key);
  left--;
  fetch("/api/logs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    keepalive: true,
    body: JSON.stringify({
      kind,
      msg: msg.slice(0, 500),
      stack: (stack ?? "").slice(0, 4000),
      url: location.pathname,
      ua: navigator.userAgent.slice(0, 300),
    }),
  }).catch(() => undefined);
}

export function watch() {
  window.addEventListener("error", (e) => report("error", e.message, e.error?.stack));
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason as { message?: string; stack?: string } | undefined;
    report("promise", r?.message ?? String(e.reason), r?.stack);
  });
}
