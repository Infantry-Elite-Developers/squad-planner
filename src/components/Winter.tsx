import "./Winter.css";

const coat = "#b8323a";
const shade = "#9c2a31";
const snow = "#e8eef5";
const snowShade = "#c3cfdc";
const fir = "#1d5a3c";
const firShade = "#164a31";
const mask = "#22262d";
const bone = "#e4e6e3";
const gear = "#2b3038";

const tiers = [
  [
    "M60 104 L118 190 Q104 196 89 191 Q75 197 60 191 Q45 197 31 191 Q16 196 2 190 Z",
    "M60 104 L118 190 Q104 196 89 191 Q75 197 60 191 Z",
    "M2 190 Q16 196 31 191 Q45 197 60 191 Q75 197 89 191 Q104 196 118 190 L114 186 Q104 191 89 187 Q75 192 60 187 Q45 192 31 187 Q16 191 6 186 Z",
  ],
  [
    "M60 74 L106 148 Q94 154 82 149 Q71 154 60 149 Q49 154 38 149 Q26 154 14 148 Z",
    "M60 74 L106 148 Q94 154 82 149 Q71 154 60 149 Z",
    "M14 148 Q26 154 38 149 Q49 154 60 149 Q71 154 82 149 Q94 154 106 148 L102 144 Q94 149 82 145 Q71 150 60 145 Q49 150 38 145 Q26 149 18 144 Z",
  ],
  [
    "M60 46 L94 108 Q85 113 77 109 Q68 113 60 109 Q52 113 43 109 Q35 113 26 108 Z",
    "M60 46 L94 108 Q85 113 77 109 Q68 113 60 109 Z",
    "M26 108 Q35 113 43 109 Q52 113 60 109 Q68 113 77 109 Q85 113 94 108 L91 105 Q85 109 77 106 Q68 110 60 106 Q52 110 43 106 Q35 109 29 105 Z",
  ],
  [
    "M60 22 L82 70 Q76 74 71 71 Q65 74 60 71 Q55 74 49 71 Q44 74 38 70 Z",
    "M60 22 L82 70 Q76 74 71 71 Q65 74 60 71 Z",
    "M38 70 Q44 74 49 71 Q55 74 60 71 Q65 74 71 71 Q76 74 82 70 L80 67 Q76 71 71 68 Q65 71 60 68 Q55 71 49 68 Q44 71 40 67 Z",
  ],
];

function Tree() {
  return (
    <svg className="w-tree" viewBox="0 0 120 212">
      <rect x="53" y="188" width="14" height="22" fill="#4a3426" />
      {tiers.map(([body, side, cap]) => (
        <g key={body}>
          <path d={body} fill={fir} />
          <path d={side} fill={firShade} />
          <path d={cap} fill={snow} />
        </g>
      ))}
      <path
        d="M36 92 Q60 102 86 90 M24 130 Q60 142 98 128 M12 172 Q60 184 110 168"
        fill="none"
        stroke="#c9d4e0"
        strokeWidth="1.2"
        strokeDasharray="1 3"
        strokeLinecap="round"
      />
      <circle cx="48" cy="84" r="4" fill="#e5484d" />
      <circle cx="72" cy="96" r="4" fill="#3d9bff" />
      <circle cx="36" cy="124" r="4.5" fill={snow} />
      <circle cx="64" cy="132" r="4.5" fill="#e5484d" />
      <circle cx="90" cy="120" r="4.5" fill="#3d9bff" />
      <circle cx="26" cy="166" r="5" fill="#3d9bff" />
      <circle cx="54" cy="176" r="5" fill={snow} />
      <circle cx="84" cy="170" r="5" fill="#e5484d" />
      <circle cx="104" cy="182" r="4" fill={snow} />
      <path
        d="M60 6 L63.5 15.2 L73.3 15.7 L65.6 21.8 L68.2 31.3 L60 25.9 L51.8 31.3 L54.4 21.8 L46.7 15.7 L56.5 15.2 Z"
        fill={snow}
      />
    </svg>
  );
}

function Gifts() {
  return (
    <svg className="w-gifts" viewBox="0 0 90 50">
      <rect x="2" y="20" width="34" height="30" fill={coat} />
      <rect x="16" y="20" width="6" height="30" fill={snow} />
      <rect x="2" y="31" width="34" height="5" fill={snow} />
      <path
        d="M19 20 Q10 10 12 16 Q14 22 19 20 Q28 10 26 16 Q24 22 19 20"
        fill="none"
        stroke={snow}
        strokeWidth="2.5"
      />
      <rect x="38" y="8" width="26" height="42" fill="#2a6fb5" />
      <rect x="48" y="8" width="6" height="42" fill={snow} />
      <rect x="66" y="28" width="22" height="22" fill="#24704a" />
      <rect x="74" y="28" width="5" height="22" fill={snow} />
      <rect x="66" y="37" width="22" height="4" fill={snow} />
    </svg>
  );
}

function Snowman() {
  return (
    <svg className="w-snowman" viewBox="0 0 90 150">
      <path
        d="M24 76 L4 62 M10 66 L6 57 M62 70 L86 58 M80 61 L86 52"
        stroke="#5a4030"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="45" cy="118" r="30" fill={snow} />
      <path d="M45 88 A30 30 0 0 1 45 148 A22 30 0 0 0 45 88" fill={snowShade} />
      <circle cx="45" cy="72" r="21" fill={snow} />
      <path d="M45 51 A21 21 0 0 1 45 93 A15 21 0 0 0 45 51" fill={snowShade} />
      <circle cx="45" cy="38" r="15" fill={snow} />
      <path d="M45 23 A15 15 0 0 1 45 53 A11 15 0 0 0 45 23" fill={snowShade} />
      <path d="M33 26 L35 8 L55 8 L57 26 Z" fill="#3a4a5e" />
      <rect x="31" y="24" width="28" height="4" fill="#2c394a" />
      <path d="M46 40 L62 43 L46 45 Z" fill="#ff8a3c" />
      <circle cx="40" cy="35" r="2" fill="#1b2430" />
      <circle cx="51" cy="35" r="2" fill="#1b2430" />
      <path d="M30 52 Q45 60 60 52 L60 58 Q45 66 30 58 Z" fill={coat} />
      <path d="M52 58 L56 76 L50 76 L47 60 Z" fill={shade} />
      <circle cx="45" cy="72" r="2.2" fill="#1b2430" />
      <circle cx="45" cy="82" r="2.2" fill="#1b2430" />
      <circle cx="45" cy="108" r="2.4" fill="#1b2430" />
    </svg>
  );
}

function Moroz() {
  return (
    <svg className="w-moroz" viewBox="-16 0 116 200">
      <path d="M28 56 Q2 58 -10 84 Q-18 110 0 124 Q16 132 32 118 Z" fill="#26457a" />
      <path d="M-10 84 Q-18 110 0 124 Q8 128 16 126 Q-2 112 -2 86 Z" fill="#1f3a68" />
      <text x="5" y="104" textAnchor="middle" className="w-year-tag">
        2027
      </text>
      <path d="M86 44 L86 198" stroke="#c9d4e0" strokeWidth="4" />
      <path
        d="M86 26 L86 46 M77 31 L95 41 M77 41 L95 31"
        stroke={snow}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M30 70 Q50 62 70 70 L84 192 Q50 198 16 192 Z" fill={coat} />
      <path d="M50 66 Q60 64 70 70 L84 192 Q67 196 50 196 Z" fill={shade} />
      <path d="M15 184 Q50 192 85 184 L86 194 Q50 200 14 194 Z" fill={snow} />
      <rect x="46" y="96" width="8" height="92" fill={snow} />
      <path d="M22 120 Q50 128 78 120 L78 126 Q50 134 22 126 Z" fill="#dfe7f0" />
      <path d="M32 70 Q18 74 20 62 L28 58 Q28 66 38 66 Z" fill={coat} />
      <circle cx="24" cy="58" r="6" fill={snow} />
      <path d="M70 72 Q82 86 84 100 L76 104 Q72 90 64 82 Z" fill={shade} />
      <circle cx="83" cy="102" r="6" fill={snow} />
      <path d="M33 72 Q33 108 50 116 Q67 108 67 72 Q60 78 50 78 Q40 78 33 72 Z" fill="#eef3f8" />
      <path d="M50 78 Q60 78 67 72 Q67 108 50 116 Z" fill="#cfd9e4" />
      <path d="M33 42 H67 V70 Q67 78 50 78 Q33 78 33 70 Z" fill={mask} />
      <path d="M36 45 H64 V58 Q64 62 60 63 L59 67 H41 L40 63 Q36 62 36 58 Z" fill={bone} />
      <ellipse cx="43.5" cy="53" rx="5" ry="4.6" fill="#0b0d10" />
      <ellipse cx="56.5" cy="53" rx="5" ry="4.6" fill="#0b0d10" />
      <circle cx="44" cy="53.4" r="1.5" fill="#d9cfc4" />
      <circle cx="56" cy="53.4" r="1.5" fill="#d9cfc4" />
      <circle cx="44" cy="53.4" r="0.6" fill="#7a1f24" />
      <circle cx="56" cy="53.4" r="0.6" fill="#7a1f24" />
      <path d="M50 57.5 L52.2 61.5 H47.8 Z" fill="#0b0d10" />
      <rect x="40" y="66" width="20" height="5" rx="1" fill={bone} />
      <path
        d="M40 68.5 H60 M44 66 V71 M48 66 V71 M52 66 V71 M56 66 V71"
        stroke={mask}
        strokeWidth="0.9"
      />
      <path d="M34 34 Q34 14 50 13 Q66 14 66 34 Z" fill={coat} />
      <path d="M50 13 Q66 14 66 34 L50 34 Z" fill={shade} />
      <rect x="31" y="33" width="38" height="11" rx="5.5" fill={snow} />
      <path d="M29 42 Q29 8 50 8 Q71 8 71 42" fill="none" stroke={gear} strokeWidth="3.2" />
      <rect x="25" y="38" width="9" height="17" rx="3.5" fill={gear} />
      <rect x="66" y="38" width="9" height="17" rx="3.5" fill={gear} />
      <path
        d="M29 54 Q30 70 39 71"
        fill="none"
        stroke={gear}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <ellipse cx="40" cy="71" rx="2.4" ry="1.8" fill={gear} />
    </svg>
  );
}

export default function Winter() {
  return (
    <div className="winter" aria-hidden="true">
      <div className="w-snow far" />
      <div className="w-snow near" />
      <div className="w-year">2027</div>
      <div className="w-land">
        <div className="w-forest" />
        <svg className="w-ground" viewBox="0 0 1000 80" preserveAspectRatio="none">
          <path d="M0 30 Q120 10 260 26 T520 22 T780 28 T1000 18 V80 H0 Z" fill="#6f839b" />
          <path d="M0 52 Q200 34 420 50 T820 42 T1000 50 V80 H0 Z" fill="#8a9db3" />
        </svg>
        <div className="w-left">
          <Tree />
          <Gifts />
          <Snowman />
        </div>
        <div className="w-right">
          <Moroz />
        </div>
      </div>
    </div>
  );
}
