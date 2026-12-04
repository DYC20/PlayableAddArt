import {
  Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, TextureLoader, TorusGeometry,
} from 'three';
import { CONFIG } from './config.js';
import sceneLayout from './Assets/sceneLayout.json';
import coldScene from './Assets/Cold_Scene.png?url';
import warmScene from './Assets/Warm_Scene.png?url';
import coldMom from './Assets/Char_Cold.png?url';
import warmMom from './Assets/Char_Warm.png?url';
import fire from './Assets/Fire.png?url';
import bed from './Assets/Bed.png?url';
import wall from './Assets/Wall.png?url';
import curtain from './Assets/Window_Curtain.png?url';

const plane = new PlaneGeometry(1, 1);
const loader = new TextureLoader();

function loadTexture(url) {
  const texture = loader.load(url);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function sprite(map) {
  return new Mesh(plane, new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}

const { width: referenceWidth, height: referenceHeight } = sceneLayout.reference;
const fireBounds = sceneLayout.sprites['Fire.png'];

// Positions are normalized to the scene artwork. Widths and heights include the PNG padding.
const SPOTS = {
  fireplace: {
    url: fire,
    u: (fireBounds.x + fireBounds.width / 2) / referenceWidth,
    v: (fireBounds.y + fireBounds.height / 2) / referenceHeight,
    w: fireBounds.width / referenceWidth,
    h: fireBounds.height / referenceHeight,
  },
  bed: { url: bed, u: 0.77, v: 0.59, w: 0.46, h: 0.39 },
  wall: { url: wall, u: 0.35, v: 0.2, w: 0.19, h: 0.43 },
  window: { url: curtain, u: 0.71, v: 0.25, w: 0.26, h: 0.5 },
};

const CHAR_POS = {
  mom: { u: 0.48, v: 0.95 },
  girl: { u: 0.54, v: 0.88 },
};

export class Room {
  constructor(scene) {
    this.group = new Group();
    scene.add(this.group);
    this.progress = 0;
    this.targetProgress = 0;
    this.time = 0;

    this.backgroundTextures = [coldScene, warmScene].map(loadTexture);
    this.background = new Mesh(plane, new MeshBasicMaterial({ map: this.backgroundTextures[0] }));
    this.group.add(this.background);

    this.spots = {};
    for (const [id, { url }] of Object.entries(SPOTS)) {
      const map = loadTexture(url);
      if (id === 'window') {
        // The source also contains the floor and part of the character artwork.
        map.offset.set(0.58, 0.5);
        map.repeat.set(0.26, 0.5);
      }
      const root = new Group();
      const image = sprite(map);
      root.add(image);
      root.visible = false;
      this.group.add(root);
      this.spots[id] = { root, image, pop: 0 };
    }

    this.marker = new Mesh(new TorusGeometry(0.5, 0.08, 8, 32), new MeshBasicMaterial({ color: 0xffe14d }));
    this.marker.visible = false;
    this.group.add(this.marker);
    this.markerSpot = null;

    this.momTextures = [coldMom, warmMom].map(loadTexture);
    this.mom = sprite(this.momTextures[0]);
    this.group.add(this.mom);
    // Lily keeps her speech anchor and animation state without a separate sprite.
    this.chars = { mom: { jump: 0 }, girl: { jump: 0 } };
    this.warm = false;

    this.snowMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, opacity: 0.85 });
    this.snow = Array.from({ length: 36 }, () => {
      const flake = new Mesh(plane, this.snowMat);
      this.group.add(flake);
      return { flake, u: Math.random(), v: Math.random(), s: 0.4 + Math.random() * 0.6 };
    });
  }

  layout(rect, canvasWidth, canvasHeight) {
    const w = Math.min(rect.w, rect.h * 16 / 9);
    const h = w * 9 / 16;
    const x = rect.x + (rect.w - w) / 2;
    const y = rect.y + (rect.h - h) / 2;
    this.rect = { x, y, w, h };

    this.background.position.set(canvasWidth / 2, -canvasHeight / 2, -100);
    this.background.scale.set(canvasWidth, canvasHeight, 1);
    // Keep the room in the gameplay scene area. Clamp its edge pixels behind the HUD and board.
    for (const map of this.backgroundTextures) {
      map.repeat.set(canvasWidth / w, canvasHeight / h);
      map.offset.set(-x / w, (y + h - canvasHeight) / h);
    }

    for (const [id, { root, image }] of Object.entries(this.spots)) {
      const d = SPOTS[id];
      root.position.set(x + d.u * w, -(y + d.v * h), 2);
      image.scale.set(d.w * w, d.h * h, 1);
    }
    for (const [id, c] of Object.entries(this.chars)) {
      const p = CHAR_POS[id];
      c.x = x + p.u * w;
      c.y = -(y + p.v * h);
      c.height = h * 0.42 * CONFIG.characters[id].height;
    }
    this.sizeMom();
    this.markerSize = h * 0.13;
  }

  sizeMom() {
    const { height } = this.chars.mom;
    const aspect = this.warm ? 522 / 630 : 314 / 470;
    this.mom.scale.set(height * aspect, height, 1);
  }

  charTop(id) {
    const c = this.chars[id];
    return { x: c.x, y: -(c.y + c.height * 1.03) };
  }

  setMarker(spotId) { this.markerSpot = spotId; }

  restore(spotId, doneCount, total) {
    const spot = this.spots[spotId];
    spot.root.visible = true;
    spot.pop = spotId === 'fireplace' ? 0 : 1;
    this.targetProgress = doneCount / total;
  }

  finish() {
    this.warm = true;
    this.background.material.map = this.backgroundTextures[1];
    this.mom.material.map = this.momTextures[1];
    this.sizeMom();
    // The warm scene already contains the completed repairs.
    for (const { root } of Object.values(this.spots)) root.visible = false;
  }

  jump(id) { this.chars[id].jump = 1; }

  update(dt) {
    this.time += dt;
    const t = this.time;
    this.progress += (this.targetProgress - this.progress) * Math.min(1, dt * 3);
    const cold = this.warm ? 0 : 1 - this.progress;

    for (const spot of Object.values(this.spots)) {
      if (!spot.root.visible || spot.pop === 0) continue;
      spot.pop = Math.max(0, spot.pop - dt * 2.5);
      const scale = 1 + Math.sin(spot.pop * Math.PI) * 0.25;
      spot.root.scale.set(scale, scale, 1);
    }

    const { x, y, w, h } = this.rect;
    for (const c of Object.values(this.chars)) c.jump = Math.max(0, c.jump - dt * 2);
    const mom = this.chars.mom;
    const jump = Math.sin(mom.jump * Math.PI) * h * 0.08;
    const shiver = Math.sin(t * 40) * 1.2 * cold;
    this.mom.position.set(mom.x + shiver, mom.y + mom.height / 2 + jump, 20);

    this.marker.visible = !!this.markerSpot;
    if (this.markerSpot) {
      const d = SPOTS[this.markerSpot];
      const { root } = this.spots[this.markerSpot];
      const ms = this.markerSize * (1 + Math.sin(t * 5) * 0.12);
      const top = Math.min(-y - ms / 2, root.position.y + d.h * h / 2 + ms * 0.6);
      this.marker.position.set(root.position.x, top, 60);
      this.marker.scale.setScalar(ms);
    }

    this.snowMat.opacity = 0.85 * cold;
    for (const d of this.snow) {
      d.v = (d.v + dt * 0.12 * d.s) % 1;
      d.u = (d.u + Math.sin(t + d.s * 10) * dt * 0.02 + 1) % 1;
      d.flake.position.set(x + d.u * w, -(y + d.v * h), 80);
      d.flake.scale.setScalar(d.s * 3);
    }
  }
}
