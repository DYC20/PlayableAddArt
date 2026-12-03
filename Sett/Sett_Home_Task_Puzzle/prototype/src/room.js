// The room to restore (the "goal beyond the board") + the two characters.
// Everything is primitives inside a rectangle given by layout().
import {
  Group, Mesh, BoxGeometry, PlaneGeometry, SphereGeometry, CapsuleGeometry, TorusGeometry,
  MeshLambertMaterial, MeshBasicMaterial, Color,
} from 'three';
import { CONFIG } from './config.js';

const COLD = new Color(0x6b7b8c);
const WARM = new Color(0xf1d9b5);
const FLOOR_COLD = new Color(0x4d5866);
const FLOOR_WARM = new Color(0xb98a5e);

const box = new BoxGeometry(1, 1, 1);
const plane = new PlaneGeometry(1, 1);
const sphere = new SphereGeometry(0.5, 16, 12);
const capsule = new CapsuleGeometry(0.5, 1, 4, 12);
const ring = new TorusGeometry(0.5, 0.08, 8, 32);

const lam = (c) => new MeshLambertMaterial({ color: c });
const basic = (c, o = 1) => new MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o });

// Spot positions in room-normalised units (u: 0..1 left->right, v: 0..1 top->bottom).
const SPOTS = {
  fireplace: { u: 0.12, v: 0.56, w: 0.18, h: 0.5 },
  wall: { u: 0.3, v: 0.24, w: 0.13, h: 0.2 },
  window: { u: 0.8, v: 0.32, w: 0.22, h: 0.28 },
  bed: { u: 0.76, v: 0.8, w: 0.32, h: 0.2 },
};

export class Room {
  constructor(scene) {
    this.group = new Group();
    scene.add(this.group);
    this.rect = { x: 0, y: 0, w: 100, h: 100 };
    this.progress = 0; // 0..1 warmth
    this.time = 0;

    this.wallMat = basic(COLD.getHex());
    this.floorMat = basic(FLOOR_COLD.getHex());
    this.wall = new Mesh(plane, this.wallMat);
    this.floor = new Mesh(plane, this.floorMat);
    this.group.add(this.wall, this.floor);

    this.spots = {};
    this.spots.fireplace = this.makeSpot(
      [[box, lam(0x555b63), [0, 0, 0], [1, 1, 0.4], 0.12]],
      [
        [box, lam(0xb0553c), [0, 0, 0], [1, 1, 0.4], 0],
        [box, lam(0x2a1a14), [0, 0.2, 0.25], [0.6, 0.4, 0.1], 0],
        [sphere, basic(0xffa733), [0, 0.22, 0.35], [0.35, 0.3, 0.3], 0, 'fire'],
      ],
    );
    this.spots.wall = this.makeSpot(
      [[plane, basic(0x23262b), [0, 0, 0.01], [1, 1, 1], 0]],
      [[box, lam(0xc87a5a), [0, 0, 0], [1, 1, 0.1], 0]],
    );
    this.spots.window = this.makeSpot(
      [[box, lam(0x3e3f44), [0, 0, 0], [1, 1, 0.1], -0.18]],
      [
        [box, lam(0x8a5a33), [0, 0, 0], [1, 1, 0.1], 0],
        [plane, basic(0xbfe6ff), [0, 0, 0.08], [0.8, 0.8, 1], 0],
        [box, lam(0xa93a6c), [-0.42, 0, 0.12], [0.16, 1.05, 0.05], 0],
        [box, lam(0xa93a6c), [0.42, 0, 0.12], [0.16, 1.05, 0.05], 0],
      ],
    );
    this.spots.bed = this.makeSpot(
      [[box, lam(0x5a5e66), [0, 0.15, 0], [1, 0.6, 0.4], 0.15]],
      [
        [box, lam(0x8a5a33), [0, 0.1, 0], [1, 0.7, 0.4], 0],
        [box, lam(0xee93b6), [0.05, -0.15, 0.22], [0.9, 0.2, 0.1], 0],
        [box, lam(0xffffff), [-0.32, -0.3, 0.25], [0.25, 0.18, 0.1], 0],
      ],
    );

    // goal marker over the next spot to restore
    this.marker = new Mesh(ring, basic(0xffe14d));
    this.group.add(this.marker);
    this.markerSpot = null;

    // characters
    this.chars = {};
    for (const [id, def] of Object.entries(CONFIG.characters)) {
      const g = new Group();
      const body = new Mesh(capsule, lam(def.color));
      const head = new Mesh(sphere, lam(0xf2c9a0));
      g.add(body, head);
      g.userData = { def, body, head, jump: 0 };
      this.chars[id] = g;
      this.group.add(g);
    }
    this.charPos = { mom: { u: 0.43, v: 0.74 }, girl: { u: 0.57, v: 0.8 } };

    // snow
    this.snow = [];
    const snowMat = basic(0xffffff, 0.85);
    for (let i = 0; i < 36; i++) {
      const m = new Mesh(plane, snowMat);
      m.userData = { u: Math.random(), v: Math.random(), s: 0.4 + Math.random() * 0.6 };
      this.snow.push(m);
      this.group.add(m);
    }
    this.snowMat = snowMat;
  }

  makeSpot(brokenParts, fixedParts) {
    const root = new Group();
    const broken = new Group();
    const fixed = new Group();
    const build = (parts, g) => {
      for (const [geo, mat, p, s, rz, tag] of parts) {
        const m = new Mesh(geo, mat);
        m.position.set(...p);
        m.scale.set(...s);
        m.rotation.z = rz;
        if (tag) m.userData.tag = tag;
        g.add(m);
      }
    };
    build(brokenParts, broken);
    build(fixedParts, fixed);
    fixed.visible = false;
    root.add(broken, fixed);
    root.userData = { broken, fixed, restored: false, pop: 0 };
    this.group.add(root);
    return root;
  }

  layout(rect) {
    this.rect = rect;
    const { x, y, w, h } = rect;
    this.wall.position.set(x + w / 2, -(y + h * 0.35), -50);
    this.wall.scale.set(w, h * 0.7, 1);
    this.floor.position.set(x + w / 2, -(y + h * 0.85), -49);
    this.floor.scale.set(w, h * 0.3, 1);
    const unit = Math.min(w, h * 1.4);
    for (const [id, spot] of Object.entries(this.spots)) {
      const d = SPOTS[id];
      spot.position.set(x + d.u * w, -(y + d.v * h), 0);
      spot.scale.set(d.w * unit, d.h * h, 40);
    }
    for (const [id, g] of Object.entries(this.chars)) {
      const p = this.charPos[id];
      const ch = h * 0.42 * g.userData.def.height;
      g.userData.base = { x: x + p.u * w, y: -(y + p.v * h) };
      g.userData.body.scale.set(ch * 0.32, ch * 0.5, ch * 0.32);
      g.userData.body.position.set(0, ch * 0.42, 0);
      g.userData.head.scale.setScalar(ch * 0.3);
      g.userData.head.position.set(0, ch * 0.95, 0);
    }
    this.markerSize = unit * 0.12;
  }

  // screen position (css px, y down) above a character's head - for speech bubbles
  charTop(id) {
    const g = this.chars[id];
    const ch = this.rect.h * 0.42 * g.userData.def.height;
    return { x: g.userData.base.x, y: -(g.userData.base.y + ch * 1.15) };
  }

  spotCenter(id) {
    const s = this.spots[id];
    return { x: s.position.x, y: -s.position.y };
  }

  setMarker(spotId) { this.markerSpot = spotId; }

  restore(spotId, doneCount, total) {
    const s = this.spots[spotId];
    s.userData.broken.visible = false;
    s.userData.fixed.visible = true;
    s.userData.restored = true;
    s.userData.pop = 1;
    this.targetProgress = doneCount / total;
  }

  jump(id) { this.chars[id].userData.jump = 1; }

  update(dt) {
    this.time += dt;
    const t = this.time;
    if (this.targetProgress !== undefined) {
      this.progress += (this.targetProgress - this.progress) * Math.min(1, dt * 3);
    }
    const k = this.progress;
    this.wallMat.color.copy(COLD).lerp(WARM, k);
    this.floorMat.color.copy(FLOOR_COLD).lerp(FLOOR_WARM, k);

    for (const s of Object.values(this.spots)) {
      const u = s.userData;
      if (u.pop > 0) {
        u.pop = Math.max(0, u.pop - dt * 2.5);
        const sc = 1 + Math.sin(u.pop * Math.PI) * 0.25;
        u.fixed.scale.setScalar(sc);
      }
      for (const m of u.fixed.children) {
        if (m.userData.tag === 'fire') m.scale.y = 0.3 + Math.sin(t * 12) * 0.05;
      }
    }

    const { x, y, w, h } = this.rect;
    const cold = 1 - k;
    for (const [, g] of Object.entries(this.chars)) {
      const u = g.userData;
      if (!u.base) continue;
      u.jump = Math.max(0, u.jump - dt * 2);
      const jy = Math.sin(u.jump * Math.PI) * h * 0.08;
      const shiver = Math.sin(t * 40) * 1.2 * cold;
      g.position.set(u.base.x + shiver, u.base.y + jy, 20);
    }

    if (this.markerSpot) {
      const s = this.spots[this.markerSpot];
      this.marker.visible = true;
      const ms = this.markerSize * (1 + Math.sin(t * 5) * 0.12);
      this.marker.position.set(s.position.x, s.position.y + s.scale.y * 0.5 + ms * 0.6, 60);
      this.marker.scale.set(ms, ms, ms);
    } else this.marker.visible = false;

    this.snowMat.opacity = 0.85 * cold;
    for (const m of this.snow) {
      const d = m.userData;
      d.v += dt * 0.12 * d.s;
      d.u += Math.sin(t + d.s * 10) * dt * 0.02;
      if (d.v > 1) { d.v = 0; d.u = Math.random(); }
      m.position.set(x + (d.u % 1) * w, -(y + d.v * h), 80);
      m.scale.setScalar(3 * d.s + 1);
      m.visible = cold > 0.02;
    }
  }
}
