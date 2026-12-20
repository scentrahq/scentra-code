/**
 * Retro avatars: 12×12 sprites and 7×7 job badges, drawn as rows of letters. `.` is empty;
 * `b` `h` `s` are the agent's body, highlight and shade; the rest are fixed (see FIXED).
 */

export const SPRITES = {
  kingslime: [
    "..a..aa..a..",
    "..aaaaaaaa..",
    "..araaaara..",
    "...khhbbk...",
    "..khbbbbbk..",
    ".khbbbbbbbk.",
    "kbbwkbbwkbbk",
    "kbbkkbbkkbbk",
    "kbpbbbbbbpbk",
    "kbbbbbbbbbbk",
    ".kssssssssk.",
    "..kkkkkkkk..",
  ],
  slime: [
    "............",
    ".....kk.....",
    "....khbk....",
    "...khhbbk...",
    "..khbbbbbk..",
    ".khbbbbbbbk.",
    "kbbwkbbwkbbk",
    "kbbkkbbkkbbk",
    "kbpbbbbbbpbk",
    "kbbbbbbbbbbk",
    ".kssssssssk.",
    "..kkkkkkkk..",
  ],
  ghost: [
    "....kkkk....",
    "..kkbbbbkk..",
    ".khhbbbbbbk.",
    ".khbbbbbbbk.",
    "kbbwwbbwwbbk",
    "kbbwkbbwkbbk",
    "kbbbbbbbbbbk",
    "kbpbbbbbbpbk",
    "kbbbbbbbbbbk",
    "kbbbbbbbbbbk",
    "kbbkbbkkbbbk",
    "kk.kkk..kkkk",
  ],
  chick: [
    "....kkkk....",
    "...khhbbk...",
    "..khbbbbbk..",
    "..kbbwkbbk..",
    "..kbbkkbbaa.",
    ".kbbbbbbbkaa",
    "kbbbbbbbbbk.",
    "kbsssbbbbbk.",
    "kbbsssbbbbk.",
    ".kbbbbbbbk..",
    "..kkkkkkk...",
    "...a...a....",
  ],
  mushroom: [
    "....kkkk....",
    "..kkbbbbkk..",
    ".kbwwbbbbbk.",
    "kbwwbbbwwbbk",
    "kbbbbbbwwbbk",
    "kbbwwbbbbbbk",
    ".kkkkkkkkkk.",
    "..kffffffk..",
    "..kfkffkfk..",
    "..kfpffpfk..",
    "..kffffffk..",
    "...kkkkkk...",
  ],
  frog: [
    ".kkk....kkk.",
    "kwwwk..kwwwk",
    "kwkwkkkkwkwk",
    "kbbbbbbbbbbk",
    "khbbbbbbbbbk",
    "kbpbbbbbbpbk",
    "kbkbbbbbbkbk",
    "kbbkkkkkkbbk",
    ".kbbbbbbbbk.",
    ".kbsbbbbsbk.",
    "kbbk....kbbk",
    "kkk......kkk",
  ],
  cat: [
    "............",
    ".k........k.",
    "kbk......kbk",
    "kbbk....kbbk",
    "kbbbkkkkbbbk",
    "khbbbbbbbbbk",
    "kbwkbbbbwkbk",
    "kbkkbbbbkkbk",
    "kbpbbkkbbpbk",
    "kbbbbbbbbbbk",
    ".kbbbbbbbbk.",
    "..kkkkkkkk..",
  ],
  robot: [
    ".....aa.....",
    ".....kk.....",
    ".kkkkkkkkkk.",
    ".khbbbbbbbk.",
    "kkbwwbbwwbkk",
    "kkbwkbbwkbkk",
    ".kbbbbbbbbk.",
    ".kbkakakkbk.",
    ".kbbbbbbbbk.",
    ".kkkkkkkkkk.",
    "..kssssssk..",
    "..kkkkkkkk..",
  ],
  invader: [
    "............",
    "............",
    "..b......b..",
    "...b....b...",
    "..bbbbbbbb..",
    ".bb.bbbb.bb.",
    "bbbbbbbbbbbb",
    "b.bbbbbbbb.b",
    "b.b......b.b",
    "...bb..bb...",
    "............",
    "............",
  ],
  squid: [
    "............",
    "............",
    ".....bb.....",
    "....bbbb....",
    "...bbbbbb...",
    "..bb.bb.bb..",
    "..bbbbbbbb..",
    "...b.bb.b...",
    "..b......b..",
    "...b....b...",
    "............",
    "............",
  ],
  dino: [
    "......kkkkk.",
    ".....khbbbbk",
    ".....kbwkbbk",
    ".....kbbbbbk",
    ".....kbbbkkk",
    "k...kbbbbk..",
    "kk.kbbbbbbk.",
    "kbkbbbbbbk..",
    ".kbbbbbbbk..",
    "..kbbbbbk...",
    "...kbk.kbk..",
    "...kk..kk...",
  ],
} as const satisfies Record<string, ReadonlyArray<string>>;

export const BADGES = {
  crown: [".......", "a..a..a", "aa.a.aa", "aaaaaaa", "araaara", "aaaaaaa", "......."],
  envelope: [".......", "kkkkkkk", "kwkwkwk", "kwwkwwk", "kwwwwwk", "kkkkkkk", "......."],
  pin: ["..rrr..", ".rwrrr.", ".rrrrr.", "..rrr..", "...g...", "...g...", "...g..."],
  bubble: [".......", ".kkkkk.", "kwwwwwk", "kwkwkwk", "kwwwwwk", ".kkwkk.", "..kk..."],
  camera: [".......", "..kkk..", "kkkkkkk", "kgwwwgk", "kgwkwgk", "kgwwwgk", "kkkkkkk"],
  chart: [".....i.", "...a.i.", "...a.i.", ".r.a.i.", ".r.a.i.", ".r.a.i.", "kkkkkkk"],
  hammer: [".kkkkk.", ".kggggk", ".kkkkk.", "...nk..", "...nk..", "...nk..", "...nk.."],
  twinkle: ["...a...", "...a...", "..aaa..", "aaawaaa", "..aaa..", "...a...", "...a..."],
  arrow: ["...G...", "..GGG..", ".GGGGG.", "GGGGGGG", "..GGG..", "..GGG..", "..GGG.."],
  page: [".kkkk..", ".kwwkk.", ".kwwwk.", ".kgggk.", ".kwwwk.", ".kgggk.", ".kkkkk."],
  briefcase: [".......", "..kkk..", "kkkkkkk", "knnnnnk", "kkkakkk", "knnnnnk", "kkkkkkk"],
  lock: ["..kkk..", ".kg.gk.", ".kg.gk.", "kaaaaak", "kaakaak", "kaakaak", "kkkkkkk"],
  check: [".......", "......G", ".....GG", "G...GG.", "GG.GG..", ".GGG...", "..G...."],
  bell: ["...a...", "..aaa..", ".aaaaa.", ".aaaaa.", ".aaaaa.", "aaaaaaa", "...r..."],
  box: [".......", "kkkkkkk", "knnannk", "knnannk", "kkkkkkk", "knnnnnk", "kkkkkkk"],
  gem: [".......", ".iiiii.", "iwiiiii", "iiiiiii", ".iiiii.", "..iii..", "...i..."],
  heart: [".......", ".rr.rr.", "rwrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."],
} as const satisfies Record<string, ReadonlyArray<string>>;

/** A body colour, its highlight, its shade and the tile behind it. */
export const PALETTES = {
  blue: ["#29adff", "#a8e1ff", "#1c6fb3", "#13233f"],
  white: ["#f4f1ff", "#ffffff", "#b9b3d1", "#1f1d33"],
  yellow: ["#ffe34d", "#fff5ad", "#c9a400", "#352d08"],
  red: ["#ff4f6d", "#ffa3b3", "#b8203f", "#3a0f18"],
  green: ["#3ee06b", "#a6f5b4", "#14904a", "#0f2a1b"],
  pink: ["#ff77a8", "#ffc6db", "#c2416f", "#3a1427"],
  steel: ["#9aa7c7", "#dbe2f3", "#5d6a8c", "#171b29"],
  teal: ["#2ee6c6", "#a3f7e9", "#139c86", "#0b2e29"],
  violet: ["#a78bfa", "#d8ccff", "#6a4fd1", "#211a3d"],
  lime: ["#b8f04a", "#e3fcae", "#6f9e12", "#1e2a08"],
  mint: ["#7ff5c9", "#d0fff0", "#2fae84", "#0d2a21"],
  sky: ["#6fd3ff", "#c7efff", "#2f8fc4", "#0d2433"],
  lilac: ["#e39bff", "#f5d6ff", "#9a4fc0", "#2a1236"],
  gold: ["#ffd23f", "#fff0b0", "#c08b00", "#33280a"],
} as const satisfies Record<string, readonly [string, string, string, string]>;

export type SpriteName = keyof typeof SPRITES;
export type BadgeName = keyof typeof BADGES;
export type PaletteName = keyof typeof PALETTES;

const FIXED: Record<string, string> = {
  k: "#1a1c2c",
  w: "#ffffff",
  p: "#ff77a8",
  a: "#ffd23f",
  r: "#ff004d",
  g: "#c2c3c7",
  f: "#fff1e8",
  i: "#29adff",
  n: "#ab5236",
  G: "#00e436",
};

export interface Pixel {
  readonly x: number;
  readonly y: number;
  readonly fill: string;
}

/** The coloured cells of a sprite or badge, ready to draw as 1×1 squares. */
export function pixels(
  rows: ReadonlyArray<string>,
  palette: PaletteName,
  offset = 0,
): ReadonlyArray<Pixel> {
  const [body, light, shade] = PALETTES[palette];
  const own: Record<string, string> = { b: body, h: light, s: shade };
  const cells: Pixel[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const code = row[x]!;
      if (code === ".") continue;
      const fill = own[code] ?? FIXED[code];
      if (fill !== undefined) cells.push({ x: x + offset, y: y + offset, fill });
    }
  });
  return cells;
}
