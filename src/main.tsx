import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import Gate from "./Gate.tsx";
import Crash from "./components/Crash.tsx";
import { watch } from "./log.ts";
import { track } from "./trail.ts";
import "leaflet/dist/leaflet.css";

watch();
track();
addEventListener(
  "load",
  () =>
    document.fonts.forEach((f) => {
      f.load().catch(() => undefined);
    }),
  { once: true },
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Crash>
      <Gate />
    </Crash>
  </StrictMode>,
);
