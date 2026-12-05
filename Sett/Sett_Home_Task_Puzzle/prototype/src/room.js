import {
  Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace, TextureLoader,
} from 'three';
import { CONFIG } from './config.js';
import { roundedPanelGeometry, writePanelMask, clipToPanel, ROOM_MASK } from './panel.js';
import sceneLayout from './Assets/sceneLayout.json';
import coldScene from './Assets/Cold_Scene.png?url';
import warmScene from './Assets/Warm_Scene.png?url';
import sparkImage from './Assets/star_05.png?url';
import coldMom from './Assets/Char_Cold.png?url';
import warmMom from './Assets/Char_Warm.png?url';
import fire from './Assets/Fire.png?url';
import fireTint from './Assets/FireTint.png?url';
import bed from './Assets/Bed.png?url';
import wall from './Assets/Wall.png?url';
import hideWallLight from './Assets/HideWallLight.png?url';
import curtain from './Assets/Window_Curtain.png?url';
import hideWindowLight from './Assets/HideWindowLight.png?url';
import fireIndicator from './Assets/Indicator_Fire.png?url';
import bedIndicator from './Assets/Indicator_Bed.png?url';
import wallIndicator from './Assets/Indicator_Wall.png?url';
import windowIndicator from './Assets/Indicator_Window.png?url';

const plane = new PlaneGeometry(1, 1);
const loader = new TextureLoader();

const WARM_REVEAL_SECONDS = 1.1;
const WARM_REVEAL_PAUSE = 1;
const REPAIR_POP_SECONDS = 0.4;
const WIND_LIFETIME = 0.9;
const WIND_PERIOD = 1.6;

const REVEAL_SLOPE = 0.2;
const SPARK_LIFETIME = 0.1;
const SPARK_RATE = 810;
const REVEAL_YELLOW = new Color(0xffe34f);
const SPARK_END_COLOR = new Color(0xffffff);
// Match the footprint of the old diamond after accounting for the star's transparent padding.
const SPARK_TEXTURE_SCALE = 1.9;

function makeWarmReveal(map, momMap) {
  const mom = sceneLayout.sprites['Char_Warm.png'];
  const momRect = [
    mom.x / referenceWidth,
    1 - (mom.y + mom.height) / referenceHeight,
    mom.width / referenceWidth,
    mom.height / referenceHeight,
  ];
  return new Mesh(plane, new ShaderMaterial({
    uniforms: {
      warmMap: { value: map },
      momMap: { value: momMap },
      momRect: { value: momRect },
      edgeX: { value: -0.14 },
      slope: { value: REVEAL_SLOPE },
      lineColor: { value: REVEAL_YELLOW },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 roomUv;

      void main() {
        roomUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D warmMap;
      uniform vec3 lineColor;
      uniform sampler2D momMap;
      uniform vec4 momRect;
      uniform float edgeX;
      uniform float slope;
      varying vec2 roomUv;

      void main() {
        float edge = edgeX + (roomUv.y - 0.5) * slope;
        float distanceToEdge = roomUv.x - edge;
        float reveal = 1.0 - smoothstep(-0.001, 0.001, distanceToEdge);
        float glow = 1.0 - smoothstep(0.0015, 0.018, abs(distanceToEdge));
        float alpha = glow + reveal * (1.0 - glow);
        vec3 warm = texture2D(warmMap, roomUv).rgb;
        vec2 momUv = (roomUv - momRect.xy) / momRect.zw;
        if (all(greaterThanEqual(momUv, vec2(0.0))) && all(lessThanEqual(momUv, vec2(1.0)))) {
          vec4 character = texture2D(momMap, momUv);
          warm = mix(warm, character.rgb, character.a);
        }
        vec3 color = (lineColor * glow + warm * reveal * (1.0 - glow)) / max(alpha, 0.0001);
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }
    `,
  }));
}

function loadTexture(url) {
  const texture = loader.load(url);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function sprite(map) {
  return new Mesh(plane, new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}

function useTextureAlpha(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    'diffuseColor.a *= texture2D(map, vMapUv).a;'
  );
}

const { width: referenceWidth, height: referenceHeight } = sceneLayout.reference;
const fireBounds = sceneLayout.sprites['Fire.png'];
const bedBounds = sceneLayout.sprites['Bed.png'];
const wallBounds = sceneLayout.sprites['Wall.png'];
const hideWallLightBounds = sceneLayout.sprites['HideWallLight.png'];
const windowBounds = sceneLayout.sprites['Window_Curtain.png'];
const hideWindowLightBounds = sceneLayout.sprites['HideWindowLight.png'];

// Positions are normalized to the scene artwork. Widths and heights set in sceneLayout.
const SPOTS = {
  fireplace: {
    url: fire,
    u: (fireBounds.x + fireBounds.width / 2) / referenceWidth,
    v: (fireBounds.y + fireBounds.height / 2) / referenceHeight,
    w: fireBounds.width / referenceWidth,
    h: fireBounds.height / referenceHeight,
  },
  bed: { url: bed,   
    u: (bedBounds.x + bedBounds.width / 2) / referenceWidth,
    v: (bedBounds.y + bedBounds.height / 2) / referenceHeight,
    w: bedBounds.width / referenceWidth,
    h: bedBounds.height / referenceHeight,},
  wall: { url: wall, lightCover: 'hideWallLight',      
    u: (wallBounds.x + wallBounds.width / 2) / referenceWidth,
    v: (wallBounds.y + wallBounds.height / 2) / referenceHeight,
    w: wallBounds.width / referenceWidth,
    h: wallBounds.height / referenceHeight,},
  hideWallLight: { url: hideWallLight, depth: 1,
    u: (hideWallLightBounds.x + hideWallLightBounds.width / 2) / referenceWidth,
    v: (hideWallLightBounds.y + hideWallLightBounds.height / 2) / referenceHeight,
    w: hideWallLightBounds.width / referenceWidth,
    h: hideWallLightBounds.height / referenceHeight,},
  window: { url: curtain, lightCover: 'hideWindowLight',    
    u: (windowBounds.x + windowBounds.width / 2) / referenceWidth,
    v: (windowBounds.y + windowBounds.height / 2) / referenceHeight,
    w: windowBounds.width / referenceWidth,
    h: windowBounds.height / referenceHeight,},
  hideWindowLight: { url: hideWindowLight, depth: 1,
    u: (hideWindowLightBounds.x + hideWindowLightBounds.width / 2) / referenceWidth,
    v: (hideWindowLightBounds.y + hideWindowLightBounds.height / 2) / referenceHeight,
    w: hideWindowLightBounds.width / referenceWidth,
    h: hideWindowLightBounds.height / referenceHeight,}
};

const INDICATORS = {
  fireplace: { url: fireIndicator, bounds: sceneLayout.sprites['Indicator_Fire.png'] },
  bed: { url: bedIndicator, bounce: 0.06, bounds: sceneLayout.sprites['Indicator_Bed.png'] },
  wall: { url: wallIndicator, bounds: sceneLayout.sprites['Indicator_Wall.png'] },
  window: { url: windowIndicator, bounce: 0.06, bounds: sceneLayout.sprites['Indicator_Window.png'] },
};

const LILY_POS = { u: 0.54, v: 0.88 };

export class Room {
  constructor(scene) {
    this.group = new Group();
    scene.add(this.group);
    this.progress = 0;
    this.targetProgress = 0;
    this.time = 0;

    this.backgroundTextures = [coldScene, warmScene].map(loadTexture);
    this.background = new Mesh(plane, new MeshBasicMaterial({ map: this.backgroundTextures[0] }));
    this.background.renderOrder = -2;
    writePanelMask(this.background.material, ROOM_MASK);
    this.momTextures = [coldMom, warmMom].map(loadTexture);
    this.reveal = makeWarmReveal(this.backgroundTextures[1], this.momTextures[1]);
    this.reveal.visible = false;
    this.revealAt = null;
    this.group.add(this.background, this.reveal);
    this.revealElapsed = 0;
    this.sparkCarry = 0;
    const sparkMaterial = new MeshBasicMaterial({
      map: loadTexture(sparkImage),
      transparent: true,
      depthWrite: false,
    });
    this.sparks = Array.from({ length: 128 }, () => {
      const mesh = new Mesh(plane, sparkMaterial.clone());
      mesh.visible = false;
      mesh.rotation.z = Math.PI / 4;
      this.group.add(mesh);
      return { mesh, age: 0 };
    });

    this.spots = {};
    for (const [id, { url }] of Object.entries(SPOTS)) {
      const map = loadTexture(url);
      const root = new Group();
      const image = sprite(map);
      const visual = new Group();
      visual.add(image);
      root.add(visual);
      root.visible = false;
      this.group.add(root);
      this.spots[id] = { root, visual, image, pop: 0 };
    }

    this.fireTint = sprite(loadTexture(fireTint));
    this.fireTint.material.opacity = 0.9;
    this.fireTint.visible = false;
    this.group.add(this.fireTint);

    // A cover shares its repair's visibility, while only the repair artwork pops.
    for (const [id, { lightCover }] of Object.entries(SPOTS)) {
      if (!lightCover) continue;
      const cover = this.spots[lightCover].root;
      cover.visible = true;
      this.spots[id].root.add(cover);
    }

    this.markers = {};
    for (const [id, { url }] of Object.entries(INDICATORS)) {
      const mesh = sprite(loadTexture(url));
      mesh.material.color.copy(REVEAL_YELLOW);
      mesh.material.onBeforeCompile = useTextureAlpha;
      mesh.visible = false;
      this.group.add(mesh);
      this.markers[id] = { mesh };
    }
    this.markerSpot = null;

    this.mom = sprite(this.momTextures[0]);
    this.group.add(this.mom);
    // Lily keeps her speech anchor and animation state without a separate sprite.
    this.chars = { mom: { jump: 0 }, girl: { jump: 0 } };
    this.warm = false;

    this.snowMat = new MeshBasicMaterial({
      map: this.fireTint.material.map,
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    this.snowMat.onBeforeCompile = useTextureAlpha;
    this.snow = Array.from({ length: 36 }, () => {
      const flake = new Mesh(plane, this.snowMat);
      this.group.add(flake);
      return { flake, u: Math.random(), v: Math.random(), s: 0.4 + Math.random() * 0.6, size: 0.6 + Math.random() * 0.7 };
    });
    const windMaterial = this.snowMat.clone();
    windMaterial.opacity = 0.55;
    windMaterial.onBeforeCompile = useTextureAlpha;
    this.wind = [
      { spot: 'wall', direction: 1, delay: 0.1 },
      { spot: 'window', direction: -1, delay: 0.4 },
    ].map((source) => ({
      ...source,
      particles: Array.from({ length: 8 }, (_, i) => {
        const mesh = new Mesh(plane, windMaterial);
        mesh.visible = false;
        this.group.add(mesh);
        return { mesh, delay: source.delay + i * 0.065, offset: (i % 3 - 1) * 0.018 };
      }),
    }));
    this.group.traverse((object) => {
      if (object.isMesh && object !== this.background) clipToPanel(object.material, ROOM_MASK);
    });
  }

  layout(rect) {
    const w = Math.min(rect.w, rect.h * 16 / 9);
    const h = w * 9 / 16;
    const x = rect.x + (rect.w - w) / 2;
    const y = rect.y + (rect.h - h) / 2;
    this.rect = { x, y, w, h };

    this.background.position.set(x + w / 2, -(y + h / 2), -100);
    this.background.scale.set(w, h, 1);
    if (this.background.geometry !== plane) this.background.geometry.dispose();
    const geometry = roundedPanelGeometry(w, h);
    this.background.geometry = geometry;
    this.reveal.geometry = geometry;
    this.reveal.position.set(this.background.position.x, this.background.position.y, 90);
    this.reveal.scale.copy(this.background.scale);

    for (const [id, { root, image }] of Object.entries(this.spots)) {
      const d = SPOTS[id];
      root.position.set(x + d.u * w, -(y + d.v * h), d.depth ?? 2);
      image.scale.set(d.w * w, d.h * h, 1);
    }
    for (const [id, { lightCover }] of Object.entries(SPOTS)) {
      if (!lightCover) continue;
      const cover = this.spots[lightCover].root;
      cover.position.sub(this.spots[id].root.position);
    }
    const fireplace = this.spots.fireplace;
    this.fireTint.position.set(fireplace.root.position.x + 10, fireplace.root.position.y + 30, 92);
    this.fireTintWidth = 921 * w / referenceWidth;
    this.fireTintHeight = 1062 * h / referenceHeight;
    const lily = this.chars.girl;
    lily.x = x + LILY_POS.u * w;
    lily.y = -(y + LILY_POS.v * h);
    lily.height = h * 0.42 * CONFIG.characters.girl.height;
    this.layoutMom();
    for (const [id, { bounds }] of Object.entries(INDICATORS)) {
      const marker = this.markers[id];
      marker.width = bounds.width * w / referenceWidth;
      marker.height = bounds.height * h / referenceHeight;
      marker.mesh.position.set(
        x + (bounds.x + bounds.width / 2) * w / referenceWidth,
        -(y + (bounds.y + bounds.height / 2) * h / referenceHeight),
        60
      );
      marker.mesh.scale.set(marker.width, marker.height, 1);
    }
  }

  layoutMom() {
    const { x, y, w, h } = this.rect;
    const bounds = sceneLayout.sprites[this.warm ? 'Char_Warm.png' : 'Char_Cold.png'];
    const scaleX = w / referenceWidth;
    const scaleY = h / referenceHeight;
    const mom = this.chars.mom;
    mom.x = x + (bounds.x + bounds.width / 2) * scaleX;
    mom.y = -(y + (bounds.y + bounds.height) * scaleY);
    mom.height = bounds.height * scaleY;
    this.mom.scale.set(bounds.width * scaleX, mom.height, 1);
    this.mom.position.set(mom.x, mom.y + mom.height / 2, 20);
  }

  charTop(id) {
    const c = this.chars[id];
    const y = -(c.y + c.height * 1.03);
    if (id === 'girl') return { x: c.x + 90, y: y + 100};
    return { x: c.x, y };
  }

  setMarker(spotId) {
    if (this.markerSpot) this.markers[this.markerSpot].mesh.visible = false;
    this.markerSpot = spotId;
    if (spotId) this.markers[spotId].mesh.visible = true;
  }

  restore(spotId, doneCount, total) {
    const spot = this.spots[spotId];
    spot.root.visible = true;
    spot.pop = 1;
    this.targetProgress = doneCount / total;
  }

  queueWarmReveal() {
    const curtainPopRemaining = this.spots.window.pop * REPAIR_POP_SECONDS;
    this.revealAt = this.time + curtainPopRemaining + WARM_REVEAL_PAUSE;
  }

  startWarmReveal() {
    this.revealAt = null;
    this.revealElapsed = 0;
    this.sparkCarry = 0;
    this.reveal.material.uniforms.edgeX.value = -0.14;
    this.reveal.visible = true;
  }

  finish() {
    if (this.warm) return;
    this.reveal.visible = false;
    this.warm = true;
    this.background.material.map = this.backgroundTextures[1];
    this.mom.material.map = this.momTextures[1];
    this.layoutMom();
    // The warm scene already contains the completed repairs.
    for (const { root } of Object.values(this.spots)) {
      if (root.parent === this.group) root.visible = false;
    }
  }

  emitSparks(dt, edgeX) {
    this.sparkCarry += dt * SPARK_RATE;
    const count = Math.floor(this.sparkCarry);
    this.sparkCarry -= count;
    for (let i = 0; i < count; i++) {
      const v = Math.random();
      const u = edgeX + (v - 0.5) * REVEAL_SLOPE;
      if (u < 0 || u > 1) continue;
      const spark = this.sparks.find(({ mesh }) => !mesh.visible);
      if (!spark) break;
      spark.age = 0;
      spark.u = u;
      spark.v = v;
      spark.size = 6 + Math.random() * 9;
      spark.rise = 8 + Math.random() * 15;
      spark.mesh.visible = true;
      this.placeSpark(spark, 0);
    }
  }

  updateSparks(dt) {
    for (const spark of this.sparks) {
      if (!spark.mesh.visible) continue;
      spark.age += dt;
      const life = Math.min(1, spark.age / SPARK_LIFETIME);
      this.placeSpark(spark, life);
      spark.mesh.visible = life < 1;
    }
  }

  placeSpark(spark, life) {
    const { x, y, w, h } = this.rect;
    const sway = 5 * Math.cos(life * Math.PI);
    const scale = (1 + Math.cos(life * Math.PI)) / 2;
    spark.mesh.position.set(x + spark.u * w + sway, -(y + (1 - spark.v) * h) + spark.rise * life, 95);
    spark.mesh.scale.setScalar(spark.size * SPARK_TEXTURE_SCALE * scale);
    spark.mesh.material.color.lerpColors(REVEAL_YELLOW, SPARK_END_COLOR, life);
  }

  updateWind() {
    const { w, h } = this.rect;
    for (const { spot, direction, particles } of this.wind) {
      const open = !this.warm && !this.spots[spot].root.visible;
      const origin = this.markers[spot].mesh.position;
      for (const { mesh, delay, offset } of particles) {
        const age = (this.time - delay) % WIND_PERIOD;
        mesh.visible = open && age > 0 && age < WIND_LIFETIME;
        if (!mesh.visible) continue;

        const life = age / WIND_LIFETIME;
        const phase = life * Math.PI * 2;
        const curl = Math.sin(phase);
        const curlSpeed = Math.cos(phase) * Math.PI * 2;
        const travel = direction * w * 0.28;
        const lift = h * 0.12;
        mesh.position.set(
          origin.x + travel * (life + 0.32 * curl),
          origin.y + lift * curl + h * offset,
          54
        );
        mesh.rotation.z = Math.atan2(lift * curlSpeed, travel * (1 + 0.32 * curlSpeed));

        const envelope = Math.sin(Math.PI * life);
        const stretch = 1 + 3 * envelope;
        const size = Math.sqrt(envelope) / 30;
        mesh.scale.set(this.fireTintWidth * size * stretch, this.fireTintHeight * size, 1);
      }
    }
  }

  jump(id) { this.chars[id].jump = 1; }

  update(dt) {
    this.time += dt;
    this.updateSparks(dt);
    if (this.reveal.visible) {
      this.revealElapsed += dt;
      const progress = Math.min(1, this.revealElapsed / WARM_REVEAL_SECONDS);
      const edgeX = -0.14 + 1.28 * progress;
      this.reveal.material.uniforms.edgeX.value = edgeX;
      this.emitSparks(dt, edgeX);
      if (progress === 1) this.finish();
    } else if (this.revealAt !== null && this.time >= this.revealAt) {
      this.startWarmReveal();
    }
    const t = this.time;
    this.progress += (this.targetProgress - this.progress) * Math.min(1, dt * 3);
    const cold = this.warm ? 0 : 1 - this.progress;

    for (const spot of Object.values(this.spots)) {
      if (!spot.root.visible || spot.pop === 0) continue;
      spot.pop = Math.max(0, spot.pop - dt / REPAIR_POP_SECONDS);
      const scale = 1 + Math.sin(spot.pop * Math.PI) * 0.25;
      spot.visual.scale.set(scale, scale, 1);
    }

    const { x, y, w, h } = this.rect;
    const fireplace = this.spots.fireplace;
    this.fireTint.visible = fireplace.root.visible || this.warm;
    if (this.fireTint.visible) {
      const pulse = 1 + 0.104 * Math.sin(t * Math.PI * 2 / 1.6);
      const tintScale = fireplace.visual.scale.x * pulse;
      this.fireTint.scale.set(this.fireTintWidth * tintScale, this.fireTintHeight * tintScale, 1);
    }

    for (const c of Object.values(this.chars)) c.jump = Math.max(0, c.jump - dt * 2);
    const mom = this.chars.mom;
    const jump = Math.sin(mom.jump * Math.PI) * h * 0.08;
    const shiver = Math.sin(t * 40) * 1.2 * cold;
    this.mom.position.set(mom.x + shiver, mom.y + mom.height / 2 + jump, 20);

    if (this.markerSpot) {
      const { mesh, width, height } = this.markers[this.markerSpot];
      const { bounce = 0.12 } = INDICATORS[this.markerSpot];
      const pulse = 1 + Math.sin(t * 5) * bounce;
      mesh.scale.set(width * pulse, height * pulse, 1);
    }

    this.updateWind();
    this.snowMat.opacity = 0.85 * cold;
    for (const d of this.snow) {
      d.v = (d.v + dt * 0.12 * d.s) % 1;
      d.u = (d.u + Math.sin(t + d.s * 10) * dt * 0.02 + 1) % 1;
      d.flake.position.set(x + d.u * w, -(y + d.v * h), 80);
      const scale = d.size / 30;
      d.flake.scale.set(this.fireTintWidth * scale, this.fireTintHeight * scale, 1);
    }
  }
}
