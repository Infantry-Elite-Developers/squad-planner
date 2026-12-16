import { tr } from "../i18n";
import { TOOLS, type ToolId } from "../tools";
import ToolIcon from "./ToolIcon";

type Props = { tool: ToolId; onChange: (tool: ToolId) => void };

export default function Toolbar({ tool, onChange }: Props) {
  return (
    <section>
      <h3>{tr("Инструменты")}</h3>
      <div className="tools">
        {TOOLS.filter((t) => t.id !== "calc").map((t) => (
          <button
            key={t.id}
            className={t.id === tool ? "tool active" : "tool"}
            title={`${t.name}: ${t.hint}`}
            aria-label={t.name}
            onClick={() => onChange(t.id)}
          >
            <ToolIcon id={t.id} />
          </button>
        ))}
      </div>
    </section>
  );
}
