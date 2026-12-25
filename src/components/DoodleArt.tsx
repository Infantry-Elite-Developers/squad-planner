import { useId, type ReactNode } from "react";
import { lang } from "../i18n";

const ru = lang === "ru";

type Pen = "red" | "green";

const GLYPHS: Record<string, [number, string]> = {
  "0": [10, "M5 1C1 1 0 13 4.500 13S9 1 4 1"],
  "1": [6, "M1 4L4 1V13"],
  "2": [10, "M1 4C1 0 8 0 8 4 8 7 2 10 1 13H9"],
  "5": [10, "M8 1H2L1.500 6C5 4 9 6 8 10 7 14 2 13 1 11"],
  "%": [
    14,
    "M10 1L2 13M3 1.500C0 1.500 0 6 3 6S6 1.500 3 1.500M9 8.500C6 8.500 6 13 9 13S12 8.500 9 8.500",
  ],
  "-": [8, "M1 7.500H6"],
  "+": [11, "M5 3V11M1 7H9"],
  "=": [11, "M1 5H8.500M1 9H8.500"],
  m: [12, "M1 13V6M1 8C2 5 5.500 5 5.500 8V13M5.500 8C7 5 10 5 10 8V13"],
  S: [10, "M8 3C7 0 1 0 1 4 1 8 8 6 8 10 8 14 1 14 1 10.500"],
  L: [9, "M1 1V13H7.500"],
  C: [10, "M8.500 3C6-1 1 1 1 7S6 15 8.500 11"],
  M: [13, "M1 13L2 1 6 9 10 1 11 13"],
  D: [11, "M1 1V13M1 1C11 0 11 14 1 13"],
  H: [11, "M1 1V13M8.500 1V13M1 7H8.500"],
  A: [11, "M.5 13L5 1 9 13M2.500 8.500H7.500"],
  B: [10, "M1 1V13M1 1C9 0 8 6 1 6.500 10 6.500 9 14 1 13"],
  W: [14, "M.5 1L3.500 13 6.500 4 9.500 13 12 1"],
  I: [5, "M2 1V13"],
  N: [11, "M1 13V1L8.500 13V1"],
  П: [11, "M1 13V1H8.500V13"],
  О: [11, "M5 1C-1 1 0 13 5 13S10 1 4 1"],
  Б: [10, "M8 1H1V13M1 6.500C10 5.500 9 14 1 13"],
  Е: [10, "M7.500 1H1V13H8M1 7H6.500"],
  Д: [13, "M.5 15.500V12.500H11V15.500M2.500 12.500L4.500 1H8.500L9 12.500"],
  А: [11, "M.5 13L5 1 9 13M2.500 8.500H7.500"],
  "3": [10, "M1 2C4-1 8 1 8 4 8 7 4 7 3 7 6 7 9 8 8 11 7 14 2 14 0 11"],
  "7": [10, "M1 1H8.500L3 13"],
  "8": [10, "M7.500 3C6 0 1 1 1.500 4 2 7 8 7 8 10 8 14 1 14 1 10 1 7 7 6 7.500 3"],
  x: [10, "M1 6L8 13M8 6L1 13"],
  E: [10, "M7.500 1H1V13H8M1 7H6.500"],
  G: [11, "M8.500 3C6-1 1 1 1 7S7 15 8.500 11V8H5.500"],
  K: [10, "M1 1V13M8 1L1 7.500 8.500 13"],
  O: [11, "M5 1C-1 1 0 13 5 13S10 1 4 1"],
  P: [10, "M1 13V1C9-1 10 8 1 7.500"],
  Q: [12, "M5 1C-1 1 0 13 5 13S10 1 4 1M6 9.500L10 14"],
  R: [10, "M1 13V1C9-1 10 7 1 7L8.500 13"],
  T: [10, "M.5 1H9M4.500 1V13"],
  U: [11, "M1 1V9C1 14 8.500 14 8.500 9V1"],
  V: [10, "M.5 1L4.500 13 8.500 1"],
  Y: [10, "M1 1L4.500 7M8.500 1L4.500 7V13"],
  В: [10, "M1 1V13M1 1C9 0 8 6 1 6.500 10 6.500 9 14 1 13"],
  Г: [9, "M1 13V1H7.500"],
  З: [10, "M1 2C4-1 8 1 8 4 8 7 4 7 3 7 6 7 9 8 8 11 7 14 2 14 0 11"],
  И: [11, "M1 1V13L8.500 1V13"],
  Й: [11, "M1 1V13L8.500 1V13M2.500-3Q5 0 7-3"],
  К: [10, "M1 1V13M8 1L1 7.500 8.500 13"],
  Л: [11, "M.5 13C3 12 3 6 3.500 1H8.500V13"],
  М: [13, "M1 13L2 1 6 9 10 1 11 13"],
  Н: [11, "M1 1V13M8.500 1V13M1 7H8.500"],
  Р: [10, "M1 13V1C9-1 10 8 1 7.500"],
  С: [10, "M8.500 3C6-1 1 1 1 7S6 15 8.500 11"],
  Т: [10, "M.5 1H9M4.500 1V13"],
  У: [10, "M1 1L5 8M8.500 1L3 13"],
  Х: [10, "M1 1L8.500 13M8.500 1L1 13"],
  Ч: [10, "M1 1V5C1 8 5 8.500 8 7M8 1V13"],
  Ш: [14, "M1 1V13H11.500V1M6 1V13"],
  Ы: [14, "M1 1V13C9 14 9 6 1 6.500M11 1V13"],
  Ь: [10, "M1 1V13C9 14 9 6 1 6.500"],
  Ю: [14, "M1 1V13M1 7H4.500M8 1C3 1 3.500 13 8 13S12.500 1 7.500 1"],
  Я: [10, "M8 13V1C0-1-1 7 8 7L1 13"],
  " ": [6, ""],
};

const strokes = (d: string) => d.split(/(?=M)/).filter(Boolean);

function Ink({ d, pen, width }: { d: string; pen?: Pen; width?: number }) {
  return (
    <>
      {strokes(d).map((s, i) => (
        <path key={i} d={s} className={pen} strokeWidth={width} />
      ))}
    </>
  );
}

function Note({
  text,
  x,
  y,
  h,
  pen,
}: {
  text: string;
  x: number;
  y: number;
  h: number;
  pen?: Pen;
}) {
  const scale = h / 14;
  let at = x;
  return (
    <>
      {[...text].map((c, i) => {
        const [advance, d] = GLYPHS[c] ?? GLYPHS[" "];
        const left = at;
        at += advance * scale;
        const lean = ((i * 37) % 7) - 3;
        const drop = (((i * 53) % 5) - 2) * 0.35;
        return (
          <g key={i} transform={`translate(${left} ${y + drop}) rotate(${lean}) scale(${scale})`}>
            <Ink d={d} pen={pen} width={(pen ? 2.4 : 2) / scale} />
          </g>
        );
      })}
    </>
  );
}

function Sheet({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  const id = useId();
  const turns = Array.from({ length: Math.ceil((w + 24) / 17) + 1 }, (_, i) =>
    i % 2 ? `${i * 17 - 20} ${h + 8}` : `${i * 17 - 4} -8`,
  );
  return (
    <svg viewBox={`0 0 ${w} ${h}`}>
      <mask id={id} maskUnits="userSpaceOnUse" x={-40} y={-40} width={w + 80} height={h + 80}>
        <rect x={-40} y={-40} width={w + 80} height={h + 80} fill="#fff" />
        <path className="rub" d={`M${turns.join("L")}`} />
      </mask>
      <g className="ink" data-mask={`url(#${id})`}>
        {children}
      </g>
      <g className="eraser">
        <g transform="rotate(-32)">
          <rect x={-19} y={-11} width={38} height={22} rx={4} fill="#d9857a" />
          <path d="M5-11H15Q19-11 19-7V7Q19 11 15 11H5Z" fill="#4f74b3" />
        </g>
      </g>
    </svg>
  );
}

function Arc() {
  return (
    <Sheet w={220} h={170}>
      <Ink d="M22 150Q21 80 22 12M16 21L22 11 28 20" />
      <Ink d="M12 140Q110 142 210 139M201 133L211 139 202 146" />
      <Ink d="M15 148L29 122M21 150L35 125M29 122L35 125M15 148L21 150M30 131L41 146" />
      <Ink d="M34 121C62 22 132 14 178 138" />
      <Ink d="M106 50L106 58M106 65L106 73M106 80L106 88M106 95L106 103M106 110L106 118M106 125L106 133" />
      <Ink d="M34 121L58 72M50 77L59 71 60 82" />
      <Ink d="M46 139Q48 127 40 119" />
      <Ink d="M170 130L188 148M188 130L169 148" pen="red" />
      <Ink d="M30 157Q100 160 178 157M38 152L29 157 38 163M170 152L179 157 170 163" />
      <Note text="500 m" x={82} y={143} h={12} />
    </Sheet>
  );
}

function Formula() {
  return (
    <Sheet w={220} h={120}>
      <Note text="SL + CMD + HAB" x={8} y={12} h={20} />
      <Note text={ru ? "= ПОБЕДА" : "= WIN"} x={36} y={54} h={28} pen="red" />
      <Ink
        d={
          ru
            ? "M66 92Q120 86 196 90M78 99Q130 94 184 97"
            : "M64 92Q100 87 142 90M74 99Q104 95 132 97"
        }
        pen="red"
      />
    </Sheet>
  );
}

function Tank() {
  return (
    <Sheet w={250} h={160}>
      <Ink d="M50 88L59 79 226 77 238 86 231 104 53 103 50 88" />
      <Ink d="M96 78L105 60 128 54 178 53 196 61 198 77" />
      <Ink d="M106 63L8 66M105 69L8 71M8 63L8 74M44 61L64 60M64 60L64 72M64 72L44 73M44 73L44 61" />
      <Ink d="M198 63L216 64 216 75 198 75M204 64V75M210 64V75" />
      <Ink d="M138 53Q147 45 157 53M147 48L146 41 122 39" />
      <Ink d="M55 104Q50 116 64 122L212 123Q230 120 230 104" />
      <Ink d="M80 103C70 103 70 119 80 119S90 103 79 103M103 103C93 103 93 119 103 119S113 103 102 103M126 103C116 103 116 119 126 119S136 103 125 103M149 103C139 103 139 119 149 119S159 103 148 103M172 103C162 103 162 119 172 119S182 103 171 103M195 103C185 103 185 119 195 119S205 103 194 103" />
      <Ink d="M92 78L90 103M128 78L127 103M164 78L163 103" />
      <Ink d="M30 116Q52 118 66 97M57 100L67 96 68 107" pen="red" />
      <Note text="-25%" x={6} y={122} h={18} pen="red" />
      <Ink d="M224 40Q232 52 224 70M219 62L223 72 231 64" pen="red" />
      <Note text="-100%" x={184} y={16} h={18} pen="red" />
    </Sheet>
  );
}

function Mark({ x, y, ok }: { x: number; y: number; ok?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <Ink d="M24 2C6-1-1 14 3 26 7 42 34 44 40 26 45 8 28-1 14 5" />
      {ok ? (
        <Ink d="M11 21L19 32 38 5" pen="green" width={3} />
      ) : (
        <Ink d="M12 11L31 33M32 10L11 33" pen="red" width={3} />
      )}
    </g>
  );
}

const disc = (x: number, y: number) =>
  `M${x - 21} ${y}C${x - 21} ${y - 11} ${x + 21} ${y - 11} ${x + 21} ${y}S${x - 21} ${y + 11} ${x - 21} ${y}` +
  `M${x - 21} ${y}V${y + 9}C${x - 20} ${y + 20} ${x + 20} ${y + 20} ${x + 21} ${y + 9}V${y}` +
  `M${x - 8} ${y}C${x - 8} ${y - 4} ${x + 8} ${y - 4} ${x + 8} ${y}S${x - 8} ${y + 4} ${x - 8} ${y}`;

const wheels = (y: number, r: number, ...xs: number[]) =>
  xs.map((x) => `M${x} ${y - r}A${r} ${r} 0 1 0 ${x + 1} ${y - r}`).join("");

const bag = (x: number, y: number) =>
  `M${x + 4} ${y}Q${x - 3} ${y + 6} ${x + 4} ${y + 12}H${x + 20}Q${x + 27} ${y + 6} ${x + 20} ${y}H${x + 3}`;

function Mines() {
  return (
    <Sheet w={240} h={150}>
      <Mark x={36} y={4} />
      <Ink d={disc(26, 72) + disc(84, 84) + disc(42, 118)} />
      <Ink d="M121 6Q118 76 122 146" />
      <Mark x={160} y={4} ok />
      <Ink d={disc(181, 104) + disc(181, 82)} />
      <Ink d="M202 88Q222 92 203 108" />
    </Sheet>
  );
}

function Build() {
  return (
    <Sheet w={240} h={130}>
      <Mark x={24} y={2} ok />
      <Ink
        d={
          bag(20, 62) +
          bag(44, 62) +
          bag(8, 76) +
          bag(32, 77) +
          bag(56, 76) +
          bag(20, 91) +
          bag(44, 91)
        }
      />
      <Ink d="M88 72L110 70 111 103 89 104 88 72M94 71L90 24M94 80H105M94 86H105M99 98A3 3 0 1 0 100 98" />
      <Ink d="M4 107Q60 105 118 107" />
      <Mark x={166} y={2} />
      <Ink d="M146 64L222 52 224 64 148 76 146 64M154 63L156 75M176 59L175 49 192 47 193 56" />
      <Ink d="M186 70L187 82M187 82L164 108M187 82L212 107M187 82L189 104" />
    </Sheet>
  );
}

function Tiers() {
  return (
    <Sheet w={240} h={176}>
      <Note text={ru ? "ТИР-ЛИСТ ТЕХНИКИ" : "VEHICLE TIER LIST"} x={ru ? 22 : 24} y={2} h={17} />
      <Ink d="M4 29Q120 26 236 29L235 174Q120 176 5 174L4 28M5 77Q120 79 235 77M5 125Q120 123 236 126M31 29L32 174" />
      <Note text="1" x={13} y={42} h={20} pen="green" />
      <Note text={ru ? "ИМБА" : "OP"} x={42} y={42} h={19} pen="green" />
      <g transform="translate(154 34)">
        <Ink d="M4 26L10 20H68L75 26 69 33H10L4 26M20 20L26 10H50L57 20M25 13L-12 11M25 16L-12 14" />
        <Ink d={wheels(32, 4, 14, 27, 40, 53, 65)} />
        <Ink d="M-17 9L-24 2M-18 13H-29M-17 17L-24 24" pen="red" />
      </g>
      <Note text="2" x={12} y={90} h={20} />
      <Note text={ru ? "СИНИЙ БРАТ" : "BLUE BRO"} x={40} y={94} h={14.5} />
      <g transform="translate(158 86) rotate(-8 36 24) scale(0.86)">
        <Ink d="M4 22L16 12H62L70 20 66 28H8L4 22M30 12L34 5H48L52 12M34 8L18 4" />
        <Ink d={wheels(25, 5, 17, 31, 45, 59)} />
      </g>
      <Ink d="M160 119Q167 112 174 118T188 118 202 118 216 118 229 114" />
      <Ink d="M224 92A2 2 0 1 0 225 92M229 85A2.500 2.500 0 1 0 230 85M221 82A1.500 1.500 0 1 0 222 82" />
      <Note text="3" x={12} y={138} h={20} pen="red" />
      <Note text={ru ? "МУСОР" : "TRASH"} x={42} y={139} h={19} pen="red" />
      <g transform="translate(154 130) rotate(9 36 26)">
        <Ink d="M2 24L20 16H66L70 24 64 31H12L2 24M34 16Q42 8 52 16" />
        <Ink d={wheels(29, 4.5, 34, 48, 61)} />
      </g>
      <Ink d="M151 160A4.500 4.500 0 1 0 152 160" />
      <Ink
        d="M190 145C182 140 196 138 189 132M200 144C193 138 207 136 200 130M210 146C204 142 216 139 210 134"
        pen="red"
      />
    </Sheet>
  );
}

function Newbie() {
  return (
    <Sheet w={240} h={136}>
      <Mark x={6} y={6} />
      <Ink d="M62 8Q140 5 214 8L213 48Q140 51 63 48L62 7" />
      <Note text={ru ? "ИГРАТЬ" : "PLAY"} x={ru ? 92 : 110} y={17} h={22} />
      <Mark x={6} y={74} ok />
      <Ink d="M62 76Q140 73 214 76L213 118Q140 121 63 118L62 75" />
      <Note text={ru ? "ОБУЧЕНИЕ" : "TRAINING"} x={71} y={86} h={20} pen="green" />
      <Ink d="M204 104L207 133 214 126 220 137 226 134 220 123 230 121 204 104" pen="red" />
    </Sheet>
  );
}

function Rocket() {
  return (
    <Sheet w={240} h={136}>
      <g transform="rotate(-14 120 60)">
        <Ink d="M24 53L152 52M152 61L24 62M24 53L10 47M10 47V68M10 68L24 62" />
        <Ink d="M52 50H80V65H52V50M60 50V65M70 50V65" />
        <Ink d="M152 52L166 45 190 46 224 56 190 67 166 68 152 61V52M166 45V68M190 46V67" />
        <Ink d="M92 62L88 80 97 81 102 62M120 62L117 77 125 78 129 62M102 62Q104 72 112 62" />
        <Ink d="M96 52V42L120 40V46L102 47V52" />
      </g>
      <Note text={ru ? "1 ВЫСТРЕЛ" : "1 SHOT"} x={74} y={98} h={24} pen="red" />
      <Ink d={ru ? "M76 129Q140 124 222 127" : "M76 129Q110 125 160 127"} pen="red" />
    </Sheet>
  );
}

function Percent() {
  return (
    <Sheet w={220} h={136}>
      <Note text="87%" x={48} y={22} h={52} pen="red" />
      <Ink d="M132 8C60-4 12 20 16 52 20 92 92 96 144 90 204 84 214 50 192 26 176 10 130 4 92 10" />
      <Note text={ru ? "НЕ ЗНАЮТ" : "HAVE NO IDEA"} x={ru ? 48 : 32} y={106} h={22} />
    </Sheet>
  );
}

function Kills() {
  return (
    <Sheet w={240} h={136}>
      <Ink d="M4 6Q80 3 160 6L159 98Q80 100 5 98L4 5M56 5V98M108 5V98M5 64Q80 62 159 64" />
      <Ink d="M30 18A16 16 0 1 0 31 18M30 12V22M30 46V56M8 34H18M42 34H52M20 34H26L29 27 33 41 35 34H40" />
      <Ink d="M82 18A16 16 0 1 0 83 18M82 12V28M82 40V56M60 34H76M88 34H104" />
      <Ink d="M126 44C114 38 118 16 134 16S154 38 142 44V52H126V44M127 32A3.500 4 0 1 0 128 32M140 32A3.500 4 0 1 0 141 32M134 40V43M131 48V52M137 48V52" />
      <Note text="23" x={16} y={71} h={20} />
      <Note text="20" x={68} y={71} h={20} />
      <Note text="3" x={127} y={71} h={20} />
      <Note text="x3" x={184} y={30} h={34} pen="red" />
      <Ink d="M208 14C172 14 170 72 202 74 240 74 240 16 200 16" pen="red" />
      <Note text={ru ? "БОЛЬШЕ КИЛЛОВ" : "MORE KILLS"} x={12} y={110} h={18} />
    </Sheet>
  );
}

function Minimap() {
  return (
    <Sheet w={230} h={170}>
      <Ink d="M112 12C62 10 32 44 34 84 36 126 70 152 112 150 154 148 184 120 182 80 180 40 150 12 104 13" />
      <Ink d="M6 58Q50 44 74 66T128 74 218 40M150 160Q136 120 154 92T160 8" width={1.4} />
      <Ink d="M96 92H122V116H96V92M103 98V110M115 98V110M103 104H115" pen="green" />
      <Ink d="M138 62V34M138 35L156 41 138 48" />
      <Ink
        d="M64 34L74 45M75 34L64 45M168 60L178 71M179 60L168 71M160 112L170 123M171 112L160 123"
        pen="red"
      />
      <Ink d="M90 104C52 104 54 62 92 52 108 48 118 48 128 50M119 43L129 50 119 57" />
      <Note text={ru ? "ТУТ ХАБ" : "HAB HERE"} x={ru ? 8 : 4} y={155} h={18} pen="green" />
      <Ink d="M74 142Q82 124 92 116M82 117L93 115 93 126" pen="green" />
    </Sheet>
  );
}

function Leader() {
  return (
    <Sheet w={240} h={136}>
      <Ink d="M12 50L56 12 100 50V64L56 26 12 64V50M12 70L56 32 100 70V84L56 46 12 84V70" />
      <Ink d="M12 90Q14 126 56 130 98 126 100 90L88 82Q88 112 56 116 24 112 24 82L12 90" />
      <Ink d="M56 66C36 66 36 104 56 104S76 66 55 66M56 76C48 76 48 94 56 94S64 76 55 76" />
      <Note text={ru ? "СКВАДНОЙ" : "SQUAD"} x={114} y={42} h={19} />
      <Note text={ru ? "ГАЙД" : "LEADER"} x={116} y={74} h={26} pen="red" />
    </Sheet>
  );
}

const DOODLES = [
  Formula,
  Tank,
  Newbie,
  Minimap,
  Rocket,
  Mines,
  Percent,
  Tiers,
  Arc,
  Build,
  Leader,
  Kills,
];

export default function DoodleArt({ n }: { n: number }) {
  const Pic = DOODLES[n % DOODLES.length];
  return <Pic />;
}
