import basrahSurvey from "../data/navigation-albasrah-survey.json" with { type: "json" };
import type { Point } from "./coords.ts";
import { inside } from "./navigation.ts";
import { approximateMaterials, type MaterialAt } from "./navigationMaterials.ts";

type XY = [number, number];
type Corridor = { line: XY[]; radius: number; bridge?: boolean };
export type Surface = "ground" | "road" | "water" | "bridge" | { depth: number; elevation: number };

const mappedChannels: Record<string, Corridor[] | undefined> = {
  manicouagan: [
    {
      radius: 11,
      line: [
        [438, 215],
        [421, 256],
        [408, 303],
        [397, 364],
        [383, 435],
        [368, 475],
        [370, 532],
        [387, 580],
        [417, 608],
        [487, 629],
        [561, 639],
        [632, 656],
        [683, 686],
        [720, 716],
        [744, 736],
      ],
    },
    {
      radius: 12,
      line: [
        [762, 287],
        [789, 325],
        [795, 380],
        [799, 432],
        [817, 467],
        [846, 494],
        [881, 509],
        [931, 516],
        [980, 524],
      ],
    },
  ],
  narva: [
    {
      radius: 21,
      line: [
        [625, 0],
        [647, 63],
        [694, 147],
        [732, 210],
        [778, 272],
        [786, 320],
        [766, 375],
        [738, 410],
        [727, 448],
        [744, 483],
        [782, 531],
        [801, 574],
        [814, 642],
        [820, 711],
        [807, 769],
        [783, 830],
        [748, 873],
        [694, 920],
      ],
    },
  ],
  gorodok: [
    {
      radius: 10,
      line: [
        [985, 138],
        [902, 147],
        [868, 132],
        [837, 102],
        [785, 88],
        [746, 106],
        [731, 134],
        [752, 178],
        [776, 211],
        [772, 249],
        [742, 262],
        [704, 241],
        [684, 201],
        [663, 151],
        [633, 145],
        [606, 171],
        [603, 218],
        [620, 250],
        [646, 288],
        [638, 318],
        [606, 324],
        [573, 279],
        [550, 281],
        [540, 309],
        [550, 348],
        [574, 380],
        [600, 411],
        [592, 438],
        [567, 430],
        [526, 402],
        [499, 410],
        [492, 440],
        [511, 468],
        [547, 497],
        [578, 538],
        [601, 576],
        [616, 627],
        [607, 657],
        [581, 670],
        [534, 634],
        [491, 610],
        [472, 630],
        [470, 685],
        [452, 718],
        [426, 744],
        [400, 781],
        [416, 834],
        [433, 861],
        [391, 864],
        [351, 877],
        [322, 908],
        [280, 916],
        [254, 897],
        [255, 851],
        [257, 812],
        [226, 779],
        [185, 784],
        [145, 821],
        [108, 841],
        [95, 810],
        [69, 789],
        [24, 798],
      ],
    },
  ],
  oskil_river: [
    {
      radius: 7,
      line: [
        [235, 979],
        [235, 921],
        [239, 862],
        [257, 790],
        [277, 756],
        [315, 724],
        [366, 712],
        [411, 704],
        [447, 687],
        [471, 653],
        [511, 628],
        [568, 607],
        [622, 591],
        [664, 573],
        [693, 575],
        [731, 593],
        [778, 577],
        [818, 562],
      ],
    },
    {
      radius: 5,
      line: [
        [534, 92],
        [538, 153],
        [528, 207],
        [530, 248],
        [554, 287],
        [546, 314],
        [552, 346],
        [533, 383],
        [531, 432],
        [521, 469],
        [525, 513],
        [548, 565],
        [569, 604],
      ],
    },
  ],
};

const mappedCrossings: Record<string, Corridor[] | undefined> = {
  manicouagan: [
    {
      radius: 2,
      line: [
        [345, 432],
        [391, 432],
        [421, 429],
      ],
    },
    {
      radius: 2,
      line: [
        [544, 604],
        [574, 639],
        [597, 659],
      ],
    },
  ],
  black_coast: [
    {
      radius: 2,
      line: [
        [453, 646],
        [472, 644],
        [510, 645],
        [534, 641],
      ],
    },
  ],
  harju: [
    {
      radius: 2.2,
      line: [
        [468, 305],
        [480, 317],
      ],
    },
    {
      radius: 2.2,
      line: [
        [415, 381],
        [454, 375],
      ],
    },
    {
      radius: 2,
      line: [
        [518, 398],
        [553, 400],
        [587, 406],
        [625, 387],
        [665, 370],
      ],
    },
  ],
  narva: [
    {
      radius: 2.5,
      line: [
        [613, 109],
        [690, 111],
        [717, 110],
      ],
    },
    {
      radius: 2.7,
      line: [
        [714, 415],
        [751, 421],
        [790, 424],
      ],
    },
    {
      radius: 2,
      line: [
        [768, 612],
        [843, 620],
      ],
    },
  ],
  oskil_river: [
    {
      radius: 2.5,
      line: [
        [508, 609],
        [521, 632],
        [540, 659],
      ],
    },
  ],
  sanxian: [
    {
      radius: 2,
      line: [
        [168, 189],
        [195, 199],
        [224, 207],
        [244, 216],
        [273, 244],
      ],
    },
  ],
};

export const harjuRiver: XY[] = [
  [511, 239],
  [517, 239],
  [516, 255],
  [511, 272],
  [502, 287],
  [491, 300],
  [481, 308],
  [473, 320],
  [465, 333],
  [457, 347],
  [452, 361],
  [441, 378],
  [430, 390],
  [418, 390],
  [419, 380],
  [428, 369],
  [435, 354],
  [436, 339],
  [437, 327],
  [447, 320],
  [461, 315],
  [470, 307],
  [477, 298],
  [490, 286],
  [502, 269],
  [507, 253],
];

const mappedLakes: Record<string, XY[][] | undefined> = {
  goosebay: [
    [
      [0, 0],
      [53, 0],
      [81, 23],
      [100, 92],
      [116, 144],
      [134, 184],
      [144, 226],
      [173, 277],
      [178, 318],
      [161, 351],
      [154, 396],
      [104, 397],
      [46, 376],
      [0, 356],
    ],
    [
      [0, 769],
      [73, 769],
      [116, 779],
      [151, 815],
      [209, 835],
      [252, 858],
      [301, 870],
      [342, 911],
      [369, 952],
      [385, 1000],
      [0, 1000],
    ],
  ],
  manicouagan: [
    [
      [347, 0],
      [602, 0],
      [641, 38],
      [657, 77],
      [674, 130],
      [715, 175],
      [737, 217],
      [758, 218],
      [761, 270],
      [741, 303],
      [730, 280],
      [695, 274],
      [657, 258],
      [611, 252],
      [571, 242],
      [511, 220],
      [454, 202],
      [398, 182],
      [358, 163],
      [364, 132],
      [384, 102],
      [381, 73],
      [372, 46],
    ],
  ],
  oskil_river: [
    [
      [815, 518],
      [853, 511],
      [869, 503],
      [924, 500],
      [944, 535],
      [942, 570],
      [925, 602],
      [893, 607],
      [850, 602],
      [828, 611],
    ],
  ],
  narva: [
    [
      [106, 587],
      [132, 567],
      [165, 565],
      [173, 582],
      [163, 601],
      [138, 610],
      [120, 598],
    ],
    [
      [297, 638],
      [329, 637],
      [352, 650],
      [372, 668],
      [378, 692],
      [351, 708],
      [317, 708],
      [301, 683],
      [290, 665],
    ],
  ],
};

export function mappedWaterSurface(id: string, width: number, height: number) {
  const channels = mappedChannels[id] ?? [];
  const crossings = mappedCrossings[id] ?? [];
  const lakes = mappedLakes[id] ?? [];
  if (!channels.length && !crossings.length && !lakes.length) return;
  return ({ x, y }: Point): Surface | undefined => {
    const sample = { x: (x * 1000) / width, y: (y * 1000) / height };
    if (crossings.some((crossing) => near(sample, crossing))) return "bridge";
    if (
      channels.some((channel) => near(sample, channel)) ||
      lakes.some((lake) => inside(sample, lake))
    )
      return "water";
  };
}

const kokanRiver: XY[] = [
  [390, 0],
  [480, 0],
  [460, 110],
  [555, 240],
  [615, 395],
  [675, 580],
  [785, 680],
  [910, 810],
  [930, 1000],
  [795, 1000],
  [790, 850],
  [730, 780],
  [620, 680],
  [555, 560],
  [510, 420],
  [480, 300],
  [430, 200],
  [410, 125],
];

const mutahaRiver: XY[] = [
  [440, 0],
  [490, 0],
  [500, 100],
  [525, 165],
  [478, 235],
  [544, 320],
  [578, 410],
  [565, 495],
  [550, 570],
  [565, 650],
  [515, 715],
  [448, 765],
  [415, 824],
  [455, 935],
  [460, 1000],
  [400, 1000],
  [380, 890],
  [350, 810],
  [350, 730],
  [355, 645],
  [335, 550],
  [375, 445],
  [405, 340],
  [415, 230],
  [425, 140],
  [472, 120],
  [442, 65],
];

const inlandRivers: Record<string, XY[] | undefined> = { kokan: kokanRiver, mutaha: mutahaRiver };

export function sdkSurface(
  id: string,
  width: number,
  height: number,
  depth: (point: Point) => Extract<Surface, object> | undefined,
) {
  return (point: Point): Surface => {
    if (id === "harju") {
      const sample = { x: (point.x * 1000) / width, y: (point.y * 1000) / height };
      if (inside(sample, harjuRiver)) return "water";
    }
    const river = inlandRivers[id];
    if (river) {
      const sample = { x: (point.x * 1000) / width, y: (point.y * 1000) / height };
      if (!inside(sample, river)) return "ground";
    }
    return depth(point) ?? "water";
  };
}

const water: XY[][] = [
  [
    [734, 0],
    [730, 60],
    [732, 109],
    [731, 147],
    [729, 188],
    [727, 236],
    [730, 271],
    [716, 283],
    [715, 310],
    [701, 343],
    [701, 381],
    [717, 388],
    [708, 406],
    [715, 447],
    [710, 465],
    [723, 490],
    [732, 515],
    [742, 533],
    [738, 575],
    [733, 616],
    [727, 656],
    [739, 680],
    [751, 712],
    [772, 759],
    [784, 798],
    [782, 831],
    [767, 858],
    [751, 843],
    [756, 806],
    [737, 785],
    [725, 760],
    [712, 714],
    [713, 675],
    [699, 654],
    [704, 615],
    [697, 572],
    [693, 541],
    [675, 524],
    [655, 530],
    [641, 551],
    [625, 559],
    [615, 549],
    [625, 526],
    [643, 511],
    [644, 483],
    [641, 457],
    [644, 430],
    [633, 409],
    [624, 385],
    [630, 356],
    [630, 328],
    [631, 302],
    [638, 279],
    [641, 249],
    [647, 222],
    [646, 194],
    [651, 178],
    [641, 171],
    [639, 163],
    [655, 168],
    [665, 153],
    [668, 140],
    [663, 112],
    [666, 75],
    [688, 49],
    [711, 24],
  ],
];

function surveyAt({ x, y }: Point, width: number, height: number) {
  const mapX = (x * 4000) / width;
  const mapY = (y * 4000) / height;
  for (const grid of basrahSurvey) {
    const col = Math.round((mapX - grid.x) / grid.step);
    const row = Math.round((mapY - grid.y) / grid.step);
    const value = grid.rows[row]?.[col];
    if (value && value !== ".") return value;
  }
}

const surveyedMaterials = {
  a: approximateMaterials.asphalt,
  d: approximateMaterials.dirt,
  s: approximateMaterials.sand,
  g: approximateMaterials.gravel,
};

const roads: Corridor[] = [
  {
    radius: 1.8,
    line: [
      [391, 556],
      [391, 592],
      [391, 607],
      [387, 616],
      [378, 626],
      [360, 638],
      [351, 651],
      [348, 661],
      [348, 676],
    ],
  },
  {
    radius: 2,
    line: [
      [497, 175],
      [499, 200],
      [492, 235],
      [491, 287],
      [491, 371],
      [492, 405],
      [493, 461],
      [495, 539],
      [492, 598],
      [493, 691],
    ],
  },
  {
    radius: 2,
    line: [
      [302, 556],
      [347, 557],
      [391, 556],
      [454, 556],
      [548, 556],
    ],
  },
  {
    radius: 2.8,
    line: [
      [153, 0],
      [179, 55],
      [191, 96],
      [199, 144],
      [208, 164],
      [228, 177],
      [271, 188],
      [322, 193],
      [365, 195],
      [415, 192],
      [474, 181],
      [526, 169],
      [549, 160],
      [570, 146],
      [592, 143],
      [640, 143],
    ],
  },
  {
    radius: 2.5,
    line: [
      [556, 0],
      [561, 89],
      [568, 119],
      [581, 156],
      [595, 190],
      [600, 217],
      [596, 276],
      [592, 361],
      [596, 397],
      [610, 425],
      [612, 443],
      [608, 470],
      [594, 502],
      [573, 533],
      [554, 603],
      [552, 656],
      [537, 696],
      [525, 749],
      [501, 806],
      [469, 867],
    ],
  },
  {
    radius: 2.2,
    line: [
      [156, 894],
      [185, 861],
      [228, 824],
      [286, 767],
      [291, 728],
      [272, 694],
      [286, 679],
      [348, 675],
      [399, 679],
      [448, 686],
      [483, 693],
      [541, 692],
      [563, 689],
      [578, 675],
    ],
  },
  {
    radius: 2.5,
    line: [
      [433, 402],
      [488, 400],
      [518, 409],
      [562, 402],
      [592, 403],
      [609, 422],
      [612, 443],
      [753, 442],
      [768, 431],
      [785, 425],
      [809, 415],
      [834, 401],
      [860, 396],
    ],
  },
  {
    radius: 2.8,
    line: [
      [576, 950],
      [583, 895],
      [594, 844],
      [617, 799],
      [649, 760],
      [679, 752],
      [728, 746],
      [774, 737],
      [820, 725],
      [850, 699],
      [863, 653],
      [869, 596],
      [871, 529],
      [873, 459],
      [879, 391],
      [885, 327],
      [893, 265],
      [917, 220],
      [953, 185],
      [997, 159],
    ],
  },
  {
    radius: 1.7,
    line: [
      [775, 10],
      [763, 22],
      [761, 48],
      [773, 73],
      [790, 106],
      [804, 144],
      [810, 188],
      [813, 230],
      [809, 276],
      [813, 336],
      [825, 369],
      [845, 386],
      [869, 394],
    ],
  },
  {
    radius: 2,
    bridge: true,
    line: [
      [625, 443],
      [726, 443],
    ],
  },
  {
    radius: 2.8,
    bridge: true,
    line: [
      [717, 747],
      [770, 738],
    ],
  },
];

const island: XY[] = [
  [664, 352],
  [672, 368],
  [675, 391],
  [681, 419],
  [684, 451],
  [688, 472],
  [678, 484],
  [669, 473],
  [663, 453],
  [659, 429],
  [650, 404],
  [656, 375],
];

const westernCanals: Corridor[] = [
  {
    radius: 4.2,
    line: [
      [310, 508],
      [324, 513],
      [339, 526],
      [349, 536],
      [355, 523],
      [364, 514],
      [376, 516],
      [392, 507],
      [412, 498],
      [441, 493],
      [462, 484],
      [468, 468],
      [474, 449],
      [480, 434],
      [490, 420],
      [507, 416],
      [535, 412],
      [559, 413],
      [582, 410],
      [605, 404],
      [626, 402],
    ],
  },
  {
    radius: 3.5,
    line: [
      [305, 566],
      [322, 562],
      [336, 569],
      [347, 562],
      [350, 546],
      [349, 536],
    ],
  },
  {
    radius: 3.1,
    line: [
      [344, 562],
      [346, 577],
      [352, 595],
      [347, 606],
    ],
  },
];

const westernCanalBridges: Corridor[] = [
  {
    radius: 2.4,
    line: [
      [602, 396],
      [604, 404],
      [607, 415],
    ],
  },
  {
    radius: 2.4,
    line: [
      [491, 408],
      [492, 431],
    ],
  },
  {
    radius: 2.5,
    line: [
      [336, 557],
      [364, 557],
    ],
  },
];

const southernWater: XY[][] = [
  [
    [490, 920],
    [514, 866],
    [532, 823],
    [540, 770],
    [546, 715],
    [552, 689],
    [564, 666],
    [577, 668],
    [563, 709],
    [567, 748],
    [564, 782],
    [564, 805],
    [550, 849],
    [541, 891],
    [542, 925],
  ],
  [
    [583, 656],
    [614, 651],
    [644, 650],
    [672, 657],
    [699, 647],
    [705, 665],
    [669, 672],
    [643, 664],
    [610, 667],
    [610, 717],
    [612, 749],
    [601, 781],
    [572, 814],
    [560, 808],
    [584, 780],
    [598, 741],
    [602, 706],
    [593, 678],
  ],
];

const southernCrossings: Corridor[] = [
  {
    radius: 2,
    line: [
      [538, 692],
      [563, 692],
      [597, 691],
      [618, 687],
    ],
  },
  {
    radius: 2,
    line: [
      [480, 880],
      [520, 896],
      [553, 906],
    ],
  },
];

function near({ x, y }: Point, { line, radius }: Corridor) {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1];
    const [c, d] = line[i];
    if (
      x < Math.min(a, c) - radius ||
      x > Math.max(a, c) + radius ||
      y < Math.min(b, d) - radius ||
      y > Math.max(b, d) + radius
    )
      continue;
    const dx = c - a;
    const dy = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy)));
    if ((x - a - t * dx) ** 2 + (y - b - t * dy) ** 2 <= radius ** 2) return true;
  }
  return false;
}

const mutahaRoads: Corridor[] = [
  {
    radius: 2,
    line: [
      [0, 241],
      [42, 274],
      [73, 321],
      [107, 384],
      [142, 424],
      [183, 427],
      [321, 427],
      [353, 438],
      [382, 467],
      [423, 496],
      [518, 508],
      [640, 509],
      [765, 514],
      [800, 547],
      [830, 555],
      [862, 590],
      [899, 594],
      [1000, 611],
    ],
  },
  {
    radius: 2.3,
    line: [
      [491, 0],
      [511, 76],
      [524, 116],
      [521, 153],
      [497, 265],
      [488, 306],
      [486, 384],
      [460, 555],
      [471, 591],
      [517, 683],
      [560, 743],
      [580, 810],
      [608, 893],
      [630, 989],
    ],
  },
];

const mutahaFields: XY[][] = [
  [
    [123, 546],
    [234, 540],
    [304, 500],
    [363, 531],
    [324, 659],
    [282, 743],
    [183, 748],
    [197, 657],
  ],
  [
    [471, 630],
    [524, 646],
    [585, 642],
    [706, 655],
    [741, 703],
    [687, 800],
    [628, 825],
    [539, 756],
  ],
  [
    [539, 176],
    [694, 155],
    [718, 217],
    [748, 317],
    [742, 385],
    [610, 361],
    [574, 288],
    [539, 254],
  ],
];

const basrahFields: XY[][] = [
  [
    [745, 15],
    [837, 5],
    [915, 82],
    [878, 146],
    [833, 228],
    [787, 253],
    [737, 238],
  ],
  [
    [739, 187],
    [813, 165],
    [841, 212],
    [829, 299],
    [786, 337],
    [732, 318],
    [736, 254],
  ],
  [
    [761, 490],
    [832, 440],
    [864, 457],
    [857, 540],
    [834, 628],
    [787, 652],
    [748, 588],
  ],
  [
    [305, 462],
    [410, 459],
    [443, 487],
    [492, 498],
    [496, 547],
    [389, 557],
    [331, 532],
  ],
];

const builtUp: Record<string, XY[][]> = {
  mutaha: [
    [
      [149, 211],
      [261, 202],
      [316, 273],
      [388, 309],
      [381, 409],
      [170, 421],
      [142, 373],
    ],
    [
      [143, 431],
      [347, 432],
      [337, 484],
      [259, 552],
      [158, 542],
    ],
    [
      [558, 379],
      [683, 369],
      [768, 431],
      [831, 471],
      [816, 623],
      [738, 654],
      [600, 648],
      [559, 518],
    ],
    [
      [415, 468],
      [497, 500],
      [513, 563],
      [483, 603],
      [399, 581],
    ],
  ],
  albasrah: [
    [
      [177, 323],
      [413, 321],
      [466, 369],
      [461, 420],
      [203, 421],
      [147, 391],
    ],
    [
      [285, 158],
      [424, 168],
      [455, 234],
      [408, 270],
      [302, 251],
      [273, 212],
    ],
    [
      [495, 540],
      [619, 490],
      [660, 525],
      [679, 643],
      [696, 728],
      [591, 775],
      [470, 746],
      [454, 655],
    ],
  ],
};

const secondaryRoads: Record<string, Corridor[] | undefined> = {
  kokan: [
    {
      radius: 2,
      line: [
        [215, 136],
        [263, 140],
        [291, 155],
        [321, 187],
        [345, 221],
        [357, 272],
        [368, 312],
        [403, 348],
        [458, 388],
        [503, 408],
        [551, 454],
        [572, 497],
        [620, 537],
        [671, 563],
      ],
    },
    {
      radius: 2.5,
      line: [
        [248, 642],
        [311, 658],
        [374, 664],
        [448, 657],
        [518, 677],
        [582, 696],
        [636, 698],
        [691, 706],
        [744, 734],
      ],
    },
  ],
  oskil_river: [
    {
      radius: 2.4,
      line: [
        [0, 478],
        [49, 483],
        [113, 494],
        [190, 513],
        [284, 530],
        [359, 551],
        [417, 569],
        [472, 604],
        [496, 620],
        [523, 642],
        [547, 675],
      ],
    },
    {
      radius: 2.5,
      line: [
        [451, 0],
        [476, 74],
        [500, 140],
        [513, 195],
        [517, 240],
        [510, 294],
        [492, 344],
        [466, 390],
        [434, 429],
        [416, 473],
        [428, 512],
      ],
    },
  ],
  pacificprovinggrounds: [
    {
      radius: 3,
      line: [
        [882, 493],
        [880, 542],
        [859, 586],
        [832, 627],
        [839, 653],
        [875, 695],
        [895, 730],
        [884, 773],
        [881, 825],
      ],
    },
  ],
};

const kokanFields: XY[][] = [
  [
    [246, 547],
    [331, 526],
    [420, 534],
    [461, 568],
    [459, 630],
    [400, 640],
    [314, 628],
    [251, 618],
  ],
  [
    [293, 712],
    [444, 704],
    [533, 723],
    [638, 727],
    [677, 836],
    [578, 852],
    [408, 844],
    [336, 805],
  ],
];

export function approximateMaterialAt(
  id: string,
  width: number,
  height: number,
): MaterialAt | undefined {
  const basrah = id === "albasrah";
  const corridors = basrah ? roads : id === "mutaha" ? mutahaRoads : secondaryRoads[id];
  if (!corridors) return;
  const fields = basrah
    ? basrahFields
    : id === "mutaha"
      ? mutahaFields
      : id === "kokan"
        ? kokanFields
        : [];
  const urban = builtUp[id] ?? [];
  const cache = new Uint8Array(1000 * 1000);
  const types = [
    undefined,
    approximateMaterials.asphalt,
    approximateMaterials.cropfield,
    approximateMaterials.gravel,
    approximateMaterials.sand,
    approximateMaterials.dirt,
  ];
  return ({ x, y }) => {
    const surveyed = basrah ? surveyAt({ x, y }, width, height) : undefined;
    if (surveyed && Object.hasOwn(surveyedMaterials, surveyed))
      return surveyedMaterials[surveyed as keyof typeof surveyedMaterials];
    const col = Math.min(999, Math.max(0, Math.floor((x * 1000) / width)));
    const row = Math.min(999, Math.max(0, Math.floor((y * 1000) / height)));
    const index = row * 1000 + col;
    if (!cache[index]) {
      const sample = { x: col + 0.5, y: row + 0.5 };
      cache[index] = corridors.some((road) => near(sample, road))
        ? secondaryRoads[id]
          ? 3
          : 1
        : fields.some((polygon) => inside(sample, polygon))
          ? 2
          : urban.some((polygon) => inside(sample, polygon))
            ? 3
            : basrah
              ? 4
              : 5;
    }
    return types[cache[index]];
  };
}

export function alBasrahSurface(
  width: number,
  height: number,
  depth?: (point: Point) => Extract<Surface, object> | undefined,
) {
  const size = 1000;
  const cache = new Uint8Array(size * size);
  const names = [undefined, "ground", "road", "water", "bridge"] as const;
  const classify = ({ x, y }: Point) => {
    const p = { x: (x * 1000) / width, y: (y * 1000) / height };
    const col = Math.min(size - 1, Math.max(0, Math.floor(p.x)));
    const row = Math.min(size - 1, Math.max(0, Math.floor(p.y)));
    const index = row * size + col;
    const cached = cache[index];
    if (cached) return cached;
    const sample = { x: col + 0.5, y: row + 0.5 };
    const mainRiver =
      sample.x >= 610 &&
      water.some((polygon) => inside(sample, polygon)) &&
      !inside(sample, island);
    const canal =
      westernCanals.some((channel) => near(sample, channel)) ||
      southernWater.some((polygon) => inside(sample, polygon));
    const bridge =
      roads.some((road) => road.bridge && near(sample, road)) ||
      westernCanalBridges.some((crossing) => near(sample, crossing)) ||
      southernCrossings.some((crossing) => near(sample, crossing));
    const category = bridge
      ? 4
      : mainRiver
        ? 3
        : canal
          ? 5
          : roads.some((road) => near(sample, road))
            ? 2
            : 1;
    cache[index] = category;
    return category;
  };
  return (point: Point) => {
    const category = classify(point);
    if (category === 3) return depth?.(point) ?? "water";
    if (category === 4) return "bridge";
    const surveyed = surveyAt(point, width, height);
    if (surveyed === "w") return "water";
    if (surveyed) return surveyed === "a" ? "road" : "ground";
    if (category === 5) return "water";
    return names[category]!;
  };
}
