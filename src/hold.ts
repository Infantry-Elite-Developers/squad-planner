const HOLD = 400;
const SLOP = 10;
const QUIET = 1200;

export function holdToMenu(box: HTMLElement) {
  let timer = 0;
  let ring: HTMLElement | null = null;
  let start: { x: number; y: number; target: Element } | null = null;
  let last = 0;
  let eat = 0;

  const stop = () => {
    clearTimeout(timer);
    timer = 0;
    ring?.remove();
    ring = null;
    start = null;
  };

  const fire = () => {
    if (!start) return;
    const { x, y, target } = start;
    navigator.vibrate?.(15);
    const r = ring;
    r?.classList.add("done");
    setTimeout(() => r?.remove(), 260);
    ring = null;
    start = null;
    timer = 0;
    last = Date.now();
    eat = last;
    target.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        button: 2,
      }),
    );
  };

  const down = (e: TouchEvent) => {
    stop();
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    start = { x: t.clientX, y: t.clientY, target: e.target as Element };
    ring = document.createElement("div");
    ring.className = "hold-ring";
    ring.style.left = `${t.clientX}px`;
    ring.style.top = `${t.clientY}px`;
    ring.innerHTML =
      '<svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="24"/><circle cx="28" cy="28" r="24"/></svg>';
    document.body.append(ring);
    timer = window.setTimeout(fire, HOLD);
  };

  const move = (e: TouchEvent) => {
    if (!start) return;
    const t = e.touches[0];
    if (e.touches.length !== 1 || Math.hypot(t.clientX - start.x, t.clientY - start.y) > SLOP)
      stop();
  };

  const quiet = (e: Event) => {
    if (Date.now() - last > QUIET || !e.isTrusted) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const swallow = (e: Event) => {
    if (!eat || Date.now() - eat > 700) return;
    eat = 0;
    e.preventDefault();
    e.stopPropagation();
  };

  box.addEventListener("touchstart", down, { passive: true });
  box.addEventListener("touchmove", move, { passive: true });
  box.addEventListener("touchend", stop);
  box.addEventListener("touchcancel", stop);
  window.addEventListener("contextmenu", quiet, true);
  window.addEventListener("click", swallow, true);
  return () => {
    stop();
    box.removeEventListener("touchstart", down);
    box.removeEventListener("touchmove", move);
    box.removeEventListener("touchend", stop);
    box.removeEventListener("touchcancel", stop);
    window.removeEventListener("contextmenu", quiet, true);
    window.removeEventListener("click", swallow, true);
  };
}
