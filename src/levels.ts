import { COLS, ROWS, TILE, PLAY_Y, EnemyKind, schemeForRound, Scheme } from "./sprites";

/** A platform is a run of 8px brick tiles: x, y and width in tiles. */
export type PlatformRect = [x: number, y: number, w: number];

export interface Spawn {
  kind: EnemyKind;
  x: number; // tile column
  y: number; // platform top row
}

export interface RoundData {
  round: number;
  scheme: Scheme;
  rects: PlatformRect[];
  runs: PlatformRect[];
  blocks: Array<[x: number, y: number, w: number, h: number]>;
  solids: Set<number>;
  spawns: Spawn[];
  boss: boolean;
}

interface Handmade {
  rects: PlatformRect[];
  spawns: Spawn[];
}

const key = (x: number, y: number): number => y * COLS + x;

const LAYOUTS: Handmade[] = [
  {
    // 1 - FIRST TIDE
    rects: [
      [2, 3, 8], [18, 3, 8],
      [6, 7, 6], [16, 7, 6],
      [0, 11, 6], [11, 11, 6], [22, 11, 6],
      [3, 15, 7], [18, 15, 7],
      [0, 19, 6], [9, 19, 10], [21, 19, 7],
      [0, 23, 11], [17, 23, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 4, y: 3 },
      { kind: "zenchan", x: 21, y: 3 },
      { kind: "drunk", x: 12, y: 19 },
    ],
  },
  {
    // 2 - STEPPING STONES
    rects: [
      [1, 1, 6], [9, 1, 6], [17, 1, 10],
      [1, 5, 10], [14, 5, 6], [22, 5, 5],
      [1, 9, 5], [8, 9, 8], [19, 9, 7],
      [1, 13, 8], [12, 13, 5], [20, 13, 7],
      [1, 17, 5], [8, 17, 9], [20, 17, 7],
      [1, 20, 12], [16, 20, 11],
      [0, 23, 11], [17, 23, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 3, y: 5 },
      { kind: "zenchan", x: 24, y: 5 },
      { kind: "zenchan", x: 10, y: 1 },
    ],
  },
  {
    // 3 - PILLAR HALL
    rects: [
      [2, 2, 4], [11, 2, 6], [21, 2, 5],
      [2, 6, 10], [15, 6, 4], [22, 6, 4],
      [4, 10, 4], [10, 10, 8], [20, 10, 7],
      [0, 14, 6], [8, 14, 4], [15, 14, 4], [22, 14, 6],
      [2, 18, 8], [13, 18, 4], [21, 18, 7],
      [0, 23, 11], [17, 23, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 4, y: 6 },
      { kind: "zenchan", x: 24, y: 2 },
      { kind: "zenchan", x: 12, y: 10 },
      { kind: "zenchan", x: 3, y: 18 },
      { kind: "drunk", x: 15, y: 18 },
    ],
  },
  {
    // 4 - THE WELL
    rects: [
      [0, 3, 7], [21, 3, 7], [9, 3, 3], [14, 3, 3],
      [3, 7, 8], [17, 7, 8],
      [0, 11, 5], [9, 11, 4], [15, 11, 4], [23, 11, 5],
      [4, 15, 7], [17, 15, 7],
      [0, 19, 8], [12, 19, 4], [20, 19, 8],
      [0, 23, 11], [17, 23, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 4, y: 7 },
      { kind: "zenchan", x: 20, y: 7 },
      { kind: "zenchan", x: 10, y: 11 },
      { kind: "zenchan", x: 2, y: 15 },
    ],
  },
  {
    // 5 - THE HIVE
    rects: [
      [3, 2, 6], [12, 2, 4], [19, 2, 6],
      [0, 6, 5], [7, 6, 5], [14, 6, 5], [21, 6, 5],
      [3, 10, 6], [12, 10, 4], [19, 10, 6],
      [0, 14, 6], [8, 14, 4], [15, 14, 4], [22, 14, 6],
      [3, 18, 6], [12, 18, 4], [19, 18, 6],
      [0, 23, 11], [17, 23, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 5, y: 6 },
      { kind: "monsta", x: 22, y: 6 },
      { kind: "zenchan", x: 13, y: 10 },
      { kind: "zenchan", x: 9, y: 18 },
      { kind: "drunk", x: 9, y: 14 },
    ],
  },
  {
    // 6 - TWIN SPIRES
    rects: [
      [2, 1, 4], [22, 1, 4],
      [2, 5, 10], [16, 5, 10],
      [8, 9, 4], [16, 9, 4],
      [0, 13, 8], [9, 13, 4], [15, 13, 4], [20, 13, 8],
      [3, 17, 7], [18, 17, 7],
      [0, 20, 10], [18, 20, 10],
      [0, 24, 11], [17, 24, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 4, y: 1 },
      { kind: "zenchan", x: 23, y: 1 },
      { kind: "monsta", x: 6, y: 5 },
      { kind: "zenchan", x: 20, y: 13 },
      { kind: "zenchan", x: 4, y: 17 },
    ],
  },
  {
    // 7 - CRISS CROSS
    rects: [
      [0, 2, 9], [19, 2, 9],
      [6, 6, 6], [16, 6, 6],
      [0, 10, 5], [7, 10, 4], [17, 10, 4], [24, 10, 4],
      [4, 14, 7], [14, 14, 7],
      [0, 18, 8], [20, 18, 8],
      [6, 21, 5], [17, 21, 5],
      [0, 24, 11], [17, 24, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 2, y: 2 },
      { kind: "zenchan", x: 24, y: 2 },
      { kind: "monsta", x: 8, y: 14 },
      { kind: "zenchan", x: 16, y: 14 },
      { kind: "monsta", x: 12, y: 8 },
      { kind: "drunk", x: 6, y: 14 },
    ],
  },
  {
    // 8 - BUBBLE WEB
    rects: [
      [1, 2, 3], [7, 2, 3], [12, 2, 3], [18, 2, 3], [24, 2, 3],
      [4, 6, 4], [12, 6, 4], [20, 6, 4],
      [1, 10, 4], [9, 10, 4], [17, 10, 4], [24, 10, 3],
      [4, 14, 4], [12, 14, 4], [20, 14, 4],
      [1, 18, 4], [9, 18, 4], [17, 18, 4], [24, 18, 3],
      [0, 23, 11], [17, 23, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 8, y: 6 },
      { kind: "monsta", x: 21, y: 6 },
      { kind: "zenchan", x: 10, y: 10 },
      { kind: "monsta", x: 6, y: 12 },
      { kind: "zenchan", x: 18, y: 14 },
    ],
  },
  {
    // 9 - THE DROP
    rects: [
      [0, 1, 6], [10, 1, 8], [22, 1, 6],
      [4, 5, 6], [16, 5, 8],
      [0, 9, 4], [7, 9, 6], [17, 9, 4], [24, 9, 4],
      [3, 13, 8], [15, 13, 8],
      [0, 17, 6], [9, 17, 4], [18, 17, 6],
      [5, 21, 5], [16, 21, 5],
      [0, 24, 11], [17, 24, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 2, y: 1 },
      { kind: "monsta", x: 12, y: 5 },
      { kind: "zenchan", x: 18, y: 9 },
      { kind: "monsta", x: 8, y: 12 },
      { kind: "zenchan", x: 1, y: 17 },
      { kind: "drunk", x: 5, y: 13 },
    ],
  },
  {
    // 10 - THE GATE
    rects: [
      [0, 3, 6], [9, 3, 10], [22, 3, 6],
      [3, 7, 5], [16, 7, 5],
      [0, 11, 9], [16, 11, 9],
      [6, 15, 5], [15, 15, 5],
      [0, 19, 7], [10, 19, 8], [21, 19, 7],
      [0, 23, 11], [17, 23, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 2, y: 3 },
      { kind: "monsta", x: 24, y: 3 },
      { kind: "zenchan", x: 11, y: 3 },
      { kind: "monsta", x: 7, y: 9 },
      { kind: "zenchan", x: 8, y: 15 },
      { kind: "zenchan", x: 19, y: 19 },
    ],
  },
  {
    // 11 - SPIRAL TOWER
    rects: [
      [0, 1, 8], [12, 1, 4], [20, 1, 8],
      [5, 5, 4], [13, 5, 4], [21, 5, 4],
      [0, 9, 7], [10, 9, 8], [21, 9, 7],
      [4, 13, 4], [12, 13, 4], [20, 13, 4],
      [0, 17, 10], [14, 17, 10],
      [7, 21, 5], [15, 21, 8],
      [0, 24, 11], [17, 24, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 2, y: 1 },
      { kind: "monsta", x: 22, y: 5 },
      { kind: "pulpul", x: 12, y: 9 },
      { kind: "zenchan", x: 2, y: 17 },
      { kind: "monsta", x: 10, y: 12 },
      { kind: "drunk", x: 23, y: 9 },
    ],
  },
  {
    // 12 - FINAL GATE
    rects: [
      [2, 2, 5], [11, 2, 6], [21, 2, 5],
      [0, 6, 8], [14, 6, 8],
      [6, 10, 4], [12, 10, 4], [20, 10, 4],
      [0, 14, 7], [10, 14, 8], [20, 14, 8],
      [4, 18, 5], [13, 18, 4], [22, 18, 5],
      [0, 23, 11], [17, 23, 11],
    ],
    spawns: [
      { kind: "zenchan", x: 3, y: 2 },
      { kind: "monsta", x: 13, y: 2 },
      { kind: "pulpul", x: 23, y: 2 },
      { kind: "monsta", x: 8, y: 8 },
      { kind: "pulpul", x: 6, y: 14 },
      { kind: "zenchan", x: 21, y: 18 },
      { kind: "drunk", x: 7, y: 10 },
    ],
  },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function unlockedKinds(round: number): EnemyKind[] {
  const list: EnemyKind[] = ["zenchan"];
  if (round >= 6) list.push("drunk");
  if (round >= 10) list.push("monsta");
  if (round >= 20) list.push("pulpul");
  if (round >= 30) list.push("banebou");
  if (round >= 60) list.push("invader");
  return list;
}

export const LAST_ROUND = 100;

/** Chunky raised brick stacks, keyed by round. These give the later stages
 *  the stepped, structural look of the arcade original. */
const BLOCKS: Record<number, Array<[number, number, number, number]>> = {
  3: [[12, 2, 2, 2], [22, 2, 2, 2]],
  5: [[10, 4, 1, 2], [18, 4, 1, 2]],
  7: [[12, 10, 2, 2], [15, 18, 2, 2]],
  9: [[7, 5, 1, 2], [18, 13, 1, 2]],
  11: [[9, 9, 1, 2], [18, 13, 1, 2]],
};

export function getRound(round: number): RoundData {
  const scheme = schemeForRound(round);
  if (round >= LAST_ROUND) {
    // Super Drunk's arena: a wide, clean stage for the duel.
    const rects: PlatformRect[] = [
      [1, 4, 8], [19, 4, 8],
      [4, 9, 6], [18, 9, 6],
      [1, 14, 7], [20, 14, 7],
      [0, 24, 11], [17, 24, 11],
    ];
    const solids = new Set<number>();
    for (const [x, y, w] of rects) for (let i = 0; i < w; i++) solids.add(key(x + i, y));
    return {
      round, scheme, rects, runs: runsFromRects(rects), blocks: [],
      solids, spawns: [], boss: true,
    };
  }

  let rects: PlatformRect[];
  let spawns: Spawn[];

  if (round <= LAYOUTS.length) {
    rects = LAYOUTS[round - 1].rects.map((r) => [...r] as PlatformRect);
    spawns = LAYOUTS[round - 1].spawns.map((s) => ({ ...s }));
  } else {
    const rng = mulberry32(round * 7919 + 13);
    const base = LAYOUTS[(round - 1) % LAYOUTS.length];
    rects = base.rects.map((r) => [...r] as PlatformRect);
    // subtle variation so the loop never repeats exactly
    for (let i = 0; i < 3; i++) {
      const idx = Math.floor(rng() * rects.length);
      const r = rects[idx];
      const delta = rng() < 0.5 ? -1 : 1;
      const nx = Math.max(0, Math.min(COLS - r[2], r[0] + delta));
      r[0] = nx;
    }
    const count = Math.min(7, 3 + Math.floor((round - 13) / 12));
    const kinds = unlockedKinds(round);
    spawns = [];
    const pool = base.spawns.slice();
    for (let i = 0; i < count; i++) {
      const spot = pool[Math.floor(rng() * pool.length)] ?? { x: 4 + i * 3, y: 3, kind: "zenchan" as EnemyKind };
      const kind = kinds[Math.floor(rng() * kinds.length)];
      spawns.push({ kind, x: spot.x, y: spot.y });
    }
  }

  const blocks = (BLOCKS[((round - 1) % 12) + 1] ?? []).map((b) => [...b] as [number, number, number, number]);
  const solids = new Set<number>();
  for (const [x, y, w] of rects) {
    for (let i = 0; i < w; i++) {
      const cx = x + i;
      if (cx >= 0 && cx < COLS && y >= 0 && y < ROWS) solids.add(key(cx, y));
    }
  }
  for (const [x, y, w, h] of blocks) {
    for (let iy = 0; iy < h; iy++) {
      for (let ix = 0; ix < w; ix++) {
        const cx = x + ix;
        const cy = y + iy;
        if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) solids.add(key(cx, cy));
      }
    }
  }
  return { round, scheme, rects, runs: runsFromRects(rects), blocks, solids, spawns, boss: false };
}

function runsFromRects(rects: PlatformRect[]): PlatformRect[] {
  const byRow = new Map<number, PlatformRect[]>();
  for (const [x, y, w] of rects) {
    if (!byRow.has(y)) byRow.set(y, []);
    byRow.get(y)!.push([x, y, w]);
  }
  const out: PlatformRect[] = [];
  for (const [, list] of byRow) {
    list.sort((a, b) => a[0] - b[0]);
    for (const [x, y, w] of list) {
      const last = out.find((r) => r[1] === y && r[0] + r[2] === x);
      if (last) last[2] += w;
      else out.push([x, y, w]);
    }
  }
  return out;
}

export const PLAYER_SPAWN: Array<[number, number]> = [[2, 23], [22, 23]];
export const TILE_PX = TILE;
export const PLAY_TOP = PLAY_Y;
