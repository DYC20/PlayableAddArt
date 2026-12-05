// Merge-2 playable prototype.
// Loop: tap generators -> drag equal items together to merge -> serve character orders
// -> each order restores one spot of the room -> room restored -> end card + CTA.
import './style.css';
import orderBackground from './Assets/OrderBG.png?url';
import readyStar from './Assets/star_05.png?url';
import lightTile from './Assets/Tile_Light.png?url';
import darkTile from './Assets/Tile_Dark.png?url';
import {
  WebGLRenderer, Scene, OrthographicCamera, Mesh, Group, BoxGeometry, CylinderGeometry, SphereGeometry,
  PlaneGeometry, MeshLambertMaterial, MeshBasicMaterial, AmbientLight, DirectionalLight,
  TextureLoader, SRGBColorSpace,
} from 'three';
import { CONFIG } from './config.js';
import { Room } from './room.js';
import { UI } from './ui.js';
import { roundedPanelGeometry, writePanelMask, clipToPanel, BOARD_MASK } from './panel.js';

// ---------------------------------------------------------------- setup
const app = document.getElementById('app');
const renderer = new WebGLRenderer({ antialias: true, stencil: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0x222831);
app.appendChild(renderer.domElement);

const scene = new Scene();
const camera = new OrthographicCamera(0, 1, 0, -1, -2000, 2000);
scene.add(new AmbientLight(0xffffff, 1.6));
const sun = new DirectionalLight(0xffffff, 1.6);
sun.position.set(0.4, 0.8, 1);
scene.add(sun);

const room = new Room(scene);
const ui = new UI();

const { cols, rows } = CONFIG.board;
const GEO = {
  box: new BoxGeometry(1.4, 1.4, 1.4),
  cylinder: new CylinderGeometry(0.9, 0.9, 1.4, 6),
  sphere: new SphereGeometry(0.95, 20, 14),
};
const planeGeo = new PlaneGeometry(1, 1);
const imageGeo = new PlaneGeometry(2, 2);
const textureLoader = new TextureLoader();
const orderTexture = textureLoader.load(orderBackground);
orderTexture.colorSpace = SRGBColorSpace;
const orderMaterial = new MeshBasicMaterial({ map: orderTexture, transparent: true });
const imageMaterials = new Map();
const matCache = new Map();
const lam = (c) => {
  if (!matCache.has(c)) matCache.set(c, new MeshLambertMaterial({ color: c }));
  return matCache.get(c);
};

// seeded random so a session is reproducible
let rngState = CONFIG.rngSeed >>> 0;
const rand = () => {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
};

// ---------------------------------------------------------------- state
const S = {
  grid: [], // grid[c][r] = item | {gen} | null
  coins: 0,
  energy: CONFIG.energy.start,
  orderIdx: 0, // next order not yet shown
  active: [], // visible orders [{def, slot}]
  done: 0,
  ended: false,
  won: false,
  winEndAt: null,
  time: 0,
  lastInput: 0,
  hadInput: false,
  tweens: [],
  drag: null,
  press: null,
  outOfEnergyT: 0,
  merges: 0,
  served: 0,
};
for (let c = 0; c < cols; c++) S.grid.push(new Array(rows).fill(null));

const boardGroup = new Group();
const boardBacking = new Mesh(undefined, new MeshBasicMaterial({ color: 0x937854 }));
boardBacking.renderOrder = -1;
writePanelMask(boardBacking.material, BOARD_MASK);
scene.add(boardGroup);
const itemsGroup = new Group();
scene.add(itemsGroup);
const ordersGroup = new Group();
scene.add(ordersGroup);

let L = null; // layout

// ---------------------------------------------------------------- items
function makeImageMesh(imageUrl) {
  if (!imageMaterials.has(imageUrl)) {
    const texture = textureLoader.load(imageUrl);
    texture.colorSpace = SRGBColorSpace;
    imageMaterials.set(imageUrl, new MeshBasicMaterial({ map: texture, transparent: true }));
  }
  return new Mesh(imageGeo, imageMaterials.get(imageUrl));
}

function makeItemMesh(chain, tier) {
  const def = CONFIG.chains[chain];
  const { color, imageUrl } = def.tiers[tier - 1];
  if (imageUrl) return makeImageMesh(imageUrl);
  const mesh = new Mesh(GEO[def.shape], lam(color));
  if (def.shape === 'box') mesh.rotation.set(0.5, 0.6, 0);
  if (def.shape === 'cylinder') mesh.rotation.set(0.55, 0, 0);
  return mesh;
}

function makeItem(chain, tier) {
  const mesh = makeItemMesh(chain, tier);
  itemsGroup.add(mesh);
  return { chain, tier, mesh, c: -1, r: -1, pop: 0 };
}
const maxTier = (chain) => CONFIG.chains[chain].tiers.length;
const itemRadius = (tier) => L.cell * (CONFIG.itemSize.base + CONFIG.itemSize.perTier * tier);

function placeItem(it, c, r) {
  S.grid[c][r] = it;
  it.c = c;
  it.r = r;
}
function removeItem(it) {
  if (it.c >= 0 && S.grid[it.c][it.r] === it) S.grid[it.c][it.r] = null;
  it.c = -1;
  itemsGroup.remove(it.mesh);
}
function cellCenter(c, r) {
  return { x: L.bx + (c + 0.5) * L.cell, y: L.by + (r + 0.5) * L.cell };
}
function setMeshAt(mesh, x, y, z, s) {
  mesh.position.set(x, -y, z);
  mesh.scale.setScalar(s);
}
function snapItem(it) {
  const p = cellCenter(it.c, it.r);
  setMeshAt(it.mesh, p.x, p.y, 10, itemRadius(it.tier));
}
const allItems = () => {
  const out = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const g = S.grid[c][r];
    if (g && !g.gen) out.push(g);
  }
  return out;
};

// ---------------------------------------------------------------- generators
const gens = CONFIG.generators.map((def) => {
  const mesh = makeImageMesh(def.imageUrl);
  itemsGroup.add(mesh);
  const g = { gen: true, def, mesh, shake: 0 };
  S.grid[def.col][def.row] = g;
  return g;
});

function pickChain(produces) {
  const entries = Object.entries(produces);
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let x = rand() * total;
  for (const [k, w] of entries) { x -= w; if (x <= 0) return k; }
  return entries[0][0];
}

function nearestEmpty(c0, r0) {
  let best = null, bd = 1e9;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    if (S.grid[c][r]) continue;
    const d = (c - c0) ** 2 + (r - r0) ** 2;
    if (d < bd) { bd = d; best = [c, r]; }
  }
  return best;
}

function tapGenerator(g) {
  if (S.energy < CONFIG.energy.perTap) { ui.toast('Out of energy!'); g.shake = 1; return; }
  const cell = nearestEmpty(g.def.col, g.def.row);
  if (!cell) { ui.toast('Board is full - merge items!'); g.shake = 1; return; }
  S.energy -= CONFIG.energy.perTap;
  const it = makeItem(pickChain(g.def.produces), CONFIG.spawnTier);
  placeItem(it, cell[0], cell[1]);
  const from = cellCenter(g.def.col, g.def.row);
  const to = cellCenter(cell[0], cell[1]);
  g.shake = 0.6;
  tween(CONFIG.timing.spawnAnim, (k) => {
    const x = from.x + (to.x - from.x) * k;
    const y = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * L.cell * 0.8;
    setMeshAt(it.mesh, x, y, 30, itemRadius(it.tier) * (0.4 + 0.6 * k));
  }, () => snapItem(it));
  refresh();
}

// ---------------------------------------------------------------- tweens
function tween(dur, fn, done) { S.tweens.push({ t: 0, dur, fn, done }); }
function runTweens(dt) {
  for (const tw of S.tweens) {
    tw.t = Math.min(tw.dur, tw.t + dt);
    tw.fn(tw.t / tw.dur);
  }
  const finished = S.tweens.filter((t) => t.t >= t.dur);
  S.tweens = S.tweens.filter((t) => t.t < t.dur);
  finished.forEach((t) => t.done && t.done());
}

// ---------------------------------------------------------------- orders
function fillOrders() {
  while (S.active.length < CONFIG.visibleOrders && S.orderIdx < CONFIG.orders.length) {
    S.active.push({ def: CONFIG.orders[S.orderIdx++], card: null, serving: false });
  }
  rebuildOrderCards();
  room.setMarker(S.active[0] ? S.active[0].def.spot : null);
}
function findMatch(def) {
  return allItems().find((it) => it.chain === def.chain && it.tier === def.tier && !(S.drag && S.drag.it === it));
}
function serveOrder(o, item) {
  if (o.serving) return;
  const it = item || findMatch(o.def);
  if (!it) return;
  o.serving = true;
  const from = { x: it.mesh.position.x, y: -it.mesh.position.y };
  if (it.c >= 0) S.grid[it.c][it.r] = null;
  it.c = -1;
  const to = o.rect ? { x: o.rect.x + o.rect.h * 0.45, y: o.rect.y + o.rect.h / 2 } : from;
  tween(CONFIG.timing.deliverAnim, (k) => {
    const x = from.x + (to.x - from.x) * k;
    const y = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 60;
    setMeshAt(it.mesh, x, y, 120, itemRadius(it.tier) * (1 - 0.5 * k));
  }, () => {
    itemsGroup.remove(it.mesh);
    completeOrder(o);
  });
}
function completeOrder(o) {
  S.coins += o.def.coins;
  S.done += 1;
  S.served += 1;
  room.restore(o.def.spot, S.done, CONFIG.orders.length);
  room.jump(o.def.who);
  S.active = S.active.filter((x) => x !== o);
  fillOrders();
  refresh();
  if (S.done >= CONFIG.orders.length) win();
}

function rebuildOrderCards() {
  ordersGroup.clear();
  if (!L) return;
  const n = Math.max(1, CONFIG.visibleOrders);
  const R = L.orders;
  const gap = 8;
  const cw = Math.min(200, (R.w - gap * (n + 1)) / n);
  const ch = Math.min(200, R.h - gap * 2);
  const count = S.active.length;
  const total = count * cw + (count - 1) * gap;
  S.active.forEach((o, i) => {
    const x = R.x + (R.w - total) / 2 + i * (cw + gap);
    const y = R.y + gap - 10;
    o.rect = { x, y, w: cw, h: ch };
    const bg = new Mesh(planeGeo, orderMaterial);
    setMeshAt(bg, x + cw / 2, y + ch / 2, 0, 1);
    bg.scale.set(cw, ch, 1);
    const icon = makeItemMesh(o.def.chain, o.def.tier);
    setMeshAt(icon, x + ch * 0.50, y + ch / 2 + 10 , 30, Math.min(ch * 0.26, L.cell * 0.4));
    const star = makeImageMesh(readyStar);
    star.position.copy(icon.position);
    star.position.z = 5;
    o.starSize = icon.scale.x * 1.9;
    star.scale.setScalar(o.starSize);
    star.visible = !!o.ready;
    ordersGroup.add(bg, star, icon);
    o.star = star;
  });
  ui.setOrders(S.active);
}

// ---------------------------------------------------------------- merge / move
function dropItem(it, px, py) {
  // onto an order card?
  for (const o of S.active) {
    const R = o.rect;
    if (R && px >= R.x && px <= R.x + R.w && py >= R.y && py <= R.y + R.h &&
        o.def.chain === it.chain && o.def.tier === it.tier && !o.serving) {
      serveOrder(o, it);
      return;
    }
  }
  const cell = pxToCell(px, py);
  if (!cell) return snapItem(it);
  const [c, r] = cell;
  if (c === it.c && r === it.r) return snapItem(it);
  const target = S.grid[c][r];
  if (!target) {
    S.grid[it.c][it.r] = null;
    placeItem(it, c, r);
    return snapItem(it);
  }
  if (target.gen) return snapItem(it);
  if (target.chain === it.chain && target.tier === it.tier && it.tier < maxTier(it.chain)) {
    S.grid[it.c][it.r] = null;
    removeItem(it);
    removeItem(target);
    const merged = makeItem(it.chain, it.tier + 1);
    placeItem(merged, c, r);
    S.merges += 1;
    const base = itemRadius(merged.tier);
    const p = cellCenter(c, r);
    tween(CONFIG.timing.mergeAnim, (k) => {
      setMeshAt(merged.mesh, p.x, p.y, 10, base * (1 + Math.sin(k * Math.PI) * 0.35));
    }, () => snapItem(merged));
    refresh();
    return;
  }
  // different item -> swap
  const oc = it.c, or = it.r;
  placeItem(target, oc, or);
  placeItem(it, c, r);
  snapItem(target);
  snapItem(it);
}

function pxToCell(px, py) {
  const c = Math.floor((px - L.bx) / L.cell);
  const r = Math.floor((py - L.by) / L.cell);
  if (c < 0 || r < 0 || c >= cols || r >= rows) return null;
  return [c, r];
}

// ---------------------------------------------------------------- hints
function mergeablePair(filter) {
  const groups = new Map();
  for (const it of allItems()) {
    if (it.tier >= maxTier(it.chain)) continue;
    if (filter && !filter(it)) continue;
    const k = it.chain + it.tier;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }
  let best = null;
  for (const list of groups.values()) {
    if (list.length >= 2 && (!best || list[0].tier > best[0].tier)) best = list;
  }
  return best ? [best[0], best[1]] : null;
}

// Returns the next useful action: {type:'serve'|'merge'|'tap', ...}
function nextAction() {
  for (const o of S.active) if (!o.serving && findMatch(o.def)) return { type: 'serve', order: o };
  for (const o of S.active) {
    const p = mergeablePair((it) => it.chain === o.def.chain && it.tier < o.def.tier);
    if (p) return { type: 'merge', a: p[0], b: p[1] };
  }
  if (S.energy >= CONFIG.energy.perTap && nearestEmpty(0, 0)) {
    for (const o of S.active) {
      const g = gens.find((g) => g.def.produces[o.def.chain]);
      if (g) return { type: 'tap', gen: g };
    }
  }
  const p = mergeablePair();
  if (p) return { type: 'merge', a: p[0], b: p[1] };
  return null;
}

function updateHint() {
  const idle = S.time - S.lastInput;
  const delay = S.hadInput ? CONFIG.timing.hintIdleDelay : CONFIG.timing.hintFirstDelay;
  if (S.ended || S.drag || S.press || idle < delay) return ui.hand(null);
  const a = nextAction();
  if (!a) return ui.hand(null);
  if (a.type === 'serve') {
    const R = a.order.rect;
    ui.hand({ x: R.x + R.w * 0.7, y: R.y + R.h * 0.6 }, null, S.time);
  } else if (a.type === 'merge') {
    ui.hand(cellCenter(a.a.c, a.a.r), cellCenter(a.b.c, a.b.r), S.time);
  } else {
    ui.hand(cellCenter(a.gen.def.col, a.gen.def.row), null, S.time);
  }
}

// ---------------------------------------------------------------- end states
function win() {
  S.won = true;
  room.setMarker(null);
  room.queueWarmReveal();
  ui.banner('Home restored!');
  S.winEndAt = S.time + CONFIG.timing.winDelay;
}
function endCard(won) {
  if (S.ended) return;
  S.ended = true;
  ui.hand(null);
  ui.showEnd(won);
}
function checkStuck(dt) {
  if (S.ended || S.won) return;
  const stuck = S.energy < CONFIG.energy.perTap && !nextAction() && S.tweens.length === 0;
  S.outOfEnergyT = stuck ? S.outOfEnergyT + dt : 0;
  if (S.outOfEnergyT > CONFIG.timing.outOfEnergyEndCard) endCard(false);
  if (CONFIG.timing.maxSession > 0 && S.time > CONFIG.timing.maxSession) endCard(false);
}

function openStore() {
  // CTA hook: in this home task the buttons open nothing.
  console.log('[CTA] clicked');
}
ui.onCTA(openStore);

// ---------------------------------------------------------------- input
function pointerPos(e) { return { x: e.clientX, y: e.clientY }; }

function hitOrder(p) {
  return S.active.find((o) => o.rect && p.x >= o.rect.x && p.x <= o.rect.x + o.rect.w && p.y >= o.rect.y && p.y <= o.rect.y + o.rect.h);
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (S.ended) return;
  const p = pointerPos(e);
  S.lastInput = S.time;
  S.hadInput = true;
  ui.hand(null);
  const o = hitOrder(p);
  if (o) { S.press = { type: 'order', o, p }; return; }
  const cell = pxToCell(p.x, p.y);
  if (!cell) return;
  const g = S.grid[cell[0]][cell[1]];
  if (!g) return;
  if (g.gen) S.press = { type: 'gen', g, p };
  else S.press = { type: 'item', it: g, p };
  renderer.domElement.setPointerCapture?.(e.pointerId);
});

renderer.domElement.addEventListener('pointermove', (e) => {
  const p = pointerPos(e);
  if (!S.press) return;
  S.lastInput = S.time;
  if (S.press.type === 'item' && !S.drag) {
    if (Math.hypot(p.x - S.press.p.x, p.y - S.press.p.y) > CONFIG.dragThreshold) S.drag = { it: S.press.it };
  }
  if (S.drag) setMeshAt(S.drag.it.mesh, p.x, p.y, 200, itemRadius(S.drag.it.tier) * 1.2);
});

const endPress = (e) => {
  if (!S.press) return;
  const p = pointerPos(e);
  S.lastInput = S.time;
  const pr = S.press;
  S.press = null;
  if (S.drag) {
    const it = S.drag.it;
    S.drag = null;
    if (!S.ended) dropItem(it, p.x, p.y);
    else snapItem(it);
    return;
  }
  if (S.ended) return;
  if (pr.type === 'gen') tapGenerator(pr.g);
  else if (pr.type === 'order') serveOrder(pr.o);
  else if (pr.type === 'item') pr.it.pop = 1;
};
renderer.domElement.addEventListener('pointerup', endPress);
renderer.domElement.addEventListener('pointercancel', endPress);

// ---------------------------------------------------------------- layout
function layout() {
  const W = window.innerWidth, H = window.innerHeight;
  renderer.setSize(W, H);
  camera.left = 0; camera.right = W; camera.top = 0; camera.bottom = -H;
  camera.updateProjectionMatrix();
  const hud = 44;
  const landscape = W > H * 1.05;
  let sceneR, ordersR, area;
  if (!landscape) {
    const sh = Math.min(H * 0.32, W * 0.8);
    sceneR = { x: 0, y: hud, w: W, h: sh };
    const oh = Math.max(64, Math.min(92, H * 0.12));
    ordersR = { x: 0, y: hud + sh, w: W, h: oh };
    area = { x: 0, y: hud + sh + oh, w: W, h: H - (hud + sh + oh) - 6 };
  } else {
    const lw = W * 0.46;
    const sh = (H - hud) * 0.7;
    sceneR = { x: 0, y: hud, w: lw, h: sh };
    ordersR = { x: 0, y: hud + sh, w: W, h: H - hud - sh };
    area = { x: lw, y: hud, w: W - lw, h: H - hud - 6 };
  }
  const roomWidth = Math.min(sceneR.w, sceneR.h * 16 / 9);
  ordersR.x = sceneR.x + (sceneR.w - roomWidth) / 2;
  ordersR.w = roomWidth;
  const cell = Math.floor(Math.min((area.w * 0.96) / cols, (area.h * 0.97) / rows));
  L = {
    W, H, cell, orders: ordersR, scene: sceneR,
    bx: area.x + (area.w - cell * cols) / 2,
    by: area.y + (area.h - cell * rows) / 2,
  };
  room.layout(sceneR);

  // board planes
  boardGroup.clear();
  const pad = cell * 0.12;
  const boardWidth = cell * cols + pad * 2;
  const boardHeight = cell * rows + pad * 2;
  boardBacking.geometry.dispose();
  boardBacking.geometry = roundedPanelGeometry(boardWidth, boardHeight);
  boardBacking.position.set(L.bx + (cell * cols) / 2, -(L.by + (cell * rows) / 2), -20);
  boardBacking.scale.set(boardWidth, boardHeight, 1);
  boardGroup.add(boardBacking);
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const m = makeImageMesh((c + r) % 2 ? lightTile : darkTile);
    clipToPanel(m.material, BOARD_MASK);
    const p = cellCenter(c, r);
    m.position.set(p.x, -p.y, -10);
    m.scale.set(cell / 2, (cell + 5) / 2, 1);
    boardGroup.add(m);
  }
  allItems().forEach(snapItem);
  rebuildOrderCards();
  ui.layout(room.rect);
  refresh();
}
window.addEventListener('resize', layout);

// ---------------------------------------------------------------- refresh UI
function refresh() {
  ui.setHud(S.coins, S.energy, CONFIG.energy.start, S.done, CONFIG.orders.length);
  for (const o of S.active) {
    const ready = !!findMatch(o.def);
    if (ready && !o.ready) o.starReadyAt = S.time;
    o.ready = ready;
    if (o.star) o.star.visible = ready;
  }
  ui.setOrders(S.active);
  const first = S.active[0];
  if (first && L) ui.speech(room.charTop(first.def.who), first.def.line);
  else ui.speech(null);
}

// ---------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  S.time += dt;
  runTweens(dt);
  const revealWasVisible = room.reveal.visible;
  room.update(dt);
  if (!revealWasVisible && room.reveal.visible) ui.reverseBanner();
  if (S.won && !S.ended && room.warm && S.time >= S.winEndAt) endCard(true);
  for (const order of S.active) {
    const star = order.star;
    if (!star?.visible) continue;
    const elapsed = S.time - order.starReadyAt;
    const progress = Math.min(1, elapsed / 0.4);
    const pop = 1 + Math.sin(progress * Math.PI) * 0.25;
    star.scale.setScalar(order.starSize * pop);
    star.rotation.z = elapsed * 0.3;
  }
  for (const g of gens) {
    g.shake = Math.max(0, g.shake - dt * 3);
    const p = cellCenter(g.def.col, g.def.row);
    const s = L.cell * 0.42 * (1 + Math.sin(g.shake * 20) * 0.08 * g.shake);
    setMeshAt(g.mesh, p.x, p.y, 10, s);
  }
  for (const it of allItems()) {
    if (it.pop > 0) {
      it.pop = Math.max(0, it.pop - dt * 4);
      const p = cellCenter(it.c, it.r);
      setMeshAt(it.mesh, p.x, p.y, 10, itemRadius(it.tier) * (1 + Math.sin(it.pop * Math.PI) * 0.15));
    }
  }
  updateHint();
  ui.update(S.time);
  checkStuck(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- boot
function start() {
  for (const [c, r, chain, tier] of CONFIG.seed) {
    if (S.grid[c][r]) continue;
    placeItem(makeItem(chain, tier), c, r);
  }
  layout();
  fillOrders();
  refresh();
  requestAnimationFrame(frame);
}

// Test / tuning hook (read-only snapshot + helpers for scripted play)
window.__game = {
  state: () => ({
    coins: S.coins, energy: S.energy, done: S.done, total: CONFIG.orders.length, ended: S.ended, won: S.won,
    merges: S.merges, served: S.served, time: +S.time.toFixed(2), items: allItems().length,
  }),
  next: () => {
    const a = nextAction();
    if (!a) return null;
    if (a.type === 'serve') { const R = a.order.rect; return { type: 'serve', x: R.x + R.w / 2, y: R.y + R.h / 2 }; }
    if (a.type === 'merge') return { type: 'merge', from: cellCenter(a.a.c, a.a.r), to: cellCenter(a.b.c, a.b.r) };
    return { type: 'tap', ...cellCenter(a.gen.def.col, a.gen.def.row) };
  },
  ctaRect: () => ui.ctaRect(),
};

function boot() {
  const m = window.mraid;
  if (m && typeof m.getState === 'function' && m.getState() === 'loading') m.addEventListener('ready', start);
  else start();
}
boot();
