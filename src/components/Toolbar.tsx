import { TOOL_GROUPS, type ToolId } from "../tools";
import ToolIcon from "./ToolIcon";

type Props = { tool: ToolId; onChange: (tool: ToolId) => void };

export default function Toolbar({ tool, onChange }: Props) {
  return (
    <nav className="toolbar">
      {TOOL_GROUPS.map((group, i) => (
        <div key={i} className="tool-group">
          {group.map((t) => (
            <button
              key={t.id}
              className={t.id === tool ? "tool active" : "tool"}
              title={t.name}
              onClick={() => onChange(t.id)}
            >
              <ToolIcon id={t.id} />
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}
