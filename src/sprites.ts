// Pixel art for BUBBLE BOBBLE II: BUBBLE TIDE.
// Everything is drawn on a 256x224 arcade screen: 16px HUD, 8px tiles,
// 28x26 playfield between two 16px walls.

export const SCREEN_W = 256;
export const SCREEN_H = 224;
export const HUD_H = 16;
export const TILE = 8;
export const PLAY_X = 16;
export const PLAY_Y = HUD_H;
export const COLS = 28;
export const ROWS = 26;
export const PLAY_W = COLS * TILE;
export const PLAY_H = ROWS * TILE;

export type Btn = "left" | "right" | "jump" | "bubble";

export interface Scheme {
  brick: string;
  brickLight: string;
  brickDark: string;
  stud: string;
  slab: string;
  slabLight: string;
  slabDark: string;
  wallFrame: string;
  wallFace: string;
  wallInner: string;
  wallCore: string;
}

/** Six arcade colour schemes, one per group of rounds. Round 1 is the
 *  classic electric blue and violet of the original cabinet. */
export const SCHEMES: Scheme[] = [
  {
    brick: "#1f8bff", brickLight: "#7fe4ff", brickDark: "#0b3f9e", stud: "#39b7ff",
    slab: "#555577", slabLight: "#8f8fb8", slabDark: "#33334d",
    wallFrame: "#00aaff", wallFace: "#6666aa", wallInner: "#3c3c78", wallCore: "#6a6aff",
  },
  {
    brick: "#22c96a", brickLight: "#9dffc4", brickDark: "#0d6b39", stud: "#46e88c",
    slab: "#546b62", slabLight: "#93b3a6", slabDark: "#2f403a",
    wallFrame: "#25e091", wallFace: "#3f8f6c", wallInner: "#235646", wallCore: "#75ffb9",
  },
  {
    brick: "#d1469b", brickLight: "#ffa7d6", brickDark: "#7d1857", stud: "#ee6cb6",
    slab: "#6b5271", slabLight: "#a98bb2", slabDark: "#3f2e44",
    wallFrame: "#ff63b0", wallFace: "#a05a90", wallInner: "#5f3256", wallCore: "#ff9ad2",
  },
  {
    brick: "#e0912a", brickLight: "#ffe0a3", brickDark: "#8a4c0a", stud: "#ffbd52",
    slab: "#78624a", slabLight: "#bda184", slabDark: "#443427",
    wallFrame: "#ffb03a", wallFace: "#a8793d", wallInner: "#5f4120", wallCore: "#ffd37a",
  },
  {
    brick: "#5d6bff", brickLight: "#c2c8ff", brickDark: "#222a9e", stud: "#8b96ff",
    slab: "#575f86", slabLight: "#9aa2cc", slabDark: "#2f3554",
    wallFrame: "#7a86ff", wallFace: "#6d74b5", wallInner: "#3b4080", wallCore: "#adb4ff",
  },
  {
    brick: "#dd3344", brickLight: "#ff9aa4", brickDark: "#841020", stud: "#ff5d6d",
    slab: "#70555c", slabLight: "#b08b93", slabDark: "#3f2c30",
    wallFrame: "#ff4d63", wallFace: "#a44a5a", wallInner: "#5d2631", wallCore: "#ff8a9c",
  },
];

export const schemeForRound = (r: number): Scheme => SCHEMES[Math.floor((r - 1) / 17) % SCHEMES.length];

// ---------------------------------------------------------------------------
// tiny pixel canvas
// ---------------------------------------------------------------------------

type G = CanvasRenderingContext2D;

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function ctxOf(c: HTMLCanvasElement): G {
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  return g;
}

function rect(g: G, x: number, y: number, w: number, h: number, c: string): void {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}

function dot(g: G, x: number, y: number, c: string): void {
  g.fillStyle = c;
  g.fillRect(x, y, 1, 1);
}

function circle(g: G, cx: number, cy: number, r: number, c: string): void {
  g.fillStyle = c;
  for (let y = -r; y <= r; y++) {
    const w = Math.floor(Math.sqrt(r * r - y * y) + 0.45);
    if (w > 0) g.fillRect(cx - w, cy + y, w * 2, 1);
  }
}

function ellipse(g: G, cx: number, cy: number, rx: number, ry: number, c: string): void {
  g.fillStyle = c;
  for (let y = -ry; y <= ry; y++) {
    const w = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))) + 0.4);
    if (w > 0) g.fillRect(cx - w, cy + y, w * 2 + 1, 1);
  }
}

function line(g: G, x0: number, y0: number, x1: number, y1: number, c: string): void {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    dot(g, x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}

function sprite(rows: string[], colors: Record<string, string>): HTMLCanvasElement {
  const c = makeCanvas(16, 16);
  const g = ctxOf(c);
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const col = colors[row[x]];
      if (col) rect(g, x, y, 1, 1, col);
    }
  }
  return c;
}

// ---------------------------------------------------------------------------
// dragons
// ---------------------------------------------------------------------------

const WALK_A = [
  "................",
  "......YY........",
  ".....YYGG.......",
  "....YYGGGGG.....",
  "...YYGGGGGGGY...",
  "...YGGGGGWWWGY..",
  "..YYGGGGWWWWKGY.",
  "..YGGGGGWWWWKGY.",
  "..YGGGGGWWWWGGY.",
  "..YGGGGPPPPGGY..",
  ".YYGGGGPPPPPGGY.",
  ".YGGGGGPPMMMGGY.",
  ".DGGGGGGCCCGGGG.",
  "..DGGGGGCCCCGGG.",
  "...PPP..PPPP....",
  "...PPP..PPPP....",
];

const WALK_B = [
  "................",
  "......YY........",
  ".....YYGG.......",
  "....YYGGGGG.....",
  "...YYGGGGGGGY...",
  "...YGGGGGWWWGY..",
  "..YYGGGGWWWWKGY.",
  "..YGGGGGWWWWKGY.",
  "..YGGGGGWWWWGGY.",
  "..YGGGGPPPPGGY..",
  ".YYGGGGPPPPPGGY.",
  ".YGGGGGPPMMMGGY.",
  ".DGGGGGGCCCGGGG.",
  "..DGGGGGCCCCGGG.",
  "..PPPP...PP.....",
  "..PPPP...PP.....",
];

const JUMP = [
  "................",
  "................",
  "......YY........",
  ".....YYGG.......",
  "....YYGGGGG.....",
  "...YYGGGGGGGY...",
  "...YGGGGGWWWGY..",
  "..YYGGGGWWWWKGY.",
  "..YGGGGGWWWWKGY.",
  "..YGGGGGWWWWGGY.",
  "..YGGGGPPPPGGY..",
  ".YYGGGGPPPPPGGY.",
  ".YGGGGGPPMMMGGY.",
  "..DGGGGGCCCGGGG.",
  "..PPPPP..PPP....",
  "...PPP....PP....",
];

const BLOW = [
  "................",
  "......YY........",
  ".....YYGG.......",
  "....YYGGGGG.....",
  "...YYGGGGGGGY...",
  "...YGGGGGWWWGY..",
  "..YYGGGGWWWWKGY.",
  "..YGGGGGWWWWKGY.",
  "..YGGGGGWWWWGGY.",
  "..YGGGGPPPPGGY..",
  ".YYGGGGPPMPPGGGY",
  ".YGGGGGPPMMKGGGY",
  ".DGGGGGGCCMGGGGY",
  "..DGGGGGCCCCGGG.",
  "...PPP..PPPP....",
  "...PPP..PPPP....",
];

const DEAD = [
  "................",
  "....Y.....Y.....",
  "...YYY...YYY....",
  "....YGGGGGY.....",
  "...YGGGGGGGY....",
  "..YYGGWWWWWGGY..",
  "..YGGGWKWGGGGY..",
  "..YGGGGWWWGGGY..",
  "..YGGGPPPPGGGY..",
  ".YYGGPPPPPGGGGY.",
  ".YGGGGGPPWWGGGY.",
  "..DGGGGWWWWGGGY.",
  "..PP...PPPP.....",
  "................",
  "................",
  "................",
];

const HAPPY = [
  "................",
  "......YY........",
  ".....YYGG.......",
  "....YYGGGGG.....",
  "...YYGGGGGGGY...",
  "...YGGGGGWWWGY..",
  "..YYGGGGWWWWKGY.",
  "..YGGGGGWWWWKGY.",
  "..YGGGGGWWWWGGY.",
  "..YGGGGPPPMMGY..",
  ".YYGGGGPPKKKGGY.",
  ".YGGGGGPPMMMGGY.",
  ".DGGGGGGCCCGGGG.",
  "..DGGGGGCCCCGGG.",
  "..PPPP..PPPP....",
  "..PPPP..PPPP....",
];

const BUB_COLORS: Record<string, string> = {
  Y: "#f4f000", G: "#00d823", L: "#66ff66", D: "#008c1b",
  P: "#ff8fb8", M: "#e04070", C: "#fff4e8", W: "#ffffff", K: "#101018",
};

const BOB_COLORS: Record<string, string> = {
  Y: "#ffe84a", G: "#00a8ff", L: "#7fe0ff", D: "#0060c8",
  P: "#ff8fb8", M: "#e04070", C: "#fff4e8", W: "#ffffff", K: "#101018",
};

export type Pose = "walk0" | "walk1" | "jump" | "blow" | "dead" | "happy";

const PLAYER_MAPS: Record<Pose, string[]> = {
  walk0: WALK_A, walk1: WALK_B, jump: JUMP, blow: BLOW, dead: DEAD, happy: HAPPY,
};

const playerCache: Record<string, HTMLCanvasElement> = {};

export function playerSprite(who: "bub" | "bob", pose: Pose, flash = false): HTMLCanvasElement {
  const key = `${who}-${pose}-${flash ? 1 : 0}`;
  if (playerCache[key]) return playerCache[key];
  let colors = who === "bub" ? BUB_COLORS : BOB_COLORS;
  if (flash) colors = { ...colors, G: "#ffffff", D: "#9fd8ff", Y: "#ffffff" };
  const c = sprite(PLAYER_MAPS[pose], colors);
  playerCache[key] = c;
  return c;
}

/** A 10x9 head, used for life icons and the ending scene. */
export function dragonHead(who: "bub" | "bob"): HTMLCanvasElement {
  const rows = [
    "...YYY....",
    "..YGGGY...",
    ".YGGGGGY..",
    ".YGGWKWGY.",
    ".YGGWKWGY.",
    "YGGPPPPPGG",
    "YGGGWWWGGG",
    ".GGGWWWGG.",
    "..PPPPPP..",
  ];
  const c = makeCanvas(10, 9);
  const g = ctxOf(c);
  const colors = who === "bub" ? BUB_COLORS : BOB_COLORS;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = colors[row[x]];
      if (col) rect(g, x, y, 1, 1, col);
    }
  });
  return c;
}

// ---------------------------------------------------------------------------
// monsters
// ---------------------------------------------------------------------------

export type EnemyKind =
  | "zenchan" | "mighta" | "monsta" | "pulpul" | "banebou"
  | "hidegonsu" | "drunk" | "invader";

export const ENEMY_NAMES: Record<EnemyKind, string> = {
  zenchan: "ZEN-CHAN",
  mighta: "MIGHTA",
  monsta: "MONSTA",
  pulpul: "PULPUL",
  banebou: "BANEBOU",
  hidegonsu: "HIDEGONSU",
  drunk: "DRUNK",
  invader: "INVADER",
};

const enemyCache: Record<string, HTMLCanvasElement> = {};

export function enemySprite(kind: EnemyKind, frame: number, angry: boolean): HTMLCanvasElement {
  const key = `${kind}-${frame & 1}-${angry ? 1 : 0}`;
  if (enemyCache[key]) return enemyCache[key];
  const c = makeCanvas(16, 16);
  const g = ctxOf(c);
  drawEnemy(g, kind, frame & 1, angry);
  enemyCache[key] = c;
  return c;
}

/** The same monster sprite, tinted blue: a defeated monster in the air. */
export function enemySpriteBlue(kind: EnemyKind, frame: number, angry: boolean): HTMLCanvasElement {
  const key = `${kind}-${frame & 1}-${angry ? 1 : 0}-blue`;
  if (enemyCache[key]) return enemyCache[key];
  const c = makeCanvas(16, 16);
  const g = ctxOf(c);
  drawEnemy(g, kind, frame & 1, angry);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = "rgba(70,150,255,0.6)";
  g.fillRect(0, 0, 16, 16);
  g.globalCompositeOperation = "source-over";
  enemyCache[key] = c;
  return c;
}

function drawEnemy(g: G, kind: EnemyKind, f: number, angry: boolean): void {
  const skin: Record<EnemyKind, [string, string, string]> = {
    zenchan: ["#ffffff", "#c9d4f5", angry ? "#ff5a6e" : "#ff2f7a"],
    mighta: ["#ff5a00", "#a82800", "#ffd23f"],
    monsta: ["#3c62ff", "#1d2f9e", "#ff3fa4"],
    pulpul: ["#ffbe23", "#d97a00", "#ff4d8d"],
    banebou: ["#ffd23f", "#c47b00", "#ffffff"],
    hidegonsu: ["#22c96a", "#0a7b3c", "#ff5a2a"],
    drunk: ["#a258ff", "#5b1fa8", "#ffd8a8"],
    invader: ["#32e0ff", "#0a7aa8", "#ff3355"],
  };
  const [main, dark, accent] = skin[kind];

  switch (kind) {
    case "zenchan": {
      const bob = f ? 1 : 0;
      // blue boots
      rect(g, 2, 12 + bob, 4, 2, "#2f6bff");
      rect(g, 10, 12 + bob, 4, 2, "#2f6bff");
      rect(g, 3, 13 + bob, 2, 1, "#8fc0ff");
      rect(g, 11, 13 + bob, 2, 1, "#8fc0ff");
      // round body
      circle(g, 8, 7 + bob, 6, dark);
      circle(g, 8, 7 + bob, 5, main);
      // belly shine and cheek blush
      rect(g, 4, 10 + bob, 3, 1, angry ? "#ffb0b0" : "#f2f5ff");
      rect(g, 5, 11 + bob, 6, 1, angry ? "#ffb0b0" : "#f2f5ff");
      dot(g, 3, 9 + bob, "#ffd0e0");
      // big magenta eyes
      rect(g, 4, 5 + bob, 2, 4, accent);
      rect(g, 10, 5 + bob, 2, 4, accent);
      rect(g, 4, 5 + bob, 2, 1, "#ff8fbf");
      rect(g, 10, 5 + bob, 2, 1, "#ff8fbf");
      rect(g, 5, 7 + bob, 1, 2, "#7a0a30");
      rect(g, 10, 7 + bob, 1, 2, "#7a0a30");
      dot(g, 4, 6 + bob, "#ffffff");
      dot(g, 10, 6 + bob, "#ffffff");
      // tiny mouth
      rect(g, 7, 10 + bob, 3, 1, "#c06080");
      break;
    }
    case "mighta": {
      const sq = f ? 1 : 0;
      // spikes
      g.fillStyle = dark;
      line(g, 8, 0, 8, 2, dark);
      line(g, 2, 3, 4, 4, dark);
      line(g, 13, 3, 11, 4, dark);
      line(g, 1, 7, 3, 7, dark);
      line(g, 14, 7, 12, 7, dark);
      line(g, 2, 11, 4, 10, dark);
      line(g, 13, 11, 11, 10, dark);
      line(g, 8, 14, 8, 12, dark);
      circle(g, 8, 7 + sq, 6, dark);
      circle(g, 8, 7 + sq, 5, main);
      // black studs like the arcade sprite
      for (const [x, y] of [[5, 4], [9, 4], [4, 7], [11, 7], [6, 9], [10, 10], [8, 6]]) {
        rect(g, x, y + sq, 2, 2, "#150a05");
      }
      // highlight
      rect(g, 4, 9 + sq, 1, 2, "#ffc2a0");
      rect(g, 5, 11 + sq, 2, 1, "#ffc2a0");
      // eyes
      rect(g, 6, 5 + sq, 2, 2, "#ffffff");
      rect(g, 10, 5 + sq, 2, 2, "#ffffff");
      rect(g, 7, 6 + sq, 1, 1, "#000000");
      rect(g, 10, 6 + sq, 1, 1, "#000000");
      break;
    }
    case "monsta": {
      const up = f ? -1 : 1;
      // wings
      for (let i = 0; i < 4; i++) {
        rect(g, 1 + i, 5 + i + up, 2, 2, accent);
        rect(g, 13 - i, 5 + i + up, 2, 2, accent);
      }
      // body
      ellipse(g, 8, 8, 4, 5, dark);
      ellipse(g, 8, 8, 3, 4, main);
      // horns
      rect(g, 6, 1, 1, 3, accent);
      rect(g, 9, 1, 1, 3, accent);
      // eyes
      rect(g, 5, 5, 2, 3, "#ffe23f");
      rect(g, 9, 5, 2, 3, "#ffe23f");
      rect(g, 5, 6, 1, 2, "#000000");
      rect(g, 10, 6, 1, 2, "#000000");
      // mouth
      rect(g, 6, 10, 4, 1, "#000000");
      break;
    }
    case "pulpul": {
      const hop = f ? 2 : 0;
      // feet
      rect(g, 3, 13 + hop, 3, 2, accent);
      rect(g, 10, 13 + hop, 3, 2, accent);
      // body
      ellipse(g, 8, 8 + hop, 5, 5, dark);
      ellipse(g, 8, 8 + hop, 4, 4, main);
      // eye patch
      ellipse(g, 8, 6 + hop, 3, 3, "#ffffff");
      rect(g, 7, 5 + hop, 2, 2, "#101018");
      // beak
      rect(g, 10, 8 + hop, 3, 2, "#ff8c00");
      // crest
      rect(g, 7, 2 + hop, 1, 2, accent);
      rect(g, 9, 2 + hop, 1, 2, accent);
      break;
    }
    case "banebou": {
      const squash = f ? 1 : 0;
      // coil body
      for (let i = 0; i < 4; i++) {
        const w = 8 - i;
        rect(g, 8 - Math.floor(w / 2), 3 + i * 2 + squash, w, 2, i % 2 ? dark : main);
      }
      // eyes on top
      rect(g, 5, 2 + squash, 2, 2, "#ffffff");
      rect(g, 9, 2 + squash, 2, 2, "#ffffff");
      rect(g, 6, 2 + squash, 1, 1, "#000000");
      rect(g, 9, 2 + squash, 1, 1, "#000000");
      // feet
      rect(g, 3, 12, 3, 3, dark);
      rect(g, 10, 12, 3, 3, dark);
      break;
    }
    case "hidegonsu": {
      const flick = f ? 1 : 0;
      // flame hair
      rect(g, 6, 0, 4, 2, "#ffdd33");
      rect(g, 5, 1 + flick, 2, 2, "#ff5a2a");
      rect(g, 9, 1 + flick, 2, 2, "#ff5a2a");
      // body
      ellipse(g, 8, 8, 5, 5, dark);
      ellipse(g, 8, 8, 4, 4, main);
      // eyes
      rect(g, 5, 6, 2, 2, "#ffffff");
      rect(g, 9, 6, 2, 2, "#ffffff");
      rect(g, 6, 6, 1, 2, "#000000");
      rect(g, 9, 6, 1, 2, "#000000");
      // mouth
      rect(g, 6, 9, 4, 2, "#53143a");
      // little flames on hands
      dot(g, 2, 9, "#ffdd33");
      dot(g, 13, 9, "#ffdd33");
      // feet
      rect(g, 3, 13, 3, 2, dark);
      rect(g, 10, 13, 3, 2, dark);
      break;
    }
    case "drunk": {
      const bob = f ? 1 : 0;
      // bottle cap
      rect(g, 6, 0, 4, 2, "#ffd8a8");
      rect(g, 5, 2, 6, 2, "#9a9ab8");
      // bottle body
      rect(g, 4, 4 + bob, 8, 8, dark);
      rect(g, 5, 4 + bob, 6, 7, main);
      rect(g, 6, 3 + bob, 4, 2, main);
      // label / face
      rect(g, 4, 8 + bob, 8, 4, accent);
      rect(g, 6, 8 + bob, 1, 2, "#000000");
      rect(g, 9, 8 + bob, 1, 2, "#000000");
      rect(g, 7, 10 + bob, 2, 1, "#7a2a2a");
      // arms and legs
      rect(g, 2, 8 + bob, 2, 3, dark);
      rect(g, 12, 8 + bob, 2, 3, dark);
      rect(g, 4, 13 + bob, 3, 2, "#5b1fa8");
      rect(g, 9, 13 + bob, 3, 2, "#5b1fa8");
      break;
    }
    case "invader": {
      const hover = f ? 1 : 0;
      // antennae
      line(g, 8, 0, 5, 3, accent);
      line(g, 8, 0, 11, 3, accent);
      dot(g, 5, 3, "#ffdd33");
      dot(g, 11, 3, "#ffdd33");
      // dome head
      circle(g, 8, 7 + hover, 5, dark);
      circle(g, 8, 7 + hover, 4, main);
      // single eye
      ellipse(g, 8, 6 + hover, 3, 2, "#ffffff");
      rect(g, 7, 6 + hover, 2, 2, "#ff3355");
      // mouth grille
      rect(g, 5, 10 + hover, 2, 1, dark);
      rect(g, 9, 10 + hover, 2, 1, dark);
      // tentacles
      line(g, 4, 11 + hover, 3, 14, dark);
      line(g, 12, 11 + hover, 13, 14, dark);
      break;
    }
  }
  if (angry && kind !== "zenchan") {
    // heat shimmer: draw a red overlay only on the silhouette
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = "rgba(255,60,70,0.42)";
    g.fillRect(0, 0, 16, 16);
    g.globalCompositeOperation = "source-over";
  }
}

export function skelMonstaSprite(frame: number): HTMLCanvasElement {
  const key = `skel-${frame & 1}`;
  if (enemyCache[key]) return enemyCache[key];
  const c = makeCanvas(16, 16);
  const g = ctxOf(c);
  const f = frame & 1;
  // ghostly tail
  for (let i = 0; i < 4; i++) {
    const w = 6 - i;
    rect(g, 8 - Math.floor(w / 2) + (f ? 1 : -1), 9 + i * 2, w, 2, "#7b5cff");
  }
  // skull
  circle(g, 8, 6, 5, "#e8e8ff");
  rect(g, 4, 8, 8, 2, "#d0d0ee");
  rect(g, 5, 6, 2, 3, "#20142e");
  rect(g, 9, 6, 2, 3, "#20142e");
  rect(g, 7, 9, 2, 1, "#20142e");
  dot(g, 5, 6, "#ff5a6e");
  dot(g, 9, 6, "#ff5a6e");
  enemyCache[key] = c;
  return c;
}

const GHOST_A = [
  "................",
  "....EEEEEEEE....",
  "...EWWWWWWWWE...",
  "...EWWWWWWWWE...",
  "..EWWWWWWWWWWE..",
  "..EWWWWWWWWWWE..",
  "..EWWKKWWWKKWE..",
  "..EWWKKWWWKKWE..",
  "..EWWKKWWWKKWE..",
  "..EWWWWWWWWWWE..",
  "..EWWWWKKKKWWE..",
  "..EWWWWWWWWWWE..",
  "..EWWWWWWWWWWE..",
  "..EWWEWWEWWEWE..",
  "..EWW.WW.WW.WE..",
  "................",
];

const GHOST_B = [
  "................",
  "....EEEEEEEE....",
  "...EWWWWWWWWE...",
  "...EWWWWWWWWE...",
  "..EWWWWWWWWWWE..",
  "..EWWWWWWWWWWE..",
  "..EWWKKWWWKKWE..",
  "..EWWKKWWWKKWE..",
  "..EWWKKWWWKKWE..",
  "..EWWWWWWWWWWE..",
  "..EWWWWKKKKWWE..",
  "..EWWWWWWWWWWE..",
  "..EWWWWWWWWWWE..",
  "..EWEWWEWWEWWE..",
  "..E.WW.WW.WW.E..",
  "................",
];

const GHOST_COLORS: Record<string, string> = {
  W: "#f2f5ff", E: "#6f86d8", K: "#1a1a3a",
};

export function ghostSprite(frame: number): HTMLCanvasElement {
  const key = `ghost-${frame & 1}`;
  if (enemyCache[key]) return enemyCache[key];
  const c = sprite(frame & 1 ? GHOST_B : GHOST_A, GHOST_COLORS);
  enemyCache[key] = c;
  return c;
}

export function bossSprite(frame: number, hurt: boolean): HTMLCanvasElement {
  const key = `boss-${frame & 1}-${hurt ? 1 : 0}`;
  if (enemyCache[key]) return enemyCache[key];
  const c = makeCanvas(27, 28);
  const g = ctxOf(c);
  const bob = (frame & 1) ? 1 : 0;
  // boots
  rect(g, 3, 24 + bob, 8, 4, "#3a1a80");
  rect(g, 16, 24 + bob, 8, 4, "#3a1a80");
  rect(g, 4, 24 + bob, 6, 1, "#7a5aff");
  rect(g, 17, 24 + bob, 6, 1, "#7a5aff");
  // arms
  rect(g, 1, 12 + bob, 4, 9, "#4a1f9e");
  rect(g, 22, 12 + bob, 4, 9, "#4a1f9e");
  rect(g, 0, 20 + bob, 5, 4, hurt ? "#ff5a6e" : "#8b4be8");
  rect(g, 22, 20 + bob, 5, 4, hurt ? "#ff5a6e" : "#8b4be8");
  // bottle body
  ellipse(g, 13, 16 + bob, 11, 10, "#2a1560");
  ellipse(g, 13, 16 + bob, 10, 9, hurt ? "#ff4a5e" : "#8b4be8");
  ellipse(g, 13, 17 + bob, 8, 6, hurt ? "#e02a3e" : "#6a2bd0");
  rect(g, 4, 6 + bob, 3, 8, "#b98aff");
  // cream label with hazard marks
  rect(g, 5, 18 + bob, 17, 5, "#ffd23f");
  rect(g, 6, 19 + bob, 15, 1, "#fff2b0");
  rect(g, 6, 22 + bob, 15, 1, "#c89a00");
  rect(g, 8, 19 + bob, 2, 3, "#7a3a00");
  rect(g, 18, 19 + bob, 2, 3, "#7a3a00");
  // eyes
  rect(g, 6, 8 + bob, 6, 5, "#ffffff");
  rect(g, 15, 8 + bob, 6, 5, "#ffffff");
  rect(g, 8, 9 + bob, 3, 3, "#101018");
  rect(g, 16, 9 + bob, 3, 3, "#101018");
  dot(g, 8, 9 + bob, "#ffffff");
  dot(g, 16, 9 + bob, "#ffffff");
  // angry brows
  line(g, 5, 6 + bob, 11, 8 + bob, "#2a0a3a");
  line(g, 21, 6 + bob, 15, 8 + bob, "#2a0a3a");
  // roaring mouth
  rect(g, 8, 14 + bob, 11, 3, "#2a0518");
  rect(g, 9, 14 + bob, 2, 3, "#ffe8d8");
  rect(g, 14, 14 + bob, 2, 3, "#ffe8d8");
  rect(g, 17, 14 + bob, 1, 3, "#ffe8d8");
  // cork and bottle neck
  rect(g, 11, 0, 6, 2, "#e0b878");
  rect(g, 12, 3, 4, 3, "#2a1560");
  rect(g, 10, 5, 8, 2, "#5a2bb0");
  rect(g, 10, 5, 2, 1, "#b98aff");
  enemyCache[key] = c;
  return c;
}

// ---------------------------------------------------------------------------
// items
// ---------------------------------------------------------------------------

export type ItemKind =
  | "banana" | "orange" | "peach" | "watermelon" | "grapes" | "pineapple" | "diamond"
  | "cherry" | "apple" | "strawberry" | "mushroom" | "fish" | "parasol" | "crown"
  | "shoe" | "clock" | "cross" | "potion" | "bomb" | "book" | "ring" | "bell" | "key"
  | "candy" | "cake";

const itemCache: Record<string, HTMLCanvasElement> = {};

export function itemSprite(kind: ItemKind, frame = 0): HTMLCanvasElement {
  const key = `${kind}-${frame & 1}`;
  if (itemCache[key]) return itemCache[key];
  const c = makeCanvas(16, 16);
  const g = ctxOf(c);
  drawItem(g, kind, frame & 1);
  itemCache[key] = c;
  return c;
}

function drawItem(g: G, kind: ItemKind, f: number): void {
  const shift = f ? 1 : 0;
  switch (kind) {
    case "candy":
      // twisted wrapper ends, dark edge first for a clear shape
      rect(g, 1, 5, 3, 6, "#a8124a");
      rect(g, 12, 5, 3, 6, "#a8124a");
      rect(g, 1, 6, 2, 4, "#ff4d8d");
      rect(g, 13, 6, 2, 4, "#ff4d8d");
      dot(g, 2, 7, "#ffd0e0");
      dot(g, 13, 8, "#ffd0e0");
      // round body with two bright stripes
      circle(g, 8, 8 + shift, 5, "#a8124a");
      circle(g, 8, 8 + shift, 4, "#ff7ab0");
      rect(g, 6, 5 + shift, 2, 7, "#fff0f6");
      rect(g, 9, 5 + shift, 1, 7, "#ffc0d8");
      dot(g, 6, 5 + shift, "#ffffff");
      break;
    case "cake":
      // slice with cream and a cherry
      rect(g, 3, 8 + shift, 10, 5, "#e0a860");
      rect(g, 3, 8 + shift, 10, 2, "#fff0d8");
      rect(g, 4, 10 + shift, 8, 1, "#ffd0e0");
      rect(g, 3, 12 + shift, 10, 1, "#a87030");
      circle(g, 8, 6 + shift, 3, "#fff0d8");
      circle(g, 8, 4 + shift, 2, "#ff3355");
      dot(g, 7, 3 + shift, "#ffb0b8");
      break;
    case "banana":
      circle(g, 8, 8, 6, "#f2c400");
      circle(g, 6, 6, 4, "#00000000");
      g.clearRect(4, 2, 9, 8);
      circle(g, 9, 8, 5, "#ffe040");
      circle(g, 6, 6, 4, "#00000000");
      g.clearRect(3, 1, 9, 8);
      rect(g, 4, 12, 2, 2, "#7a5200");
      rect(g, 11, 12, 2, 2, "#7a5200");
      break;
    case "orange":
      circle(g, 8, 8 + shift, 6, "#c25a00");
      circle(g, 8, 8 + shift, 5, "#ff9c1a");
      rect(g, 5, 6 + shift, 2, 2, "#ffd08a");
      rect(g, 9, 3 + shift, 3, 2, "#3fbf3f");
      rect(g, 11, 2 + shift, 1, 1, "#1f8f1f");
      break;
    case "peach":
      circle(g, 8, 9 + shift, 6, "#c85070");
      circle(g, 8, 9 + shift, 5, "#ffb0c0");
      rect(g, 4, 7 + shift, 2, 2, "#ffd8e0");
      rect(g, 8, 2 + shift, 3, 2, "#3fbf3f");
      rect(g, 6, 4 + shift, 1, 2, "#2f8f2f");
      break;
    case "watermelon":
      ellipse(g, 8, 9 + shift, 7, 6, "#1f8f1f");
      ellipse(g, 8, 9 + shift, 6, 5, "#3fdf3f");
      ellipse(g, 8, 10 + shift, 5, 4, "#ff4a5a");
      dot(g, 5, 9 + shift, "#000");
      dot(g, 8, 8 + shift, "#000");
      dot(g, 11, 10 + shift, "#000");
      dot(g, 7, 12 + shift, "#000");
      break;
    case "grapes":
      for (const [x, y] of [[5, 6], [9, 6], [7, 9], [11, 9], [5, 10], [9, 12], [7, 13]]) {
        circle(g, x, y + shift, 2, "#7a2bbf");
        dot(g, x - 1, y - 1 + shift, "#c98fff");
      }
      rect(g, 8, 2 + shift, 1, 4, "#2f8f2f");
      rect(g, 9, 3 + shift, 3, 1, "#3fbf3f");
      break;
    case "pineapple":
      ellipse(g, 8, 9 + shift, 5, 6, "#b07a00");
      ellipse(g, 8, 9 + shift, 4, 5, "#ffcf3f");
      for (let i = 0; i < 5; i++) {
        line(g, 3, 6 + i * 2 + shift, 13, 6 + i * 2 + shift, "#a07a00");
      }
      rect(g, 7, 1 + shift, 1, 4, "#2f8f2f");
      rect(g, 5, 2 + shift, 2, 3, "#3fbf3f");
      rect(g, 10, 2 + shift, 2, 3, "#3fbf3f");
      break;
    case "diamond":
      rect(g, 6, 3 + shift, 4, 2, "#ffffff");
      for (let i = 0; i < 4; i++) rect(g, 4 + i, 5 + i + shift, 8 - i * 2, 1, "#7fe8ff");
      for (let i = 0; i < 3; i++) rect(g, 5 + i, 9 + i + shift, 6 - i * 2, 1, "#2fb0d8");
      rect(g, 5, 6 + shift, 2, 2, "#ffffff");
      rect(g, 6, 14 + shift, 4, 1, "#c8f8ff");
      break;
    case "cherry":
      circle(g, 5, 11 + shift, 4, "#a81f1f");
      circle(g, 5, 11 + shift, 3, "#ff3a4a");
      circle(g, 11, 12 + shift, 4, "#a81f1f");
      circle(g, 11, 12 + shift, 3, "#ff3a4a");
      line(g, 5, 8 + shift, 9, 3 + shift, "#2f8f2f");
      line(g, 11, 9 + shift, 9, 3 + shift, "#2f8f2f");
      dot(g, 4, 10 + shift, "#ffd0d0");
      dot(g, 10, 11 + shift, "#ffd0d0");
      break;
    case "apple":
      circle(g, 8, 9 + shift, 6, "#a81f1f");
      circle(g, 7, 8 + shift, 5, "#ff3a3a");
      rect(g, 5, 10 + shift, 2, 2, "#ff8a8a");
      rect(g, 8, 2 + shift, 1, 3, "#6b3a00");
      rect(g, 9, 3 + shift, 3, 2, "#3fbf3f");
      break;
    case "strawberry":
      ellipse(g, 8, 9 + shift, 5, 6, "#c81f3a");
      ellipse(g, 8, 9 + shift, 4, 5, "#ff3a5a");
      for (const [x, y] of [[6, 7], [10, 7], [8, 9], [5, 10], [11, 10], [8, 12]]) dot(g, x, y + shift, "#ffe8a0");
      rect(g, 5, 3 + shift, 6, 2, "#2f8f2f");
      rect(g, 7, 2 + shift, 2, 1, "#4fd44f");
      break;
    case "mushroom":
      ellipse(g, 8, 6 + shift, 7, 4, "#c81f1f");
      ellipse(g, 8, 5 + shift, 6, 3, "#ff4a3a");
      dot(g, 5, 4 + shift, "#ffe8d8");
      dot(g, 11, 5 + shift, "#ffe8d8");
      dot(g, 8, 3 + shift, "#ffe8d8");
      rect(g, 5, 9 + shift, 6, 5, "#f2e0c8");
      rect(g, 6, 10 + shift, 1, 2, "#cfae8a");
      break;
    case "fish":
      ellipse(g, 8, 8 + shift, 6, 4, "#4a90d8");
      ellipse(g, 8, 8 + shift, 5, 3, "#8fd0ff");
      rect(g, 13, 6 + shift, 3, 4, "#4a90d8");
      dot(g, 5, 7 + shift, "#ffffff");
      dot(g, 5, 7 + shift, "#000000");
      break;
    case "parasol":
      for (let y = 0; y < 5; y++) rect(g, 2, 3 + y + shift, 13 - y, 1, y % 2 ? "#ff3a7a" : "#ffffff");
      line(g, 8, 8 + shift, 8, 14 + shift, "#c8c8e8");
      rect(g, 6, 13 + shift, 2, 1, "#c8c8e8");
      rect(g, 6, 13 + shift, 3, 1, "#c8c8e8");
      break;
    case "crown":
      rect(g, 3, 8 + shift, 11, 5, "#ffcf3f");
      rect(g, 3, 5 + shift, 2, 4, "#ffcf3f");
      rect(g, 7, 4 + shift, 2, 5, "#ffcf3f");
      rect(g, 12, 5 + shift, 2, 4, "#ffcf3f");
      dot(g, 6, 10 + shift, "#ff3a5a");
      dot(g, 10, 10 + shift, "#3a7aff");
      rect(g, 3, 12 + shift, 11, 1, "#a87a00");
      break;
    case "shoe":
      rect(g, 3, 8 + shift, 4, 4, "#e02a2a");
      rect(g, 3, 11 + shift, 11, 3, "#ff4a4a");
      rect(g, 12, 9 + shift, 2, 3, "#ff4a4a");
      rect(g, 3, 14 + shift, 12, 1, "#ffffff");
      rect(g, 5, 9 + shift, 3, 1, "#ffffff");
      break;
    case "clock":
      circle(g, 8, 8 + shift, 6, "#c89a00");
      circle(g, 8, 8 + shift, 5, "#ffe26a");
      line(g, 8, 8 + shift, 8, 4 + shift, "#3a2a00");
      line(g, 8, 8 + shift, 11, 9 + shift, "#3a2a00");
      rect(g, 4, 1 + shift, 2, 2, "#ffe26a");
      rect(g, 10, 1 + shift, 2, 2, "#ffe26a");
      break;
    case "cross":
      rect(g, 6, 2 + shift, 4, 12, "#ffffff");
      rect(g, 2, 6 + shift, 12, 4, "#ffffff");
      rect(g, 7, 3 + shift, 2, 10, "#ffffff");
      rect(g, 3, 7 + shift, 10, 2, "#ffffff");
      dot(g, 4, 5 + shift, "#aad8ff");
      dot(g, 11, 10 + shift, "#aad8ff");
      break;
    case "potion":
      rect(g, 6, 1 + shift, 4, 2, "#c8a070");
      rect(g, 5, 3 + shift, 6, 4, "#d8f8ff");
      ellipse(g, 8, 10 + shift, 5, 5, "#d8f8ff");
      ellipse(g, 8, 11 + shift, 4, 4, "#7a2bff");
      rect(g, 5, 9 + shift, 2, 1, "#b07aff");
      dot(g, 6, 6 + shift, "#ffffff");
      break;
    case "bomb":
      circle(g, 7, 10 + shift, 5, "#101018");
      circle(g, 7, 10 + shift, 4, "#3a3a4a");
      rect(g, 5, 8 + shift, 2, 2, "#7a7a9a");
      line(g, 9, 5 + shift, 12, 2 + shift, "#a07040");
      dot(g, 13, 2 + shift, "#ffcf3f");
      break;
    case "book":
      rect(g, 2, 3 + shift, 12, 11, "#7a1a2a");
      rect(g, 3, 4 + shift, 10, 9, "#c82a3a");
      rect(g, 7, 3 + shift, 1, 11, "#ffffff");
      rect(g, 4, 5 + shift, 2, 1, "#ffe8a0");
      break;
    case "ring":
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        dot(g, Math.round(8 + Math.cos(a) * 5), Math.round(9 + Math.sin(a) * 5 + shift), "#ffd23f");
      }
      rect(g, 6, 3 + shift, 4, 4, "#7fe8ff");
      rect(g, 7, 2 + shift, 2, 2, "#ffffff");
      break;
    case "bell":
      ellipse(g, 8, 7 + shift, 6, 6, "#c89a00");
      ellipse(g, 8, 7 + shift, 5, 5, "#ffe26a");
      rect(g, 2, 11 + shift, 13, 2, "#c89a00");
      rect(g, 7, 12 + shift, 3, 2, "#a87a00");
      dot(g, 5, 5 + shift, "#fff8c8");
      break;
    case "key":
      rect(g, 2, 5 + shift, 4, 4, "#ffd23f");
      rect(g, 3, 6 + shift, 2, 2, "#7a5a00");
      rect(g, 6, 6 + shift, 8, 2, "#ffd23f");
      rect(g, 11, 8 + shift, 2, 2, "#ffd23f");
      rect(g, 8, 8 + shift, 2, 2, "#ffd23f");
      break;
  }
}

// ---------------------------------------------------------------------------
// bubbles
// ---------------------------------------------------------------------------

export type BubbleLook = "green" | "blue" | "red" | "white" | "fire" | "water" | "bolt";

const BUBBLE_COLORS: Record<BubbleLook, [string, string, string]> = {
  green: ["#0fbf2a", "#5cff5c", "#e8ffe8"],
  blue: ["#0f7ad8", "#46d8ff", "#e8f8ff"],
  red: ["#c81f2a", "#ff5a5a", "#ffe0e0"],
  white: ["#a8a8c8", "#f0f0ff", "#ffffff"],
  fire: ["#c84a00", "#ff9c1a", "#fff0a0"],
  water: ["#1f6fd8", "#5ab8ff", "#e8f8ff"],
  bolt: ["#a88a00", "#ffe23f", "#fffbe0"],
};

const bubbleCache: Record<string, HTMLCanvasElement> = {};

export function bubbleSprite(look: BubbleLook, frame = 0): HTMLCanvasElement {
  const key = `${look}-${frame & 1}`;
  if (bubbleCache[key]) return bubbleCache[key];
  const c = makeCanvas(16, 16);
  const g = ctxOf(c);
  const [dark, light, shine] = BUBBLE_COLORS[look];
  // faint volume inside the ring
  g.globalAlpha = 0.22;
  circle(g, 8, 8, 6, light);
  g.globalAlpha = 1;
  // crisp pixel ring (outer shadow, coloured wall, inner rim)
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const dx = x - 7.5;
      const dy = y - 7.5;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 6.3 && d <= 7.7) dot(g, x, y, dark);
      else if (d > 5.3 && d <= 6.3) dot(g, x, y, light);
    }
  }
  // wet highlights running around the upper-left rim
  const glint = [[4, 2], [3, 3], [2, 4], [2, 5], [3, 2], [4, 3]];
  for (const [x, y] of glint) dot(g, x, y, shine);
  dot(g, 5, 2, shine);
  dot(g, 2, 6, light);
  dot(g, 11, 11, light);
  dot(g, 12, 10, light);
  dot(g, 9, 6, "#ffffff");
  dot(g, 8, 7, light);
  if (frame & 1) {
    dot(g, 12, 4, shine);
    dot(g, 4, 12, light);
  }
  bubbleCache[key] = c;
  return c;
}

// ---------------------------------------------------------------------------
// text
// ---------------------------------------------------------------------------

const GLYPHS: Record<string, string> = {
  A: "01110/10001/10001/11111/10001/10001/10001",
  B: "11110/10001/10001/11110/10001/10001/11110",
  C: "01110/10001/10000/10000/10000/10001/01110",
  D: "11110/10001/10001/10001/10001/10001/11110",
  E: "11111/10000/10000/11110/10000/10000/10000",
  F: "11111/10000/10000/11110/10000/10000/10000",
  G: "01110/10001/10000/10111/10001/10001/01110",
  H: "10001/10001/10001/11111/10001/10001/10001",
  I: "11111/00100/00100/00100/00100/00100/11111",
  J: "00111/00010/00010/00010/00010/10010/01100",
  K: "10001/10010/10100/11000/10100/10010/10001",
  L: "10000/10000/10000/10000/10000/10000/11111",
  M: "10001/11011/10101/10101/10001/10001/10001",
  N: "10001/11001/10101/10011/10001/10001/10001",
  O: "01110/10001/10001/10001/10001/10001/01110",
  P: "11110/10001/10001/11110/10000/10000/10000",
  Q: "01110/10001/10001/10001/10101/10010/01101",
  R: "11110/10001/10001/11110/10100/10010/10001",
  S: "01111/10000/10000/01110/00001/00001/11110",
  T: "11111/00100/00100/00100/00100/00100/00100",
  U: "10001/10001/10001/10001/10001/10001/01110",
  V: "10001/10001/10001/10001/10001/01010/00100",
  W: "10001/10001/10001/10101/10101/11011/10001",
  X: "10001/10001/01010/00100/01010/10001/10001",
  Y: "10001/10001/01010/00100/00100/00100/00100",
  Z: "11111/00001/00010/00100/01000/10000/11111",
  "0": "01110/10001/10011/10101/11001/10001/01110",
  "1": "00100/01100/00100/00100/00100/00100/01110",
  "2": "01110/10001/00001/00010/00100/01000/11111",
  "3": "11111/00010/00100/00010/00001/10001/01110",
  "4": "00010/00110/01010/10010/11111/00010/00010",
  "5": "11111/10000/11110/00001/00001/10001/01110",
  "6": "00110/01000/10000/11110/10001/10001/01110",
  "7": "11111/00001/00010/00100/01000/01000/01000",
  "8": "01110/10001/10001/01110/10001/10001/01110",
  "9": "01110/10001/10001/01111/00001/00010/01100",
  ":": "00000/00100/00100/00000/00100/00100/00000",
  "-": "00000/00000/00000/11111/00000/00000/00000",
  ".": "00000/00000/00000/00000/00000/00100/00100",
  ",": "00000/00000/00000/00000/00100/00100/01000",
  "!": "00100/00100/00100/00100/00100/00000/00100",
  "?": "01110/10001/00001/00010/00100/00000/00100",
  "'": "00100/00100/00000/00000/00000/00000/00000",
  "/": "00001/00010/00010/00100/01000/01000/10000",
  "+": "00000/00100/00100/11111/00100/00100/00000",
  "=": "00000/00000/11111/00000/11111/00000/00000",
  "(": "00010/00100/01000/01000/01000/00100/00010",
  ")": "01000/00100/00010/00010/00010/00100/01000",
  "<": "00010/00100/01000/10000/01000/00100/00010",
  ">": "01000/00100/00010/00001/00010/00100/01000",
  "*": "00000/10101/01110/11111/01110/10101/00000",
  "#": "01010/11111/01010/01010/01010/11111/01010",
  "%": "11001/11010/00100/00100/01000/01011/10011",
  "©": "01110/10001/10111/10101/10111/10001/01110",
};

export function textWidth(text: string, scale = 1): number {
  return text.length * 6 * scale - scale;
}

export interface TextOpts {
  scale?: number;
  align?: "left" | "center" | "right";
  shadow?: string;
  outline?: string;
}

export function drawText(
  g: G, text: string, x: number, y: number, color: string, opts: TextOpts = {},
): void {
  const scale = opts.scale ?? 1;
  const up = text.toUpperCase();
  const width = textWidth(up, scale);
  let px = x;
  if (opts.align === "center") px = Math.round(x - width / 2);
  if (opts.align === "right") px = Math.round(x - width);
  const pass = (ox: number, oy: number, col: string) => {
    let cx = px + ox;
    for (const ch of up) {
      const glyph = GLYPHS[ch];
      if (glyph) {
        const rows = glyph.split("/");
        g.fillStyle = col;
        for (let ry = 0; ry < rows.length; ry++) {
          const row = rows[ry];
          for (let rx = 0; rx < row.length; rx++) {
            if (row[rx] === "1") g.fillRect(cx + rx * scale, y + oy + ry * scale, scale, scale);
          }
        }
      }
      cx += 6 * scale;
    }
  };
  if (opts.outline) {
    for (const [ox, oy] of [[-scale, 0], [scale, 0], [0, -scale], [0, scale]]) pass(ox, oy, opts.outline);
  }
  if (opts.shadow) pass(scale, scale, opts.shadow);
  pass(0, 0, color);
}

// ---------------------------------------------------------------------------
// scenery
// ---------------------------------------------------------------------------

export function drawWall(g: G, scheme: Scheme, side: "left" | "right"): void {
  const x0 = side === "left" ? 0 : SCREEN_W - 16;
  for (let y = HUD_H; y < SCREEN_H; y += 16) {
    const alt = ((y - HUD_H) / 16) % 2 === 1;
    const frame = scheme.wallFrame;
    const face = alt ? scheme.wallFace : shade(scheme.wallFace, -18);
    rect(g, x0, y, 16, 16, "#000000");
    rect(g, x0 + 1, y + 1, 14, 14, frame);
    rect(g, x0 + 2, y + 2, 12, 12, face);
    rect(g, x0 + 4, y + 4, 8, 8, scheme.wallInner);
    rect(g, x0 + 6, y + 6, 4, 4, scheme.wallCore);
    rect(g, x0 + 7, y + 7, 2, 2, shade(frame, 40));
    // bevel
    rect(g, x0 + 2, y + 2, 12, 1, shade(frame, 34));
    rect(g, x0 + 2, y + 13, 12, 1, shade(frame, -45));
    rect(g, x0 + 2, y + 2, 1, 12, shade(frame, 20));
    rect(g, x0 + 13, y + 2, 1, 12, shade(frame, -55));
    rect(g, x0 + 4, y + 4, 8, 1, shade(face, 26));
    rect(g, x0 + 1, y + 1, 14, 1, scheme.wallCore);
  }
}

export function drawPlatform(
  g: G, x: number, y: number, w: number, scheme: Scheme,
  capLeft: boolean, capRight: boolean,
): void {
  const h = 8;
  // underside slab
  rect(g, x, y + h, w, 7, scheme.slab);
  rect(g, x, y + h, w, 2, scheme.slabLight);
  rect(g, x, y + h + 6, w, 2, scheme.slabDark);
  // slab end shapes
  if (capLeft) {
    rect(g, x, y + h + 2, 2, 5, "#000000");
    rect(g, x + 2, y + h + 2, 1, 5, scheme.slabLight);
  }
  if (capRight) {
    rect(g, x + w - 2, y + h + 2, 2, 5, "#000000");
    rect(g, x + w - 3, y + h + 2, 1, 5, scheme.slabLight);
  }
  // brick face
  rect(g, x, y, w, h, scheme.brick);
  rect(g, x, y, w, 2, scheme.brickLight);
  rect(g, x, y + 6, w, 2, scheme.brickDark);
  for (let bx = 0; bx < w; bx += 8) {
    const sw = Math.min(8, w - bx);
    rect(g, x + bx + 7, y, 1, 7, scheme.brickDark);
    // little diamond stud
    const cx = x + bx + 3;
    const cy = y + 3;
    rect(g, cx, cy, 2, 2, scheme.stud);
    rect(g, cx + 1, cy - 1, 1, 1, shade(scheme.stud, 50));
    rect(g, cx, cy + 2, 1, 1, scheme.brickDark);
    if (sw < 8) {
      // trim the stud so it does not overflow
      rect(g, x + bx + sw, y, 8 - sw, 8, "#00000000");
    }
  }
  if (capLeft) {
    rect(g, x, y, 1, h, scheme.brickLight);
    rect(g, x, y, 3, 1, scheme.brickLight);
  }
  if (capRight) {
    rect(g, x + w - 1, y, 1, h, scheme.brickDark);
    rect(g, x + w - 3, y, 3, 1, scheme.brickLight);
  }
}

export function drawBlocks(
  g: G, blocks: Array<[number, number, number, number]>, scheme: Scheme,
): void {
  for (const [x, y, w, h] of blocks) {
    for (let iy = 0; iy < h; iy++) {
      for (let ix = 0; ix < w; ix++) {
        const px = PLAY_X + (x + ix) * TILE;
        const py = PLAY_Y + (y + iy) * TILE;
        rect(g, px, py, 8, 8, scheme.brick);
        if (iy === 0) {
          rect(g, px, py, 8, 2, scheme.brickLight);
        } else {
          rect(g, px, py, 8, 1, scheme.brickDark);
        }
        rect(g, px, py, 1, 8, scheme.brickLight);
        rect(g, px + 7, py, 1, 8, scheme.brickDark);
        if (iy === h - 1) {
          rect(g, px, py + 6, 8, 2, scheme.brickDark);
          rect(g, px + 1, py + 5, 6, 1, scheme.stud);
        } else {
          rect(g, px + 3, py + 3, 2, 2, scheme.stud);
          rect(g, px + 4, py + 2, 1, 1, shade(scheme.stud, 50));
        }
      }
    }
  }
}

export function drawHudBar(g: G): void {
  rect(g, 0, 0, SCREEN_W, HUD_H, "#000000");
}

export function drawTitleLogo(g: G, time: number): void {
  const rainbow = ["#ff3b6b", "#ff8a1f", "#ffe23f", "#4dff68", "#35d8ff", "#5b7bff", "#d35bff"];
  const drawWord = (word: string, cy: number, scale: number) => {
    const total = textWidth(word, scale) + (word.length - 1) * scale;
    let x = Math.round((SCREEN_W - total) / 2);
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      drawText(g, ch, x, cy + Math.round(Math.sin(time / 420 + i * 0.7) * 1.5), rainbow[i % rainbow.length], {
        scale, outline: "#12081f", shadow: "#3a1030",
      });
      x += 6 * scale + scale;
    }
  };
  drawWord("BUBBLE", 22, 4);
  drawWord("BOBBLE", 58, 4);
  // bubble II badge, clear of the lettering
  const bx = 224;
  const by = 70;
  circle(g, bx, by, 12, "#0a1e3a");
  circle(g, bx, by, 11, "#2f9bff");
  circle(g, bx, by, 10, "#08101f");
  dot(g, bx - 5, by - 6, "#7fe8ff");
  dot(g, bx - 6, by - 5, "#7fe8ff");
  drawText(g, "II", bx, by - 4, "#ffffff", { scale: 2, align: "center", shadow: "#1b5a9e" });
  drawText(g, "BUBBLE TIDE", 128, 94, "#7fe8ff", { scale: 1, align: "center", shadow: "#0b3a52" });
}

export function shade(hex: string, amount: number): string {
  const h = hex.replace("#", "");
  if (h.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, parseInt(h.slice(0, 2), 16) + amount));
  const gg = Math.max(0, Math.min(255, parseInt(h.slice(2, 4), 16) + amount));
  const b = Math.max(0, Math.min(255, parseInt(h.slice(4, 6), 16) + amount));
  return `rgb(${r},${gg},${b})`;
}

export function drawLifeIcon(who: "bub" | "bob"): HTMLCanvasElement {
  return playerSprite(who, "walk0");
}

export const ART = { makeCanvas };
