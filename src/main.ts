import "./style.css";
import { AudioEngine } from "./audio";
import { Game } from "./game";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const screen = document.getElementById("screen") as HTMLElement;
const audio = new AudioEngine();
const game = new Game(canvas, audio);

const unlock = (): void => {
  audio.unlock();
};

// Capture first: the audio must be awake before the first key starts the game,
// so the title tune and every sound effect are heard.
window.addEventListener("keydown", unlock, true);
window.addEventListener("pointerdown", unlock, true);

// Phones and small touch screens get a real control pad under the game.
const coarse =
  window.matchMedia("(pointer: coarse)").matches ||
  navigator.maxTouchPoints > 0 ||
  "ontouchstart" in window;
const touchUI = coarse || window.innerWidth < 620 || window.innerHeight < 560;
if (touchUI) document.documentElement.classList.add("touch-ui");

function sendKey(code: string, down: boolean): void {
  window.dispatchEvent(
    new KeyboardEvent(down ? "keydown" : "keyup", { code, key: code, bubbles: true }),
  );
}

for (const btn of Array.from(document.querySelectorAll<HTMLButtonElement>("[data-key]"))) {
  const code = btn.dataset.key;
  if (!code) continue;
  let held = false;
  const press = (e: PointerEvent): void => {
    e.preventDefault();
    if (held) return;
    held = true;
    btn.classList.add("held");
    unlock();
    sendKey(code, true);
  };
  const release = (e: PointerEvent): void => {
    e.preventDefault();
    if (!held) return;
    held = false;
    btn.classList.remove("held");
    sendKey(code, false);
  };
  btn.addEventListener("pointerdown", press);
  btn.addEventListener("pointerup", release);
  btn.addEventListener("pointercancel", release);
  btn.addEventListener("pointerleave", release);
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
}

for (const btn of Array.from(document.querySelectorAll<HTMLButtonElement>("[data-start]"))) {
  const digit = btn.dataset.start ?? "1";
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    unlock();
    btn.classList.add("held");
    sendKey(`Digit${digit}`, true);
    window.setTimeout(() => {
      sendKey(`Digit${digit}`, false);
      btn.classList.remove("held");
    }, 80);
  });
}

function fit(): void {
  const touch = document.documentElement.classList.contains("touch-ui");
  const landscape = touch && window.innerWidth > window.innerHeight && window.innerHeight < 560;
  let availW: number;
  let availH: number;
  if (landscape) {
    const pad = Math.round(Math.max(220, Math.min(300, window.innerWidth * 0.4)));
    availW = window.innerWidth - pad - 34;
    // leave room for the screen frame, the body padding and the panel border
    availH = window.innerHeight - 48;
  } else {
    const short = window.innerHeight < 560;
    const chrome = touch ? (short ? 210 : 275) : window.innerWidth < 620 ? 190 : 260;
    const side = touch ? 24 : 48;
    availW = Math.min(window.innerWidth - side, touch ? 560 : 760);
    availH = Math.max(150, window.innerHeight - chrome);
  }
  let scale = Math.min(availW / 256, availH / 224);
  if (!touch && scale > 1) scale = Math.floor(scale);
  scale = Math.max(scale, touch ? 0.55 : 0.6);
  const w = Math.round(256 * scale);
  const h = Math.round(224 * scale);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  screen.style.aspectRatio = "auto";
  screen.style.width = `${w}px`;
  screen.style.height = `${h}px`;
  screen.style.flex = "none";
}

window.addEventListener("resize", fit);
window.addEventListener("orientationchange", fit);
fit();
game.start();
