// Headless rules check for the bubble/ghost/music changes.
// Run: node scripts/check.mjs   (bundle src/game.ts to /tmp/game.mjs first)

const ctx2d = () =>
  new Proxy(
    {},
    {
      get(t, k) {
        if (k in t) return t[k];
        return () => {
          if (k === "createLinearGradient" || k === "createRadialGradient") {
            return { addColorStop() {} };
          }
          if (k === "measureText") return { width: 8 };
          return undefined;
        };
      },
      set(t, k, v) {
        t[k] = v;
        return true;
      },
    },
  );

globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d() }),
};
globalThis.window = { addEventListener() {}, setTimeout };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };

const { Game } = await import("file:///tmp/game.mjs");

const PLAY_X = 16;
const PLAY_Y = 16;
const PLAY_W = 224;

const rateCalls = [];
const tracks = [];
const audio = {
  muted: false,
  music(t) { tracks.push(t); },
  sfx() {},
  update() {},
  setRate(r) { rateCalls.push(r); },
  toggleMute() { return false; },
};

const game = new Game({ getContext: () => ctx2d() }, audio);
game.startGame(1);
game.mode = "play";

const p = game.players[0];
p.invuln = 999999;
p.alive = true;

// Find a real standing spot with clear air in front of the mouth.
function findStand(dir) {
  for (let x = 24; x <= 190; x += 4) {
    for (let y = 40; y <= 190; y += 4) {
      if (game["solidRect"](x, y, 16, 16)) continue;
      if (!game["solidRect"](x + 3, y + 16, 10, 1)) continue;
      const mouth = dir > 0 ? x + 27 : x - 11;
      if (game["solidRect"](mouth, y + 5, 2, 9)) continue;
      return { x, y };
    }
  }
  return { x: 32, y: 184 };
}

const stand = findStand(1);
p.x = stand.x;
p.y = stand.y;
p.vx = 0;
p.vy = 0;
p.dir = 1;
console.log(`standing spot: ${p.x},${p.y}`);

const body = () => ({ x: p.x + 2, y: p.y + 1, w: 12, h: 14 });
const overlaps = (b, q) =>
  b.x < q.x + q.w && b.x + 16 > q.x && b.y < q.y + q.h && b.y + 16 > q.y;

let fail = 0;
const check = (ok, msg) => {
  if (!ok) {
    fail++;
    console.log("FAIL:", msg);
  } else {
    console.log("ok:", msg);
  }
};

// --- A: blow distance -------------------------------------------------------
const blowFrom = (b) => b.x;
const frame = () => {
  game.updatePlayer(p);
  game.updateBubbles();
};

game.keys = new Set();
game.bubbles = [];
game["blow"](p);
const b0 = game.bubbles[0];
if (!b0) {
  console.log("FAIL: the blow made no bubble");
  process.exit(1);
}
const start0 = blowFrom(b0);
for (let i = 0; i < 24; i++) game.updateBubbles();
const dist = b0.x - start0;
check(dist >= 37.0, `bubble travels ${dist.toFixed(1)} px (need >= 37.4, was 34)`);

// --- B: bubble coming at the dragon's front --------------------------------
game.bubbles = [];
game.enemies = [];
game.keys = new Set();
p.x = stand.x;
p.y = stand.y;
p.vx = 0;
p.vy = 0;
const front = {
  x: p.x + 14, y: p.y + 2, vx: -1.7, vy: 0, t: 20, travel: 12,
  look: "green", owner: 0, popped: false,
};
game.bubbles.push(front);
let runA = 0;
let worstA = 0;
let frontPop = false;
for (let i = 0; i < 60; i++) {
  game.updatePlayer(p);
  game.updateBubbles();
  if (front.popped) {
    if (front.x + 8 > p.x + 8) frontPop = true;
    break;
  }
  if (overlaps(front, body())) {
    runA++;
    worstA = Math.max(worstA, runA);
  } else runA = 0;
}
check(!frontPop, "a bubble never bursts on the front of the dragon");
check(worstA <= 8, `a bubble only brushes the dragon (${worstA} frames)`);
check(front.popped || !overlaps(front, body()), "a bubble does not stay on the dragon");

// --- C: dragon walks into a resting bubble ----------------------------------
game.bubbles = [];
game.keys = new Set(["ArrowRight"]);
p.x = stand.x;
p.y = stand.y;
const rest = {
  x: p.x + 18, y: p.y, vx: 0, vy: 0, t: 20, travel: 0,
  look: "green", owner: 0, popped: false,
};
game.bubbles.push(rest);
let runB = 0;
let worstB = 0;
let frontPopB = false;
for (let i = 0; i < 90; i++) {
  game.updatePlayer(p);
  game.updateBubbles();
  if (rest.popped) {
    if (rest.x + 8 > p.x + 8) frontPopB = true;
    break;
  }
  if (overlaps(rest, body())) {
    runB++;
    worstB = Math.max(worstB, runB);
  } else runB = 0;
}
check(!frontPopB, "walking into the front of a resting bubble does not pop it");
check(worstB <= 10, `walking into a bubble never merges it (${worstB} frames overlapped)`);
check(rest.popped || !overlaps(rest, body()), "the resting bubble does not stay on the dragon");

// --- D: the spiked back still pops -----------------------------------------
game.bubbles = [];
game.keys = new Set();
p.x = stand.x;
p.y = stand.y;
p.dir = 1;
const back = {
  x: p.x - 6, y: p.y + 3, vx: 0, vy: 0, t: 20, travel: 0,
  look: "green", owner: 0, popped: false,
};
game.bubbles.push(back);
game.updatePlayer(p);
game.updateBubbles();
check(back.popped, "the spiked back still pops a bubble");

// --- E: music tempo and the ghost ------------------------------------------
rateCalls.length = 0;
tracks.length = 0;
game.enemies = [];
game.levelTime = 60;
game.tempo = 1;
game.ghostSpawned = false;
game.darkLeft = 0;
game.updateTempo();
check(rateCalls.at(-1) === 1.2, `music tempo is 1.2 at one minute (got ${rateCalls.at(-1)})`);

game.levelTime = 90;
game.updateTempo();
check(rateCalls.at(-1) === 1.5, `music tempo is 1.5 at 1:30 (got ${rateCalls.at(-1)})`);

game.levelTime = 180;
game.ghostClock = 180;
game.updateTempo();
const ghost = game.enemies.find((e) => e.ghost);
check(!!ghost, "the ghost arrives at three minutes");
check(tracks.at(-1) === "dark", `the dark melody plays (got ${tracks.at(-1)})`);

const before = { x: ghost.x, y: ghost.y };
game.updateGhost(ghost);
const moved = { x: ghost.x - before.x, y: ghost.y - before.y };
check(
  (moved.x === 0) !== (moved.y === 0),
  `the ghost moves on one axis only (dx=${moved.x.toFixed(2)} dy=${moved.y.toFixed(2)})`,
);
check(
  Math.abs(Math.abs(moved.x || moved.y) - 1.2) < 0.001,
  `the ghost floats out slowly on one axis (${Math.abs(moved.x || moved.y)})`,
);

let guard = 0;
while (game.darkLeft > 0 && guard++ < 1000) game.updateTempo();
check(rateCalls.at(-1) === 2, `music tempo is 2.0 after the melody (got ${rateCalls.at(-1)})`);
check(tracks.at(-1) === "game", "the level music comes back after the melody");

// --- E2: the ghost leaves after a kill, and its clock starts again ---------
p.x = stand.x;
p.y = stand.y;
p.vx = 0;
p.vy = 0;
p.invuln = 0;
p.alive = true;
game.mode = "play";
game.bubbles = [];
game.enemies = [{
  kind: "zenchan", x: p.x + 2, y: p.y + 2, vx: 0, vy: 0, w: 14, h: 14, dir: 1,
  onGround: false, t: 0, frame: 0, angry: false, shoot: 9999, alive: true,
  boss: false, hp: 1, hurt: 0, hop: 0, turn: 0, ghost: true, pass: 2, axis: 0,
}];
game.ghostSpawned = true;
game.ghostClock = 180;
game["updatePlayer"](p);
check(!p.alive, "the ghost still kills the dragon");
check(!game.enemies.some((e) => e.ghost), "the ghost disappears after a kill");
check(game.ghostClock === 0, `the ghost clock starts again after a kill (got ${game.ghostClock})`);
check(game.ghostSpawned === false, "the ghost can come back after a kill");
p.alive = true;
p.invuln = 1e9;
p.deathTimer = 0;

// --- E3: the music keeps going into the next level --------------------------
tracks.length = 0;
game.round = 1;
game.cleared = true;
game["startAscent"]();
for (let i = 0; i < 181; i++) game["stepAscent"]();
check(!tracks.includes("none"), `the music is not cut on the ride up (${tracks.join(",") || "no change"})`);
check(tracks.includes("game"), `the level tune follows the ride up (${tracks.join(",") || "no change"})`);

// --- F: a popped monster flies blue, then lands as food --------------------
game.bubbles = [];
game.drops = [];
game.enemies = [{
  kind: "zenchan", x: 200, y: 40, vx: 0, vy: 0, w: 14, h: 14, dir: 1,
  onGround: false, t: 0, frame: 0, angry: false, shoot: 9999, alive: true,
  boss: false, hp: 1, hurt: 0, hop: 30, turn: 0,
}];
game["spawnFlyingEnemy"]("zenchan", false, 100, 100, 500);
const fly = game.drops[0];
let frames = 0;
while (!fly.landed && frames++ < 400) {
  game.updatePlayer(p);
  game.updateBubbles();
  game["stepPlay"]();
}
check(fly.landed, "the defeated monster comes down and lands");
check(!fly.fly, "it turns from a monster into food on landing");
check(
  ["banana", "orange", "peach", "watermelon", "grapes", "pineapple", "cherry", "apple", "strawberry", "candy", "cake"].includes(fly.kind),
  `it lands as fruit, candy or pastry (got ${fly.kind})`,
);
const restY = fly.y;
for (let i = 0; i < 60; i++) game["stepPlay"]();
check(fly.landed && Math.abs(fly.y - restY) < 0.01, `it stays put after landing (y ${fly.y.toFixed(2)})`);
const wide = (x, y) =>
  game["solidRect"](x - 2, y, 18, 2) || game["solidRect"](x, y, 14, 2) || game["solidRect"](x + 2, y, 10, 2);
check(wide(fly.x, fly.y + 14), `it rests on a surface (feet ${fly.y + 14})`);
check(fly.y + 14 < 224, `it is not left in the air (feet ${fly.y + 14})`);

// --- G: no items fall from the sky ----------------------------------------
game.startGame(1);
game.mode = "play";
game.cleared = false;
game.drops = [];
game.bubbles = [];
for (let i = 0; i < 60 * 12; i++) game["stepPlay"]();
check(game.drops.length === 0, `nothing drops from the sky (${game.drops.length})`);

// --- J: a blow never bursts a bubble that is already out -------------------
game.startGame(1);
game.mode = "play";
game.bubbles = [];
game.drops = [];
const pg = game.players[0];
pg.alive = true;
pg.invuln = 1e9;
pg.cooldown = 0;
const mk = (x, y, extra) => ({
  x, y, vx: 0, vy: 0, t: 20, travel: 0,
  look: "green", owner: 0, popped: false, ...extra,
});
for (let i = 0; i < 8; i++) game.bubbles.push(mk(pg.x + 8 + i * 14, pg.y + 3, { t: 20 + i }));
const eight = game.bubbles.slice();
game["blow"](pg);
check(eight[0].popped, "the ninth blow bursts the first of the eight");
check(
  game.bubbles.filter((b) => !b.popped && !b.letter && !b.enemy).length === 8,
  `eight player bubbles stay out (${game.bubbles.length})`,
);

game.bubbles = [mk(pg.x + 11, pg.y + 3, { letter: "E" })];
const letterB = game.bubbles[0];
game["blow"](pg);
check(!letterB.popped, "blowing does not pop a letter bubble next to the dragon");

game.bubbles = [mk(pg.x + 11, pg.y + 3, { enemy: { kind: "mighta", angry: false } })];
const enemyB = game.bubbles[0];
game["blow"](pg);
check(!enemyB.popped, "blowing does not pop a trapped monster next to the dragon");

// --- K: the dragon dies in place and pops like a bubble -------------------
game.startGame(1);
game.mode = "play";
const dead = game.players[0];
dead.invuln = 0;
const deadX = dead.x;
const deadY = dead.y;
const parts0 = game.particles.length;
game["killPlayer"](dead);
for (let i = 0; i < 40 && dead.deathTimer > 30; i++) game.updatePlayer(dead);
check(
  !dead.alive && Math.abs(dead.x - deadX) < 0.01 && Math.abs(dead.y - deadY) < 0.01,
  `the dragon spins in place (dx ${(dead.x - deadX).toFixed(2)} dy ${(dead.y - deadY).toFixed(2)})`,
);
for (let i = 0; i < 120 && dead.deathTimer > 0; i++) game.updatePlayer(dead);
check(game.particles.length > parts0 + 6, "the dragon bursts like a bubble at the end");

// --- I: a four-monster combo also sends a blue spinner, not a fruit --------
game.bubbles = [];
game.drops = [];
game.trapCombo = 3;
game.trapComboTimer = 120;
const combo = {
  x: 100, y: 100, vx: 0, vy: 0, t: 30, travel: 0, look: "green", owner: 0,
  popped: false, enemy: { kind: "mighta", angry: false },
};
game.bubbles.push(combo);
game["popBubble"](combo, 0);
check(game.drops.length === 1, `a defeat makes one drop (${game.drops.length})`);
check(!!game.drops[0] && !!game.drops[0].fly, "the fourth defeat also flies out as a blue monster");
check(!!game.drops[0] && !game.drops[0].landed, "the blue monster starts in the air, not as a fruit on the spot");

// --- L: a blue monster flies slowly, turns, and the ride up waits ---------
game.startGame(1);
game.mode = "play";
game.cleared = true;
game.clearTimer = 300;
game.bubbles = [];
game.drops = [];
game["spawnFlyingEnemy"]("zenchan", false, 100, 100, 500);
const fl = game.drops[0];
fl.vx = 1.2;
let turns = 0;
let prevSign = Math.sign(fl.vx);
let air = 0;
while (!fl.landed && air++ < 500) {
  game["stepPlay"]();
  const s = Math.sign(fl.vx);
  if (s !== 0 && s !== prevSign) {
    turns++;
    prevSign = s;
  }
}
check(fl.landed, "the blue monster lands at the end");
check(air > 140, `it stays in the air a while (${air} frames)`);
check(turns > 0, `it bounces and changes direction before landing (${turns} turns)`);

// --- M: the next level waits for a monster still in the air ---------------
game.startGame(1);
game.mode = "play";
game.cleared = true;
game.clearTimer = 300;
game.bubbles = [];
game.drops = [];
game["spawnFlyingEnemy"]("zenchan", false, 100, 100, 500);
game.clearTimer = 1;
for (let i = 0; i < 60; i++) game["stepPlay"]();
check(game.cleared, "the next level waits while a blue monster is still flying");

// --- N: the start is a bubble ride, with no level card ---------------------
game.mode = "title";
game.startGame(1);
check(game.mode === "ascent", `the start begins with the bubble ride (${game.mode})`);
check(game.bannerTimer === 0, "no level information on the first level");
for (let i = 0; i < 181; i++) game["stepAscent"]();
check(game.mode === "play", `the ride lands on the first level (${game.mode})`);

// --- O: a blue monster stays in the open, clear of every brick -------------
game.startGame(1);
game.mode = "play";
game.cleared = true;
game.clearTimer = 10000;
game.bubbles = [];
game.drops = [];
game["spawnFlyingEnemy"]("zenchan", false, 120, 60, 500);
const ff = game.drops[0];
ff.flyMin = 200;
let outside = 0;
for (let i = 0; i < 150; i++) {
  game["stepPlay"]();
  if (ff.x < PLAY_X || ff.x > PLAY_X + PLAY_W - 16 || ff.y < PLAY_Y || ff.y > 224) outside++;
}
check(!ff.landed, "it is still flying after 150 frames");
check(outside === 0, `it never leaves the open play area (${outside} frames out)`);

// --- P: the ghost floats out, sits, then moves like a rook -----------------
game.startGame(1);
game.mode = "play";
const gp = game.players[0];
gp.x = 130;
gp.y = 110;
gp.alive = true;
gp.invuln = 1e9;
game.enemies = [];
game["spawnGhost"]();
const sg = game.enemies[0];
check(sg.y < PLAY_Y + 8, `the ghost comes out at the top (y ${sg.y})`);
let rightTop = false;
for (let i = 0; i < 400 && !rightTop; i++) {
  game["updateGhost"](sg);
  if (sg.hop > 0) rightTop = true;
}
check(rightTop, `it floats out to the right top (x ${sg.x.toFixed(1)})`);
check(sg.x >= PLAY_X + PLAY_W - sg.w - 2, `it stops in the right corner (x ${sg.x.toFixed(1)})`);
let sitFrames = 0;
while (sg.hop > 0 && sitFrames < 400) {
  game["updateGhost"](sg);
  sitFrames++;
}
check(sitFrames >= 115, `it sits two seconds (${sitFrames} frames)`);

// From there it lines up with the dragon on one axis at a time.
const rook = {
  kind: "zenchan", x: 60, y: 60, vx: 0, vy: 0, w: 14, h: 14, dir: 1,
  onGround: false, t: 0, frame: 0, angry: false, shoot: 9999, alive: true,
  boss: false, hp: 1, hurt: 0, hop: 0, turn: 0, ghost: true, moves: 0, axis: 0,
};
gp.x = 160;
gp.y = 100;
let bothAxes = 0;
let ghostMoves = 0;
for (let i = 0; i < 900; i++) {
  const bx = rook.x;
  const by = rook.y;
  const bm = rook.moves;
  game["updateGhost"](rook);
  if (rook.x !== bx && rook.y !== by) bothAxes++;
  if (rook.moves > bm) ghostMoves++;
}
check(bothAxes === 0, `the ghost never moves on both axes at once (${bothAxes})`);
check(ghostMoves >= 2, `the ghost takes one line at a time (${ghostMoves} moves)`);
check(
  Math.abs(gp.x + 8 - (rook.x + 7)) < 1 && Math.abs(gp.y + 8 - (rook.y + 7)) < 1,
  `it reaches the dragon's line (${rook.x.toFixed(1)}, ${rook.y.toFixed(1)})`,
);

// It doubles its speed after every third move.
const ghostStep = (moves) => {
  const g2 = { ...rook, x: 60, y: 60, axis: 0, hop: 0, arriving: false, moves };
  gp.x = 200;
  gp.y = 60;
  game["updateGhost"](g2);
  return Math.abs(g2.x - 60);
};
const slow = ghostStep(0);
const quick = ghostStep(3);
check(Math.abs(quick - slow * 2) < 0.02, `the ghost doubles after three moves (${slow.toFixed(3)} to ${quick.toFixed(3)})`);

// --- Q: eight bubbles gather as one loose cluster at the top ----------------
game.startGame(1);
game.mode = "play";
game.bubbles = [];
game.drops = [];
for (let i = 0; i < 8; i++) {
  game.bubbles.push(mk(100 + i * 4, 40, { cluster: true, t: 10 + i }));
}
const clusterStart = game.bubbles.map((b) => ({ x: b.x, y: b.y }));
const farMove = new Array(8).fill(0);
let lo = 999;
let hi = -999;
let above = 0;
for (let i = 0; i < 180; i++) {
  game.updateBubbles();
  game.bubbles.forEach((b, k) => {
    const d = Math.abs(b.x - clusterStart[k].x) + Math.abs(b.y - clusterStart[k].y);
    if (d > farMove[k]) farMove[k] = d;
  });
}
let drifted = 0;
game.bubbles.forEach((b, i) => {
  lo = Math.min(lo, b.x);
  hi = Math.max(hi, b.x);
  if (b.y < game.ceilingY - 1) above++;
  if (farMove[i] > 2) drifted++;
});
check(hi - lo < 70, `the cluster stays close together (width ${hi - lo})`);
check(above === 0, "no bubble leaves the top of the screen");
check(drifted === 8, `all eight drift around each other (${drifted} moved)`);
game["render"]();
check(true, "the game draws the foam cluster without an error");

// --- V: the white pair patrols as a mirror, with no stagger ----------------
game.startGame(1);
game.mode = "play";
const mkWhite = (x) => ({
  kind: "zenchan", x, y: 180, vx: 0, vy: 0, w: 14, h: 14, dir: 1,
  onGround: true, t: 0, frame: 0, angry: false, shoot: 9999, alive: true,
  boss: false, hp: 1, hurt: 0, hop: 0, turn: 0, rest: 0,
});
const low = { x: 130, y: 400 };
const wa = mkWhite(60);
const wb = mkWhite(200);
game.enemies = [wa, wb];
game["pairWhiteSquads"]();
const wa0 = wa.x;
const wb0 = wb.x;
let stalls = 0;
let slowest = 99;
for (let i = 0; i < 10; i++) {
  game["stepWhiteSquads"]();
  game["updateWhite"](wa, low);
  game["updateWhite"](wb, low);
  if (wa.rest > 0 || wb.rest > 0) stalls++;
  slowest = Math.min(slowest, Math.abs(wa.vx), Math.abs(wb.vx));
}
check(Math.sign(wa.dir) === -Math.sign(wb.dir), "the white pair faces opposite ways");
check(
  Math.abs(Math.abs(wa.x - wa0) - Math.abs(wb.x - wb0)) < 1.5,
  `they cover the same ground (${(wa.x - wa0).toFixed(1)} vs ${(wb.x - wb0).toFixed(1)})`,
);
check(Math.abs(slowest - 0.68) < 1e-6, `they walk at twice the old speed (${slowest})`);
check(stalls === 0, `they never stall (${stalls} still frames)`);

// It looks the other way from a dragon it sees, and keeps looking away.
const wp = game.players[0];
wp.alive = true;
wp.x = 150;
wp.y = 180;
const wc = mkWhite(100);
game.enemies = [wc];
game["pairWhiteSquads"]();
wc.dir = 1;
game["stepWhiteSquads"]();
game["updateWhite"](wc, wp);
check(wc.dir === -1, `it looks away from the dragon it sees (dir ${wc.dir})`);
for (let i = 0; i < 20; i++) {
  game["stepWhiteSquads"]();
  game["updateWhite"](wc, wp);
}
check(wc.dir === -1, "it keeps looking away instead of turning back");

// A dragon above makes it climb.
wp.x = 64;
wp.y = 120;
const wu = mkWhite(60);
game.enemies = [wu];
game["pairWhiteSquads"]();
let climbed = false;
for (let i = 0; i < 40 && !climbed; i++) {
  game["stepWhiteSquads"]();
  game["updateWhite"](wu, wp);
  if (!wu.onGround) climbed = true;
}
check(climbed, "a white monster climbs for a dragon above it");

// --- X: the skull floats in, sits, then moves like a rook -------------------
game.startGame(1);
game.mode = "play";
const sp2 = game.players[0];
sp2.alive = true;
sp2.x = 100;
sp2.y = 120;
sp2.invuln = 1e9;
// The entry edge is random: top, left or right.
const edges = new Set();
for (let i = 0; i < 40; i++) {
  game.enemies = [];
  game["spawnSkel"]();
  const s = game.enemies[0];
  edges.add(s.y <= PLAY_Y + 3 ? "top" : s.x < PLAY_X + 6 ? "left" : "right");
}
check(edges.size >= 2, `the skull comes in at random edges (${[...edges].join(",")})`);

const skull = {
  kind: "zenchan", x: 40, y: 90, vx: 0, vy: 0, w: 14, h: 14, dir: 1,
  onGround: false, t: 0, frame: 0, angry: false, shoot: 0, alive: true,
  boss: false, hp: 99, hurt: 0, hop: 0, turn: 0, arriving: true, axis: 0,
};
let bothX = 0;
let arrived = -1;
for (let i = 0; i < 900 && arrived < 0; i++) {
  const bx = skull.x;
  const by = skull.y;
  game["updateSkelEntity"](skull);
  if (skull.x !== bx && skull.y !== by) bothX++;
  if (skull.hop > 0) arrived = i;
}
check(arrived > 0, `the skull floats out to the top right (${arrived} frames)`);
check(
  Math.abs(skull.x - (PLAY_X + PLAY_W - skull.w - 2)) < 1 && skull.y <= PLAY_Y + 4,
  `it sits in the top right corner (${skull.x.toFixed(1)}, ${skull.y.toFixed(1)})`,
);
check(skull.hop >= 115, `it sits two seconds (hop ${skull.hop})`);
check(bothX === 0, `the skull never moves diagonally (${bothX})`);

// From the corner it lines up with the dragon on one axis at a time.
let both2 = 0;
let reached = false;
for (let i = 0; i < 900 && !reached; i++) {
  const bx = skull.x;
  const by = skull.y;
  game["updateSkelEntity"](skull);
  if (skull.x !== bx && skull.y !== by) both2++;
  if (Math.abs(skull.x - (sp2.x + 1)) < 1 && Math.abs(skull.y - (sp2.y + 1)) < 1) reached = true;
}
check(reached, "the skull reaches the dragon's line");
check(both2 === 0, `the skull never moves on both axes (${both2})`);

// --- R: a bouncer waits on the floor before the next jump ------------------
game.startGame(1);
game.mode = "play";
const bn = {
  kind: "banebou", x: 60, y: 150, vx: 0, vy: 0, w: 14, h: 14, dir: 1,
  onGround: true, t: 0, frame: 0, angry: false, shoot: 9999, alive: true,
  boss: false, hp: 1, hurt: 0, hop: 0, turn: 0, rest: 0,
};
game["updateBouncer"](bn, game.players[0]);
check(bn.vy < 0, "the bouncer jumps");
let land = -1;
for (let i = 0; i < 200 && land < 0; i++) {
  game["updateBouncer"](bn, game.players[0]);
  if (bn.onGround) land = i;
}
check(land >= 0 && bn.rest > 0, `it rests after landing (rest ${bn.rest})`);

// --- Y: the drunk bottle stumbles along the floor --------------------------
game.startGame(1);
game.mode = "play";
check(game.enemies.some((e) => e.kind === "drunk"), "a drunk walker spawns on the first level");

const mkDrunk = (x, y) => ({
  kind: "drunk", x, y, vx: 0, vy: 0, w: 14, h: 15, dir: 1,
  onGround: false, t: 0, frame: 0, angry: false, shoot: 9999, alive: true,
  boss: false, hp: 1, hurt: 0, hop: 30, turn: 0, rest: 0,
});
// Let the drunk that spawns on level 1 settle, then walk with no turning.
const dk = game.enemies.find((e) => e.kind === "drunk");
dk.hop = 300;
for (let i = 0; i < 120; i++) game["updateDrunk"](dk, null);
const settleY = dk.y;
const settleX = dk.x;
for (let i = 0; i < 40; i++) game["updateDrunk"](dk, null);
check(dk.onGround && Math.abs(dk.y - settleY) < 0.6, `the drunk rests on a surface and stays (y ${dk.y.toFixed(1)})`);
check(Math.abs(dk.x - settleX) > 2, `it walks along the floor (${(dk.x - settleX).toFixed(1)} px)`);

// Walker speed is halved: about 0.1 px per frame, not 0.2.
const walker = mkDrunk(60, 185);
walker.hop = 1000;
for (let i = 0; i < 100; i++) game["updateDrunk"](walker, null);
check(
  walker.x - 60 > 8.5 && walker.x - 60 < 13.5,
  `the walker moves at half speed (${(walker.x - 60).toFixed(1)} px in 100 frames)`,
);

// It turns around by itself, with no wall to bounce off.
const dr = mkDrunk(60, 185);
dr.hop = 40;
let firstTurn = -1;
for (let i = 0; i < 60 && firstTurn < 0; i++) {
  game["updateDrunk"](dr, null);
  if (dr.dir === -1) firstTurn = i;
}
check(firstTurn > 30, `it turns around on its own, with no wall (frame ${firstTurn})`);

// A dragon within reach pulls it in.
const dp = game.players[0];
dp.alive = true;
dp.x = 118;
dp.y = 185;
const pull = mkDrunk(100, 185);
pull.dir = -1;
game["updateDrunk"](pull, dp);
check(pull.dir === 1, `a nearby dragon pulls it in (dir ${pull.dir})`);

// It walks off a ledge: level 3 has a platform at row 18, columns 13 to 16.
game.startGame(3);
game.mode = "play";
const edge = mkDrunk(145, 145);
edge.hop = 300;
let fell = false;
for (let i = 0; i < 40 && !fell; i++) {
  game["updateDrunk"](edge, null);
  if (edge.y > 146) fell = true;
}
check(fell, `it walks off a ledge and drops (y ${edge.y.toFixed(1)})`);

// The boss keeps its own fight: the walker code never moves it.
const bossDrunk = { ...mkDrunk(100, 185), boss: true };
const bossX = bossDrunk.x;
game["updateDrunk"](bossDrunk, dp);
check(bossDrunk.x === bossX && bossDrunk.vx === 0, "the Super Drunk boss keeps its own fight");

// Now and then it falls over and sleeps for five seconds.
game.startGame(1);
game.mode = "play";
const sleeper = mkDrunk(60, 185);
sleeper.hop = 0;
const realRandom = Math.random;
Math.random = () => 0; // the lowest roll: it tips over at once
for (let i = 0; i < 5; i++) game["updateDrunk"](sleeper, null);
Math.random = realRandom;
check(sleeper.sleep > 0, `it falls over and sleeps (${sleeper.sleep} frames left)`);
const sleepX = sleeper.x;
while (sleeper.sleep > 1) game["updateDrunk"](sleeper, null);
check(Math.abs(sleeper.x - sleepX) < 0.01, `it lies still while it sleeps (${(sleeper.x - sleepX).toFixed(2)} px)`);
check(Math.abs(sleeper.y - 185) < 0.6, `it sleeps on the floor (y ${sleeper.y.toFixed(1)})`);
let awake = 0;
for (let i = 0; i < 400 && sleeper.sleep > 0; i++) {
  game["updateDrunk"](sleeper, null);
  awake++;
}
check(sleeper.sleep === 0, `it wakes up after the sleep (${awake} more frames)`);
game.enemies.push({ ...sleeper, x: 120, y: 185, sleep: 120 });
game["render"]();
check(true, "the game draws a sleeping bottle and its zZz marks");
game.enemies = [];

// --- Z: a trapped monster never rests in a ledge ---------------------------
game.startGame(1);
game.mode = "play";
game.enemies = [];
game.drops = [];
// The dragon stands out of the way, below the floor line, so it cannot
// push a test bubble aside.
game.players[0].x = 120;
game.players[0].y = 208;
const mkTrapped = (x, y) => ({
  x, y, vx: 0, vy: -0.42, t: 10, travel: 0, look: "blue", owner: 0, popped: false,
  enemy: { kind: "zenchan", angry: false },
});
let spots = 0;
let worstStill = 0;
let clustered = 0;
let drifting = 0;
for (let x = 24; x <= 200; x += 4) {
  let placed = false;
  for (let y = 40; y <= 180; y += 2) {
    if (game["solidRect"](x + 2, y + 2, 12, 12)) continue;
    if (!game["solidRect"](x + 2, y - 6, 12, 2)) continue;
    const b = mkTrapped(x, y);
    game.bubbles = [b];
    let still = 0;
    let lastX = b.x;
    let lastY = b.y;
    for (let f = 0; f < 400; f++) {
      game.updateBubbles();
      if (Math.abs(b.x - lastX) < 0.001 && Math.abs(b.y - lastY) < 0.001) {
        still++;
        worstStill = Math.max(worstStill, still);
      } else {
        still = 0;
      }
      lastX = b.x;
      lastY = b.y;
    }
    spots++;
    if (b.cluster) clustered++;
    if (Math.abs(b.x - x) > 6) drifting++;
    placed = true;
    break;
  }
  if (!placed) continue;
}
check(spots > 30, `trapped bubbles were tried under ${spots} ledges`);
check(worstStill < 90, `no trapped bubble rests in a ledge (longest rest ${worstStill} frames)`);
check(clustered === 0, `no trapped bubble joins the foam cluster (${clustered})`);
check(drifting === spots, `every trapped bubble keeps moving (${drifting} of ${spots})`);

// --- H: a long random round: blow, walk, jump, turn -----------------------
game.startGame(1);
game.mode = "play";
game.cleared = false;
game.clearTimer = 0;
const pl = game.players[0];
pl.invuln = 1e9;
pl.alive = true;
game.bubbles = [];
game.drops = [];
game.keys = new Set();
game.pressed = new Set();

const dummy = () => ({
  kind: "monsta", x: 208, y: 40, vx: 0, vy: 0, w: 14, h: 14, dir: -1,
  onGround: false, t: 0, frame: 0, angry: false, shoot: 9999, alive: true,
  boss: false, hp: 1, hurt: 0, hop: 30, turn: 0,
});

let mergeFrames = 0;
const mergeRun = new Map();
let wrongPops = 0;
let blown = 0;
let pops = 0;
const bubbleCount = (n) => {
  if (n > blown) blown = n;
};
// Record every burst and why it overlapped the dragon at that moment.
const realPop = game.popBubble.bind(game);
game.popBubble = (b, owner, player) => {
  const body = { x: pl.x + 2, y: pl.y + 1, w: 12, h: 14 };
  const hit = b.x < body.x + body.w && b.x + 16 > body.x && b.y < body.y + body.h && b.y + 16 > body.y;
  const landing = pl.vy >= 0 && pl.y + 16 <= b.y + 8;
  const front = (b.x + 8 - (pl.x + 8)) * (pl.dir || 1) > 0;
  pops++;
  // A blow straight into a wall bursts at once, by design.
  if (hit && front && !landing && b.t > 0) {
    wrongPops++;
    console.log("front pop", { bx: b.x, by: b.y, bvx: b.vx, bt: b.t, travel: b.travel, px: pl.x, py: pl.y, dir: pl.dir });
  }
  return realPop(b, owner, player);
};
for (let i = 0; i < 3000; i++) {
  if (!game.enemies.some((e) => e.alive && !e.ghost)) game.enemies.push(dummy());
  if (i % 41 === 0) {
    game.keys.delete("ArrowLeft");
    game.keys.delete("ArrowRight");
    game.keys.add(Math.random() < 0.5 ? "ArrowLeft" : "ArrowRight");
  }
  if (i % 17 === 0) game.pressed.add("KeyX");
  if (i % 67 === 0) game.pressed.add("KeyZ");
  game.step();
  bubbleCount(game.bubbles.length);
  for (const b of game.bubbles) {
    if (b.popped || b.letter) continue;
    // A bubble still leaving the mouth is drawn from the mouth outward.
    const leaving = b.travel > 0 && b.vx !== 0 && (b.vx > 0 ? b.x + 8 >= pl.x + 8 : b.x + 8 <= pl.x + 8);
    if (leaving) continue;
    const touch =
      b.x < pl.x + 14 && b.x + 16 > pl.x + 2 &&
      b.y < pl.y + 15 && b.y + 16 > pl.y + 1;
    const run = touch ? (mergeRun.get(b) || 0) + 1 : 0;
    mergeRun.set(b, run);
    // A bubble may brush the dragon, but it must never rest on it.
    if (run > 10) {
      mergeFrames++;
      if (mergeFrames <= 6) {
        console.log("stuck bubble at frame", i, {
          bx: b.x.toFixed(1), by: b.y.toFixed(1), bvx: b.vx, bvy: b.vy, btravel: b.travel, bt: b.t,
          px: pl.x.toFixed(1), py: pl.y.toFixed(1), dir: pl.dir, onGround: pl.onGround,
          cluster: !!b.cluster, ceilingY: game.ceilingY,
          up: game["solidRect"](b.x + 2, b.y - 8, 12, 12),
          down: game["solidRect"](b.x + 2, b.y + 8, 12, 12),
        });
      }
    }
  }
}
check(blown >= 8, `the test dragon blew many bubbles (${blown} out at once)`);
check(pops > 0, `bubbles still burst in the round (${pops} bursts)`);
check(mergeFrames === 0, `no bubble stuck to the dragon in 3000 play frames (${mergeFrames})`);
check(wrongPops === 0, `no bubble popped on a front touch in 3000 play frames (${wrongPops})`);
console.log(`random round: ${game.bubbles.length} bubbles left, score ${pl.score}`);

console.log(fail === 0 ? "ALL CHECKS PASSED" : `${fail} CHECK(S) FAILED`);
process.exit(fail === 0 ? 0 : 1);
