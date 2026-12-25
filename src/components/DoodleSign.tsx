import { useId } from "react";
import { GLYPHS } from "../glyphs";

type Look = "blue" | "marker" | "red";

function Word({
  text,
  x,
  y,
  h,
  look,
  hatch,
}: {
  text: string;
  x: number;
  y: number;
  h: number;
  look: Look;
  hatch: string;
}) {
  const scale = h / 14;
  const thick = h / 5.4;
  let at = x;
  const letters = [...text].map((c, i) => {
    const [advance, d] = GLYPHS[c];
    const left = at;
    at += advance * scale + thick + 1;
    const lean = [-2, 1.5, -1, 2, 0, -1.5][i % 6];
    const drop = [0, 3, -1, 2, -2][i % 5];
    return { d, move: `translate(${left} ${y + drop}) rotate(${lean}) scale(${scale})` };
  });
  const line = (width: number) => ({ strokeWidth: width / scale });
  return (
    <g className={look}>
      {letters.map(({ d, move }, i) => (
        <g key={i}>
          <path className="edge" d={d} transform={`translate(4 5) ${move}`} {...line(thick + 5)} />
          <path className="edge" d={d} transform={move} {...line(thick + 5)} />
          <path className="body" d={d} transform={move} {...line(thick)} />
          {look !== "marker" && (
            <path d={d} transform={move} stroke={`url(#${hatch})`} {...line(thick)} />
          )}
        </g>
      ))}
    </g>
  );
}

export default function DoodleSign() {
  const id = useId();
  return (
    <svg className="sign" viewBox="0 0 490 200">
      <defs>
        {(["blue", "red"] as const).map((ink) => (
          <pattern
            key={ink}
            id={`${id}${ink}`}
            width="1.3"
            height="1.3"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(38)"
          >
            <rect className={ink} width="0.42" height="1.3" />
          </pattern>
        ))}
        <filter id={`${id}hand`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.028" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="5" />
        </filter>
      </defs>
      <g filter={`url(#${id}hand)`}>
        <Word text="ПЕХ" x={16} y={18} h={58} look="blue" hatch={`${id}blue`} />
        <Word text="ЭЛИТА" x={200} y={18} h={58} look="marker" hatch="" />
        <path className="cross" d="M20 128L56 168M57 126L18 169" />
        <Word text="CHIN" x={84} y={126} h={42} look="red" hatch={`${id}red`} />
        <Word text="CHILLA" x={256} y={126} h={42} look="red" hatch={`${id}red`} />
        <path className="under" d="M84 190Q250 181 460 187M112 197Q270 190 424 194" />
      </g>
    </svg>
  );
}
