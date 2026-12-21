import { divIcon } from "leaflet";
import { avatar } from "../auth";
import type { Peer } from "../live";
import "./gunIcon.css";

const GUN_PIN =
  '<svg class="cg-pin" viewBox="0 0 38 47" width="38" height="47"><path d="M19 46.5C19 46.5 4 30.5 4 17.5a15 15 0 1 1 30 0c0 13-15 29-15 29z"/></svg>';
const CROSS =
  '<svg class="cg-pic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-width="2" stroke-linecap="square"><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5.5 12a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0"/></svg>';

export function gunIcon(src: string, n: number, c: string, crew: Peer[], mine: boolean, base = "") {
  const el = document.createElement("div");
  el.className = "cg";
  el.style.setProperty("--gc", c);
  el.innerHTML =
    GUN_PIN +
    (src ? `<img class="cg-pic" src="${base}/markers/default/${src}.svg" alt="">` : CROSS);
  const b = document.createElement("b");
  b.className = "cg-n";
  b.textContent = String(n);
  el.append(b);
  if (crew.length) {
    const tag = document.createElement("span");
    tag.className = "cg-crew";
    for (const p of crew.slice(0, 3)) {
      const img = document.createElement("img");
      img.src = avatar(p);
      img.alt = "";
      tag.append(img);
    }
    const who = document.createElement("span");
    who.textContent = crew.length > 1 ? `${crew[0].name} +${crew.length - 1}` : crew[0].name;
    tag.append(who);
    el.append(tag);
  }
  return divIcon({
    className: mine ? "calc-ui calc-gun mine" : "calc-ui calc-gun",
    html: el,
    iconSize: [38, 47],
    iconAnchor: [19, 47],
    tooltipAnchor: [0, -47],
  });
}
