// Flat HTML UI on top of the canvas: HUD, order labels, speech bubble, hint hand, toast, end card.
import { CONFIG } from './config.js';

const el = (tag, cls, parent = document.body) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent.appendChild(e);
  return e;
};

export class UI {
  constructor() {
    this.hud = el('div', 'ui');
    this.hud.id = 'hud';
    this.coins = el('div', 'pill', this.hud);
    this.energy = el('div', 'pill', this.hud);
    this.home = el('div', 'pill', this.hud);
    this.playTop = el('div', '', this.hud);
    this.playTop.id = 'playTop';
    this.playTop.textContent = 'PLAY NOW';

    this.labels = [];
    this.bubble = el('div', 'ui bubble');
    this.handEl = el('div', 'ui');
    this.handEl.id = 'hand';
    this.toastEl = el('div', 'ui');
    this.toastEl.id = 'toast';
    this.bannerEl = el('div', 'ui');
    this.bannerEl.id = 'banner';

    this.end = el('div', 'ui');
    this.end.id = 'endcard';
    this.endTitle = el('h1', '', this.end);
    this.endText = el('p', '', this.end);
    this.cta = el('div', '', this.end);
    this.cta.id = 'cta';
    this.cta.textContent = 'PLAY NOW';
    this.handState = null;
  }

  onCTA(fn) {
    this.playTop.addEventListener('click', fn);
    this.cta.addEventListener('click', fn);
  }

  ctaRect() {
    const r = (this.end.style.display === 'flex' ? this.cta : this.playTop).getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }

  layout(L) { this.L = L; }

  setHud(coins, energy, maxE, done, total) {
    this.coins.textContent = `Coins ${coins}`;
    this.energy.textContent = `Energy ${energy}/${maxE}`;
    this.home.textContent = `Home ${done}/${total}`;
  }

  setOrders(active) {
    while (this.labels.length < active.length) this.labels.push(el('div', 'ui card-label'));
    this.labels.forEach((lab, i) => {
      const o = active[i];
      if (!o || !o.rect) { lab.style.display = 'none'; return; }
      const R = o.rect;
      const ch = CONFIG.characters[o.def.who];
      const item = CONFIG.chains[o.def.chain].tiers[o.def.tier - 1];
      lab.style.display = 'block';
      lab.style.left = `${R.x + R.h * 0.9}px`;
      lab.style.top = `${R.y + 6}px`;
      lab.style.width = `${Math.max(40, R.w - R.h * 0.9 - 6)}px`;
      lab.innerHTML = `<b>${ch.name}</b>${item.name} (T${o.def.tier})` +
        (o.ready ? '<br><span class="serve">SERVE</span>' : '');
    });
  }

  speech(pos, text) {
    if (!pos) { this.bubble.style.display = 'none'; return; }
    this.bubble.style.display = 'block';
    this.bubble.style.left = `${pos.x}px`;
    this.bubble.style.top = `${pos.y}px`;
    this.bubble.textContent = text;
  }

  // from: point (tap) ; from+to: drag loop
  hand(from, to, t) {
    if (!from) { this.handState = null; this.handEl.style.display = 'none'; return; }
    if (!this.handState) this.handState = { t0: t };
    this.handState.from = from;
    this.handState.to = to;
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = 1;
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => (this.toastEl.style.opacity = 0), 1100);
  }

  banner(text) {
    this.bannerEl.textContent = text;
    this.bannerEl.style.display = 'block';
  }

  showEnd(won) {
    this.bannerEl.style.display = 'none';
    this.bubble.style.display = 'none';
    this.endTitle.textContent = won ? 'Home sweet home!' : 'So close!';
    this.endText.textContent = won
      ? 'You warmed up the house. Restore the whole town!'
      : 'Keep merging and restore the house in the full game.';
    this.end.style.display = 'flex';
  }

  update(t) {
    const h = this.handState;
    if (!h) return;
    const k = ((t - h.t0) % 1.4) / 1.4;
    let x = h.from.x, y = h.from.y, s = 1;
    if (h.to) {
      const m = Math.min(1, Math.max(0, (k - 0.15) / 0.7));
      x += (h.to.x - h.from.x) * m;
      y += (h.to.y - h.from.y) * m;
    } else s = 1 + Math.sin(k * Math.PI * 2) * 0.15;
    this.handEl.style.display = 'block';
    this.handEl.style.left = `${x}px`;
    this.handEl.style.top = `${y}px`;
    this.handEl.style.transform = `scale(${s})`;
  }
}
