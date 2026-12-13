import { abilityIcon } from "../cmd";
import type { ToolId } from "../tools";

const PATHS: Partial<Record<ToolId, string>> = {
  pan: "M10 2v16M2 10h16M10 2 7.5 4.5M10 2l2.5 2.5M10 18l-2.5-2.5M10 18l2.5-2.5M2 10l2.5-2.5M2 10l2.5 2.5M18 10l-2.5-2.5M18 10l-2.5 2.5",
  select: "M4 4h12v12H4z",
  arrow: "M4 16 15 5M8 5h7v7",
  route: "M3 16l4-6 5 3 5-8",
  strike: "M3 17C8 16 12 12 13.5 6.5M9.5 7.5l4.5-3 1.5 5",
  brush: "M14.5 3.5l2 2L7 15l-3.5 1.5L5 13l9.5-9.5zM12.5 5.5l2 2",
  mark: "M10 3l7 7-7 7-7-7z",
  fire: "M3 10a7 7 0 1 0 14 0a7 7 0 1 0-14 0M10 10l5-5M10 10l5 5",
  calc: "M10 1.5v4M10 14.5v4M1.5 10h4M14.5 10h4M4.5 10a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0-11 0M10 10h.01",
  eraser: "M8 17 3 12l8-8 6 6-7 7zM6.5 8.5l5 5M10 17h7",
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
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d={PATHS[id]}
        strokeDasharray={id === "route" || id === "select" ? "2.5 2.5" : undefined}
      />
    </svg>
  );
}
