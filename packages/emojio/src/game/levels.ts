// Level data. Each stage is six 10-column segments of 12 rows, joined left to right.
// ' ' air   '#' ground   'B' brick   'G' gift box (coin)   'M' gift box (teddy)
// 'o' coin   '^' hazard   'F' goal flag
// 'P' player start   'w' walking enemy   'f' flying enemy   'c' / 't' scenery (not solid)

export type Theme = {
  readonly sky: string;
  readonly top: string;
  readonly fill: string;
  readonly hazard: string;
  readonly walker: string;
  readonly flyer: string;
  readonly c: string;
  readonly t: string;
};

export type Stage = {
  readonly name: string;
  readonly theme: Theme;
  readonly rows: readonly string[];
};

type Segment = readonly string[];

const join = (segments: readonly Segment[]): readonly string[] =>
  (segments[0] ?? []).map((_, y) => segments.map((segment) => segment[y] ?? "").join(""));

const meadow: readonly Segment[] = [
  [
    "          ",
    "   c      ",
    "          ",
    "          ",
    "          ",
    "          ",
    "          ",
    "      G   ",
    "          ",
    " P  t     ",
    "##########",
    "##########",
  ],
  [
    "          ",
    "      c   ",
    "          ",
    "          ",
    "          ",
    "          ",
    "          ",
    "          ",
    "  ooo     ",
    "          ",
    "#######  #",
    "#######  #",
  ],
  [
    "          ",
    "          ",
    "   c      ",
    "          ",
    "          ",
    "          ",
    "          ",
    "          ",
    "          ",
    "  t  w  ##",
    "##########",
    "##########",
  ],
  [
    "          ",
    "       c  ",
    "          ",
    "          ",
    "          ",
    " BMB      ",
    "          ",
    "          ",
    "     ooo  ",
    "####    t ",
    "##########",
    "##########",
  ],
  [
    "          ",
    "  c       ",
    "          ",
    "          ",
    "          ",
    "          ",
    "          ",
    "          ",
    "  o       ",
    "  ^    w  ",
    "##########",
    "##########",
  ],
  [
    "          ",
    "     c    ",
    "          ",
    "          ",
    "          ",
    "          ",
    "    oo    ",
    "          ",
    "    ##    ",
    "   ###  F ",
    "##########",
    "##########",
  ],
];

const cave: readonly Segment[] = [
  [
    "          ",
    "  c       ",
    "          ",
    "          ",
    "          ",
    "          ",
    "          ",
    "   G      ",
    "       f  ",
    " P        ",
    "##########",
    "##########",
  ],
  [
    "          ",
    "          ",
    "       c  ",
    "          ",
    "          ",
    "          ",
    "          ",
    "        M ",
    "     o    ",
    "     ^  t ",
    "##########",
    "##########",
  ],
  [
    "          ",
    "          ",
    "          ",
    "   c      ",
    "          ",
    "          ",
    "          ",
    "          ",
    " ooo      ",
    "          ",
    "#   ######",
    "#^^^######",
  ],
  [
    "          ",
    "          ",
    "      c   ",
    "          ",
    "          ",
    "          ",
    "          ",
    "    oo    ",
    "   BBBB  B",
    "          ",
    "##        ",
    "##^^^^^^^^",
  ],
  [
    "          ",
    "          ",
    "          ",
    "    c     ",
    "          ",
    "          ",
    "          ",
    " oo       ",
    "BBBB      ",
    "          ",
    "     #####",
    "^^^^^#####",
  ],
  [
    "          ",
    "  c       ",
    "          ",
    "          ",
    "          ",
    "          ",
    "          ",
    "          ",
    "          ",
    "   w t# F ",
    "##########",
    "##########",
  ],
];

export const STAGES: readonly Stage[] = [
  {
    name: "Sunny Meadow",
    theme: {
      sky: "#8fd3ff",
      top: "🟩",
      fill: "🟫",
      hazard: "🌵",
      walker: "🐌",
      flyer: "🐝",
      c: "☁️",
      t: "🌳",
    },
    rows: join(meadow),
  },
  {
    name: "Lava Cave",
    theme: {
      sky: "#2b1a3a",
      top: "🟪",
      fill: "🟪",
      hazard: "🔥",
      walker: "🦀",
      flyer: "👻",
      c: "🕸️",
      t: "🪨",
    },
    rows: join(cave),
  },
];
