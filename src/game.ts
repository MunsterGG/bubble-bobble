import { AudioEngine, SfxName, TrackName } from "./audio";
import * as A from "./sprites";
import { getRound, LAST_ROUND, PLAYER_SPAWN, RoundData, Spawn } from "./levels";

type Mode = "title" | "intro" | "play" | "ascent" | "gameover" | "ending";

/** Five seconds of free play after a clear, then a slow ride to the next level. */
const CLEAR_TIME = 300;
const ASCENT_TIME = 180;

/** The music speeds up as a level runs long, then the ghost arrives. */
const TEMPO_1_TIME = 60;
const TEMPO_2_TIME = 90;
const GHOST_TIME = 180;
const DARK_TIME = 218;
const PLAYER_SPEED = 1.15;
/** The ghost sits two seconds at each stop and doubles every third move. */
const GHOST_SIT = 120;
const GHOST_SPEED = PLAYER_SPEED * 0.22;
const GHOST_FLOAT = 1.2;
/** The skull floats in slowly, sits two seconds, then follows in straight lines. */
const SKEL_SPEED = 0.5;
const SKEL_SIT = 120;

const LAND_FOOD: A.ItemKind[] = [
  "banana", "orange", "peach", "watermelon", "grapes", "pineapple",
  "cherry", "apple", "strawberry", "candy", "cake",
];

interface Box { x: number; y: number; w: number; h: number }

interface Player {
  index: number;
  who: "bub" | "bob";
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: number;
  onGround: boolean;
  jumping: boolean;
  anim: number;
  pose: A.Pose;
  blowTimer: number;
  strike: number;
  cooldown: number;
  invuln: number;
  alive: boolean;
  deathTimer: number;
  boost: number;
  score: number;
  lives: number;
}

interface Bubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  travel: number;
  look: A.BubbleLook;
  owner: number;
  enemy?: { kind: A.EnemyKind; angry: boolean };
  boss?: number;
  letter?: string;
  /** True once the bubble has reached the top and joined the cluster. */
  cluster?: boolean;
  special?: "fire";
  popped: boolean;
  /** Enemy bubbles only: one sideways way while a ledge blocks the rise. */
  slide?: number;
  /** Enemy bubbles only: frames spent blocked under a ledge. */
  stuck?: number;
}

interface Enemy {
  kind: A.EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  dir: number;
  onGround: boolean;
  t: number;
  frame: number;
  angry: boolean;
  shoot: number;
  alive: boolean;
  boss: boolean;
  hp: number;
  hurt: number;
  hop: number;
  turn: number;
  /** The ghost only flies in straight lines and cannot be bubbled. */
  ghost?: boolean;
  /** Ghost: how many straight moves it has made. */
  moves?: number;
  axis?: number;
  /** Ghost: still floating out to its first resting place. */
  arriving?: boolean;
  /** Frames to wait on the ground after a jump before the next one. */
  rest?: number;
  /** White monsters only: which way it mirrors its partner. */
  side?: number;
  /** White monsters only: the mirrored pair it steps with. */
  squad?: number;
  /** Drunk bottles only: frames left lying on the floor asleep. */
  sleep?: number;
}

/** A mirrored pair of white monsters shares one direction and one climb. */
interface WhiteSquad {
  dir: number;
  look: number;
  jump: number;
  up: boolean;
}

interface Drop {
  kind: A.ItemKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  landed: boolean;
  points: number;
  /** A popped monster still in the air: the same sprite, blue and spinning. */
  fly?: { kind: A.EnemyKind; angry: boolean };
  /** Frames it has been flying, and the time it must stay up. */
  flyT?: number;
  flyMin?: number;
}

interface Shot {
  kind: "rock" | "bottle" | "fire" | "laser" | "flame";
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  friendly?: boolean;
  owner?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  grav: number;
}

interface Popup {
  text: string;
  x: number;
  y: number;
  life: number;
  color: string;
}

interface TitleBubble {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  color: string;
}

const FRUIT_POINTS = [500, 1000, 2000, 3000, 4000, 5000, 6000];

/** The white monsters step at twice the old walk speed, with no stagger. */
const WHITE_SPEED = 0.68;
/** The drunk bottle walks slowly, with a lurch and a weave. */
const DRUNK_SPEED = 0.1;
/** A fallen bottle sleeps for five seconds. */
const DRUNK_SLEEP = 300;

const ROUND_NAMES = [
  "FIRST TIDE", "STEPPING STONES", "PILLAR HALL", "THE WELL",
  "THE HIVE", "TWIN SPIRES", "CRISS CROSS", "BUBBLE WEB",
  "THE DROP", "THE GATE", "SPIRAL TOWER", "FINAL GATE",
];

const EXTEND_WORD = "EXT";
const HISCORE_KEY = "bubble-tide-hiscore";

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const overlap = (a: Box, b: Box): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const rnd = (): number => Math.random();

const LOOK_OF = (owner: number): A.BubbleLook => (owner === 0 ? "green" : "blue");
const LOOK_COLOR: Record<A.BubbleLook, string> = {
  green: "#5cff5c", blue: "#46d8ff", red: "#ff5a5a",
  white: "#f0f0ff", fire: "#ff9c1a", water: "#5ab8ff", bolt: "#ffe23f",
};

export class Game {
  private g: CanvasRenderingContext2D;
  private audio: AudioEngine;
  private mode: Mode = "title";
  private paused = false;
  private time = 0;
  private acc = 0;
  private last = 0;
  private keys = new Set<string>();
  private pressed = new Set<string>();

  private round = 1;
  private data: RoundData = getRound(1);
  private players: Player[] = [];
  private enemies: Enemy[] = [];
  private bubbles: Bubble[] = [];
  private drops: Drop[] = [];
  private shots: Shot[] = [];
  private particles: Particle[] = [];
  private popups: Popup[] = [];
  private titleBubbles: TitleBubble[] = [];

  private highScore = 0;
  private numPlayers = 1;
  private selected = 1;
  private modeTimer = 0;
  private roundTime = 0;
  private hurry = false;
  private skelSpawned = false;
  private frozenTimer = 0;
  private letterTimer = 8;
  private letters = 0;
  private lettersSpawned = 0;
  private trapCombo = 0;
  private trapComboTimer = 0;
  private shake = 0;
  private blink = 0;
  private banner = "";
  private bannerTimer = 0;
  private pendingMusic: TrackName | null = null;
  private ceilingY = A.PLAY_Y + 32;
  private cleared = false;
  private clearTimer = 0;
  private ascentT = 0;
  private ascentFrom: Array<{ x: number; y: number }> = [];
  private oldData: RoundData | null = null;
  private blowCount = 0;
  private levelTime = 0;
  private ghostClock = 0;
  private tempo = 1;
  private ghostSpawned = false;
  private darkLeft = 0;
  private whiteSquads: WhiteSquad[] = [];

  constructor(canvas: HTMLCanvasElement, audio: AudioEngine) {
    const g = canvas.getContext("2d");
    if (!g) throw new Error("no 2d context");
    this.g = g;
    this.g.imageSmoothingEnabled = false;
    this.audio = audio;
    try {
      this.highScore = Number(localStorage.getItem(HISCORE_KEY) ?? "0") || 0;
    } catch {
      this.highScore = 0;
    }
    this.seedTitle();
    this.audio.music("title");
    window.addEventListener("keydown", (e) => this.onKey(e, true));
    window.addEventListener("keyup", (e) => this.onKey(e, false));
    window.addEventListener("blur", () => this.keys.clear());
  }

  start(): void {
    this.last = performance.now();
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.acc += dt;
      const step = 1 / 60;
      let guard = 0;
      while (this.acc >= step && guard < 6) {
        this.step();
        this.acc -= step;
        guard++;
      }
      this.audio.update();
      this.render();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // -------------------------------------------------------------------------
  // input
  // -------------------------------------------------------------------------

  private onKey(e: KeyboardEvent, down: boolean): void {
    const code = e.code;
    const captured = [
      "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space",
      "KeyZ", "KeyX", "KeyA", "KeyD", "KeyK", "KeyL", "KeyP", "KeyM", "Enter", "Escape",
    ];
    if (captured.includes(code)) e.preventDefault();
    if (down) {
      if (!this.keys.has(code)) this.pressed.add(code);
      this.keys.add(code);
    } else {
      this.keys.delete(code);
    }
    if (!down) return;
    if (code === "KeyM") {
      const m = this.audio.toggleMute();
      this.pushPopup(m ? "SOUND OFF" : "SOUND ON", A.SCREEN_W / 2, 40, "#ffffff");
    }
    if (code === "KeyP" || code === "Escape") {
      if (this.mode === "play" || this.mode === "intro") {
        this.paused = !this.paused;
        this.audio.sfx("coin");
      }
    }
  }

  // -------------------------------------------------------------------------
  // state
  // -------------------------------------------------------------------------

  private seedTitle(): void {
    const colors = ["#58ff8a", "#46d8ff", "#ffd23f", "#ff7ab0", "#b08bff", "#ffffff"];
    this.titleBubbles = [];
    for (let i = 0; i < 26; i++) {
      this.titleBubbles.push({
        x: rnd() * A.SCREEN_W,
        y: rnd() * A.SCREEN_H,
        r: 2 + Math.floor(rnd() * 6),
        speed: 0.12 + rnd() * 0.35,
        phase: rnd() * Math.PI * 2,
        color: colors[Math.floor(rnd() * colors.length)],
      });
    }
  }

  private newPlayer(index: number): Player {
    return {
      index,
      who: index === 0 ? "bub" : "bob",
      x: 0, y: 0, vx: 0, vy: 0, dir: index === 0 ? 1 : -1,
      onGround: false, jumping: false, anim: 0, pose: "walk0", blowTimer: 0, strike: 0, cooldown: 0,
      invuln: 90, alive: true, deathTimer: 0, boost: 0, score: 0, lives: 3,
    };
  }

  private startGame(num: number): void {
    this.numPlayers = num;
    this.players = [this.newPlayer(0)];
    if (num === 2) this.players.push(this.newPlayer(1));
    this.round = 1;
    this.letters = 0;
    this.lettersSpawned = 0;
    this.trapCombo = 0;
    this.trapComboTimer = 0;
    this.audio.sfx("start");
    // No level card on the first level. A bubble takes each dragon from the
    // bottom of the screen and carries it up to the level, as at the end of
    // a level.
    const from = this.players.map((p) => ({
      x: A.PLAY_X + A.PLAY_W / 2 - 8 + p.index * 20,
      y: A.SCREEN_H - 26,
    }));
    this.beginRound(1, true);
    this.ascentFrom = from;
    this.ascentT = 0;
    this.oldData = null;
    this.mode = "ascent";
    this.modeTimer = 0;
  }

  private beginRound(round: number, instant = false): void {
    this.round = round;
    this.data = getRound(round);
    this.enemies = [];
    this.whiteSquads = [];
    this.bubbles = [];
    this.drops = [];
    this.shots = [];
    this.particles = [];
    this.popups = [];
    this.roundTime = 0;
    this.hurry = false;
    this.skelSpawned = false;
    this.frozenTimer = 0;
    this.letterTimer = 10;
    this.lettersSpawned = 0;
    this.trapCombo = 0;
    this.trapComboTimer = 0;
    this.mode = instant ? "play" : "intro";
    this.modeTimer = 0;
    this.paused = false;
    this.cleared = false;
    this.clearTimer = 0;
    this.oldData = null;
    this.ascentFrom = [];
    this.ascentT = 0;
    this.levelTime = 0;
    this.ghostClock = 0;
    this.tempo = 1;
    this.ghostSpawned = false;
    this.darkLeft = 0;
    this.audio.setRate(1);

    for (const p of this.players) {
      const s = PLAYER_SPAWN[p.index];
      p.x = A.PLAY_X + s[0] * A.TILE;
      p.y = A.PLAY_Y + s[1] * A.TILE - 16;
      p.vx = 0;
      p.vy = 0;
      p.alive = true;
      p.deathTimer = 0;
      p.invuln = 100;
      p.pose = "walk0";
      p.jumping = false;
      p.dir = p.index === 0 ? 1 : -1;
    }

    for (const s of this.data.spawns) this.spawnEnemy(s);
    this.pairWhiteSquads();

    if (this.data.boss) this.spawnBoss(3);

    // Keep the level music silent during the first intro, then start it on
    // the first playable frame. A ride up to a new level keeps the tune
    // running: the music never stops between levels.
    // Player bubbles never rise above the top platform row. They stop just
    // under it and gather at the top centre.
    let topRow = 99;
    for (let y = 0; y <= 6; y++) {
      for (let x = 0; x < A.COLS; x++) {
        if (this.data.solids.has(y * A.COLS + x)) { topRow = Math.min(topRow, y); break; }
      }
    }
    this.ceilingY = A.PLAY_Y + (topRow === 99 ? 0 : (topRow + 1) * A.TILE);
    this.pendingMusic = this.data.boss ? "boss" : "game";
    this.banner = this.data.boss ? "SUPER DRUNK" : ROUND_NAMES[(round - 1) % ROUND_NAMES.length] ?? "BUBBLE TIDE";
    this.bannerTimer = instant ? 0 : 160;
    if (instant) {
      // The tune carries straight on into the new level. If the level track
      // is already playing it keeps its place instead of starting again.
      if (this.pendingMusic) this.audio.music(this.pendingMusic);
      this.pendingMusic = null;
    } else {
      this.audio.music("none");
    }
  }

  private spawnEnemy(spawn: Spawn, forceAngry = false): void {
    // The bottle is one pixel taller than the other walkers.
    const w = 14;
    const h = spawn.kind === "drunk" ? 15 : 14;
    this.enemies.push({
      kind: spawn.kind,
      x: A.PLAY_X + spawn.x * A.TILE + 4,
      y: A.PLAY_Y + spawn.y * A.TILE - 16,
      vx: 0,
      vy: 0,
      w, h,
      dir: rnd() < 0.5 ? -1 : 1,
      onGround: false,
      t: 0,
      frame: 0,
      angry: forceAngry,
      shoot: 60 + Math.floor(rnd() * 60),
      alive: true,
      boss: false,
      hp: 1,
      hurt: 0,
      hop: 30,
      turn: 0,
    });
  }

  private spawnBoss(hp: number): void {
    this.enemies.push({
      kind: "drunk",
      x: 116, y: 60, vx: 0, vy: 0, w: 22, h: 26,
      dir: -1, onGround: false, t: 0, frame: 0,
      angry: false, shoot: 90, alive: true, boss: true, hp, hurt: 0, hop: 60, turn: 0,
    });
  }

  private addScore(index: number, amount: number, x: number, y: number, text?: string): void {
    const p = this.players[index];
    if (p) p.score += amount;
    if (amount > 0) this.pushPopup(text ?? `+${amount}`, x, y, "#ffffff");
    for (const pl of this.players) {
      if (pl.score > this.highScore) {
        this.highScore = pl.score;
        try { localStorage.setItem(HISCORE_KEY, String(this.highScore)); } catch { /* private mode */ }
      }
    }
  }

  private pushPopup(text: string, x: number, y: number, color: string): void {
    this.popups.push({ text, x, y, life: 52, color });
  }

  private sfx(name: SfxName): void {
    this.audio.sfx(name);
  }

  // -------------------------------------------------------------------------
  // tile collision
  // -------------------------------------------------------------------------

  private solidRect(x: number, y: number, w: number, h: number, ignorePlatforms = false): boolean {
    if (x < A.PLAY_X || x + w > A.PLAY_X + A.PLAY_W) return true;
    if (y < A.PLAY_Y) return true;
    // One-way platforms: rising bodies pass straight through them, exactly as
    // in the arcade original. The side walls and the HUD line always block.
    if (ignorePlatforms) return false;
    const tx0 = Math.floor((x - A.PLAY_X) / A.TILE);
    const tx1 = Math.floor((x + w - 0.01 - A.PLAY_X) / A.TILE);
    const ty0 = Math.floor((y - A.PLAY_Y) / A.TILE);
    const ty1 = Math.floor((y + h - 0.01 - A.PLAY_Y) / A.TILE);
    for (let ty = ty0; ty <= ty1; ty++) {
      if (ty < 0) return true;
      if (ty >= A.ROWS) continue;
      for (let tx = tx0; tx <= tx1; tx++) {
        if (tx < 0 || tx >= A.COLS) return true;
        if (this.data.solids.has(ty * A.COLS + tx)) return true;
      }
    }
    return false;
  }

  private moveBody(
    b: { x: number; y: number; vx: number; vy: number },
    w: number, h: number,
  ): { ground: boolean; wall: boolean; ceil: boolean } {
    let ground = false;
    let wall = false;
    let ceil = false;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy))));
    const dx = b.vx / steps;
    const dy = b.vy / steps;
    // A body that jumped up through a one-way platform can stall with its
    // body inside the bricks. While it overlaps them, let it fall out again
    // instead of pinning it there for good.
    const embedded = this.solidRect(b.x, b.y, w, h);
    // Resolve each axis on its own. A wall must not stop gravity: if it did,
    // a body pressed against a ledge would hang in the air, stuck for good.
    let hitX = false;
    let hitY = false;
    for (let i = 0; i < steps; i++) {
      if (!hitX && dx !== 0) {
        b.x += dx;
        if (this.solidRect(b.x, b.y, w, h, embedded)) {
          b.x -= dx;
          wall = true;
          hitX = true;
          b.vx = 0;
        }
      }
      if (!hitY && dy !== 0) {
        b.y += dy;
        if (this.solidRect(b.x, b.y, w, h, embedded || dy < 0)) {
          b.y -= dy;
          if (dy > 0) ground = true;
          else ceil = true;
          hitY = true;
          b.vy = 0;
        }
      }
      if (hitX && hitY) break;
    }
    return { ground, wall, ceil };
  }

  // Anything that falls through the opening in the bottom floor comes out of
  // the opening at the top centre. Enemies always use the centre, so they can
  // never land in a corner and stick there.
  private wrap(e: { x: number; y: number; vy: number }, w = 16): void {
    if (e.y > A.SCREEN_H) {
      e.x = A.PLAY_X + A.PLAY_W / 2 - w / 2;
      e.y = A.PLAY_Y + 2;
      if (e.vy > 0) e.vy = Math.min(e.vy, 2);
    }
  }

  // -------------------------------------------------------------------------
  // step
  // -------------------------------------------------------------------------

  private step(): void {
    this.time += 1 / 60;
    this.blink++;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - 0.35);
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.grav;
      p.life--;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.popups) {
      p.life--;
      p.y -= 0.28;
    }
    this.popups = this.popups.filter((p) => p.life > 0);

    if (this.paused) {
      this.pressed.clear();
      return;
    }

    if (this.mode === "title") {
      this.stepTitle();
    } else if (this.mode === "intro") {
      this.modeTimer++;
      if (this.modeTimer > 95) {
        this.mode = "play";
        this.modeTimer = 0;
        if (this.pendingMusic) {
          this.audio.music(this.pendingMusic);
          this.pendingMusic = null;
        }
      }
    } else if (this.mode === "play") {
      this.stepPlay();
    } else if (this.mode === "ascent") {
      this.stepAscent();
    } else if (this.mode === "gameover") {
      this.modeTimer++;
      if (this.pressed.has("Enter")) {
        this.mode = "title";
        this.audio.music("title");
        this.seedTitle();
      }
    } else if (this.mode === "ending") {
      this.modeTimer++;
      this.stepTitleBubbles();
      if (this.modeTimer > 260 && this.pressed.has("Enter")) {
        this.mode = "title";
        this.audio.music("title");
        this.seedTitle();
      }
    }

    this.pressed.clear();
  }

  private stepTitle(): void {
    this.stepTitleBubbles();
    if (this.pressed.has("ArrowUp") || this.pressed.has("ArrowDown") || this.pressed.has("KeyW")) {
      this.selected = this.selected === 1 ? 2 : 1;
      this.audio.sfx("coin");
    }
    if (this.pressed.has("Digit1")) {
      this.selected = 1;
      this.startGame(1);
      return;
    }
    if (this.pressed.has("Digit2")) {
      this.selected = 2;
      this.startGame(2);
      return;
    }
    if (this.pressed.has("Enter") || this.pressed.has("KeyX")) {
      this.startGame(this.selected);
    }
  }

  private stepTitleBubbles(): void {
    for (const b of this.titleBubbles) {
      b.y -= b.speed;
      b.x += Math.sin(this.time * 0.8 + b.phase) * 0.25;
      if (b.y < -10) {
        b.y = A.SCREEN_H + 10;
        b.x = rnd() * A.SCREEN_W;
      }
    }
  }

  private stepPlay(): void {
    if (!this.data.boss && !this.cleared) {
      const dt = 1 / 60;
      if (this.frozenTimer > 0) this.frozenTimer -= dt;
      else this.roundTime += dt;
      this.levelTime += dt;
      this.ghostClock += dt;
      this.updateTempo();
      if (this.roundTime > 38 && !this.hurry) {
        this.hurry = true;
        this.sfx("hurry");
        this.banner = "HURRY UP!";
        this.bannerTimer = 110;
      }
      if (this.hurry && this.roundTime > 44 && !this.skelSpawned) {
        this.skelSpawned = true;
        this.spawnSkel();
      }
    }
    if (this.bannerTimer > 0) this.bannerTimer--;

    for (const p of this.players) this.updatePlayer(p);
    // The enemy loop already steps the skull (hp 99) once each frame. A second
    // step here would double its speed and halve its pauses.
    if (!this.cleared) this.updateEnemies();
    this.updateBubbles();
    this.updateShots();
    if (!this.cleared) this.updateLetters();

    // landed food, and popped monsters still flying
    for (const d of this.drops) {
      if (d.landed) continue;
      if (d.fly) {
        d.flyT = (d.flyT ?? 0) + 1;
        d.t++;
        d.vy = Math.min(3.2, d.vy + 0.09);
        if (d.flyT < (d.flyMin ?? 150)) {
          // It bounces around the open screen. Bricks and platforms never
          // throw it off its path.
          d.x += d.vx;
          d.y += d.vy;
          if (d.x <= A.PLAY_X + 2) {
            d.x = A.PLAY_X + 2;
            d.vx = Math.abs(d.vx);
          }
          if (d.x >= A.PLAY_X + A.PLAY_W - 18) {
            d.x = A.PLAY_X + A.PLAY_W - 18;
            d.vx = -Math.abs(d.vx);
          }
          if (d.y <= A.PLAY_Y + 2) {
            d.y = A.PLAY_Y + 2;
            d.vy = Math.abs(d.vy) * 0.5;
          }
          if (d.y >= A.SCREEN_H - 18) {
            d.y = A.SCREEN_H - 18;
            d.vy = -1.5 - rnd() * 0.4;
            if (rnd() < 0.35) d.vx = -d.vx;
          }
          continue;
        }
        // Time is up: it comes down and settles on the first surface below.
        const box = { x: d.x, y: d.y, vx: 0, vy: d.vy };
        const res = this.moveBody(box, 14, 14);
        d.x = box.x;
        d.y = box.y;
        if (res.ground) this.landDrop(d);
        if (d.landed) continue;
        d.x = clamp(d.x, A.PLAY_X + 2, A.PLAY_X + A.PLAY_W - 18);
        d.y = clamp(d.y, A.PLAY_Y + 2, A.SCREEN_H - 18);
        if (d.y >= A.SCREEN_H - 18) {
          const spot = this.landingSpot(d.x);
          d.x = spot.x;
          d.y = spot.y;
          this.landDrop(d);
        }
        continue;
      }
      const box = { x: d.x, y: d.y, vx: d.vx, vy: d.vy };
      d.vy = Math.min(4.5, d.vy + 0.22);
      const res = this.moveBody(box, 14, 14);
      d.x = box.x;
      d.y = box.y;
      if (res.ground) this.landDrop(d);
      d.x = clamp(d.x, A.PLAY_X + 2, A.PLAY_X + A.PLAY_W - 18);
      d.y = clamp(d.y, A.PLAY_Y + 2, A.SCREEN_H - 18);
      if (!d.landed && d.y >= A.SCREEN_H - 18) {
        const spot = this.landingSpot(d.x);
        d.x = spot.x;
        d.y = spot.y;
        this.landDrop(d);
      }
    }

    // player collectibles
    for (const p of this.players) {
      if (!p.alive) continue;
      const pb: Box = { x: p.x + 2, y: p.y + 2, w: 12, h: 14 };
      for (const d of this.drops) {
        if (d.fly) continue;
        if (overlap(pb, { x: d.x + 1, y: d.y + 1, w: 14, h: 14 })) {
          d.t = -999;
          this.collectDrop(d, p);
        }
      }
      for (const b of this.bubbles) {
        if (b.popped || !b.letter) continue;
        if (overlap(pb, { x: b.x + 2, y: b.y + 2, w: 12, h: 12 })) {
          b.popped = true;
          this.gotLetter(b.letter, p);
        }
      }
    }
    this.drops = this.drops.filter((d) => d.t > -500);

    // expire drops
    for (const d of this.drops) {
      if (d.landed) d.t++;
    }
    this.drops = this.drops.filter((d) => d.t < 60 * 16);

    if (this.trapComboTimer > 0) this.trapComboTimer--;
    else this.trapCombo = 0;

    // The round is won, but the dragon gets five seconds to grab the fruit.
    if (this.cleared) {
      // The dragon picks its food. The ride up waits while a blue monster is
      // still in the air, then gives a short last chance.
      if (this.drops.some((d) => d.fly)) this.clearTimer = Math.max(this.clearTimer, 150);
      if (--this.clearTimer <= 0) this.startAscent();
      return;
    }

    // The Skel-Monsta (hp 99) and the ghost are hazards, not targets. They
    // must not stop the round from clearing when every monster is gone.
    const normalLeft = this.enemies.some((e) => e.alive && e.hp !== 99 && !e.ghost);
    if (!normalLeft && this.bubbles.every((b) => !b.enemy) && !this.data.boss) {
      this.completeRound();
    }
  }

  // -------------------------------------------------------------------------
  // player
  // -------------------------------------------------------------------------

  private updatePlayer(p: Player): void {
    if (p.cooldown > 0) p.cooldown--;
    if (p.blowTimer > 0) p.blowTimer--;
    if (p.strike > 0) p.strike--;
    if (p.invuln > 0) p.invuln--;
    if (p.boost > 0) p.boost--;

    if (!p.alive) {
      // The dragon spins where it stands, then goes out like a balloon.
      p.deathTimer--;
      p.vy = 0;
      if (p.deathTimer <= 0) {
        const col = LOOK_COLOR[LOOK_OF(p.index)];
        this.burst(p.x + 8, p.y + 8, col);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          this.particles.push({
            x: p.x + 8, y: p.y + 8, vx: Math.cos(a) * 1.5, vy: Math.sin(a) * 1.5 - 0.4,
            life: 22, max: 22, color: "#ffffff", size: 1, grav: 0.03,
          });
        }
        this.sfx("pop");
        this.shake = 3;
        this.afterDeath(p);
      }
      return;
    }

    const left = p.index === 0 ? this.keys.has("ArrowLeft") : this.keys.has("KeyA");
    const right = p.index === 0 ? this.keys.has("ArrowRight") : this.keys.has("KeyD");
    const jumpKey = p.index === 0 ? "KeyZ" : "KeyK";
    const blowKey = p.index === 0 ? "KeyX" : "KeyL";

    const speed = p.boost > 0 ? 1.8 : PLAYER_SPEED;
    if (left && !right) {
      p.vx = -speed;
      p.dir = -1;
    } else if (right && !left) {
      p.vx = speed;
      p.dir = 1;
    } else {
      p.vx = 0;
    }

    if (this.pressed.has(jumpKey) && p.onGround) {
      p.vy = -4.35;
      p.onGround = false;
      p.jumping = true;
      this.sfx("jump");
      this.dust(p.x + 8, p.y + 16, 3, "#8899cc");
    }

    if (this.pressed.has(blowKey) && p.cooldown <= 0) this.blow(p);

    p.vy = Math.min(5, p.vy + 0.26);
    const prevFeet = p.y + 16;
    const box = { x: p.x + 2, y: p.y + 1, vx: p.vx, vy: p.vy };
    const res = this.moveBody(box, 12, 14);
    p.x = box.x - 2;
    p.y = box.y - 1;
    p.vy = box.vy;
    p.onGround = false;
    if (res.ground) {
      p.vy = 0;
      p.onGround = true;
    }
    if (this.solidRect(p.x + 3, p.y + 16, 10, 1)) {
      p.onGround = true;
      if (p.vy > 0) p.vy = 0;
    }
    if (p.onGround) p.jumping = false;

    // Landing on a bubble pops it. Holding jump turns the bubble into a
    // trampoline instead. Nothing bounces by default.
    if (p.vy >= 0) {
      for (const b of this.bubbles) {
        if (b.popped || b.t < 10) continue;
        if (b.x + 15 > p.x + 2 && b.x + 1 < p.x + 14) {
          const feet = p.y + 16;
          if (prevFeet <= b.y + 1 && feet >= b.y - 1 && feet <= b.y + 8) {
            if (this.keys.has(jumpKey)) {
              p.y = b.y - 16;
              p.vy = -3.4;
              p.onGround = false;
              p.jumping = true;
              this.sfx("jump");
            } else {
              this.popBubble(b, p.index, p);
            }
            break;
          }
        }
      }
    }

    p.y = Math.max(A.PLAY_Y, p.y);

    // Only the spiked back bursts bubbles, and only when the bubble is
    // really behind the dragon. Jumping up under a bubble must not pop it.
    const backX = p.dir > 0 ? p.x - 1 : p.x + 11;
    for (const b of this.bubbles) {
      if (b.popped || b.t < 10) continue;
      const bb = { x: b.x + 1, y: b.y + 1, w: 14, h: 14 };
      const behind = p.dir > 0 ? b.x + 8 < p.x + 8 : b.x + 8 > p.x + 8;
      const atTorso = Math.abs((b.y + 8) - (p.y + 8)) < 12;
      if (behind && atTorso && overlap({ x: backX, y: p.y + 3, w: 5, h: 11 }, bb)) {
        // Only one bubble per frame: no chain pop from one touch.
        this.popBubble(b, p.index, p);
        break;
      }
      // A bubble that touches the dragon slides off it and keeps its own
      // course. It never stops and never parks on the sprite.
      if (b.travel > 0 && overlap({ x: p.x + 2, y: p.y + 1, w: 12, h: 14 }, bb)) {
        const toward = b.vx > 0 ? b.x + 8 < p.x + 8 : b.vx < 0 ? b.x + 8 > p.x + 8 : false;
        if (toward) this.slideBubbleOff(b, p);
      }
    }

    // death by monster
    if (p.invuln <= 0) {
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (overlap({ x: p.x + 2, y: p.y + 2, w: 12, h: 13 }, { x: e.x, y: e.y, w: e.w, h: e.h })) {
          // Only the first frames of a blow, and only a monster in front,
          // beat the touch. Holding the button gives no safety.
          const inFront = p.dir > 0 ? e.x + e.w / 2 > p.x + 8 : e.x + e.w / 2 < p.x + 8;
          if (p.strike > 0 && inFront && !e.boss && !e.ghost && e.hp !== 99) {
            this.trapTouch(e, p);
            continue;
          }
          // The ghost leaves after a kill, and its clock starts again.
          if (e.ghost) this.banishGhost();
          this.killPlayer(p);
          return;
        }
      }
      for (const s of this.shots) {
        if (s.friendly) continue;
        if (overlap({ x: p.x + 3, y: p.y + 2, w: 10, h: 12 }, { x: s.x + 2, y: s.y + 2, w: 8, h: 8 })) {
          this.killPlayer(p);
          return;
        }
      }
    }

    this.wrap(p, 16);

    // animation
    if (p.blowTimer > 0) p.pose = "blow";
    else if (!p.onGround) p.pose = "jump";
    else if (Math.abs(p.vx) > 0.1) {
      p.anim += 0.12 + Math.abs(p.vx) * 0.02;
      p.pose = Math.floor(p.anim) % 2 === 0 ? "walk0" : "walk1";
    } else {
      p.anim += 0.03;
      p.pose = Math.floor(p.anim) % 2 === 0 ? "walk0" : "walk1";
    }
  }

  private blow(p: Player): void {
    // There is no hard limit. When eight unpopped bubbles are already out,
    // the first one bursts to make room. It bursts alone: no chain.
    // Never burst a bubble that is already out, even when many are near the
    // dragon: the mouth is full and the blow waits.
    const mine = this.bubbles.filter(
      (b) => b.owner === p.index && !b.popped && !b.letter && !b.enemy,
    );
    // Eight bubbles are the limit. The ninth blow comes out, and the first of
    // the eight bursts to make room.
    if (mine.length >= 8) this.popBubble(mine[0], p.index, p);
    p.blowTimer = 12;
    p.strike = 4;
    p.cooldown = 13;
    this.blowCount++;
    const bx = p.dir > 0 ? p.x + 13 : p.x - 9;
    const b: Bubble = {
      x: bx,
      y: p.y + 4,
      vx: p.dir * 1.7,
      vy: 0,
      t: 0,
      travel: 24,
      look: LOOK_OF(p.index),
      owner: p.index,
      popped: false,
    };
    this.bubbles.push(b);
    this.sfx("blow");
    // Facing a wall: the bubble has no room to come out, so it bursts. Check
    // only the strip at mouth height: a floor or a low platform below the
    // mouth must not stop the blow.
    const frontX = p.dir > 0 ? bx + 14 : bx;
    if (this.solidRect(frontX, p.y + 5, 2, 9)) this.popBubble(b, p.index, p);
  }

  // A monster that touches the dragon during a blow is bubbled on the spot.
  private trapTouch(e: Enemy, p: Player): void {
    e.alive = false;
    this.bubbles.push({
      x: e.x - 1,
      y: e.y - 1,
      vx: 0,
      vy: -0.35,
      t: 0,
      travel: 0,
      look: LOOK_OF(p.index),
      owner: p.index,
      popped: false,
      enemy: { kind: e.kind, angry: e.angry },
    });
    this.sfx("trap");
    this.shake = 3;
  }

  private killPlayer(p: Player): void {
    if (!p.alive) return;
    p.alive = false;
    p.deathTimer = 100;
    p.vy = 0;
    p.pose = "dead";
    this.sfx("death");
    this.shake = 4;
    this.dust(p.x + 8, p.y + 8, 8, "#ff8fb8");
  }

  private afterDeath(p: Player): void {
    p.lives--;
    if (p.lives <= 0) {
      p.lives = 0;
      p.alive = false;
      if (this.players.every((pl) => pl.lives <= 0)) {
        this.mode = "gameover";
        this.modeTimer = 0;
        this.audio.music("none");
      }
      return;
    }
    const s = PLAYER_SPAWN[p.index];
    p.x = A.PLAY_X + s[0] * A.TILE;
    p.y = A.PLAY_Y + s[1] * A.TILE - 16;
    p.vx = 0;
    p.vy = 0;
    p.alive = true;
    p.invuln = 120;
    p.pose = "walk0";
    p.jumping = false;
  }

  // -------------------------------------------------------------------------
  // enemies
  // -------------------------------------------------------------------------

  private updateEnemies(): void {
    this.stepWhiteSquads();
    const alive = this.enemies.filter((e) => e.alive && !e.boss);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.hp === 99) {
        this.updateSkelEntity(e);
        continue;
      }
      if (e.ghost) {
        e.t++;
        e.frame = Math.floor(e.t / 10) % 2;
        this.updateGhost(e);
        continue;
      }
      if (!e.boss && alive.length === 1 && !e.angry) {
        e.t++;
        if (e.t > 50) e.angry = true;
      }
      e.t++;
      e.frame = Math.floor(e.t / 10) % 2;
      if (e.hurt > 0) e.hurt--;
      const nearest = this.nearestPlayer(e.x, e.y);
      switch (e.kind) {
        case "monsta":
          this.updateFlyer(e, nearest);
          break;
        case "invader":
          this.updateInvader(e, nearest);
          break;
        case "banebou":
          this.updateBouncer(e, nearest);
          break;
        case "pulpul":
          this.updateHopper(e, nearest);
          break;
        case "zenchan":
          this.updateWhite(e, nearest);
          break;
        case "drunk":
          this.updateDrunk(e, nearest);
          break;
      }
      if (e.boss) this.updateBoss(e, nearest);
      this.wrap(e, e.w);
      // Keep every monster fully inside the playfield. A body above the HUD
      // line cannot move at all, so it would look stuck on the edge.
      e.x = clamp(e.x, A.PLAY_X, A.PLAY_X + A.PLAY_W - e.w);
      // No bottom clamp: a monster below the floor must reach the wrap line
      // and come back out of the top opening.
      e.y = Math.max(A.PLAY_Y, e.y);
    }
    this.enemies = this.enemies.filter((e) => e.alive);
  }

  private nearestPlayer(x: number, y: number): Player | null {
    let best: Player | null = null;
    let bestD = Infinity;
    for (const p of this.players) {
      if (!p.alive) continue;
      const d = Math.abs(p.x - x) + Math.abs(p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private solidAbove(e: Enemy): boolean {
    for (let d = 8; d <= 40; d += 8) {
      const y = e.y + e.h - d;
      if (y < A.PLAY_Y) break;
      if (this.solidRect(e.x + 2, y, e.w - 4, 1)) return true;
    }
    return false;
  }

  /**
   * The white monsters patrol as mirrored pairs. The pair shares one
   * direction: the left one walks right while the right one walks left.
   */
  private pairWhiteSquads(): void {
    this.whiteSquads = [];
    const whites = this.enemies
      .filter((e) => e.kind === "zenchan" && !e.boss && !e.ghost && e.hp !== 99)
      .sort((a, b) => a.x - b.x);
    for (let i = 0; i < whites.length; i++) {
      const partner = whites.length - 1 - i;
      if (i > partner) continue;
      const squad = this.whiteSquads.length;
      this.whiteSquads.push({ dir: 1, look: 0, jump: 0, up: false });
      whites[i].squad = squad;
      whites[i].side = 1;
      if (partner !== i) {
        whites[partner].squad = squad;
        whites[partner].side = -1;
      }
    }
  }

  /**
   * One decision per pair each frame: what it sees and whether to climb.
   * Every member then moves on its own, at the same pace and mirrored.
   */
  private stepWhiteSquads(): void {
    for (const g of this.whiteSquads) {
      if (g.look > 0) g.look--;
      if (g.jump > 0) g.jump--;
      g.up = false;
    }
    for (const e of this.enemies) {
      if (!e.alive || e.kind !== "zenchan" || e.ghost || e.boss || e.hp === 99) continue;
      const g = this.whiteSquads[e.squad ?? 0];
      if (!g) continue;
      const target = this.nearestPlayer(e.x, e.y);
      if (!target) continue;
      // It sees the dragon: it turns and looks the other way. The partner
      // mirrors the turn, so the pair keeps its mirrored step.
      if (g.look <= 0 && this.whiteSees(e, target)) {
        g.dir *= -1;
        g.look = 80;
        e.turn = 10;
      }
      // A dragon above makes the pair climb towards it.
      if (target.y + 12 < e.y && Math.abs(target.x - e.x) < 72 && this.solidAbove(e)) {
        g.up = true;
      }
    }
  }

  /** The dragon on its own level, in front, and close enough to see. */
  private whiteSees(e: Enemy, target: Player | null): boolean {
    if (!target) return false;
    if (Math.abs(target.y + 8 - (e.y + e.h / 2)) > 22) return false;
    const dx = target.x + 7 - (e.x + e.w / 2);
    if (Math.abs(dx) > 200 || Math.abs(dx) < 12) return false;
    return Math.sign(dx) === e.dir;
  }

  /**
   * A white monster patrols, it does not hunt. It walks towards the bottom
   * platform in a mirrored pair, turns away from a dragon it can see, climbs
   * when the dragon is above it, and walks off ledges to look further down.
   */
  private updateWhite(e: Enemy, target: Player | null): void {
    const g = e.squad !== undefined ? this.whiteSquads[e.squad] : undefined;
    const sp = WHITE_SPEED * (e.angry ? 1.85 : 1);
    // It never shuffles or stalls: the pair steps at one steady pace.
    e.rest = 0;
    e.dir = g ? (e.side ?? 1) * g.dir : e.dir;
    e.vx = e.dir * sp;
    e.vy = Math.min(4, e.vy + 0.22);
    const box = { x: e.x, y: e.y, vx: e.vx, vy: e.vy };
    const res = this.moveBody(box, e.w, e.h);
    e.x = box.x;
    e.y = box.y;
    e.vy = box.vy;
    e.onGround = res.ground || this.solidRect(e.x + 2, e.y + e.h, e.w - 4, 1);
    if (res.ground) {
      e.vy = 0;
      // Settle a moment after a landing, then climb again if it must.
      if (g) g.jump = Math.max(g.jump, 8);
    }
    if (res.wall) {
      // The pair turns as one, so it stays mirrored.
      if (g) g.dir *= -1;
      else e.dir *= -1;
      e.vx = 0;
    }
    // A ledge never turns it. It walks off and patrols the platform below.
    const climb = g ? g.up && g.jump <= 0 : !!target && target.y + 12 < e.y;
    if (e.onGround && climb && this.solidAbove(e)) {
      e.vy = -4.6;
      e.onGround = false;
    }
  }

  /**
   * The drunk bottle stumbles along the floor. It lurches, weaves, and turns
   * around on its own after a while. It keeps no platform in mind, so it walks
   * off a ledge and drops. A dragon within a bottle's length pulls it in for a
   * moment; apart from that it pays the dragon no attention.
   */
  private updateDrunk(e: Enemy, target: Player | null): void {
    // The Super Drunk is a boss: it keeps its own fight.
    if (e.boss) return;
    if (e.rest === undefined) e.rest = 0;
    if (e.sleep === undefined) e.sleep = 0;
    // Fallen over: it lies still for five seconds, then gets up.
    if (e.sleep > 0) {
      e.sleep--;
      e.vx = 0;
      e.vy = Math.min(4, e.vy + 0.22);
      const box = { x: e.x, y: e.y, vx: 0, vy: e.vy };
      const res = this.moveBody(box, e.w, e.h);
      e.x = box.x;
      e.y = box.y;
      e.vy = box.vy;
      e.onGround = res.ground || this.solidRect(e.x + 2, e.y + e.h, e.w - 4, 1);
      if (res.ground) e.vy = 0;
      if (e.sleep === 0) e.hop = 40;
      return;
    }
    // One stumble lasts about one and a half seconds, then it turns around.
    if (e.hop <= 0) {
      e.hop = 70 + Math.floor(rnd() * 60);
      e.dir *= -1;
      // Now and then the bottle tips over instead of turning.
      if (rnd() < 0.18) {
        e.sleep = DRUNK_SLEEP;
        e.vx = 0;
        return;
      }
    }
    e.hop--;
    // A short lurch every half second, then a slow shuffle.
    const lurch = e.hop % 40 < 8 ? 1.55 : 1;
    if (e.rest > 0) {
      // It bumped a wall: it stops, wobbles, then goes the other way.
      e.rest--;
      e.vx = 0;
    } else {
      const sp = DRUNK_SPEED * (e.angry ? 1.5 : 1) * lurch;
      // The weave: the bottle leans a little against its own step.
      const weave = e.hop % 24 < 12 ? 0.06 : -0.06;
      e.vx = e.dir * sp + weave;
    }
    // A dragon close by pulls it in. It forgets the dragon as soon as it moves.
    if (target) {
      const dx = target.x + 7 - (e.x + 7);
      const dy = target.y + 8 - (e.y + 8);
      if (Math.abs(dx) < 44 && Math.abs(dy) < 20) e.dir = dx > 0 ? 1 : -1;
    }
    e.vy = Math.min(4, e.vy + 0.22);
    const box = { x: e.x, y: e.y, vx: e.vx, vy: e.vy };
    const res = this.moveBody(box, e.w, e.h);
    e.x = box.x;
    e.y = box.y;
    e.vy = box.vy;
    e.onGround = res.ground || this.solidRect(e.x + 2, e.y + e.h, e.w - 4, 1);
    if (res.ground) e.vy = 0;
    if (res.wall) {
      // No platform edge check: a drunk walks straight off a ledge.
      e.dir *= -1;
      e.vx = 0;
      e.rest = 14;
    }
  }

  private updateFlyer(e: Enemy, target: Player | null): void {
    const sp = e.angry ? 0.96 : 0.64;
    if (e.t % 140 === 0 && target) {
      e.dir = target.x > e.x ? 1 : -1;
      e.vy = target.y > e.y ? 0.7 : -0.7;
    }
    if (e.vx === 0 && e.vy === 0) {
      e.vx = e.dir * sp;
      e.vy = 0.6;
    }
    e.vx = Math.sign(e.vx || e.dir) * sp;
    e.vy = Math.sign(e.vy) * sp * 0.7;
    const box = { x: e.x, y: e.y, vx: e.vx, vy: e.vy };
    const res = this.moveBody(box, e.w, e.h);
    e.x = box.x;
    e.y = box.y;
    if (res.wall) e.vx *= -1;
    if (res.ground || res.ceil) e.vy *= -1;
  }

  private updateInvader(e: Enemy, target: Player | null): void {
    const sp = e.angry ? 0.76 : 0.44;
    if (target) e.dir = target.x > e.x ? 1 : -1;
    const box = { x: e.x, y: e.y, vx: e.dir * sp, vy: Math.sin(e.t / 30) * 0.55 };
    const res = this.moveBody(box, e.w, e.h);
    e.x = box.x;
    e.y = box.y;
    if (res.wall) e.dir *= -1;
    e.shoot--;
    if (e.shoot <= 0 && target) {
      e.shoot = 130;
      this.shots.push({ kind: "laser", x: e.x + 6, y: e.y + 9, vx: 0, vy: 2.4, t: 0 });
    }
  }

  private updateBouncer(e: Enemy, target: Player | null): void {
    const sp = e.angry ? 0.92 : 0.4;
    if (e.rest === undefined) e.rest = 0;
    if (e.rest > 0) e.rest--;
    if (e.onGround && e.rest <= 0) {
      e.vy = -2.8;
      e.onGround = false;
    }
    e.vy = Math.min(4, e.vy + 0.22);
    if (target && e.t % 70 === 0) e.dir = target.x > e.x ? 1 : -1;
    const box = { x: e.x, y: e.y, vx: e.dir * sp, vy: e.vy };
    const res = this.moveBody(box, e.w, e.h);
    e.x = box.x;
    e.y = box.y;
    e.vy = box.vy;
    if (res.ground) {
      e.vy = 0;
      e.onGround = true;
      // It rests on the floor for a moment before the next bounce.
      if (e.rest <= 0) e.rest = 18;
    }
    if (res.wall) e.dir *= -1;
  }

  private updateHopper(e: Enemy, target: Player | null): void {
    e.vy = Math.min(4, e.vy + 0.24);
    if (e.onGround) {
      e.hop--;
      e.vx = 0;
      if (e.hop <= 0) {
        e.hop = 45;
        e.vy = -2.5;
        e.onGround = false;
        if (target) e.dir = target.x > e.x ? 1 : -1;
        e.vx = e.dir * (e.angry ? 0.84 : 0.52);
      }
    }
    const box = { x: e.x, y: e.y, vx: e.vx, vy: e.vy };
    const res = this.moveBody(box, e.w, e.h);
    e.x = box.x;
    e.y = box.y;
    e.vy = box.vy;
    if (res.ground) {
      e.vy = 0;
      e.onGround = true;
    }
    if (res.wall) e.dir *= -1;
  }

  private updateBoss(e: Enemy, target: Player | null): void {
    const sp = (e.hp === 3 ? 0.27 : e.hp === 2 ? 0.42 : 0.6) * (e.hurt > 0 ? 1.4 : 1);
    if (target) e.dir = target.x + 6 > e.x ? 1 : -1;
    e.vy = Math.min(4, e.vy + 0.2);
    if (e.onGround && e.t % (e.hp >= 2 ? 130 : 95) === 0) {
      e.vy = -4.4;
      e.onGround = false;
    }
    const box = { x: e.x, y: e.y, vx: e.dir * sp, vy: e.vy };
    const res = this.moveBody(box, e.w, e.h);
    e.x = box.x;
    e.y = box.y;
    e.vy = box.vy;
    e.onGround = res.ground || this.solidRect(e.x + 2, e.y + e.h, e.w - 4, 1);
    if (res.ground) e.vy = 0;
    if (res.wall) e.dir *= -1;

    e.shoot--;
    if (e.shoot <= 0 && target) {
      e.shoot = 85;
      this.shots.push({ kind: "bottle", x: e.x + (e.dir > 0 ? e.w : -6), y: e.y + 10, vx: e.dir * 2.2, vy: 0, t: 0 });
      this.sfx("boss");
    }
  }

  /** Long levels speed the music up. At three minutes the ghost arrives. */
  private updateTempo(): void {
    if (this.darkLeft > 0) {
      this.darkLeft--;
      if (this.darkLeft === 0) {
        this.setTempo(2);
        this.audio.music(this.data.boss ? "boss" : "game");
      }
    }
    if (this.ghostSpawned) return;
    if (this.levelTime >= TEMPO_1_TIME && this.tempo < 1.2) this.setTempo(1.2);
    if (this.levelTime >= TEMPO_2_TIME && this.tempo < 1.5) this.setTempo(1.5);
    if (this.ghostClock >= GHOST_TIME) {
      this.ghostSpawned = true;
      this.spawnGhost();
      this.audio.music("dark");
      this.darkLeft = DARK_TIME;
    }
  }

  private setTempo(rate: number): void {
    this.tempo = rate;
    this.audio.setRate(rate);
  }

  private spawnGhost(): void {
    this.enemies.push({
      kind: "zenchan", x: A.PLAY_X + A.PLAY_W / 2 - 7, y: A.PLAY_Y + 2,
      vx: 0, vy: 0, w: 14, h: 14,
      dir: 1, onGround: false, t: 0, frame: 0, angry: false, shoot: 9999,
      alive: true, boss: false, hp: 1, hurt: 0, hop: 0, turn: 0,
      ghost: true, moves: 0, axis: undefined, arriving: true,
    });
    this.pushPopup("THE GHOST!", A.SCREEN_W / 2, 58, "#b0c8ff");
    this.sfx("boss");
    this.shake = 4;
  }

  // A ghost that touches a dragon vanishes. The next one takes another full
  // three minutes to arrive.
  private banishGhost(): void {
    this.enemies = this.enemies.filter((e) => !e.ghost);
    this.ghostSpawned = false;
    this.ghostClock = 0;
    if (this.darkLeft > 0) {
      this.darkLeft = 0;
      this.audio.music(this.data.boss ? "boss" : "game");
    }
  }

  // The ghost floats out at the top and sits in the right corner for two
  // seconds. Then it follows the dragon as a rook does in chess: one straight
  // line at a time, never sideways and up together. It stops two seconds on
  // every line it reaches, and it doubles its speed after every third move.
  private updateGhost(e: Enemy): void {
    const sp = GHOST_SPEED * Math.min(8, 2 ** Math.floor((e.moves ?? 0) / 3));
    const left = A.PLAY_X + 1;
    const right = A.PLAY_X + A.PLAY_W - e.w - 1;
    const top = A.PLAY_Y + 1;
    const bottom = A.SCREEN_H - e.h - 1;
    // The first float out: from the top centre to the right corner.
    if (e.arriving) {
      if (e.x < right) {
        e.x = Math.min(right, e.x + GHOST_FLOAT);
        return;
      }
      e.arriving = false;
      e.hop = GHOST_SIT;
      return;
    }
    if (e.hop > 0) {
      e.hop--;
      return;
    }
    const target = this.nearestPlayer(e.x, e.y);
    if (!target) return;
    const dx = target.x + 8 - (e.x + 7);
    const dy = target.y + 8 - (e.y + 7);
    // Take the closest line that still needs a move.
    if (e.axis === undefined) e.axis = Math.abs(dx) <= Math.abs(dy) ? 0 : 1;
    // One line reached: it sits on it for two seconds, then takes the other.
    if (e.axis === 0 && Math.abs(dx) < 1) {
      e.x = clamp(target.x + 1, left, right);
      e.moves = (e.moves ?? 0) + 1;
      e.hop = GHOST_SIT;
      e.axis = 1;
      return;
    }
    if (e.axis === 1 && Math.abs(dy) < 1) {
      e.y = clamp(target.y + 1, top, bottom);
      e.moves = (e.moves ?? 0) + 1;
      e.hop = GHOST_SIT;
      e.axis = 0;
      return;
    }
    // Only one axis changes in a frame, so it can never move diagonally.
    if (e.axis === 0) {
      const next = clamp(e.x + Math.sign(dx) * sp, left, right);
      if (Math.abs(dx) <= Math.max(sp, 1) || next === e.x) {
        e.x = clamp(target.x + 8 - 7, left, right);
        e.moves = (e.moves ?? 0) + 1;
        e.hop = GHOST_SIT;
      } else {
        e.x = next;
      }
    } else {
      const next = clamp(e.y + Math.sign(dy) * sp, top, bottom);
      if (Math.abs(dy) <= Math.max(sp, 1) || next === e.y) {
        e.y = clamp(target.y + 8 - 7, top, bottom);
        e.moves = (e.moves ?? 0) + 1;
        e.hop = GHOST_SIT;
      } else {
        e.y = next;
      }
    }
  }

  private spawnSkel(): void {
    // It floats in from the top, the left side or the right side, at random.
    const w = 14;
    const h = 14;
    const edge = Math.floor(rnd() * 3);
    const fromTop = edge === 0;
    const x = fromTop
      ? A.PLAY_X + 8 + rnd() * (A.PLAY_W - 16 - w)
      : edge === 1 ? A.PLAY_X + 2 : A.PLAY_X + A.PLAY_W - w - 2;
    const y = fromTop
      ? A.PLAY_Y + 2
      : A.PLAY_Y + 24 + rnd() * (A.SCREEN_H - A.PLAY_Y - 64);
    this.enemies.push({
      kind: "zenchan", x, y, vx: 0, vy: 0, w, h, dir: 1,
      onGround: false, t: 0, frame: 0, angry: false, shoot: 0, alive: true,
      boss: false, hp: 99, hurt: 0, hop: 0, turn: 0,
      axis: fromTop ? 1 : 0, arriving: true, moves: 0,
    });
    this.pushPopup("SKEL-MONSTA", A.SCREEN_W / 2, 56, "#ff5a6e");
    this.sfx("hurry");
    this.skelSpawned = true;
  }

  // The skull floats in slowly and slides to the top right corner, then sits
  // there for two seconds. From then on it follows the dragon as a rook does
  // in chess: one straight line at a time, sideways or up and down, never both.
  private updateSkelEntity(skel: Enemy): void {
    skel.t++;
    skel.frame = Math.floor(skel.t / 8) % 2;
    const left = A.PLAY_X + 2;
    const right = A.PLAY_X + A.PLAY_W - skel.w - 2;
    const top = A.PLAY_Y + 2;
    const bottom = A.SCREEN_H - skel.h - 2;
    // Float out to the top right corner, first across, then up.
    if (skel.arriving) {
      const dx = right - skel.x;
      const dy = top - skel.y;
      if (Math.abs(dx) > 0.5) {
        skel.x = clamp(skel.x + Math.sign(dx) * Math.min(SKEL_SPEED, Math.abs(dx)), left, right);
      } else if (Math.abs(dy) > 0.5) {
        skel.y = clamp(skel.y + Math.sign(dy) * Math.min(SKEL_SPEED, Math.abs(dy)), top, bottom);
      } else {
        skel.arriving = false;
        skel.hop = SKEL_SIT;
      }
      return;
    }
    if (skel.hop > 0) {
      skel.hop--;
      return;
    }
    const target = this.nearestPlayer(skel.x, skel.y);
    if (!target) return;
    const dx = target.x + 1 - skel.x;
    const dy = target.y + 1 - skel.y;
    // It takes the closest line that still needs a move. A line it is already
    // on is skipped, so it never shakes on the spot.
    if (skel.axis === undefined) skel.axis = Math.abs(dx) <= Math.abs(dy) ? 0 : 1;
    if (skel.axis === 0 ? Math.abs(dx) < 0.5 : Math.abs(dy) < 0.5) {
      skel.axis = skel.axis === 0 ? 1 : 0;
    }
    // Only one axis moves, so it can never go diagonally.
    if (skel.axis === 0) {
      const next = clamp(skel.x + Math.sign(dx) * Math.min(SKEL_SPEED, Math.abs(dx)), left, right);
      if (next === skel.x) skel.axis = 1;
      else skel.x = next;
    } else {
      const next = clamp(skel.y + Math.sign(dy) * Math.min(SKEL_SPEED, Math.abs(dy)), top, bottom);
      if (next === skel.y) skel.axis = 0;
      else skel.y = next;
    }
  }

  // -------------------------------------------------------------------------
  // bubbles
  // -------------------------------------------------------------------------

  private updateBubbles(): void {
    for (const b of this.bubbles) {
      if (b.popped) continue;
      b.t++;
      if (b.travel > 0) {
        b.travel--;
        b.x += b.vx;
        // a bubble blown straight into the wall bursts, as in the arcade
        if (b.x < A.PLAY_X + 2 || b.x > A.PLAY_X + A.PLAY_W - 18) {
          // A wall stops the shot. The bubble stays whole and rises.
          b.x = clamp(b.x, A.PLAY_X + 2, A.PLAY_X + A.PLAY_W - 18);
          b.travel = 0;
        }
        if (b.travel === 0) b.vy = -0.35;
      } else {
        b.vy = -0.42;
        const nextY = b.y + b.vy;
        // Rising bubbles cannot pass through a platform. They slide along the
        // underside until they find a gap, then carry on up.
        const blocked = this.solidRect(b.x + 2, nextY + 2, 12, 2);
        if (blocked) {
          if (b.enemy) {
            // A trapped monster never rests in a ledge. It keeps one sideways
            // way until it finds a gap, and it forces its way up rather than
            // stay still for more than a second and a half.
            b.stuck = (b.stuck ?? 0) + 1;
            if (b.stuck > 90) {
              b.stuck = 0;
              b.y = nextY;
            } else {
              if (!b.slide) {
                let gap = 0;
                for (let d = 4; d <= 120; d += 4) {
                  const rx = b.x + d;
                  const lx = b.x - d;
                  if (rx + 16 <= A.PLAY_X + A.PLAY_W - 1 && !this.solidRect(rx + 2, nextY + 2, 12, 2)) { gap = 1; break; }
                  if (lx >= A.PLAY_X + 1 && !this.solidRect(lx + 2, nextY + 2, 12, 2)) { gap = -1; break; }
                }
                b.slide = gap || (b.x + 8 < A.PLAY_X + A.PLAY_W / 2 ? -1 : 1);
              }
              b.x += b.slide * 0.8;
              if (b.x <= A.PLAY_X + 1 || b.x >= A.PLAY_X + A.PLAY_W - 17) b.slide = -b.slide;
            }
          } else {
            let side = 0;
            for (let d = 4; d <= 120; d += 4) {
              const rx = b.x + d;
              const lx = b.x - d;
              if (rx + 16 <= A.PLAY_X + A.PLAY_W - 1 && !this.solidRect(rx + 2, nextY + 2, 12, 2)) { side = 1; break; }
              if (lx >= A.PLAY_X + 1 && !this.solidRect(lx + 2, nextY + 2, 12, 2)) { side = -1; break; }
            }
            b.x += side * 0.7;
          }
        } else {
          b.y = nextY;
          b.stuck = 0;
        }
        if (b.letter) {
          // Bonus letters leave only through a gap in the top platforms, then
          // loop back in through the bottom opening.
          if (b.y < A.PLAY_Y + 1) {
            b.y = A.SCREEN_H - 24;
            b.x = A.PLAY_X + A.PLAY_W / 2 - 8;
            b.vy = -0.4;
          }
        } else {
          if (!blocked && !b.enemy) {
            // Player bubbles drift toward the middle column while rising. A
            // trapped monster keeps its own way, so it never parks in a corner.
            const toward = A.PLAY_X + A.PLAY_W / 2 - 8;
            b.x += clamp(toward - b.x, -0.7, 0.7);
          }
          if (b.y < this.ceilingY) {
            b.y = this.ceilingY;
            b.vy = 0;
            if (b.enemy) {
              // A trapped monster never joins the foam cluster. It drifts
              // along the top line so the dragon can still reach it.
              b.slide = b.slide || (b.x + 8 < A.PLAY_X + A.PLAY_W / 2 ? 1 : -1);
              b.x += b.slide * 0.45;
              if (b.x <= A.PLAY_X + 1) b.slide = 1;
              if (b.x >= A.PLAY_X + A.PLAY_W - 17) b.slide = -1;
            } else {
              b.cluster = true;
            }
          }
        }
        b.x = clamp(b.x, A.PLAY_X + 1, A.PLAY_X + A.PLAY_W - 17);
      }

      // Trap monsters only while the bubble is still being blown forward.
      // Once it starts to float up it cannot catch anyone.
      if (b.travel > 0 && !b.enemy && !b.letter && !b.boss && !b.special) {
        for (const e of this.enemies) {
          if (!e.alive || e.hp === 99 || e.ghost) continue;
          if (e.boss) {
            if (overlap({ x: b.x + 1, y: b.y + 1, w: 14, h: 14 }, { x: e.x, y: e.y, w: e.w, h: e.h })) {
              e.alive = false;
              b.boss = e.hp;
              b.enemy = { kind: e.kind, angry: false };
              b.travel = 0;
              b.t = 0;
              b.look = LOOK_OF(b.owner);
              this.sfx("trap");
              this.shake = 5;
              break;
            }
            continue;
          }
          if (overlap({ x: b.x + 1, y: b.y + 1, w: 14, h: 14 }, { x: e.x, y: e.y, w: e.w, h: e.h })) {
            b.enemy = { kind: e.kind, angry: e.angry };
            b.travel = 0;
            b.t = 0;
            b.look = LOOK_OF(b.owner);
            b.vy = -0.5;
            e.alive = false;
            this.sfx("trap");
            break;
          }
        }
      }

      // A bubble never times out. Only the dragons' backs can burst one.
    }
    this.clusterCeilingBubbles();
    // Separate last, after every bubble has moved and gathered at the top, so
    // no bubble can ever rest on a dragon.
    this.separateBubbles();
    this.bubbles = this.bubbles.filter((b) => !b.popped);
  }

  // A bubble that touches a dragon slides off the body a little each frame
  // and keeps its own course. It is never moved to another place and never
  // stopped, so it cannot stick to the sprite.
  private slideBubbleOff(b: Bubble, p: Player): void {
    const body = { x: p.x + 2, y: p.y + 1, w: 12, h: 14 };
    const free = (x: number, y: number): boolean =>
      x >= A.PLAY_X + 1 &&
      x <= A.PLAY_X + A.PLAY_W - 17 &&
      y >= this.ceilingY &&
      y <= A.SCREEN_H - 18 &&
      !this.solidRect(x + 2, y + 2, 12, 12) &&
      !overlap({ x, y, w: 16, h: 16 }, body);
    // The short way out first: the side it is already on, then the other.
    const up = b.y + 8 <= p.y + 8 ? -1 : 1;
    const side = b.vx >= 0 ? 1 : -1;
    for (const s of [2, 4, 6]) {
      for (const step of [
        { x: 0, y: up * s },
        { x: 0, y: -up * s },
        { x: side * s, y: 0 },
      ]) {
        const x = b.x + step.x;
        const y = b.y + step.y;
        if (!free(x, y)) continue;
        b.x = x;
        b.y = y;
        return;
      }
    }
    // A small step is not enough in a tight corner: take the shortest way
    // fully out of the body in one move.
    const outs = [
      { x: body.x - (b.x + 16), y: 0 },
      { x: body.x + body.w - b.x, y: 0 },
      { x: 0, y: body.y - (b.y + 16) },
      { x: 0, y: body.y + body.h - b.y },
    ].sort((a, c) => Math.abs(a.x) + Math.abs(a.y) - (Math.abs(c.x) + Math.abs(c.y)));
    for (const o of outs) {
      const x = b.x + o.x;
      const y = b.y + o.y;
      if (!free(x, y)) continue;
      b.x = x;
      b.y = y;
      return;
    }
    // Boxed in on every side: it keeps its course and passes through.
  }

  // Nothing may leave a bubble inside a dragon. Bonus letters are exempt: the
  // dragon has to touch them to collect them.
  private separateBubbles(): void {
    for (const b of this.bubbles) {
      if (b.popped || b.letter) continue;
      for (const p of this.players) {
        if (!p.alive) continue;
        // A bubble that was just blown forward is still leaving the mouth.
        if (b.travel > 0 && b.vx !== 0) {
          const away = b.vx > 0 ? b.x + 8 >= p.x + 8 : b.x + 8 <= p.x + 8;
          if (away) continue;
        }
        if (overlap({ x: b.x, y: b.y, w: 16, h: 16 }, { x: p.x + 2, y: p.y + 1, w: 12, h: 14 })) {
          this.slideBubbleOff(b, p);
        }
      }
    }
  }

  // Player bubbles gather at the top centre and stay together like a cluster
  // of soap bubbles: packed side by side, each one jostling a little.
  private clusterCeilingBubbles(): void {
    const top = this.bubbles.filter(
      (b) => !b.popped && !b.letter && !b.enemy && b.cluster,
    );
    if (!top.length) return;
    top.sort((a, b) => a.t - b.t);
    const cx = A.PLAY_X + A.PLAY_W / 2 - 8;
    top.forEach((b, i) => {
      const row = Math.floor(i / 3);
      const col = i % 3;
      // 15 px of pitch on a 16 px bubble: the group merges by about 5%.
      const tx = cx + (col - 1) * 15 + Math.sin(this.time * 1.6 + i * 1.7);
      const ty = this.ceilingY + row * 15 + Math.cos(this.time * 1.3 + i * 2.1);
      b.x += clamp(tx - b.x, -1.5, 1.5);
      b.y += clamp(Math.max(this.ceilingY, ty) - b.y, -1.5, 1.5);
      b.vx = 0;
      b.vy = 0;
    });
  }

  // Only the bubble the back touches bursts. Four trapped monsters popped in
  // quick succession still earn the giant fruit.
  private popBubble(b: Bubble, owner: number, player?: Player): void {
    if (b.popped) return;
    b.popped = true;
    this.burst(b.x + 8, b.y + 8, LOOK_COLOR[b.look]);
    let points = 100;
    let label = "100";
    if (b.enemy) {
      this.trapCombo = this.trapComboTimer > 0 ? this.trapCombo + 1 : 1;
      this.trapComboTimer = 120;
      const n = this.trapCombo;
      // The monster itself flies out blue and spinning, then comes down as
      // fruit, candy or a pastry. Nothing else drops from a defeat.
      this.spawnFlyingEnemy(b.enemy.kind, b.enemy.angry, b.x + 2, b.y + 2, FRUIT_POINTS[Math.min(n - 1, FRUIT_POINTS.length - 1)]);
      points = 1000 * Math.pow(2, Math.min(n - 1, 6));
      label = `${points}`;
      this.sfx("kill");
      this.shake = Math.min(8, 2 + n);
    }
    this.addScore(owner, points, b.x + 8, b.y - 2, label);
    if (player) this.sfx("pop");
    if (b.boss) this.onBossBubbled(b.boss, owner);
    this.bubbles = this.bubbles.filter((x) => !x.popped);
  }

  private onBossBubbled(hp: number, owner: number): void {
    if (hp > 1) {
      this.spawnBoss(hp - 1);
      const boss = this.enemies[this.enemies.length - 1];
      if (boss) boss.hurt = 90;
      this.addScore(owner, 30000, A.SCREEN_W / 2, 70, "30000");
      this.pushPopup("SUPER DRUNK IS ANGRY!", A.SCREEN_W / 2, 90, "#ffd23f");
      this.sfx("bossHit");
      this.shake = 7;
    } else {
      this.addScore(owner, 100000, A.SCREEN_W / 2, 70, "100000");
      this.finishBoss();
    }
  }

  private finishBoss(): void {
    this.enemies = [];
    this.bubbles = [];
    this.shots = [];
    this.audio.music("none");
    this.sfx("extend");
    this.mode = "ending";
    this.modeTimer = 0;
    for (let i = 0; i < 26; i++) {
      this.burst(rnd() * A.SCREEN_W, rnd() * A.SCREEN_H, ["#5cff5c", "#46d8ff", "#ffd23f", "#ff7ab0"][i % 4]);
    }
  }

  // -------------------------------------------------------------------------
  // drops, items, letters
  // -------------------------------------------------------------------------

  // A defeated monster in the air: same sprite, blue and spinning. It flies
  // across the screen for a while, then comes down as food.
  private spawnFlyingEnemy(kind: A.EnemyKind, angry: boolean, x: number, y: number, points: number): void {
    this.drops.push({
      kind: "banana",
      x: clamp(x, A.PLAY_X + 2, A.PLAY_X + A.PLAY_W - 18),
      y: clamp(y, A.PLAY_Y + 2, A.SCREEN_H - 24),
      vx: (rnd() < 0.5 ? -1 : 1) * (0.8 + rnd() * 0.6),
      vy: -1.9 - rnd() * 0.5,
      t: 0,
      landed: false,
      points,
      fly: { kind, angry },
      flyT: 0,
      flyMin: 160 + Math.floor(rnd() * 80),
    });
  }

  private landDrop(d: Drop): void {
    d.vy = 0;
    d.vx = 0;
    if (d.fly) {
      d.fly = undefined;
      d.kind = LAND_FOOD[Math.floor(rnd() * LAND_FOOD.length)];
      this.sparkle(d.x + 8, d.y + 8);
      this.sfx("fruit");
    }
    d.landed = true;
    d.t = 0;
  }

  // Where a falling item can come to rest. The centre of the floor is open,
  // so look to the sides for a real surface.
  private landingSpot(x: number): { x: number; y: number } {
    const lo = A.PLAY_X + 2;
    const hi = A.PLAY_X + A.PLAY_W - 18;
    let bestX = clamp(x, lo, hi);
    let surf = this.lowestSurface(bestX);
    for (let off = 8; off <= 72 && surf >= A.SCREEN_H; off += 8) {
      for (const cx of [clamp(x - off, lo, hi), clamp(x + off, lo, hi)]) {
        const s = this.lowestSurface(cx);
        if (s < A.SCREEN_H) {
          bestX = cx;
          surf = s;
          break;
        }
      }
    }
    return { x: bestX, y: surf >= A.SCREEN_H ? A.SCREEN_H - 16 : surf - 14 };
  }

  private lowestSurface(x: number): number {
    let bottom = -1;
    for (let y = A.SCREEN_H - 1; y >= A.PLAY_Y; y--) {
      if (this.solidRect(x, y, 14, 1)) { bottom = y; break; }
    }
    if (bottom < 0) return A.SCREEN_H;
    // climb to the top face of that lowest block
    while (bottom > A.PLAY_Y && this.solidRect(x, bottom - 1, 14, 1)) bottom--;
    return bottom;
  }

  // A level needs a way in and a way out for the letter bubbles: a free run
  // in the floor and a free column through the top platform rows.
  private hasExits(): boolean {
    let bottom = false;
    for (const row of [23, 24]) {
      for (let x = 0; x + 1 < A.COLS; x++) {
        if (!this.data.solids.has(row * A.COLS + x) && !this.data.solids.has(row * A.COLS + x + 1)) {
          bottom = true;
          break;
        }
      }
    }
    if (!bottom) return false;
    for (let x = 0; x + 1 < A.COLS; x++) {
      let free = true;
      for (let y = 0; y <= 5 && free; y++) {
        if (this.data.solids.has(y * A.COLS + x) || this.data.solids.has(y * A.COLS + x + 1)) free = false;
      }
      if (free) return true;
    }
    return false;
  }

  // No items fall from the sky. Letter bubbles still come in through the
  // bottom opening.
  private updateLetters(): void {
    this.letterTimer += 1 / 60;
    // At most three letter bubbles in a level, well spaced out.
    if (this.letterTimer > 22 && this.lettersSpawned < 3 && this.hasExits() && this.bubbles.filter((b) => b.letter).length < 1) {
      this.letterTimer = 0;
      const char = EXTEND_WORD[this.lettersSpawned];
      const colors: A.BubbleLook[] = ["red", "bolt", "green"];
      const x = A.PLAY_X + A.PLAY_W / 2 - 8;
      this.bubbles.push({
        x, y: A.SCREEN_H - 24, vx: 0, vy: -0.4, t: 0, travel: 0,
        look: colors[this.lettersSpawned % colors.length], owner: 0, letter: char, popped: false,
      });
      this.lettersSpawned++;
    }
  }

  private collectDrop(d: Drop, p: Player): void {
    this.addScore(p.index, d.points, d.x + 8, d.y - 2, `+${d.points}`);
    this.sfx(d.points >= 500 ? "fruit" : "item");
    this.sparkle(d.x + 8, d.y + 8);
  }

  private gotLetter(char: string, p: Player): void {
    this.letters = Math.min(EXTEND_WORD.length, this.letters + 1);
    this.sfx("extend");
    this.pushPopup(char, p.x + 8, p.y - 6, "#ffffff");
    if (this.letters >= EXTEND_WORD.length) {
      this.letters = 0;
      p.lives++;
      this.sfx("oneUp");
      this.pushPopup("EXTEND!", A.SCREEN_W / 2, 60, "#7fe8ff");
      this.shake = 3;
    }
  }

  private updateShots(): void {
    for (const s of this.shots) {
      s.t++;
      s.x += s.vx;
      s.y += s.vy;
      if (s.kind === "fire" || s.kind === "laser") s.y += Math.sin(s.t / 8) * 0.2;
      if (!s.friendly && this.solidRect(s.x + 2, s.y + 2, 8, 8) && s.t > 2) {
        s.t = -1;
        this.burst(s.x + 4, s.y + 4, "#ffb03a");
      }
      if (s.friendly) {
        for (const e of this.enemies) {
          if (!e.alive || e.ghost || e.hp === 99) continue;
          if (overlap({ x: s.x, y: s.y, w: 9, h: 9 }, { x: e.x, y: e.y, w: e.w, h: e.h })) {
            this.burst(e.x + 7, e.y + 7, "#ffb03a");
            if (e.boss) {
              e.hurt = 30;
            } else {
              e.alive = false;
              this.spawnFlyingEnemy(e.kind, e.angry, e.x, e.y, 1000);
              this.addScore(s.owner ?? 0, 1000, e.x + 7, e.y - 2, "1000");
            }
            this.sfx("kill");
            s.t = -1;
            break;
          }
        }
      }
      if (s.x < 0 || s.x > A.SCREEN_W || s.y < 0 || s.y > A.SCREEN_H) s.t = -1;
    }
    this.shots = this.shots.filter((s) => s.t >= 0 && s.t < 400);
  }

  // -------------------------------------------------------------------------
  // effects
  // -------------------------------------------------------------------------

  private burst(x: number, y: number, color: string): void {
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2;
      const sp = 0.5 + rnd() * 1.8;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.4,
        life: 18 + Math.floor(rnd() * 14), max: 32, color,
        size: rnd() < 0.4 ? 2 : 1, grav: 0.04,
      });
    }
  }

  private dust(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (rnd() - 0.5) * 8, y: y - rnd() * 3,
        vx: (rnd() - 0.5) * 1.2, vy: -rnd() * 0.6,
        life: 10 + Math.floor(rnd() * 10), max: 20, color, size: 1, grav: 0.02,
      });
    }
  }

  private sparkle(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.particles.push({
        x, y, vx: Math.cos(a) * 1.1, vy: Math.sin(a) * 1.1,
        life: 16, max: 16, color: "#ffffff", size: 1, grav: 0,
      });
    }
  }

  private completeRound(): void {
    if (this.mode !== "play" || this.cleared) return;
    // No pause card: the level number stays in the corner and the dragon can
    // still move and collect drops while the next level is prepared.
    this.cleared = true;
    this.clearTimer = CLEAR_TIME;
    this.darkLeft = 0;
    this.audio.setRate(1);
    this.sfx("clear");
    this.audio.music("clear");
    // Leftover bubbles pop. A trapped monster leaves as a blue spinner.
    for (const b of this.bubbles) {
      if (b.popped) continue;
      b.popped = true;
      if (b.enemy) this.spawnFlyingEnemy(b.enemy.kind, b.enemy.angry, b.x, b.y, 700);
      else this.burst(b.x + 8, b.y + 8, LOOK_COLOR[b.look]);
    }
    this.bubbles = [];
    this.shots = [];
    this.shake = 4;
  }

  /** A balloon picks the dragon up and the screen scrolls to the next level. */
  private startAscent(): void {
    this.cleared = false;
    if (this.round >= LAST_ROUND) {
      this.mode = "ending";
      this.modeTimer = 0;
      return;
    }
    this.oldData = this.data;
    this.round += 1;
    this.data = getRound(this.round);
    this.ascentFrom = this.players.map((p) => ({ x: p.x, y: p.y }));
    this.ascentT = 0;
    this.mode = "ascent";
    this.modeTimer = 0;
    this.bubbles = [];
    this.shots = [];
    this.enemies = [];
    // The music keeps playing through the ride to the next level.
  }

  private stepAscent(): void {
    this.ascentT++;
    if (this.ascentT >= ASCENT_TIME) {
      this.beginRound(this.round, true);
    }
  }

  private ascentEase(): number {
    const t = Math.min(1, this.ascentT / ASCENT_TIME);
    return t * t * (3 - 2 * t);
  }

  private renderAscent(): void {
    const g = this.g;
    const next = this.data;
    const t = this.ascentEase();
    const scroll = Math.round(A.PLAY_H * t);
    g.save();
    g.beginPath();
    g.rect(A.PLAY_X, A.PLAY_Y, A.PLAY_W, A.PLAY_H);
    g.clip();
    if (this.oldData) {
      this.data = this.oldData;
      g.save();
      g.translate(0, -scroll);
      this.renderRound();
      g.restore();
    }
    this.data = next;
    g.save();
    g.translate(0, A.PLAY_H - scroll);
    this.renderRound();
    g.restore();

    // Each dragon rides in a bubble and lands on its own spawn spot exactly
    // as the new level settles into the frame.
    for (const p of this.players) {
      const from = this.ascentFrom[p.index] ?? { x: p.x, y: p.y };
      const s = PLAYER_SPAWN[p.index];
      const tx = A.PLAY_X + s[0] * A.TILE;
      const ty = A.PLAY_Y + s[1] * A.TILE - 16;
      const x = from.x + (tx - from.x) * t;
      const y = from.y + (ty - from.y) * t - Math.sin(Math.PI * t) * 40;
      g.drawImage(A.bubbleSprite("white", Math.floor(this.time * 6) % 2), Math.round(x) - 2, Math.round(y) - 2, 20, 20);
      g.drawImage(A.playerSprite(p.who, "walk0"), Math.round(x), Math.round(y));
    }
    g.restore();
    this.data = next;
  }

  // -------------------------------------------------------------------------
  // render
  // -------------------------------------------------------------------------

  private render(): void {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = "#000000";
    g.fillRect(0, 0, A.SCREEN_W, A.SCREEN_H);

    if (this.mode === "title") {
      this.renderTitle();
      return;
    }
    if (this.mode === "ending") {
      this.renderEnding();
      return;
    }

    const sx = this.shake > 0 ? Math.round((rnd() - 0.5) * this.shake) : 0;
    const sy = this.shake > 0 ? Math.round((rnd() - 0.5) * this.shake) : 0;
    g.save();
    g.translate(sx, sy);

    if (this.mode === "ascent") {
      this.renderAscent();
    } else {
      this.renderRound();
      this.renderDrops();
      this.renderEnemies();
      this.renderPlayers();
      // Bubbles float over the dragons, so a front touch never hides them.
      this.renderBubbles();
      this.renderShots();
    }
    this.renderParticles();
    this.renderPopups();

    g.restore();

    this.renderHud();
    this.renderBanner();
    this.renderOverlays();
  }

  private renderRound(): void {
    const g = this.g;
    const scheme = this.data.scheme;
    g.fillStyle = "#03030a";
    g.fillRect(A.PLAY_X, A.PLAY_Y, A.PLAY_W, A.PLAY_H);
    // faint cabinet texture
    g.fillStyle = "#070716";
    for (let y = A.PLAY_Y; y < A.SCREEN_H; y += 16) {
      for (let x = A.PLAY_X; x < A.PLAY_X + A.PLAY_W; x += 16) {
        if (((x / 16) | 0) % 3 === ((y / 16) | 0) % 3) g.fillRect(x + 6, y + 6, 2, 2);
      }
    }
    A.drawBlocks(g, this.data.blocks, scheme);
    for (const [x, y, w] of this.data.runs) {
      A.drawPlatform(g, A.PLAY_X + x * A.TILE, A.PLAY_Y + y * A.TILE, w * A.TILE, scheme, true, true);
    }
    A.drawWall(g, scheme, "left");
    A.drawWall(g, scheme, "right");
    this.renderRoundBadge();
    this.renderLives();
    this.renderExtend();
  }

  private renderRoundBadge(): void {
    const g = this.g;
    g.fillStyle = "#000000";
    g.fillRect(1, A.PLAY_Y + 1, 14, 14);
    g.fillStyle = "#08304a";
    g.fillRect(2, A.PLAY_Y + 2, 12, 12);
    g.fillStyle = "#0d5a7a";
    g.fillRect(3, A.PLAY_Y + 3, 10, 10);
    g.fillStyle = "#000000";
    g.fillRect(4, A.PLAY_Y + 4, 8, 8);
    A.drawText(g, String(this.round), 8, A.PLAY_Y + 5, "#7fe8ff", { align: "center" });
  }

  private renderLives(): void {
    const g = this.g;
    const groups: Array<{ who: "bub" | "bob"; lives: number; x: number }> = [];
    for (const p of this.players) {
      groups.push({
        who: p.who,
        lives: Math.max(0, p.lives),
        x: p.index === 0 ? 3 : A.SCREEN_W - 13,
      });
    }
    for (const grp of groups) {
      const icon = A.drawLifeIcon(grp.who);
      for (let i = 0; i < Math.min(3, grp.lives); i++) {
        g.drawImage(icon, grp.x, A.SCREEN_H - 12 - i * 11, 10, 10);
      }
    }
  }

  private renderExtend(): void {
    if (this.letters <= 0) return;
    const g = this.g;
    const word = EXTEND_WORD;
    for (let i = 0; i < word.length; i++) {
      const got = i < this.letters;
      A.drawText(g, word[i], 5, 50 + i * 9, got ? "#7cff8a" : "#20305a");
    }
  }

  private renderBubbles(): void {
    const g = this.g;
    // The top cluster reads as one mass of soap foam: a pale body behind the
    // bubbles, so the spaces between them look filled with foam.
    const foam = this.bubbles.filter((b) => !b.popped && b.cluster && !b.enemy);
    if (foam.length > 1) {
      // One pale disc per bubble, filled as a single path so the discs melt
      // into a lobed foam body instead of a box. A darker copy just below
      // gives the mass some roundness.
      g.beginPath();
      for (const b of foam) {
        const cx = Math.round(b.x) + 8;
        const cy = Math.round(b.y) + 10;
        g.moveTo(cx + 9, cy);
        g.arc(cx, cy, 10.5, 0, Math.PI * 2);
      }
      g.globalAlpha = 0.3;
      g.fillStyle = "#b9d4f5";
      g.fill();
      g.beginPath();
      for (const b of foam) {
        const cx = Math.round(b.x) + 8;
        const cy = Math.round(b.y) + 8;
        g.moveTo(cx + 9, cy);
        g.arc(cx, cy, 10.5, 0, Math.PI * 2);
      }
      g.globalAlpha = 0.62;
      g.fillStyle = "#eef6ff";
      g.fill();
      g.globalAlpha = 1;
    }
    for (const b of this.bubbles) {
      if (b.popped) continue;
      const size = b.boss ? 24 : 16;
      const pos = b.boss ? 4 : 0;
      if (b.enemy) {
        const angry = b.enemy.angry;
        const spr = A.enemySprite(b.enemy.kind, Math.floor(this.time * 8) % 2, angry);
        g.drawImage(spr, Math.round(b.x + 3), Math.round(b.y + 3), 10, 10);
      }
      const spr = A.bubbleSprite(b.look, Math.floor(this.time * 6) % 2);
      if (b.cluster && !b.enemy) {
        // Soap bubbles in a bath: the sizes differ a little and the film
        // carries a pale hint of colour on the far side.
        const z = 15 + (Math.floor(b.t / 90) % 3);
        const off = (16 - z) / 2;
        g.drawImage(spr, Math.round(b.x) + off, Math.round(b.y) + off, z, z);
        g.fillStyle = b.look === "blue" ? "#ffd9f2" : "#d9f0ff";
        g.fillRect(Math.round(b.x) + 10, Math.round(b.y) + 12, 3, 1);
        continue;
      }
      g.drawImage(spr, Math.round(b.x - pos), Math.round(b.y - pos), size, size);
      if (b.letter) {
        A.drawText(g, b.letter, Math.round(b.x + 8), Math.round(b.y + 5), "#ffffff", {
          align: "center", shadow: "#405070",
        });
      }
    }
  }

  private renderEnemies(): void {
    const g = this.g;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.ghost) {
        g.drawImage(A.ghostSprite(e.frame), Math.round(e.x), Math.round(e.y));
        continue;
      }
      if (e.hp === 99) {
        g.drawImage(A.skelMonstaSprite(e.frame), Math.round(e.x), Math.round(e.y));
        continue;
      }
      if (e.boss) {
        g.drawImage(A.bossSprite(e.frame, e.hurt > 0), Math.round(e.x - 2), Math.round(e.y - 3));
        continue;
      }
      let spr = A.enemySprite(e.kind, e.frame, e.angry);
      if (e.hurt > 0) spr = A.enemySprite(e.kind, e.frame, true);
      if (e.kind === "drunk" && (e.sleep ?? 0) > 0) {
        // Fallen over on its side, with sleepy marks above it.
        g.save();
        g.translate(Math.round(e.x) + 7, Math.round(e.y) + 8);
        g.rotate(e.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
        g.drawImage(spr, -8, -8);
        g.restore();
        const zx = Math.round(e.x) + 7;
        const zy = Math.max(A.PLAY_Y + 9, Math.round(e.y) - 2);
        const bob = Math.floor(this.time * 2) % 2;
        A.drawText(g, "z", zx - 6, zy + 6 + bob, "#cfe6ff", { shadow: "#20305a" });
        A.drawText(g, "Z", zx - 1, zy, "#ffffff", { scale: 2, shadow: "#20305a" });
        A.drawText(g, "z", zx + 10, zy + 7 + bob, "#cfe6ff", { shadow: "#20305a" });
        continue;
      }
      g.save();
      if (e.dir < 0) {
        g.translate(Math.round(e.x) * 2 + 16, 0);
        g.scale(-1, 1);
      }
      g.drawImage(spr, Math.round(e.x), Math.round(e.y));
      g.restore();
    }
  }

  private renderPlayers(): void {
    const g = this.g;
    for (const p of this.players) {
      if (!p.alive) {
        if (p.deathTimer > 0) {
          // Spins in place and shrinks like a balloon about to burst.
          const k = p.deathTimer < 14 ? 0.2 + 0.8 * (p.deathTimer / 14) : 1;
          g.save();
          g.translate(Math.round(p.x) + 8, Math.round(p.y) + 8);
          g.rotate(p.deathTimer * 0.13);
          g.scale(k, k);
          g.drawImage(A.playerSprite(p.who, "dead"), -8, -8);
          g.restore();
        }
        continue;
      }
      if (p.invuln > 0 && Math.floor(this.time * 20) % 2 === 0 && p.invuln < 100) continue;
      const spr = A.playerSprite(p.who, p.pose);
      g.save();
      if (p.dir < 0) {
        g.translate(Math.round(p.x) * 2 + 16, 0);
        g.scale(-1, 1);
      }
      g.drawImage(spr, Math.round(p.x), Math.round(p.y));
      g.restore();
    }
  }

  private renderDrops(): void {
    const g = this.g;
    for (const d of this.drops) {
      if (d.landed && d.t > 60 * 12 && Math.floor(this.time * 12) % 2 === 0) continue;
      if (d.fly) {
        // Blue and spinning as it flies.
        const spr = A.enemySpriteBlue(d.fly.kind, Math.floor(this.time * 12) % 2, d.fly.angry);
        g.save();
        g.translate(Math.round(d.x) + 8, Math.round(d.y) + 8);
        g.rotate(d.t * 0.11);
        g.drawImage(spr, -8, -8);
        g.restore();
        continue;
      }
      const frame = Math.floor(this.time * 5) % 2;
      g.drawImage(A.itemSprite(d.kind, frame), Math.round(d.x), Math.round(d.y));
    }
  }

  private renderShots(): void {
    const g = this.g;
    for (const s of this.shots) {
      const x = Math.round(s.x);
      const y = Math.round(s.y);
      if (s.kind === "rock") {
        g.fillStyle = "#8a4a1a";
        g.fillRect(x + 1, y + 1, 7, 7);
        g.fillStyle = "#c98a52";
        g.fillRect(x + 2, y + 2, 4, 4);
        g.fillStyle = "#3a1a08";
        g.fillRect(x + 3, y + 3, 2, 2);
      } else if (s.kind === "bottle") {
        g.fillStyle = "#8a2bbf";
        g.fillRect(x + 2, y + 2, 4, 6);
        g.fillStyle = "#c98fff";
        g.fillRect(x + 3, y + 1, 2, 2);
        g.fillStyle = "#ffffff";
        g.fillRect(x + 3, y + 4, 1, 2);
      } else if (s.kind === "fire") {
        g.fillStyle = "#ff9c1a";
        g.fillRect(x + 1, y + 1, 6, 6);
        g.fillStyle = "#ffe23f";
        g.fillRect(x + 2, y + 2, 3, 3);
      } else if (s.kind === "flame") {
        g.fillStyle = "#ff7a1a";
        g.fillRect(x + 1, y + 1, 7, 7);
        g.fillStyle = "#ffd23f";
        g.fillRect(x + 2, y + 2, 5, 5);
        g.fillStyle = "#ffffff";
        g.fillRect(x + 3, y + 3, 3, 3);
        g.fillStyle = "#ff5a1a";
        g.fillRect(x, y + 2, 1, 5);
        g.fillRect(x + 8, y + 2, 1, 5);
      } else {
        g.fillStyle = "#ff3355";
        g.fillRect(x + 3, y, 2, 8);
        g.fillStyle = "#ffffff";
        g.fillRect(x + 3, y + 2, 1, 3);
      }
    }
  }

  private renderParticles(): void {
    const g = this.g;
    for (const p of this.particles) {
      g.globalAlpha = Math.min(1, p.life / 12);
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    g.globalAlpha = 1;
  }

  private renderPopups(): void {
    const g = this.g;
    for (const p of this.popups) {
      if (p.life < 8 && Math.floor(p.life / 2) % 2 === 0) continue;
      A.drawText(g, p.text, Math.round(p.x), Math.round(p.y), p.color, {
        align: "center", shadow: "#101020",
      });
    }
  }

  private renderHud(): void {
    const g = this.g;
    A.drawHudBar(g);
    const p1 = this.players[0];
    A.drawText(g, "1UP", 27, 0, "#3dff55", { align: "center" });
    if (p1) A.drawText(g, String(p1.score), 27, 8, "#ffffff", { align: "center" });
    A.drawText(g, "HIGH SCORE", 128, 0, "#ff3b4b", { align: "center" });
    A.drawText(g, String(this.highScore), 128, 8, "#ffffff", { align: "center" });
    if (this.players.length > 1) {
      const p2 = this.players[1];
      A.drawText(g, "2UP", 229, 0, "#35c9ff", { align: "center" });
      A.drawText(g, String(p2.score), 229, 8, "#ffffff", { align: "center" });
    }
    // divider sparks
    g.fillStyle = "#1a2a55";
    g.fillRect(0, A.HUD_H - 1, A.SCREEN_W, 1);
    if (this.audio.muted) {
      A.drawText(g, "M", 251, 1, "#7f8fbf", { align: "right" });
    }
  }

  private renderBanner(): void {
    if (this.bannerTimer <= 0) return;
    if (this.mode === "intro" || this.mode === "gameover" || this.mode === "ascent") return;
    const g = this.g;
    const txt = this.banner;
    const y = 30;
    const w = Math.min(A.SCREEN_W - 24, A.textWidth(txt) + 16);
    const alpha = this.bannerTimer > 20 ? 0.75 : (this.bannerTimer / 20) * 0.75;
    g.globalAlpha = alpha;
    g.fillStyle = "#04040e";
    g.fillRect((A.SCREEN_W - w) / 2, y - 4, w, 15);
    g.fillStyle = "#2a3f80";
    g.fillRect((A.SCREEN_W - w) / 2, y - 4, w, 1);
    g.fillRect((A.SCREEN_W - w) / 2, y + 10, w, 1);
    g.globalAlpha = 1;
    A.drawText(g, txt, A.SCREEN_W / 2, y, "#ffe26a", { align: "center", shadow: "#5a2a00" });
  }

  private renderOverlays(): void {
    const g = this.g;
    if (this.mode === "intro") {
      g.fillStyle = "rgba(0,0,0,0.6)";
      g.fillRect(A.PLAY_X, A.PLAY_Y, A.PLAY_W, A.PLAY_H);
      const cardX = A.PLAY_X + 18;
      const cardW = A.PLAY_W - 36;
      const cardH = this.numPlayers === 2 ? 96 : 68;
      g.fillStyle = "rgba(4,8,22,0.94)";
      g.fillRect(cardX, 68, cardW, cardH);
      g.fillStyle = "#1f3b7a";
      g.fillRect(cardX, 68, cardW, 1);
      g.fillRect(cardX, 67 + cardH, cardW, 1);
      g.fillRect(cardX, 68, 1, cardH);
      g.fillRect(cardX + cardW - 1, 68, 1, cardH);
      g.fillStyle = "#0f1b3a";
      g.fillRect(cardX + 2, 70, cardW - 4, 1);
      A.drawText(g, `ROUND ${this.round}`, A.SCREEN_W / 2, 76, "#ffffff", {
        scale: 2, align: "center", outline: "#0a1a40", shadow: "#3b0a30",
      });
      const name = this.data.boss ? "SUPER DRUNK" : ROUND_NAMES[(this.round - 1) % ROUND_NAMES.length] ?? "BUBBLE TIDE";
      A.drawText(g, name, A.SCREEN_W / 2, 98, "#7fe8ff", { align: "center", shadow: "#123" });
      if (Math.floor(this.modeTimer / 16) % 2 === 0) {
        A.drawText(g, "READY?", A.SCREEN_W / 2, 116, "#ffd23f", { align: "center", scale: 2, shadow: "#5a3a00" });
      }
      if (this.numPlayers === 2) {
        A.drawText(g, "BUB", 88, 144, "#3dff55", { align: "center" });
        A.drawText(g, "BOB", 168, 144, "#35c9ff", { align: "center" });
        A.drawText(g, "1UP", 88, 153, "#ffffff", { align: "center" });
        A.drawText(g, "2UP", 168, 153, "#ffffff", { align: "center" });
      }
    } else if (this.mode === "gameover") {
      g.fillStyle = "rgba(0,0,0,0.78)";
      g.fillRect(0, 0, A.SCREEN_W, A.SCREEN_H);
      A.drawText(g, "GAME OVER", A.SCREEN_W / 2, 70, "#ff3b4b", {
        scale: 3, align: "center", outline: "#2a0000", shadow: "#5a0a10",
      });
      A.drawText(g, `SCORE ${this.bestScore()}`, A.SCREEN_W / 2, 106, "#ffffff", { align: "center" });
      A.drawText(g, `HIGH SCORE ${this.highScore}`, A.SCREEN_W / 2, 120, "#7fe8ff", { align: "center" });
      if (Math.floor(this.modeTimer / 30) % 2 === 0) {
        A.drawText(g, "PUSH ENTER", A.SCREEN_W / 2, 152, "#ffd23f", { align: "center" });
      }
      A.drawText(g, "THANK YOU FOR PLAYING", A.SCREEN_W / 2, 186, "#5f6f9f", { align: "center" });
      g.drawImage(A.playerSprite("bub", "happy"), 84, 164);
      g.drawImage(A.playerSprite("bob", "happy"), 156, 164);
    }
    if (this.paused) {
      g.fillStyle = "rgba(0,0,0,0.72)";
      g.fillRect(0, 0, A.SCREEN_W, A.SCREEN_H);
      A.drawText(g, "PAUSED", A.SCREEN_W / 2, 92, "#ffffff", { scale: 2, align: "center", shadow: "#334" });
      A.drawText(g, "PRESS P TO RESUME", A.SCREEN_W / 2, 118, "#7fe8ff", { align: "center" });
    }
  }

  private bestScore(): number {
    return Math.max(...this.players.map((p) => p.score), 0);
  }

  private renderTitle(): void {
    const g = this.g;
    g.fillStyle = "#000000";
    g.fillRect(0, 0, A.SCREEN_W, A.SCREEN_H);
    // bubble-field backdrop, drawn on the pixel grid
    for (const b of this.titleBubbles) {
      const cx = Math.round(b.x);
      const cy = Math.round(b.y);
      const r = b.r;
      g.fillStyle = b.color;
      g.globalAlpha = 0.16;
      for (let yy = -r; yy <= r; yy++) {
        for (let xx = -r; xx <= r; xx++) {
          const d = Math.sqrt(xx * xx + yy * yy);
          if (d <= r && d > r - 1.15) g.fillRect(cx + xx, cy + yy, 1, 1);
        }
      }
      g.globalAlpha = 0.32;
      g.fillStyle = "#ffffff";
      g.fillRect(cx - Math.max(1, Math.floor(r * 0.45)), cy - Math.max(1, Math.floor(r * 0.55)), 1, 1);
      g.globalAlpha = 1;
    }
    A.drawTitleLogo(g, this.time * 1000);

    // dragons idling at the base
    g.drawImage(A.playerSprite("bub", Math.floor(this.time * 3) % 2 === 0 ? "walk0" : "walk1", false), 28, 168);
    g.save();
    g.translate((A.SCREEN_W - 44) * 2 + 16, 0);
    g.scale(-1, 1);
    g.drawImage(A.playerSprite("bob", Math.floor(this.time * 3 + 1) % 2 === 0 ? "walk0" : "walk1", false), A.SCREEN_W - 44, 168);
    g.restore();

    const sel1 = this.selected === 1;
    A.drawText(g, sel1 ? "> 1 PLAYER <" : "  1 PLAYER  ", 128, 116, sel1 ? "#ffffff" : "#5f6f9f", {
      align: "center", shadow: sel1 ? "#2b3f80" : undefined,
    });
    const sel2 = this.selected === 2;
    A.drawText(g, sel2 ? "> 2 PLAYERS <" : "  2 PLAYERS  ", 128, 128, sel2 ? "#ffffff" : "#5f6f9f", {
      align: "center", shadow: sel2 ? "#2b3f80" : undefined,
    });

    if (Math.floor(this.time * 2) % 2 === 0) {
      A.drawText(g, "PUSH ENTER TO START", 128, 146, "#ffd23f", { align: "center", shadow: "#5a3a00" });
    }
    A.drawText(g, "UP/DOWN SELECTS PLAYERS", 128, 158, "#4f5f8f", { align: "center" });

    A.drawText(g, `HIGH SCORE ${this.highScore}`, 128, 188, "#ffffff", { align: "center" });
    A.drawText(g, "A FAN TRIBUTE TO TAITO'S 1986 CLASSIC", 128, 202, "#4f5f8f", { align: "center" });
    A.drawText(g, "BUBBLE TIDE  2026", 128, 212, "#2f3f6f", { align: "center" });
  }

  private renderEnding(): void {
    const g = this.g;
    g.fillStyle = "#02040c";
    g.fillRect(0, 0, A.SCREEN_W, A.SCREEN_H);
    for (const b of this.titleBubbles) {
      const cx = Math.round(b.x);
      const cy = Math.round(b.y);
      g.fillStyle = b.color;
      g.globalAlpha = 0.2;
      for (let yy = -b.r; yy <= b.r; yy++) {
        for (let xx = -b.r; xx <= b.r; xx++) {
          const d = Math.sqrt(xx * xx + yy * yy);
          if (d <= b.r && d > b.r - 1.15) g.fillRect(cx + xx, cy + yy, 1, 1);
        }
      }
      g.globalAlpha = 1;
    }
    const rise = Math.min(1, this.modeTimer / 60);
    A.drawText(g, "THE TIDE IS CALM", A.SCREEN_W / 2, 18, "#7fe8ff", {
      scale: 2, align: "center", outline: "#06182a", shadow: "#1a4a6a",
    });
    A.drawText(g, "THE BUBBLE DRAGONS ARE FREE", A.SCREEN_W / 2, 42, "#ffffff", { align: "center", shadow: "#0a1428" });
    A.drawText(g, "AND THE CAVE OF MONSTERS IS QUIET.", A.SCREEN_W / 2, 54, "#ffffff", { align: "center", shadow: "#0a1428" });
    A.drawText(g, "BUB AND BOB THANK YOU FOR PLAYING.", A.SCREEN_W / 2, 70, "#ffb0c8", { align: "center", shadow: "#0a1428" });

    g.drawImage(A.playerSprite("bub", "happy"), 86, 86, 24, 24);
    g.drawImage(A.playerSprite("bob", "happy"), 146, 86, 24, 24);

    A.drawText(g, `FINAL SCORE ${this.bestScore()}`, A.SCREEN_W / 2, 118, "#ffe26a", { align: "center", shadow: "#2a1a00" });
    A.drawText(g, `HIGH SCORE ${this.highScore}`, A.SCREEN_W / 2, 130, "#ffffff", { align: "center", shadow: "#0a1428" });

    const lines = [
      "BUBBLE BOBBLE II: BUBBLE TIDE",
      "A FAN TRIBUTE TO TAITO 1986",
      "ORIGINAL GAME: TAITO CORPORATION",
      "UNOFFICIAL - MADE WITH FREEBUFF",
    ];
    g.fillStyle = "rgba(2,4,12,0.72)";
    g.fillRect(14, 146, A.SCREEN_W - 28, 48);
    if (this.modeTimer > 60) {
      for (let i = 0; i < lines.length; i++) {
        const a = Math.min(1, (this.modeTimer - 60 - i * 18) / 30);
        if (a <= 0) continue;
        g.globalAlpha = a;
        A.drawText(g, lines[i], A.SCREEN_W / 2, 149 + i * 10, i === 0 ? "#ffffff" : "#6f7faf", { align: "center" });
        g.globalAlpha = 1;
      }
    }
    if (this.modeTimer > 260 && Math.floor(this.time * 2) % 2 === 0) {
      A.drawText(g, "PUSH ENTER", A.SCREEN_W / 2, 206, "#ffd23f", { align: "center", shadow: "#3a2a00" });
    }
    if (rise < 1) {
      g.globalAlpha = 1 - rise;
      g.fillStyle = "#000000";
      g.fillRect(0, 0, A.SCREEN_W, A.SCREEN_H);
      g.globalAlpha = 1;
    }
  }
}
