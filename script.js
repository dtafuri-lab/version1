// Each word's last letter is the next word's first letter, so the chain reads as one word.
// Each word opens its <section class="page" data-page="word">.
const WORDS = [
  { word: "UMBRIA" },
  // soon: stays in the chain but can't be opened until its page launches.
  { word: "ARTS", soon: true },
  { word: "SHOP" },
  { word: "PEOPLE" },
  { word: "EVENTS" },
  { word: "SPACE" },
  { word: "EXHIBITIONS" },
];

const CAP_HEIGHT = 0.716; // Arial Black cap height, in em
const TRACKING = -0.02; // em
const PAD = 0.25; // em between the frame edge and the active word
const GAP = 0.6; // em of space before the chain repeats
const MARGIN = 2; // em the chain travels off-screen before wrapping

const NS = "http://www.w3.org/2000/svg";
const frame = document.getElementById("frame");
const svg = document.getElementById("chain");
const nav = document.getElementById("chain-nav");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const baseTitle = document.title;

const slug = (k) => WORDS[k].word.toLowerCase();
const viewFor = (k) => frame.querySelector(`.page[data-page="${slug(k)}"]`) ?? frame.querySelector(".page");

const live = (k) => !WORDS[k].soon;
// A shared letter opens the later of its words, skipping ones that aren't open yet.
const opens = (i) => letters[i].words.filter(live).pop();

const mod = (a, n) => ((a % n) + n) % n;
// Firm ease-out: quick start, settles without a long drift.
const ease = (t) => 1 - Math.pow(1 - t, 3);

// Shared letters belong to both neighbouring words.
const letters = [];
const wordStart = [];
WORDS.forEach(({ word }, k) => {
  const last = letters[letters.length - 1];
  const start = last && last.char === word[0] ? letters.length - 1 : letters.length;
  wordStart.push(start);
  [...word].forEach((char, j) => {
    letters[start + j] ??= { char, words: [] };
    letters[start + j].words.push(k);
  });
});

const left = [];
const adv = [];
let nodes = [];
let cycle = 0;
let span = 0;
let W = 0;
let H = 0;
let B = 0;
let F = 0;
let pos = 0; // em travelled along the path
let active = -1;
let hover = null;
let flash = null; // word lit by the home photo slideshow
let tween = null;
let raf = 0;

function measure() {
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = `100px ${getComputedStyle(svg).fontFamily}`;
  let x = 0;
  letters.forEach(({ char }, i) => {
    adv[i] = ctx.measureText(char).width / 100 + TRACKING;
    left[i] = x;
    x += adv[i];
  });
  cycle = x + GAP;
}

function layout() {
  W = frame.clientWidth;
  H = frame.clientHeight;
  // Shrink the band so the opening chain reads through the end of SPACE;
  // the visible path (top run + corner + right run) is about W + H - 2B long.
  const space = WORDS.findIndex(({ word }) => word === "SPACE");
  const last = wordStart[space] + WORDS[space].word.length - 1;
  const need = (left[last] + adv[last] + PAD) * (0.88 / CAP_HEIGHT) + 2.1;
  B = Math.round(Math.max(28, Math.min(130, Math.max(40, W * 0.066), (W + H) / need)));
  F = (B * 0.88) / CAP_HEIGHT;
  frame.style.setProperty("--band", `${B}px`);
  svg.style.fontSize = `${F}px`;
  // Letters before the active word slide out under this edge.
  svg.style.clipPath = `inset(0 0 0 ${(PAD + 0.02) * F}px)`;

  const copies = Math.ceil(((W + H) / F + MARGIN + 2) / cycle);
  span = copies * cycle;
  svg.replaceChildren();
  nodes = [];
  for (let c = 0; c < copies; c++) {
    letters.forEach(({ char }, i) => {
      const g = document.createElementNS(NS, "g");
      const rect = document.createElementNS(NS, "rect");
      const text = document.createElementNS(NS, "text");
      g.setAttribute("class", opens(i) === undefined ? "ch is-soon" : "ch");
      g.dataset.i = i;
      rect.setAttribute("x", (-adv[i] * F) / 2);
      rect.setAttribute("y", -B / 2);
      rect.setAttribute("width", adv[i] * F);
      rect.setAttribute("height", B);
      text.setAttribute("y", (CAP_HEIGHT * F) / 2);
      text.setAttribute("text-anchor", "middle");
      text.textContent = char;
      g.append(rect, text);
      svg.append(g);
      nodes.push({ g, i, base: left[i] + c * cycle });
    });
  }
  paint();
  render();
}

// Path along the top band, round the corner, then down the right band.
// The turn is paced by the letters' inner (bottom) edge so they fan out rather than collide.
function pointAt(s) {
  const c = B / 2;
  const r = B * 0.7;
  const inner = r - (CAP_HEIGHT * F) / 2;
  const turn = W - c - r;
  const arc = (Math.PI / 2) * inner;
  if (s <= turn) return [s, c, 0];
  if (s <= turn + arc) {
    const a = (s - turn) / inner;
    return [turn + r * Math.sin(a), c + r - r * Math.cos(a), (a * 180) / Math.PI];
  }
  return [W - c, c + r + (s - turn - arc), 90];
}

function render() {
  for (const { g, i, base } of nodes) {
    const s = (mod(base - pos + MARGIN, span) - MARGIN + adv[i] / 2) * F;
    const [x, y, a] = pointAt(s);
    g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(2)})`);
  }
}

function paint() {
  // Only one word is ever lit: hover wins, then the home slideshow's word, then the current page.
  // A word lights up with the not-yet-open word after it, so UMBRIA reads as UMBRIARTS.
  const lights = (k) => (WORDS[k + 1]?.soon ? [k, k + 1] : [k]);
  const lit = hover ? { cls: "is-hover", k: hover.flatMap(lights) } : flash !== null ? { cls: "is-flash", k: lights(flash) } : { cls: "is-active", k: lights(active) };
  for (const { g, i } of nodes) {
    const { words } = letters[i];
    for (const cls of ["is-active", "is-flash", "is-hover"]) g.classList.toggle(cls, cls === lit.cls && words.some((k) => lit.k.includes(k)));
  }
  nav.querySelectorAll("button").forEach((b) => b.setAttribute("aria-current", Number(b.dataset.k) === active));
}

function setHover(words) {
  if (String(words) === String(hover)) return;
  hover = words;
  paint();
}

function setFlash(k) {
  if (k === flash) return;
  flash = k;
  paint();
}

function setActive(k, dir = 1) {
  if (k === active) return;
  active = k;
  paint();
  showView(viewFor(k), dir);
  const name = WORDS[k].word;
  document.title = k === 0 ? baseTitle : `${name[0]}${name.slice(1).toLowerCase()} — Umbria Arts`;
  frame.dispatchEvent(new CustomEvent("wordchange", { detail: { word: slug(k) } }));
}

// The old page drifts out against the chain while the new one's blocks flow in with it (styles.css).
const LEAVE_MS = 400;
function showView(view, dir) {
  const current = frame.querySelector(".view.is-current");
  if (view === current) return;
  frame.style.setProperty("--dir", dir < 0 ? -1 : 1);
  if (current) {
    current.classList.replace("is-current", "is-leaving");
    clearTimeout(current.leaving);
    current.leaving = setTimeout(() => current.classList.remove("is-leaving"), LEAVE_MS);
  }
  clearTimeout(view.leaving);
  view.classList.remove("is-leaving");
  view.scrollTop = 0;
  view.classList.add("is-current");
}

// Chain position that puts word k at the start of the top band.
function target(k, dir) {
  const base = left[wordStart[k]] - PAD;
  const n = (pos - base) / cycle;
  const turns = dir > 0 ? Math.ceil(n - 1e-4) : dir < 0 ? Math.floor(n + 1e-4) : Math.round(n);
  return base + turns * cycle;
}

function select(k, dir, viewDir = dir) {
  tweenTo(target(k, dir));
  setActive(k, viewDir);
}

// Like select(), but also records the word in the URL (#shop, #events, ...).
function go(k, dir, push, viewDir = dir) {
  select(k, dir, viewDir);
  const url = k === 0 ? location.pathname + location.search : `#${slug(k)}`;
  history[push ? "pushState" : "replaceState"](null, "", url);
}

function fromHash() {
  return WORDS.findIndex((_, k) => live(k) && slug(k) === location.hash.slice(1).toLowerCase());
}

function snap() {
  let best = 0;
  WORDS.forEach((_, k) => {
    if (live(k) && Math.abs(target(k, 0) - pos) < Math.abs(target(best, 0) - pos)) best = k;
  });
  go(best, 0, false, Math.sign(target(best, 0) - target(active, 0)));
}

function tweenTo(to) {
  const dist = Math.abs(to - pos);
  if (dist < 1e-4) return;
  const dur = reduceMotion.matches ? 0 : Math.min(1300, 380 + dist * 30);
  tween = { from: pos, to, t0: performance.now(), dur };
  requestRender();
}

function requestRender() {
  if (!raf) raf = requestAnimationFrame(step);
}

function step(now) {
  raf = 0;
  if (tween) {
    const t = tween.dur ? Math.min(1, (now - tween.t0) / tween.dur) : 1;
    pos = tween.from + (tween.to - tween.from) * ease(t);
    if (t < 1) requestRender();
    else tween = null;
  }
  render();
}

function relayout() {
  measure();
  if (!tween) pos = target(active, 0);
  layout();
}

// --- Input ---

svg.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse") return;
  const g = e.target.closest(".ch");
  const k = g ? opens(g.dataset.i) : undefined;
  setHover(k === undefined ? null : [k]);
});

svg.addEventListener("pointerout", (e) => {
  if (!e.relatedTarget?.closest?.(".ch")) setHover(null);
});

svg.addEventListener("click", (e) => {
  const g = e.target.closest(".ch");
  const k = g ? opens(g.dataset.i) : undefined;
  if (k !== undefined) go(k, 1, true);
});

// In-page links to another word, e.g. <a href="#shop" data-go="shop">.
frame.addEventListener("click", (e) => {
  const link = e.target.closest("[data-go]");
  if (!link) return;
  const k = WORDS.findIndex((_, i) => live(i) && slug(i) === link.dataset.go);
  if (k < 0) return;
  e.preventDefault();
  go(k, 1, true);
});

// Scrolling over a page scrolls the page; anywhere else (and on home) it moves the chain.
let snapTimer = 0;
frame.addEventListener(
  "wheel",
  (e) => {
    if (e.target.closest(".page:not(.page--home)")) return;
    e.preventDefault();
    tween = null;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    pos += (e.deltaMode === 1 ? d * 16 : d) / F;
    requestRender();
    clearTimeout(snapTimer);
    snapTimer = setTimeout(snap, 180);
  },
  { passive: false }
);

let touch = null;
frame.addEventListener(
  "touchstart",
  (e) => {
    touch = e.target.closest(".page:not(.page--home)") ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, moved: false };
  },
  { passive: true }
);
frame.addEventListener(
  "touchmove",
  (e) => {
    if (!touch) return;
    e.preventDefault();
    const { clientX: x, clientY: y } = e.touches[0];
    tween = null;
    pos -= (x - touch.x + (y - touch.y)) / F;
    touch = { x, y, moved: true };
    requestRender();
  },
  { passive: false }
);
frame.addEventListener("touchend", () => {
  if (touch?.moved) snap();
  touch = null;
});

addEventListener("keydown", (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
  if (e.target.closest?.("input, textarea, select, [contenteditable], dialog")) return;
  const n = WORDS.length;
  const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (!dir) return;
  e.preventDefault();
  let k = active;
  do k = mod(k + dir, n);
  while (!live(k));
  go(k, dir, false);
});

addEventListener("popstate", () => {
  const k = fromHash();
  if (location.hash && k < 0) return;
  if (Math.max(k, 0) !== active) select(Math.max(k, 0), 1);
});

WORDS.forEach(({ word }, k) => {
  if (!live(k)) return;
  const li = document.createElement("li");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.dataset.k = k;
  btn.textContent = word;
  btn.addEventListener("click", () => go(k, 1, true));
  btn.addEventListener("focus", () => setHover([k]));
  btn.addEventListener("blur", () => setHover(null));
  li.append(btn);
  nav.append(li);
});

// --- Start ---

const start = Math.max(fromHash(), 0);
measure();
layout();
setActive(start);
pos = target(start, 0) - (reduceMotion.matches ? 0 : 10);
tweenTo(target(start, 1));

new ResizeObserver(layout).observe(frame);
document.fonts.ready.then(relayout);
document.fonts.addEventListener("loadingdone", relayout);
