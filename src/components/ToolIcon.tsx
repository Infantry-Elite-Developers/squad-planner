import type { ToolId } from "../tools";

const BADGES: Partial<Record<ToolId, string>> = {
  fob: "FOB",
  hab: "HAB",
  rally: "RP",
  enemy: "",
};

const PATHS: Partial<Record<ToolId, string>> = {
  pan: "M10 2v16M2 10h16M10 2 7.5 4.5M10 2l2.5 2.5M10 18l-2.5-2.5M10 18l2.5-2.5M2 10l2.5-2.5M2 10l2.5 2.5M18 10l-2.5-2.5M18 10l-2.5 2.5",
  arrow: "M4 16 15 5M8 5h7v7",
  route: "M3 16l4-6 5 3 5-8",
  eraser: "M8 17 3 12l8-8 6 6-7 7zM6.5 8.5l5 5M10 17h7",
};

export default function ToolIcon({ id }: { id: ToolId }) {
  if (id in BADGES) return <span className={`badge ${id}`}>{BADGES[id]}</span>;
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
        strokeDasharray={id === "route" ? "2.5 2.5" : undefined}
      />
    </svg>
  );
}
