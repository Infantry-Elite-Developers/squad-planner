import { GLYPHS } from "../glyphs";

function Word({
  text,
  x,
  y,
  h,
  red,
}: {
  text: string;
  x: number;
  y: number;
  h: number;
  red?: boolean;
}) {
  const scale = h / 14;
  const thick = h / 6;
  let at = x;
  return (
    <g className={red ? "red" : undefined}>
      {[...text].map((c, i) => {
        const [advance, d] = GLYPHS[c];
        const left = at;
        at += advance * scale + thick;
        const lean = [-2, 1.5, -1, 2, 0, -1.5][i % 6];
        const drop = [0, 2, -1, 1.5, -1.5][i % 5];
        return (
          <g key={i} transform={`translate(${left} ${y + drop}) rotate(${lean}) scale(${scale})`}>
            <path className="edge" d={d} strokeWidth={(thick + 5) / scale} />
            <path className="body" d={d} strokeWidth={thick / scale} />
          </g>
        );
      })}
    </g>
  );
}

export default function DoodleSign() {
  return (
    <svg className="sign" viewBox="0 0 470 180">
      <Word text="ПЕХ" x={16} y={16} h={56} />
      <Word text="ЭЛИТА" x={190} y={16} h={56} />
      <path className="cross" d="M24 118L52 150M53 117L23 151" />
      <Word text="CHIN" x={84} y={114} h={40} red />
      <Word text="CHILLA" x={240} y={114} h={40} red />
      <path className="under" d="M84 174Q250 166 436 171" />
    </svg>
  );
}
