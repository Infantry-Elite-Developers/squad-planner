import type { ReactNode } from "react";
import { abilityIcon } from "../cmd";
import type { ToolId } from "../tools";

const CROSS = "M12 2v4M12 18v4M2 12h4M18 12h4M5.5 12a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0";

const DRAW: Partial<Record<ToolId, ReactNode>> = {
  pan: <path d="M5.5 3 3 19.5l6.3-7 9.7.6z" />,
  select: (
    <>
      <path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" />
      <path d="M11 4h2M20 11v2M13 20h-2M4 13v-2" />
    </>
  ),
  arrow: (
    <>
      <path d="M5 19 14 10" />
      <path d="M19 5l-2.5 7.4-4.9-4.9z" fill="currentColor" />
    </>
  ),
  strike: <path d="M4 21Q4 5.8 15 5.8V3l6 5-6 5v-2.8Q8.4 10.2 8.4 21" />,
  route: (
    <>
      <path d="M4 18 9 10l6 4 5-9" />
      <g fill="currentColor" stroke="none">
        <circle cx="4" cy="18" r="2.4" />
        <circle cx="9" cy="10" r="2.4" />
        <circle cx="15" cy="14" r="2.4" />
        <circle cx="20" cy="5" r="2.4" />
      </g>
    </>
  ),
  brush: <path d="M3 17C5 7 8.5 6 10 12s4.5 7 6.5 1 3.5-5 4.5-3" />,
  mark: (
    <>
      <path d="M12 3l9 9-9 9-9-9z" />
      <path d="M12 9.5l2.5 2.5-2.5 2.5-2.5-2.5z" fill="currentColor" />
    </>
  ),
  fire: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M7.4 16.6l9.2-9.2M10.9 18.7l7.8-7.8M5.3 13.1l7.8-7.8" strokeWidth="1.4" />
    </>
  ),
  calc: (
    <>
      <path d={CROSS} />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  eraser: <path d="M13.3 5.6l5.6 5.6-9.2 9.2-5.6-5.6zM8.4 12.1l4 4M9.7 20.4H20" />,
};

export default function ToolIcon({ id }: { id: ToolId }) {
  if (id === "cmd")
    return (
      <span className="cmd-tool">
        {["arty", "a10", "mq9", "su25"].map((a) => (
          <img key={a} src={abilityIcon(a)} alt="" />
        ))}
      </span>
    );
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      strokeLinejoin="miter"
    >
      {DRAW[id]}
    </svg>
  );
}
