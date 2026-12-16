/* APEX OVERDRIVE — moteur Three.js
 * Monde reconstruisable par niveau (tracé + thème), 4 carrosseries,
 * radars, IA scalable, caméra chasse, marques de pneus, poussière. */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RaceAudio } from "./audio";
import { CACHE_NAME } from "../offline";
import type { CarDef, Env, LevelDef, TrackDef } from "./data";
import { AI_TUNING, CAR_MODELS, RADAR_FINE, REAL_TRACKS, RIVALS, RIVAL_MODELS, bossOf, levelRefCar } from "./data";

const N = 900;
const PLAYER_TOP_BOOST = 1.15; // vitesse de pointe réelle du joueur = topSpeed de la fiche × ce facteur
const HALF_B = 3.6; // demi-largeur du raccourci (étroit)
const BAT_B = HALF_B + 2.2; // glissières du raccourci
let LV_VARIANT = 0; // variante de décor (0..3) selon le niveau
let HALF_W = 9; // demi-largeur de piste (varie selon le circuit)
let BARRIER_AT = HALF_W + 6;

export interface FrameData {
  speedKmh: number;
  gear: string;
  rpm: number;
  rpmLabel: string;
  timerMs: number;
  bestMs: number | null;
  lap: number;
  position: number;
  cars: { x: number; y: number }[];
  offTrack: boolean;
  speed01: number;
  inRadar: number | null; // limite si dans une zone radar, sinon null
  nitro: number; // réserve 0..1
  nitroActive: boolean;
  nitroTurbo: boolean;
  damage: number; // 0..100
  turn: { dir: number; dist: number; sharp: boolean }; // prochain virage : dir -1 gauche / 1 droite / 0 aucun
  finished: boolean; // le joueur a franchi la ligne d'arrivée (bloque les pauses du tutoriel)
  ahead: number[]; // route devant (x,y alternés, repère de la voiture, en mètres)
  gapAhead: number | null; // écart en secondes avec la voiture devant, null si aucune
  gapBehind: number | null; // écart en secondes avec la voiture derrière, null si aucune
}

export interface Standing {
  name: string;
  colorCss: string;
  isPlayer: boolean;
  bestMs: number | null;
  totalMs: number | null;
  finished: boolean;
  status: string;
}

export interface ResultsData {
  position: number;
  totalMs: number;
  bestMs: number | null;
  lapTimes: number[];
  standings: Standing[];
  fines: number;
  damage: number;
  wrecked: boolean;
}

export interface Callbacks {
  onReady(mapPath: string): void;
  onSession(label: string): void;
  onCountdown(n: number): void;
  onGo(): void;
  onLap(lap: number, lastMs: number | null, bestMs: number | null, totalLaps: number): void;
  onFrame(f: FrameData): void;
  onWrongWay(v: boolean): void;
  onRadar(d: { speed: number; limit: number; fine: number }): void;
  onResults(r: ResultsData): void;
  onPauseChange(paused: boolean): void;
  onFlyover(active: boolean): void;
}

export interface GameAPI {
  loadLevel(level: LevelDef, car: CarDef, damage?: number): void;
  startRace(): void;
  startRaceFlyover(): void;
  getResults(): ResultsData;
  skipFlyover(): void;
  openGuide(): void;
  closeGuide(): void;
  startIntro(): void;
  endIntro(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  toMenu(): void;
  setSound(on: boolean): void;
  setMusic(on: boolean): void;
  ensureAudio(): void;
    setVolume(v: number): void;
    setMusicLevel(v: number): void;
    input(name: "up" | "down" | "left" | "right" | "hand" | "nitro" | "rev", on: boolean): void;
    setSteer(v: number | null): void;
    setMobile(on: boolean): void;
    respawn(): void;
    setOptions(o: { camera?: "behind" | "up"; quality?: "medium" | "high"; autoSteer?: boolean }): void;
    showroom(car: CarDef): void;
    dispose(): void;
}

/* ---------------- utilitaires ---------------- */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const wrapAngle = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

function makeCanvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  return cv;
}

/* fusion manuelle de géométries indexées (position/normal/uv/color) —
   évite la dépendance BufferGeometryUtils qui peut renvoyer null */
function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vCount = 0;
  let iCount = 0;
  for (const p of parts) {
    vCount += p.attributes.position.count;
    iCount += p.index ? p.index.count : p.attributes.position.count; // synthesize si non indexée
  }
  const pos = new Float32Array(vCount * 3);
  const nor = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const col = new Float32Array(vCount * 3);
  const idx = new Uint32Array(iCount);
  let vo = 0;
  let io = 0;
  for (const p of parts) {
    const pc = p.attributes.position.count;
    (p.attributes.position.array as Float32Array).forEach((v, i) => (pos[vo * 3 + i] = v));
    if (p.attributes.normal) (p.attributes.normal.array as Float32Array).forEach((v, i) => (nor[vo * 3 + i] = v));
    if (p.attributes.uv) (p.attributes.uv.array as Float32Array).forEach((v, i) => (uv[vo * 2 + i] = v));
    if (p.attributes.color) (p.attributes.color.array as Float32Array).forEach((v, i) => (col[vo * 3 + i] = v));
    if (p.index) {
      for (let i = 0; i < p.index.count; i++) idx[io + i] = p.index.getX(i) + vo;
      io += p.index.count;
    } else {
      for (let i = 0; i < pc; i++) idx[io + i] = vo + i;
      io += pc;
    }
    vo += pc;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

let MAX_ANISO = 4; // filtrage anisotrope maximal (fixé à l'init du renderer) : textures de voitures nettes à l'arrière

function canvasTex(cv: HTMLCanvasElement, rx = 1, ry = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* textures photographiques réelles (CC0, Poly Haven — voir public/textures/LICENCE.md) :
   sols et façades des ambiances ; repli silencieux sur la couleur du matériau si absente */
const photoTexCache = new Map<string, THREE.Texture>();
const photoTexLoader = new THREE.TextureLoader();
function photoTex(url: string, repeat: number): THREE.Texture {
  const key = `${url}:${repeat}`;
  const hit = photoTexCache.get(key);
  if (hit) return hit;
  const tex = photoTexLoader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = MAX_ANISO;
  photoTexCache.set(key, tex);
  return tex;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h: number;
  if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (mx === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h, s, l];
}
function hueToRgb(p: number, q: number, t: number): number {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [hueToRgb(p, q, h + 1 / 3), hueToRgb(p, q, h), hueToRgb(p, q, h - 1 / 3)];
}

/* peinture sélective : remplace la teinte de la carrosserie dans la texture du modèle.
 * Les vitres sont protégées par un masque GÉOMÉTRIQUE calculé au chargement du modèle :
 * triangles situés dans la moitié haute, inclinés (pas le toit) et texels sombres —
 * pare-brise, vitres latérales et lunette arrière ne sont jamais teintés, quoi qu'il arrive. */
let carTemplateSource: Map<string, THREE.Group> | null = null;
const paintTexCache = new Map<string, THREE.Texture>();
const paintTexWaiters = new Map<string, ((tex: THREE.Texture) => void)[]>();
const GLASS_RES = 512;
const glassMasks = new Map<string, Uint8Array>();
const lightMasks = new Map<string, { tail: Uint8Array | null; head: Uint8Array | null }>();
const lightEmissiveCache = new Map<string, THREE.Texture>();
const CAR_FINISH: Record<string, { metal: number; rough: number; coat: number }> = {
  gtrace: { metal: 0.15, rough: 0.48, coat: 0.25 },
  white: { metal: 0.2, rough: 0.32, coat: 0.5 },
  gray: { metal: 0.25, rough: 0.42, coat: 0.4 },
};
const CAR_FINISH_DEFAULT = { metal: 0.16, rough: 0.36, coat: 0.4 };

function lightEmissive(key: string): THREE.Texture | undefined {
  const hit = lightEmissiveCache.get(key);
  if (hit) return hit;
  const mk = lightMasks.get(key);
  if (!mk || (!mk.tail && !mk.head)) return undefined;
  const cv = document.createElement("canvas");
  cv.width = GLASS_RES;
  cv.height = GLASS_RES;
  const ctx = cv.getContext("2d")!;
  const im = ctx.createImageData(GLASS_RES, GLASS_RES);
  const d = im.data;
  for (let i = 0; i < GLASS_RES * GLASS_RES; i++) {
    if (mk.tail && mk.tail[i]) { d[i * 4] = 255; d[i * 4 + 1] = 70; d[i * 4 + 2] = 45; d[i * 4 + 3] = 255; }
    else if (mk.head && mk.head[i]) { d[i * 4] = 255; d[i * 4 + 1] = 225; d[i * 4 + 2] = 170; d[i * 4 + 3] = 255; }
  }
  ctx.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  lightEmissiveCache.set(key, tex);
  return tex;
}
function rasterGlassTri(mask: Uint8Array, uvs: number[][]): void {
  const P = uvs.map(([u, v]) => [u * GLASS_RES, v * GLASS_RES]);
  let minX = GLASS_RES, maxX = 0, minY = GLASS_RES, maxY = 0;
  for (const [x, y] of P) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  minX = Math.max(0, Math.floor(minX)); maxX = Math.min(GLASS_RES - 1, Math.ceil(maxX));
  minY = Math.max(0, Math.floor(minY)); maxY = Math.min(GLASS_RES - 1, Math.ceil(maxY));
  const [ax, ay] = P[0], [bx, by] = P[1], [cx, cy] = P[2];
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-9) return;
  const sgn = area > 0 ? 1 : -1;
  for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
    const fx = px + 0.5, fy = py + 0.5;
    const e0 = (bx - ax) * (fy - ay) - (by - ay) * (fx - ax);
    const e1 = (cx - bx) * (fy - by) - (cy - by) * (fx - bx);
    const e2 = (ax - cx) * (fy - cy) - (ay - cy) * (fx - cx);
    if (e0 * sgn >= 0 && e1 * sgn >= 0 && e2 * sgn >= 0) mask[py * GLASS_RES + px] = 1;
  }
}
function buildGlassMask(modelKey: string, root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const h = Math.max(0.01, size.y);
  const mask = new Uint8Array(GLASS_RES * GLASS_RES);
  const tailMask = new Uint8Array(GLASS_RES * GLASS_RES);
  const headMask = new Uint8Array(GLASS_RES * GLASS_RES);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    const img = mat?.map?.image as (HTMLImageElement & { width: number }) | undefined;
    if (!img || !img.width) return;
    const cv = document.createElement("canvas");
    cv.width = img.width; cv.height = img.height;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const geo = m.geometry as THREE.BufferGeometry;
    const pos = geo.getAttribute("position") as THREE.BufferAttribute | undefined;
    const nor = geo.getAttribute("normal") as THREE.BufferAttribute | undefined;
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute | undefined;
    if (!pos || !uv) return;
    const idx = geo.index;
    const triCount = (idx ? idx.count : pos.count) / 3;
    const nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
      const yNorm = ((a.y + b.y + c.y) / 3 - box.min.y) / h;
      const zNorm = ((a.z + b.z + c.z) / 3 - box.min.z) / Math.max(0.01, size.z);
      const rearZone = zNorm < 0.22 && yNorm > 0.2 && yNorm < 0.8;
      const frontZone = zNorm > 0.8 && yNorm > 0.3 && yNorm < 0.85;
      if (rearZone || frontZone) {
        let rs = 0, gs = 0, bs = 0;
        const fl2 = mat.map!.flipY;
        for (const [u, v] of [[uv.getX(i0), uv.getY(i0)], [uv.getX(i1), uv.getY(i1)], [uv.getX(i2), uv.getY(i2)]]) {
          const vi2 = fl2 ? 1 - v : v;
          const sx2 = Math.min(cv.width - 1, Math.max(0, Math.round(u * (cv.width - 1))));
          const sy2 = Math.min(cv.height - 1, Math.max(0, Math.round(vi2 * (cv.height - 1))));
          const p2 = (sy2 * cv.width + sx2) * 4;
          rs += px[p2] / 255; gs += px[p2 + 1] / 255; bs += px[p2 + 2] / 255;
        }
        rs /= 3; gs /= 3; bs /= 3;
        const uvTri = [[uv.getX(i0), uv.getY(i0)], [uv.getX(i1), uv.getY(i1)], [uv.getX(i2), uv.getY(i2)]];
        if (rearZone) {
          const [, , l2] = rgbToHsl(rs, gs, bs);
          if (rs > gs * 1.3 && rs > bs * 1.3 && l2 < 0.75) rasterGlassTri(tailMask, uvTri);
        } else {
          const [, , l2] = rgbToHsl(rs, gs, bs);
          if (l2 > 0.72 && rs > bs + 0.1 && gs > bs * 0.85) rasterGlassTri(headMask, uvTri);
        }
      }
      if (yNorm < 0.45) continue; // la vitre est toujours dans la moitié haute
      if (nor) n.fromBufferAttribute(nor, i0).applyMatrix3(nm).normalize();
      else n.copy(b).sub(a).cross(c.clone().sub(a)).normalize();
      if (Math.abs(n.y) > 0.72) continue; // toit et capot (presque plats) : jamais de la vitre
      let sl = 0, ss = 0;
      const flip = mat.map!.flipY;
      for (const [u, v] of [[uv.getX(i0), uv.getY(i0)], [uv.getX(i1), uv.getY(i1)], [uv.getX(i2), uv.getY(i2)]]) {
        const vi = flip ? 1 - v : v;
        const sx = Math.min(cv.width - 1, Math.max(0, Math.round(u * (cv.width - 1))));
        const sy = Math.min(cv.height - 1, Math.max(0, Math.round(vi * (cv.height - 1))));
        const p0 = (sy * cv.width + sx) * 4;
        const [, s, l] = rgbToHsl(px[p0] / 255, px[p0 + 1] / 255, px[p0 + 2] / 255);
        sl += l; ss += s;
      }
      if (sl / 3 > 0.5 || ss / 3 > 0.5) continue; // capot, phares, décos claires : pas la vitre
      rasterGlassTri(mask, [[uv.getX(i0), uv.getY(i0)], [uv.getX(i1), uv.getY(i1)], [uv.getX(i2), uv.getY(i2)]]);
    }
  });
  const dil = new Uint8Array(mask);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const x = i % GLASS_RES, y = (i / GLASS_RES) | 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny2 = y + dy;
      if (nx >= 0 && nx < GLASS_RES && ny2 >= 0 && ny2 < GLASS_RES) dil[ny2 * GLASS_RES + nx] = 1;
    }
  }
  glassMasks.set(modelKey, dil);
  const dil1 = (src: Uint8Array): Uint8Array => {
    const out = new Uint8Array(src);
    for (let i = 0; i < src.length; i++) {
      if (!src[i]) continue;
      const x = i % GLASS_RES, y = (i / GLASS_RES) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < GLASS_RES && ny >= 0 && ny < GLASS_RES) out[ny * GLASS_RES + nx] = 1;
      }
    }
    return out;
  };
  const area = GLASS_RES * GLASS_RES;
  const keepLightClusters = (src: Uint8Array, minPx: number): Uint8Array => {
    const out = new Uint8Array(src.length);
    const seen = new Uint8Array(src.length);
    const stack: number[] = [];
    const comp: number[] = [];
    for (let i = 0; i < src.length; i++) {
      if (!src[i] || seen[i]) continue;
      stack.length = 0; comp.length = 0;
      stack.push(i); seen[i] = 1;
      while (stack.length) {
        const j = stack.pop()!;
        comp.push(j);
        const x = j % GLASS_RES, y = (j / GLASS_RES) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= GLASS_RES || ny < 0 || ny >= GLASS_RES) continue;
          const k = ny * GLASS_RES + nx;
          if (src[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
        }
      }
      if (comp.length >= minPx) for (const j of comp) out[j] = 1;
    }
    return out;
  };
  const tailRaw = keepLightClusters(tailMask, 24);
  const headRaw = keepLightClusters(headMask, 24);
  let cntT = 0;
  for (let i = 0; i < area; i++) if (tailRaw[i]) cntT++;
  let cntH = 0;
  for (let i = 0; i < area; i++) if (headRaw[i]) cntH++;
  const tail = cntT > 0 && cntT < area * 0.01 ? dil1(tailRaw) : null;
  const head = cntH > 0 && cntH < area * 0.04 ? dil1(headRaw) : null;
  if (tail || head) lightMasks.set(modelKey, { tail, head });
}
function requestPaintTexture(modelKey: string, paint: number, apply: (tex: THREE.Texture) => void): void {
  const key = `${modelKey}:${paint}`;
  const hit = paintTexCache.get(key);
  if (hit) { apply(hit); return; }
  const list = paintTexWaiters.get(key) ?? [];
  list.push(apply);
  paintTexWaiters.set(key, list);
  if (list.length > 1) return; // recolorisation déjà en cours pour cette couleur
  window.setTimeout(() => {
    const tpl = carTemplateSource?.get(modelKey);
    let mesh: THREE.Mesh | undefined;
    tpl?.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
    const srcMap = mesh ? (mesh.material as THREE.MeshStandardMaterial).map : undefined;
    const img = srcMap?.image as (HTMLImageElement & { width: number }) | undefined;
    if (!mesh || !srcMap || !img || !img.width) { paintTexWaiters.delete(key); return; }
    const cv = document.createElement("canvas");
    cv.width = img.width; cv.height = img.height;
    const ctx = cv.getContext("2d");
    if (!ctx) { paintTexWaiters.delete(key); return; }
    ctx.drawImage(img, 0, 0);
    const im = ctx.getImageData(0, 0, cv.width, cv.height);
    const d = im.data;
    const pr = ((paint >> 16) & 255) / 255, pg = ((paint >> 8) & 255) / 255, pb = (paint & 255) / 255;
    const [ph, ps] = rgbToHsl(pr, pg, pb);
    /* teinte dominante de la carrosserie : histogramme des pixels franchement colorés.
       Ça permet de ne repeindre QUE la famille de teinte du corps — vitres, pneus,
       décos neutres et phares gardent leur couleur d'origine quoi qu'il arrive. */
    const hueHist = new Float64Array(36);
    const lHist = new Float64Array(256);
    let satCount = 0, totCount = 0, lCnt = 0;
    for (let i = 0; i < d.length; i += 4) {
      const [h0, s0, l0] = rgbToHsl(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
      totCount++;
      if (s0 >= 0.3 && l0 > 0.12 && l0 < 0.95) { hueHist[Math.min(35, Math.floor(h0 * 36))] += s0; satCount++; }
      if (s0 >= 0.3 || l0 >= 0.3) { lHist[Math.min(255, Math.floor(l0 * 255))]++; lCnt++; }
    }
    let domH = 0, bestH = -1;
    for (let b2 = 0; b2 < 36; b2++) if (hueHist[b2] > bestH) { bestH = hueHist[b2]; domH = (b2 + 0.5) / 36; }
    const coloredBody = satCount / Math.max(1, totCount) > 0.06;
    /* luminance médiane du corps : la peinture épouse la teinte du coloris acheté, les
       ombrages restent proportionnels (une voiture grise devient un vrai jaune, pas terne) */
    let lMed = 0.5;
    { let acc = 0; for (let b2 = 0; b2 < 256; b2++) { acc += lHist[b2]; if (acc >= lCnt / 2) { lMed = Math.max(0.12, (b2 + 0.5) / 255); break; } } }
    const lPaint = rgbToHsl(pr, pg, pb)[2];
    const mask = glassMasks.get(modelKey);
    const W = cv.width, H = cv.height;
    for (let i = 0; i < d.length; i += 4) {
      const p = i >> 2;
      if (mask) {
        const mx = Math.min(GLASS_RES - 1, (((p % W) + 0.5) * GLASS_RES / W) | 0);
        const my = Math.min(GLASS_RES - 1, ((((p / W) | 0) + 0.5) * GLASS_RES / H) | 0);
        if (mask[my * GLASS_RES + mx]) continue; // vitre détectée par la géométrie : jamais teintée
      }
      const r0 = d[i] / 255, g0 = d[i + 1] / 255, b0 = d[i + 2] / 255;
      const [h, s, l] = rgbToHsl(r0, g0, b0);
      if (l < 0.1) continue; // pneus / ombres profondes : inchangés
      const dh = Math.min(Math.abs(h - domH), 1 - Math.abs(h - domH));
      if (b0 > r0 * 1.22 && b0 > g0 * 1.12 && l < 0.3 && !(coloredBody && dh < 0.15)) continue; // vitre bleutée très sombre : filet
      const redLight = (h < 0.035 || h > 0.965) && s >= 0.5 && l >= 0.2 && l <= 0.62;
      if (redLight && !(ph < 0.035 || ph > 0.965)) continue; // feux arrière rouges cuits dans la texture : préservés
      let paintable: boolean;
      if (coloredBody) {
        /* la peinture achetée doit prendre TOUT le corps : toutes les zones saturées sont
           repeintes (peu importe leur teinte d'origine — fini les liveries bicolores qui
           restaient), les parties claires suivent ; pneus, vitres et feux restent protégés */
        paintable = s >= 0.22 || (l >= 0.3 && l <= 0.92);
      } else {
        paintable = l >= 0.2; // carrosserie blanche/grise : ombres peintes aussi, détails très sombres préservés
      }
      if (!paintable) continue;
      const ns = s < 0.15 ? ps * 0.85 : ps;
      const lOut = Math.min(0.95, Math.max(0.08, lPaint * l / lMed));
      const [r, g, b] = hslToRgb(ph, ns, lOut);
      d[i] = Math.round(r * 255); d[i + 1] = Math.round(g * 255); d[i + 2] = Math.round(b * 255);
    }
    ctx.putImageData(im, 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = srcMap.flipY;
    tex.wrapS = srcMap.wrapS;
    tex.wrapT = srcMap.wrapT;
    tex.anisotropy = Math.max(MAX_ANISO, srcMap.anisotropy);
    paintTexCache.set(key, tex);
    for (const fn of paintTexWaiters.get(key) ?? []) fn(tex);
    paintTexWaiters.delete(key);
  }, 0);
}


/* ---------------- géométrie du tracé ---------------- */

/** Rayon minimal de la ligne centrale. Doit dépasser la demi-largeur piste + vibreurs
 *  + glissières (BARRIER_AT = 15 m) sinon les rubans de bord se replient sur eux-mêmes. */
let MIN_RADIUS = 22;

/** Rayon du cercle passant par les points i-k, i, i+k (grand = ligne droite). */
function loopRadius(xs: number[], zs: number[], i: number, k = 4): number {
  const n = xs.length;
  const a = (i - k + n) % n;
  const c = (i + k) % n;
  const abx = xs[i] - xs[a], abz = zs[i] - zs[a];
  const bcx = xs[c] - xs[i], bcz = zs[c] - zs[i];
  const cax = xs[a] - xs[c], caz = zs[a] - zs[c];
  const area2 = Math.abs(abx * (zs[c] - zs[a]) - abz * (xs[c] - xs[a])); // 2 × aire
  if (area2 < 1e-9) return 1e9;
  return (Math.hypot(abx, abz) * Math.hypot(bcx, bcz) * Math.hypot(cax, caz)) / (2 * area2);
}

/** Redistribue les points d'une boucle fermée à intervalles réguliers (abscisse curviligne). */
function resampleLoop(xs: number[], zs: number[]): void {
  const n = xs.length;
  const cum = [0];
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(xs[i % n] - xs[i - 1], zs[i % n] - zs[i - 1]));
  const total = cum[n];
  const nx: number[] = [];
  const nz: number[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const d = (total * i) / n;
    while (cum[j + 1] < d) j++;
    const f = (d - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
    nx.push(xs[j] + (xs[(j + 1) % n] - xs[j]) * f);
    nz.push(zs[j] + (zs[(j + 1) % n] - zs[j]) * f);
  }
  for (let i = 0; i < n; i++) { xs[i] = nx[i]; zs[i] = nz[i]; }
}

/** Adoucit uniquement les portions dont le rayon est < MIN_RADIUS (épingles, chicanes serrées).
 *  Les parties déjà larges ne bougent pas : le dessin du circuit est conservé. */
function limitCurvature(xs: number[], zs: number[]): void {
  const n = xs.length;
  const W = 5;
  const A = 0.35;
  for (let it = 0; it < 3000; it++) {
    const bad: number[] = [];
    for (let i = 0; i < n; i++) if (loopRadius(xs, zs, i) < MIN_RADIUS) bad.push(i);
    if (!bad.length) break;
    const px = xs.slice();
    const pz = zs.slice();
    for (const i of bad) {
      for (let d = -W; d <= W; d++) {
        const k = (i + d + n) % n;
        const ax = (xs[(k - W + n) % n] + xs[(k + W) % n]) / 2;
        const az = (zs[(k - W + n) % n] + zs[(k + W) % n]) / 2;
        const w = A * (1 - Math.abs(d) / (W + 1));
        px[k] += (ax - px[k]) * w;
        pz[k] += (az - pz[k]) * w;
      }
    }
    for (let i = 0; i < n; i++) { xs[i] = px[i]; zs[i] = pz[i]; }
    if (it % 50 === 49) resampleLoop(xs, zs); // garde un pas régulier pendant le lissage
  }
  resampleLoop(xs, zs);
}

/* ---------------- textures ---------------- */

/* teinte du bitume selon l'ambiance : chaque circuit a son asphalte (gris froid en ville,
 * délavé chaud sur la côte, acier en montagne, ocre au désert, vert sombre en forêt) */
const ASPHALT_TINT: Record<Env, string> = {
  city: "#3e434c",
  coast: "#56504a",
  mountain: "#494e54",
  desert: "#5c5244",
  forest: "#3f463e",
};

function asphaltCanvas(env: Env, night = false): HTMLCanvasElement {
  const base = ASPHALT_TINT[env] ?? "#484b52";
  return makeCanvas(256, 256, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    if (night) { c.fillStyle = "rgba(8,10,16,0.26)"; c.fillRect(0, 0, 256, 256); }
    for (let i = 0; i < 2600; i++) {
      const g = 62 + Math.random() * 40;
      c.fillStyle = `rgba(${g},${g},${g + 4},${0.18 + Math.random() * 0.28})`;
      c.fillRect(Math.random() * 256, Math.random() * 256, 1.6, 1.6);
    }
    c.fillStyle = "rgba(10,10,12,0.12)";
    c.fillRect(70, 0, 26, 256);
    c.fillRect(160, 0, 26, 256);
  });
}

const CURB_PAIRS: [string, string][] = [["#d63a2f", "#efece2"], ["#e8b923", "#1a1d22"], ["#2f6fd0", "#efece2"], ["#2f9e5e", "#efece2"]];
function curbCanvas(variant = 0): HTMLCanvasElement {
  const [ca, cb] = CURB_PAIRS[variant % 4];
  return makeCanvas(64, 64, (c) => {
    c.fillStyle = ca;
    c.fillRect(0, 0, 64, 32);
    c.fillStyle = cb;
    c.fillRect(0, 32, 64, 32);
    c.fillStyle = "rgba(0,0,0,0.18)";
    for (let y = 0; y < 64; y += 8) c.fillRect(0, y, 64, 1);
  });
}

function checkerCanvas(sq = 8): HTMLCanvasElement {
  return makeCanvas(256, 256, (c) => {
    const s = 256 / sq;
    for (let y = 0; y < sq; y++)
      for (let x = 0; x < sq; x++) {
        c.fillStyle = (x + y) % 2 ? "#111318" : "#e8e6dd";
        c.fillRect(x * s, y * s, s, s);
      }
  });
}





function windowsCanvas(): HTMLCanvasElement {
  return makeCanvas(64, 128, (c) => {
    c.fillStyle = "#161c26";
    c.fillRect(0, 0, 64, 128);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 6; x++) {
        const lit = Math.random() < 0.42;
        c.fillStyle = lit
          ? Math.random() < 0.75 ? "rgba(255,196,106,0.95)" : "rgba(180,220,255,0.9)"
          : "rgba(30,38,50,0.9)";
        c.fillRect(4 + x * 10, 4 + y * 8, 6, 5);
      }
  });
}

function glowCanvas(inner: string, outer: string): HTMLCanvasElement {
  return makeCanvas(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 8, 128, 128, 128);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, outer);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
}

function seatsCanvas(): HTMLCanvasElement {
  return makeCanvas(512, 64, (c) => {
    c.fillStyle = "#14181f";
    c.fillRect(0, 0, 512, 64);
    const cols = ["#d63a2f", "#ffb020", "#e8e6dd", "#3d4653", "#d63a2f", "#e8e6dd"];
    for (let row = 0; row < 4; row++)
      for (let x = 0; x < 128; x++) {
        c.fillStyle = cols[Math.floor(Math.random() * cols.length)];
        c.globalAlpha = Math.random() < 0.24 ? 0.14 : 0.9;
        c.fillRect(x * 4, 6 + row * 15, 3, 9);
      }
    c.globalAlpha = 1;
  });
}

function roundelCanvas(num: string, bg: string, fg: string): HTMLCanvasElement {
  return makeCanvas(128, 128, (c) => {
    c.clearRect(0, 0, 128, 128);
    c.fillStyle = bg;
    c.beginPath();
    c.arc(64, 64, 60, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = fg;
    c.font = "900 72px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(num, 64, 68);
  });
}

function radarSignCanvas(limit: number): HTMLCanvasElement {
  return makeCanvas(128, 128, (c) => {
    c.clearRect(0, 0, 128, 128);
    c.fillStyle = "#f2f0e6";
    c.beginPath();
    c.arc(64, 64, 60, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#d4262c";
    c.lineWidth = 14;
    c.beginPath();
    c.arc(64, 64, 52, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "#14161a";
    c.font = "800 52px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(String(limit), 64, 68);
  });
}

/* ---------------- état voiture ---------------- */

interface CarState {
  route: number; // 0 = piste principale, 1..n = embranchement branches[n-1]
  wantBranch: boolean;
  group: THREE.Group;
  body: THREE.Group;
  wheelsSpin: THREE.Mesh[];
  wheelsSteer: THREE.Group[];
  brakeMats: THREE.MeshStandardMaterial[];
  pos: THREE.Vector3;
  heading: number;
  speed: number;
  steerVis: number;
  drift: number;
  isPlayer: boolean;
  name: string;
  css: string;
  skill: number;
  reaction: number;
  topSpeed: number;
  latAccel: number;
  accel: number;
  idx: number;
  progress: number;
  linePasses: number;
  lapStart: number;
  lapValid: boolean;
  raceStart: number | null;
  lapTimes: number[];
  bestLap: number;
  finished: boolean;
  finishTotal: number;
  offTrack: boolean;
  onCurb: boolean;
  lateral: number;
  wrongWayT: number;
  stuckT: number;
  mapX: number;
  mapY: number;
  flames: THREE.Mesh[];
  overtakeSide: number;
  overtakeT: number;
  nitroRes: number;
  damage: number; // 0..100
  lineBias: number; // tendance de trajectoire propre à chaque pilote
  paceSeed: number;
  kickX: number; // impulsion latérale (rebond) en m/s, amortie
  kickZ: number;
  hopY: number; // petit saut visuel (suspension) sur impact / vibreur
  hopV: number;
  wallT: number; // anti-répétition des impacts contre la glissière
  assist: number; // force de l'ajustement dynamique de rythme (IA)
  duel: boolean; // rival principal : colle au joueur
  nitroMult: number;
}

interface RadarState {
  idx: number;
  limit: number;
  lastLap: number;
}

/** Un itinéraire (piste principale cyclique, ou raccourci ouvert prolongé par la piste principale). */
interface Route {
  samples: THREE.Vector3[];
  tangents: THREE.Vector3[];
  normals: THREE.Vector3[];
  kappa: number[];
  n: number;
  cyc: boolean;
}

interface BranchInfo {
  r: Route;
  a: number; // échantillon principal de départ
  b: number; // échantillon principal d'arrivée
  span: number; // nombre d'échantillons principaux court-circuités
  m: number; // échantillons propres au raccourci
  len: number; // longueur du raccourci (m)
}

interface TrackData {
  main: Route;
  branches: BranchInfo[];
  curve: THREE.CatmullRomCurve3;
  samples: THREE.Vector3[];
  tangents: THREE.Vector3[];
  normals: THREE.Vector3[];
  kappa: number[];
  startIdx: number;
  trackLen: number;
  mapPath: string;
  radars: RadarState[];
  inTunnel: boolean[];
  arrivalBanners: THREE.Mesh[];
}

const rix = (r: Route, i: number): number => (r.cyc ? ((i % r.n) + r.n) % r.n : Math.max(0, Math.min(r.n - 1, i)));

/* ====================================================================== */

export function createGame(container: HTMLElement, cb: Callbacks): GameAPI {
  const audio = new RaceAudio();

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  MAX_ANISO = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.6));
  renderer.setSize(container.clientWidth || window.innerWidth || 1, container.clientHeight || window.innerHeight || 1);
  renderer.setClearColor(0x0a0e14, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  const cvs = renderer.domElement;
  cvs.style.position = "absolute";
  cvs.style.inset = "0";
  cvs.style.zIndex = "0";
  cvs.style.display = "block";
  container.appendChild(cvs);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x7d4f38, 340, 1300);

  const camera = new THREE.PerspectiveCamera(62, 1, 1, 3200); // near=1 : meilleure précision de profondeur
  camera.position.set(0, 60, 200);
  scene.add(camera);

  /* post-traitement : bloom léger pour faire vibrer les lumières */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.6, 0.8);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* ciel + lumières (thématisables) */
  const SUN_DIR = new THREE.Vector3(0.62, 0.16, -0.42).normalize();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x182742) },
      uMid: { value: new THREE.Color(0x8a4f42) },
      uHorizon: { value: new THREE.Color(0xe0834c) },
      uSunDir: { value: SUN_DIR },
      uSunColor: { value: new THREE.Color(0xffc07a) },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uZenith; uniform vec3 uMid; uniform vec3 uHorizon;
      uniform vec3 uSunDir; uniform vec3 uSunColor;
      void main(){
        float h = clamp(vDir.y,-0.1,1.0);
        vec3 col;
        if (h < 0.0) col = mix(uHorizon*0.55, uHorizon, 1.0+h*6.0);
        else { float t = pow(h,0.5); col = t<0.35 ? mix(uHorizon,uMid,t/0.35) : mix(uMid,uZenith,(t-0.35)/0.65); }
        float sd = max(dot(normalize(vDir),uSunDir),0.0);
        col += uSunColor*(pow(sd,220.0)*1.4 + pow(sd,8.0)*0.30);
        gl_FragColor = vec4(col,1.0);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 16), skyMat));

  const sunSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: canvasTex(glowCanvas("rgba(255,214,150,0.9)", "rgba(255,150,70,0.35)")),
      transparent: true, depthWrite: false, fog: false,
    })
  );
  sunSprite.position.copy(SUN_DIR).multiplyScalar(1250);
  sunSprite.scale.setScalar(230);
  sunSprite.material.opacity = 0.55;
  scene.add(sunSprite);

  const hemi = new THREE.HemisphereLight(0x7587a8, 0x3c4a2c, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffb37a, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 480;
  const SH = 115;
  sun.shadow.camera.left = -SH;
  sun.shadow.camera.right = SH;
  sun.shadow.camera.top = SH;
  sun.shadow.camera.bottom = -SH;
  sun.shadow.bias = -0.0006;
  sun.position.copy(SUN_DIR).multiplyScalar(220);
  scene.add(sun);
  scene.add(sun.target);

  /* le sol est construit par niveau (herbe / sable / île + eau) */

  const cloudGroup = new THREE.Group();
  const cloudTex = canvasTex(glowCanvas("rgba(255,228,200,0.75)", "rgba(255,190,140,0.28)"));
  for (let cN = 0; cN < 9; cN++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.4 + Math.random() * 0.25, depthWrite: false })
    );
    const a = (cN / 9) * Math.PI * 2 + Math.random();
    const r = 520 + Math.random() * 320;
    sp.position.set(Math.cos(a) * r, 90 + Math.random() * 120, Math.sin(a) * r);
    sp.scale.setScalar(160 + Math.random() * 220);
    cloudGroup.add(sp);
  }
  scene.add(cloudGroup);

  const baseFog = new THREE.Color(0x7d4f38);
  let baseSun = 2.6;
  let baseHemi = 2.0;
  let tunnelK = 0;
  let isNight = false;
  const padList: { x: number; z: number; big: boolean; group: THREE.Group; cool: number; t: number; can: THREE.Group }[] = [];
  const headMats: THREE.MeshStandardMaterial[] = [];
  const glbMats: THREE.MeshStandardMaterial[] = [];

  function detachGlbMats(group: THREE.Object3D): void {
    const mats = new Set<THREE.MeshStandardMaterial>();
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mm = mesh.material;
      if (Array.isArray(mm)) mm.forEach((x) => { if (x instanceof THREE.MeshStandardMaterial) mats.add(x); });
      else if (mm instanceof THREE.MeshStandardMaterial) mats.add(mm);
    });
    for (let i = glbMats.length - 1; i >= 0; i--) if (mats.has(glbMats[i])) glbMats.splice(i, 1);
  }
  function updateHeadlights(): void {
    headMats.forEach((m) => { m.emissiveIntensity = isNight ? 2.6 : 0.08; });
    glbMats.forEach((m) => { m.emissiveIntensity = m.userData.lights ? (isNight ? 1.1 : 0.15) : 0; });
  }
  function applyTheme(t: TrackDef["theme"]): void {
    isNight = t.sunIntensity < 1.6;
    updateHeadlights();
    (scene.fog as THREE.Fog).color.set(t.fog);
    baseFog.set(t.fog);
    skyMat.uniforms.uZenith.value.set(t.zenith);
    skyMat.uniforms.uMid.value.set(t.mid);
    skyMat.uniforms.uHorizon.value.set(t.horizon);
    skyMat.uniforms.uSunColor.value.set(t.sun);
    sun.color.set(t.sun);
    sun.intensity = t.sunIntensity;
    hemi.color.set(t.hemiSky);
    hemi.groundColor.set(t.hemiGround).lerp(new THREE.Color(0x8a9070), 0.35);
    baseHemi = t.sunIntensity < 1.6 ? 2.7 : 2.0;
    hemi.intensity = baseHemi;
    sun.intensity = t.sunIntensity * 1.12;
    baseSun = sun.intensity;
    tunnelK = 0;
    cloudGroup.children.forEach((ch) => {
      const m = (ch as THREE.Sprite).material as THREE.SpriteMaterial;
      m.opacity = t.sunIntensity > 2 ? 0.35 + Math.random() * 0.25 : 0.5 + Math.random() * 0.3;
    });
  }

  /* ------------------------------------------------------------------ */
  /*  MONDE (reconstruit par niveau)                                      */
  /* ------------------------------------------------------------------ */

  let world: THREE.Group | null = null;
  let T: TrackData | null = null;

  const GHOST_STEP = 0.12;
  const GHOST_MAX = 900;
  let rainK = 1;
  let rainPts: THREE.Points | null = null;
  let ghostMesh: THREE.Group | null = null;
  let ghostMat: THREE.MeshBasicMaterial | null = null;
  let ghostKey = "";
  let ghostTime = 0;
  let ghostPts: number[] = [];
  let ghostRec: number[] = [];
  let ghostAcc = 0;
  let autoQualityDone = false;
  let pendingQualityDrop = false;
  let qFrames = 0;
  let qAccum = 0;

  function vibe(pattern: number | number[]): void {
    try { if ("vibrate" in navigator) navigator.vibrate(pattern); } catch { /* silencieux */ }
  }

  function loadGhost(trackId: string): void {
    ghostKey = `apex-ghost-${trackId}`;
    ghostPts = [];
    ghostTime = 0;
    try {
      const raw = localStorage.getItem(ghostKey);
      if (raw) {
        const g = JSON.parse(raw) as { t: number; pts: number[] };
        const okT = typeof g.t === "number" && Number.isFinite(g.t) && g.t > 500 && g.t < 600_000;
        const okPts = Array.isArray(g.pts) && g.pts.length > 8 && g.pts.length <= GHOST_MAX * 3 && g.pts.length % 3 === 0
          && g.pts.every((v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 100_000);
        if (okT && okPts) { ghostTime = g.t; ghostPts = g.pts; }
      }
    } catch { ghostPts = []; }
  }

  function buildGhostMesh(): void {
    if (ghostMesh) {
      scene.remove(ghostMesh);
      ghostMesh.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      ghostMat?.dispose();
      ghostMat = null;
      ghostMesh = null;
    }
    if (!ghostPts.length) return;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0.28, depthWrite: false });
    ghostMat = mat;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 4.4), mat);
    body.position.y = 0.5;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 2), mat);
    cab.position.set(0, 0.95, -0.3);
    g.add(body, cab);
    g.visible = false;
    scene.add(g);
    ghostMesh = g;
  }

  function saveGhost(ms: number, pts: number[]): void {
    if (!Number.isFinite(ms) || ms < 500 || pts.length < 9 || pts.length > GHOST_MAX * 3) return;
    try { localStorage.setItem(ghostKey, JSON.stringify({ t: Math.round(ms), pts })); } catch { /* stockage plein */ }
  }

  function buildRain(): void {
    if (rainPts) { scene.remove(rainPts); rainPts.geometry.dispose(); (rainPts.material as THREE.Material).dispose(); rainPts = null; }
    if (rainK >= 1) return;
    const n = 460;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 70;
      pos[i * 3 + 1] = Math.random() * 24;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const cv = document.createElement("canvas");
    cv.width = 4; cv.height = 32;
    const cx = cv.getContext("2d");
    if (cx) {
      const grad = cx.createLinearGradient(0, 0, 0, 32);
      grad.addColorStop(0, "rgba(190,210,235,0)");
      grad.addColorStop(0.5, "rgba(190,210,235,0.9)");
      grad.addColorStop(1, "rgba(190,210,235,0)");
      cx.fillStyle = grad;
      cx.fillRect(1, 0, 2, 32);
    }
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.PointsMaterial({ map: tex, size: 1.15, transparent: true, opacity: 0.5, depthWrite: false, sizeAttenuation: true });
    rainPts = new THREE.Points(geo, mat);
    rainPts.frustumCulled = false;
    scene.add(rainPts);
  }

  function updateRain(dt: number): void {
    if (!rainPts || !rainPts.visible) return;
    const attr = rainPts.geometry.getAttribute("position") as THREE.BufferAttribute;
    const n = attr.count;
    for (let i = 0; i < n; i++) {
      let y = attr.getY(i) - (26 + (i % 7) * 2.5) * dt;
      if (y < 0) y += 24;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;
    rainPts.position.set(camera.position.x, 0, camera.position.z);
  }

  function updateRainVisible(): void {
    if (!rainPts) return;
    rainPts.visible = mode === "race" || mode === "countdown" || mode === "flyover" || mode === "finished";
  }

  function disposeWorld(): void {
    if (!world) return;
    scene.remove(world);
    world.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
    world = null;
  }

  function buildWorld(track: TrackDef): TrackData {
    const g = new THREE.Group();

    /* circuits réels : si un GLB de décor est fourni et chargé, il remplace route et décors procéduraux */
    const realTpl = track.mesh ? trackTemplates.get(track.mesh) : undefined;
    if (realTpl) {
      const inst = realTpl.clone(true);
      inst.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) { m.receiveShadow = true; m.castShadow = false; m.userData.shared = true; }
      });
      g.add(inst);
    }
    const haveMesh = !!realTpl;
    const flags: { mesh: THREE.Mesh; seed: number; baseRot: number }[] = [];

    const SC = track.scale;
    HALF_W = track.width ?? 9;
    BARRIER_AT = HALF_W + 6;
    /* circuits réels avec mesh : les glissières procédurales sont désactivées, on peut
       donc autoriser des épingles plus serrées que le plancher de repli des rubans */
    MIN_RADIUS = track.minRadius ?? Math.max(22, BARRIER_AT + 8);
    const rawCurve = new THREE.CatmullRomCurve3(
      track.pts.map(([x, z]) => new THREE.Vector3(x * SC, 0, z * SC)),
      true,
      "centripetal"
    );
    // 1) échantillonnage régulier de la spline, 2) limitation de courbure, 3) tangentes par différences centrées
    const xs: number[] = [];
    const zs: number[] = [];
    for (let i = 0; i < N; i++) {
      const p = rawCurve.getPointAt(i / N);
      xs.push(p.x);
      zs.push(p.z);
    }
    limitCurvature(xs, zs);
    const samples: THREE.Vector3[] = xs.map((x, i) => new THREE.Vector3(x, 0, zs[i]));
    const tangents: THREE.Vector3[] = samples.map((_, i) =>
      new THREE.Vector3(xs[(i + 1) % N] - xs[(i - 1 + N) % N], 0, zs[(i + 1) % N] - zs[(i - 1 + N) % N]).normalize()
    );
    const normals: THREE.Vector3[] = tangents.map((t) => new THREE.Vector3(-t.z, 0, t.x));
    // courbe lissée (caméra de reconnaissance) : suit exactement la piste finale
    const curve = new THREE.CatmullRomCurve3(samples.filter((_, i) => i % 6 === 0).map((v) => v.clone()), true, "centripetal");
    const cum: number[] = [0];
    for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + samples[i - 1].distanceTo(samples[i % N]));
    const trackLen = cum[N];

    const kappa: number[] = [];
    const KSPAN = 9;
    for (let i = 0; i < N; i++) {
      const a = tangents[i];
      const b = tangents[(i + KSPAN) % N];
      const dAng = Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z);
      const ds = i + KSPAN <= N ? cum[(i + KSPAN) % N] + (i + KSPAN >= N ? trackLen : 0) - cum[i] : trackLen - cum[i] + cum[(i + KSPAN) % N];
      kappa.push(dAng / (ds || 1));
    }

    /* masque des portions en tunnel (indices d'échantillons) */
    const inTunnel: boolean[] = new Array(N).fill(false);
    for (const tn of track.tunnels ?? []) {
      for (let f = Math.floor(tn.a * N); f <= Math.floor(tn.b * N); f++) inTunnel[f % N] = true;
    }
    const nearTunnel = (i: number, m: number) => {
      for (let d = -m; d <= m; d++) if (inTunnel[(i + d + N * 4) % N]) return true;
      return false;
    };

    let startIdx = 0;
    if (track.autoStart) {
      /* plus longue ligne droite hors tunnel : grille et ligne de départ y sont posées */
      let bestScore = Infinity;
      for (let i = 0; i < N; i++) {
        if (nearTunnel(i, 70)) continue;
        let worst = 0;
        for (let d = -50; d <= 70; d += 5) worst = Math.max(worst, Math.abs(kappa[(i + d + N * 2) % N]));
        if (worst < bestScore) { bestScore = worst; startIdx = i; }
      }
    } else if (track.startAt !== undefined) {
      /* départ imposé : fraction du tour (ligne réelle du circuit) */
      startIdx = Math.floor(track.startAt * N) % N;
    } else {
      const target = new THREE.Vector3(track.pts[1][0] * 0.4 * SC, 0, track.pts[1][1] * SC);
      let best = Infinity;
      for (let i = 0; i < N; i++) {
        const d = samples[i].distanceToSquared(target);
        if (d < best) { best = d; startIdx = i; }
      }
    }

    /* bannières ARRIVÉE du portique (visibles seulement au dernier tour) */
    const arrivalBanners: THREE.Mesh[] = [];

    /* ---------- embranchements : deux types (gain ~4 s ou piège plus long), rendu identique, jamais signalés ---------- */
    const branches: BranchInfo[] = [];
    if (track.shortcut) {
      const ds0 = trackLen / N;
      const SEP = BARRIER_AT * 2 + 8;
      const cyc = (i: number) => ((i % N) + N) % N;
      let ccx = 0, ccz = 0;
      for (const s of samples) { ccx += s.x; ccz += s.z; }
      ccx /= N; ccz /= N;
      const BRANCH_TYPES = [
        { gMin: 3.0, gMax: 5.5, target: 4.2, latMin: 5, latMax: 12 },
        { gMin: -6.5, gMax: -1.5, target: -4.0, latMin: 24, latMax: 44 },
      ];
      for (const ty of BRANCH_TYPES) {
      let best: { a: number; b: number; span: number; pts: THREE.Vector3[]; L: number; score: number } | null = null;
      const bez = (p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, t: number) => {
        const u = 1 - t;
        return new THREE.Vector3(
          u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x, 0,
          u * u * u * p0.z + 3 * u * u * t * p1.z + 3 * u * t * t * p2.z + t * t * t * p3.z
        );
      };
      for (let span = 46; span <= 300; span += 8) {
        for (let a = 0; a < N; a += 5) {
          const b = cyc(a + span);
          let bad = false;
          for (let k = -14; k <= span + 14 && !bad; k += 6) {
            const ii = cyc(a + k);
            if (inTunnel[ii]) bad = true;
            const rel = (ii - startIdx + N) % N;
            if (rel > N - 95 || rel < 50) bad = true;
          }
          if (bad) continue;
          const mainLen = cum[b] - cum[a] + (b < a ? trackLen : 0);
          const u = samples[b].clone().sub(samples[a]);
          const c = u.length();
          if (c < 40) continue;
          u.multiplyScalar(1 / c);
          if (tangents[a].dot(u) < 0.5 || tangents[b].dot(u) < 0.5) continue;
          if (ty.gMin > 0 && (mainLen - 1.064 * c * 1.07) / 24 < 3.0) continue;
          const dh = c * 0.4;
          const hh = (Math.imul(a, 2654435761) ^ Math.imul(span, 40503)) >>> 0;
          const latAbs = ty.latMin + ((hh % 1000) / 1000) * (ty.latMax - ty.latMin);
          const outA = Math.sign(normals[a].x * (samples[a].x - ccx) + normals[a].z * (samples[a].z - ccz)) || 1;
          const outB = Math.sign(normals[b].x * (samples[b].x - ccx) + normals[b].z * (samples[b].z - ccz)) || outA;
          const p1 = samples[a].clone().addScaledVector(tangents[a], dh).addScaledVector(normals[a], outA * latAbs);
          const p2 = samples[b].clone().addScaledVector(tangents[b], -dh).addScaledVector(normals[b], outB * latAbs);
          const dense: THREE.Vector3[] = [];
          for (let q = 0; q <= 80; q++) dense.push(bez(samples[a], p1, p2, samples[b], q / 80));
          let L = 0;
          for (let q = 1; q < dense.length; q++) L += dense[q].distanceTo(dense[q - 1]);
          const G = (mainLen - 1.064 * L) / 24;
          if (G < ty.gMin || G > ty.gMax) continue;
          let rOk = true;
          for (let q = 2; q < dense.length - 2 && rOk; q += 2) {
            const A = dense[q - 2], B = dense[q], C = dense[q + 2];
            const ab = A.distanceTo(B), bc = B.distanceTo(C), ca = C.distanceTo(A);
            const area2 = Math.abs((B.x - A.x) * (C.z - A.z) - (B.z - A.z) * (C.x - A.x));
            const R = area2 < 1e-6 ? Infinity : (ab * bc * ca) / (2 * area2);
            if (R < 32) rOk = false;
          }
          if (!rOk) continue;
          // séparation avec le reste de la piste (hors extrémités)
          let sOk = true;
          let acc = 0;
          for (let q = 1; q < dense.length && sOk; q++) {
            acc += dense[q].distanceTo(dense[q - 1]);
            if (acc < 90 || acc > L - 90) continue;
            const pp = dense[q];
            for (let j = 0; j < N; j++) {
              const ra = Math.min((j - a + N) % N, (a - j + N) % N);
              const rb = Math.min((j - b + N) % N, (b - j + N) % N);
              if (ra < 30 || rb < 30) continue;
              const dx = samples[j].x - pp.x, dz = samples[j].z - pp.z;
              if (dx * dx + dz * dz < SEP * SEP) { sOk = false; break; }
            }
          }
          if (!sOk) continue;
          let clash = false;
          for (const e of branches) {
            if (cyc(a - e.a) < e.span + 40 || cyc(e.a - a) < span + 40) { clash = true; break; }
          }
          if (clash) continue;
          const score = Math.abs(G - ty.target);
          if (!best || score < best.score) best = { a, b, span, pts: dense, L, score };
        }
      }
      if (best) {
        // rééchantillonnage à pas régulier
        const M = Math.max(14, Math.round(best.L / ds0) + 1);
        const arc: number[] = [0];
        for (let q = 1; q < best.pts.length; q++) arc.push(arc[q - 1] + best.pts[q].distanceTo(best.pts[q - 1]));
        const pts: THREE.Vector3[] = [];
        let seg = 0;
        for (let k = 0; k < M; k++) {
          const target = (k / (M - 1)) * best.L;
          while (seg < arc.length - 2 && arc[seg + 1] < target) seg++;
          const f = (target - arc[seg]) / Math.max(1e-6, arc[seg + 1] - arc[seg]);
          pts.push(best.pts[seg].clone().lerp(best.pts[seg + 1], Math.min(1, Math.max(0, f))));
        }
        pts[0].copy(samples[best.a]);
        pts[M - 1].copy(samples[best.b]);
        const EXT = 70;
        const bs: THREE.Vector3[] = pts.map((p) => p.clone());
        const bt: THREE.Vector3[] = pts.map((_p, k) => {
          if (k === 0) return tangents[best!.a].clone();
          if (k === M - 1) return tangents[best!.b].clone();
          return new THREE.Vector3(pts[k + 1].x - pts[k - 1].x, 0, pts[k + 1].z - pts[k - 1].z).normalize();
        });
        for (let e = 1; e <= EXT; e++) {
          const ii = cyc(best.b + e);
          bs.push(samples[ii].clone());
          bt.push(tangents[ii].clone());
        }
        const bn = bt.map((t) => new THREE.Vector3(-t.z, 0, t.x));
        const bk: number[] = [];
        const dsB = best.L / (M - 1);
        for (let k = 0; k < bs.length; k++) {
          if (k >= M) { bk.push(kappa[cyc(best.b + (k - M + 1))]); continue; }
          const a2 = bt[k];
          const b2 = bt[Math.min(bs.length - 1, k + 9)];
          bk.push(Math.atan2(a2.x * b2.z - a2.z * b2.x, a2.x * b2.x + a2.z * b2.z) / (9 * dsB));
        }
        branches.push({ r: { samples: bs, tangents: bt, normals: bn, kappa: bk, n: bs.length, cyc: false }, a: best.a, b: best.b, span: best.span, m: M, len: best.L });
      }
      }
    }

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of samples) {
      minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
      minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z);
    }
    const MW = 100, MH = 66;
    const mScale = Math.min((MW - 10) / (maxX - minX), (MH - 10) / (maxZ - minZ));
    const mOffX = (MW - (maxX - minX) * mScale) / 2;
    const mOffY = (MH - (maxZ - minZ) * mScale) / 2;
    const toMap = (x: number, z: number) => ({ x: (x - minX) * mScale + mOffX, y: (maxZ - z) * mScale + mOffY });
    let mapPath = samples.filter((_, i) => i % 6 === 0).map((s) => {
      const p = toMap(s.x, s.z);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(" ");
    {
      const sp = toMap(samples[startIdx].x, samples[startIdx].z);
      mapPath += `|${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
    }

    function ribbon(offA: number, offB: number, y: number, period: number): THREE.BufferGeometry {
      const vScale = Math.max(1, Math.round(trackLen / period)) / trackLen;
      const pos: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= N; i++) {
        const s = samples[i % N];
        const nrm = normals[i % N];
        const v = cum[i] * vScale;
        pos.push(s.x + nrm.x * offA, y, s.z + nrm.z * offA);
        uv.push(0, v);
        pos.push(s.x + nrm.x * offB, y, s.z + nrm.z * offB);
        uv.push(1, v);
      }
      for (let i = 0; i < N; i++) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    const steel = new THREE.MeshStandardMaterial({ color: 0x2c313a, roughness: 0.5, metalness: 0.6 });

    if (!haveMesh) {
    const asphaltMat = new THREE.MeshStandardMaterial({ map: canvasTex(asphaltCanvas(track.env, track.theme.sunIntensity < 1.6)), roughness: rainK < 1 ? 0.55 : 0.94, metalness: 0.02, side: THREE.DoubleSide });
    if (rainK < 1) asphaltMat.color.multiplyScalar(0.8);
    const asphalt = new THREE.Mesh(
      ribbon(HALF_W, -HALF_W, 0, 9),
      asphaltMat
    );
    asphalt.receiveShadow = true;
    g.add(asphalt);

    const curbMat = new THREE.MeshStandardMaterial({ map: canvasTex(curbCanvas(LV_VARIANT), 1, 1), roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const curbL = new THREE.Mesh(ribbon(HALF_W + 1.5, HALF_W, 0.015, 6), curbMat);
    const curbR = new THREE.Mesh(ribbon(-HALF_W, -HALF_W - 1.5, 0.015, 6), curbMat);
    curbL.receiveShadow = curbR.receiveShadow = true;
    g.add(curbL, curbR);

    const lineMat = new THREE.MeshStandardMaterial({ color: 0xd9d6ca, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    g.add(new THREE.Mesh(ribbon(HALF_W - 0.45, HALF_W - 0.75, 0.02, 1), lineMat));
    g.add(new THREE.Mesh(ribbon(-HALF_W + 0.75, -HALF_W + 0.45, 0.02, 1), lineMat));
    }

    const startMark = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF_W * 2 - 0.8, 3.4),
      new THREE.MeshStandardMaterial({ map: canvasTex(checkerCanvas(16)), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })
    );
    startMark.rotation.order = "YXZ";
    startMark.rotation.y = Math.atan2(tangents[startIdx].x, tangents[startIdx].z);
    startMark.rotation.x = -Math.PI / 2;
    startMark.position.copy(samples[startIdx]).setY(0.03);
    g.add(startMark);

    /* portique */
    const gantry = new THREE.Group();
    const pillarGeo = new THREE.BoxGeometry(0.5, 8, 0.5);
    const p1 = new THREE.Mesh(pillarGeo, steel);
    p1.position.set(HALF_W + 3.4, 4, 0);
    const p2 = new THREE.Mesh(pillarGeo, steel);
    p2.position.set(-HALF_W - 3.4, 4, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2 + 5.4, 1.7, 0.6), steel);
    beam.position.y = 8;
    beam.castShadow = true;
    gantry.add(p1, p2, beam);
    const gantryCv = makeCanvas(1024, 128, () => undefined);
    const gantryTex = canvasTex(gantryCv);
    const gantrySign = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2 + 5, 1.55), new THREE.MeshBasicMaterial({ map: gantryTex }));
    gantrySign.position.set(0, 8, 0.32);
    gantry.add(gantrySign);
    const gantryCheck = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF_W * 2 + 5, 0.45),
      new THREE.MeshBasicMaterial({ map: canvasTex(checkerCanvas(24), 2, 1) })
    );
    gantryCheck.position.set(0, 6.9, 0.32);
    gantry.add(gantryCheck);
    drawGantry(gantryCv, gantryTex, track);
    /* bannière ARRIVÉE : grande affiche damier posée au-dessus du portique,
       lisible des deux sens de course et visible de loin */
    {
      const arrCv = makeCanvas(1024, 192, (c) => {
        c.fillStyle = "#d40812";
        c.fillRect(0, 0, 1024, 192);
        for (let x = 0; x < 1024; x += 24) {
          c.fillStyle = (x / 24) % 2 === 0 ? "#f2f0e6" : "#14161a";
          c.fillRect(x, 0, 24, 24);
          c.fillStyle = (x / 24) % 2 === 0 ? "#14161a" : "#f2f0e6";
          c.fillRect(x, 168, 24, 24);
        }
        c.fillStyle = "#f2f0e6";
        c.font = "italic 900 108px 'Barlow Condensed', 'Arial Narrow', sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("ARRIVÉE", 512, 98);
      });
      const arrTex = canvasTex(arrCv);
      const arrGeo = new THREE.PlaneGeometry(HALF_W * 2 + 5, 2.7);
      const arrFront = new THREE.Mesh(arrGeo, new THREE.MeshBasicMaterial({ map: arrTex }));
      arrFront.position.set(0, 9.6, 0.34);
      const arrBack = new THREE.Mesh(arrGeo, new THREE.MeshBasicMaterial({ map: arrTex }));
      arrBack.position.set(0, 9.6, -0.34);
      arrBack.rotation.y = Math.PI;
      /* la bannière n'apparaît qu'au dernier tour (bascule dans la boucle de rendu) */
      arrFront.visible = false;
      arrBack.visible = false;
      gantry.add(arrFront, arrBack);
      arrivalBanners.push(arrFront, arrBack);
    }
    gantry.rotation.order = "YXZ";
    gantry.rotation.y = Math.atan2(tangents[startIdx].x, tangents[startIdx].z);
    gantry.position.copy(samples[startIdx]);
    g.add(gantry);

    /* virages serrés (calculés tôt : sert aux glissières rouges, chevrons, pneus) */
    const cornerIdx: number[] = [];
    {
      const absK = kappa.map(Math.abs);
      let i = 0;
      while (i < N && cornerIdx.length < 9) {
        if (absK[i] > 0.013) {
          let peak = i, j = i;
          while (j < N && absK[j] > 0.006) {
            if (absK[j] > absK[peak]) peak = j;
            j++;
          }
          if (cornerIdx.every((c) => Math.min(Math.abs(peak - c), N - Math.abs(peak - c)) > 55)) cornerIdx.push(peak);
          i = Math.max(j, i + 40);
        } else i++;
      }
    }
    const cornerHot = new Uint8Array(N); // zones de virage : glissière rouge/blanche
    for (const c of cornerIdx) for (let d = -34; d <= 34; d++) cornerHot[(c + d + N) % N] = 1;

    /* glissières : un segment par pas, orienté sur la corde réelle, longueur = distance
       entre deux poteaux (+ recouvrement) => rail continu même à l'extérieur des virages.
       Style rallye : galvanisée partout, rouge sur l'abord des virages serrés. */
    const BAR_STEP = 2; // diviseur de N
    const barrierMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.65 });
    const barrierPostMat = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.6, metalness: 0.5 });
    const GALV_BARRIER = new THREE.Color(0xc7ced6);
    const RED_BARRIER = new THREE.Color(0xd63a2f);
    const perSide = N / BAR_STEP;
    const barriers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.85, 0.28), barrierMat, perSide * 2);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 1.0, 0.22), barrierPostMat, perSide * 2);
    {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3(1, 1, 1);
      const xAxis = new THREE.Vector3(1, 0, 0);
      const dir = new THREE.Vector3();
      const pa = new THREE.Vector3();
      const pb = new THREE.Vector3();
      const mid = new THREE.Vector3();
      let bi = 0;
      for (const side of [1, -1]) {
        for (let i = 0; i < perSide; i++) {
          const ia = i * BAR_STEP;
          const ib = ((i + 1) % perSide) * BAR_STEP;
          pa.copy(samples[ia]).addScaledVector(normals[ia], side * BARRIER_AT);
          pb.copy(samples[ib]).addScaledVector(normals[ib], side * BARRIER_AT);
          dir.subVectors(pb, pa);
          const len = dir.length();
          dir.normalize();
          q.setFromUnitVectors(xAxis, dir);
          mid.addVectors(pa, pb).multiplyScalar(0.5);
          mid.y = 0.62;
          let hid = false;
          for (const br of branches) {
            for (let k = 0; k < br.m && !hid; k++) {
              const dx = br.r.samples[k].x - mid.x, dz = br.r.samples[k].z - mid.z;
              if (dx * dx + dz * dz < (HALF_W + 3.5) * (HALF_W + 3.5)) hid = true;
            }
          }
          sc.set(hid ? 0.0001 : len + 0.3, hid ? 0.0001 : 1, hid ? 0.0001 : 1);
          m.compose(mid, q, sc);
          barriers.setMatrixAt(bi, m);
          barriers.setColorAt(bi, cornerHot[ia] ? RED_BARRIER : GALV_BARRIER);
          // poteau au raccord
          m.compose(new THREE.Vector3(pa.x, 0.5, pa.z), q, hid ? new THREE.Vector3(0.0001, 0.0001, 0.0001) : new THREE.Vector3(1, 1, 1));
          posts.setMatrixAt(bi, m);
          bi++;
        }
      }
      barriers.instanceMatrix.needsUpdate = true;
      posts.instanceMatrix.needsUpdate = true;
      if (barriers.instanceColor) barriers.instanceColor.needsUpdate = true;
    }
    barriers.castShadow = true;
    barriers.frustumCulled = false;
    posts.frustumCulled = false;
    g.add(barriers, posts);

    /* ---------- rendu des embranchements : piste de terre + glissières, aspect identique pour tous ---------- */
    for (const B of branches) {
      const R2 = B.r;
      const Mb = B.m;
      const cumB: number[] = [0];
      for (let k = 1; k < Mb; k++) cumB.push(cumB[k - 1] + R2.samples[k].distanceTo(R2.samples[k - 1]));
      const lenB = cumB[Mb - 1];
      const ribbonB = (offA: number, offB: number, y: number, period: number): THREE.BufferGeometry => {
        const vScale = Math.max(1, Math.round(lenB / period)) / lenB;
        const pos: number[] = [];
        const uv: number[] = [];
        const idx: number[] = [];
        for (let k = 0; k < Mb; k++) {
          const sp = R2.samples[k];
          const nr = R2.normals[k];
          pos.push(sp.x + nr.x * offA, y, sp.z + nr.z * offA);
          uv.push(0, cumB[k] * vScale);
          pos.push(sp.x + nr.x * offB, y, sp.z + nr.z * offB);
          uv.push(1, cumB[k] * vScale);
        }
        for (let k = 0; k < Mb - 1; k++) {
          const a = k * 2;
          idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        return geo;
      };
      const dirt = new THREE.Mesh(
        ribbonB(HALF_B, -HALF_B, 0.012, 9),
        new THREE.MeshStandardMaterial({ map: canvasTex(asphaltCanvas(track.env, track.theme.sunIntensity < 1.6)), roughness: 0.94, metalness: 0.02, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
      );
      dirt.receiveShadow = true;
      g.add(dirt);
      /* raccourci camouflé : pas de lignes blanches, bitume plus sombre et usé —
         il doit se fondre dans le décor, jamais attirer l'œil */
      dirt.material.color.multiplyScalar(0.62);
      dirt.material.roughness = 0.99;
      // glissières propres au raccourci (jamais sur la piste principale)
      const maxBar = Mb * 2;
      const bBars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.85, 0.28), barrierMat, maxBar);
      const bPosts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 1.0, 0.22), barrierPostMat, maxBar);
      {
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const xAxis = new THREE.Vector3(1, 0, 0);
        const dir = new THREE.Vector3();
        const pa = new THREE.Vector3();
        const pb = new THREE.Vector3();
        const mid = new THREE.Vector3();
        const sc = new THREE.Vector3(1, 1, 1);
        let c = 0;
        for (const side of [1, -1]) {
          for (let k = 0; k + 2 < Mb; k += 2) {
            pa.copy(R2.samples[k]).addScaledVector(R2.normals[k], side * BAT_B);
            pb.copy(R2.samples[k + 2]).addScaledVector(R2.normals[k + 2], side * BAT_B);
            mid.addVectors(pa, pb).multiplyScalar(0.5);
            let onMain = false;
            for (let j = -50; j <= B.span + 50 && !onMain; j++) {
              const sm = samples[(B.a + j + N * 2) % N];
              const dx = sm.x - mid.x, dz = sm.z - mid.z;
              if (dx * dx + dz * dz < (HALF_W + 3.5) * (HALF_W + 3.5)) onMain = true;
            }
            if (onMain) continue;
            dir.subVectors(pb, pa);
            const len = dir.length();
            dir.normalize();
            q.setFromUnitVectors(xAxis, dir);
            mid.y = 0.62;
            sc.set(len + 0.3, 1, 1);
            m.compose(mid, q, sc);
            bBars.setMatrixAt(c, m);
            m.compose(new THREE.Vector3(pa.x, 0.5, pa.z), q, new THREE.Vector3(1, 1, 1));
            bPosts.setMatrixAt(c, m);
            c++;
          }
        }
        bBars.count = c;
        bPosts.count = c;
        bBars.instanceMatrix.needsUpdate = true;
        bPosts.instanceMatrix.needsUpdate = true;
      }
      bBars.castShadow = true;
      bBars.frustumCulled = false;
      bPosts.frustumCulled = false;
      g.add(bBars, bPosts);
      // panneau d'entrée "RACCOURCI" avec flèche
      {
        const ia = (B.a - 18 + N * 2) % N;
        const probe = R2.samples[Math.min(40, Mb - 1)];
        const sideS = Math.sign((probe.x - samples[B.a].x) * normals[B.a].x + (probe.z - samples[B.a].z) * normals[B.a].z) || 1;
        const cv = makeCanvas(256, 128, (c) => {
          c.fillStyle = "#e3b23c";
          c.fillRect(0, 0, 256, 128);
          c.strokeStyle = "#14161a";
          c.lineWidth = 8;
          c.strokeRect(4, 4, 248, 120);
          c.fillStyle = "#14161a";
          c.font = "900 46px 'Barlow Condensed', 'Arial Narrow', sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("RACCOURCI", 128, 46);
          c.font = "900 54px sans-serif";
          c.fillText(sideS > 0 ? "◄" : "►", 128, 98);
        });
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7), new THREE.MeshBasicMaterial({ map: canvasTex(cv), side: THREE.DoubleSide }));
        const p = samples[ia].clone().addScaledVector(normals[ia], sideS * (HALF_W + 4.4));
        sign.position.copy(p).setY(2.4);
        sign.rotation.y = Math.atan2(-tangents[ia].x, -tangents[ia].z);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6), steel);
        post.position.copy(p).setY(1.2);
        void sign; void post; // raccourci dissimulé : pas de panneau
      }
    }

    /* virages : panneaux + pneus (cornerIdx calculé au-dessus, avant les glissières) */
    const tireGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.34, 10);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x191b1e, roughness: 0.95 });
    const tires = new THREE.InstancedMesh(tireGeo, tireMat, cornerIdx.length * 12);
    const nearBranch = (p: THREE.Vector3, d: number): boolean => {
      const dd = d * d;
      for (const br of branches) {
        for (let k = 0; k < br.m; k += 2) {
          const dx = br.r.samples[k].x - p.x;
          const dz = br.r.samples[k].z - p.z;
          if (dx * dx + dz * dz < dd) return true;
        }
      }
      return false;
    };
    {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3(1, 1, 1);
      let t = 0;
      for (const ci of cornerIdx) {
        const side = kappa[ci] > 0 ? -1 : 1;
        const base = samples[ci].clone().addScaledVector(normals[ci], side * (BARRIER_AT - 1.6));
        if (nearBranch(base, 14)) continue;
        for (let s = 0; s < 12; s++) {
          const stack = s % 4;
          const off = Math.floor(s / 4);
          const p = base.clone().addScaledVector(tangents[ci], (off - 1) * 1.5);
          p.y = 0.2 + stack * 0.35;
          m.compose(p, q, sc);
          tires.setMatrixAt(t++, m);
        }
      }
      tires.instanceMatrix.needsUpdate = true;
    }
    tires.castShadow = true;
    g.add(tires);

    cornerIdx.forEach((ci, n) => {
      const cv = makeCanvas(128, 128, (c) => {
        c.fillStyle = "#f2f0e6";
        c.fillRect(0, 0, 128, 128);
        c.strokeStyle = "#d63a2f";
        c.lineWidth = 12;
        c.strokeRect(6, 6, 116, 116);
        c.fillStyle = "#14161a";
        c.font = "900 84px 'Barlow Condensed', 'Arial Narrow', sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(String(n + 1), 64, 70);
      });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: canvasTex(cv) }));
      const side = kappa[ci] > 0 ? -1 : 1;
      const p = samples[ci].clone().addScaledVector(normals[ci], side * (HALF_W + 4.6));
      if (nearBranch(p, 12)) return;
      sign.position.copy(p).setY(1.9);
      sign.lookAt(samples[ci].x, 1.9, samples[ci].z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.9, 6), steel);
      post.position.copy(p).setY(0.95);
      g.add(sign, post);
    });

    /* chevrons rallye : flèches rouge/blanc à l'abord de chaque virage serré,
       pointant l'intérieur du virage, visibles depuis la ligne droite d'arrivée */
    {
      const chevCv = makeCanvas(256, 96, (c) => {
        c.fillStyle = "#f2f0e6";
        c.fillRect(0, 0, 256, 96);
        c.strokeStyle = "#14161a";
        c.lineWidth = 6;
        c.strokeRect(3, 3, 250, 90);
        c.fillStyle = "#d63a2f";
        for (let k = 0; k < 3; k++) {
          const x0 = 26 + k * 78;
          c.beginPath();
          c.moveTo(x0, 14);
          c.lineTo(x0 + 38, 48);
          c.lineTo(x0, 82);
          c.lineTo(x0 + 16, 48);
          c.closePath();
          c.fill();
        }
      });
      const chevTex = canvasTex(chevCv);
      const chevCvL = makeCanvas(256, 96, (c) => {
        c.fillStyle = "#f2f0e6";
        c.fillRect(0, 0, 256, 96);
        c.strokeStyle = "#14161a";
        c.lineWidth = 6;
        c.strokeRect(3, 3, 250, 90);
        c.fillStyle = "#d63a2f";
        for (let k = 0; k < 3; k++) {
          const x0 = 26 + k * 78;
          c.beginPath();
          c.moveTo(256 - x0, 14);
          c.lineTo(256 - x0 - 38, 48);
          c.lineTo(256 - x0, 82);
          c.lineTo(256 - x0 - 16, 48);
          c.closePath();
          c.fill();
        }
      });
      const chevTexL = canvasTex(chevCvL);
      for (const ci of cornerIdx) {
        const outSide = kappa[ci] > 0 ? -1 : 1; // extérieur du virage
        const tex = kappa[ci] > 0 ? chevTex : chevTexL; // flèche vers l'intérieur du virage
        for (const d of [-8, -20, -32, -44]) {
          const ai = (ci + d + N) % N;
          const p = samples[ai].clone().addScaledVector(normals[ai], outSide * (BARRIER_AT + 1.3));
          if (nearBranch(p, 12)) continue;
          const board = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.0), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
          board.position.copy(p).setY(1.15);
          board.lookAt(samples[(ai - 18 + N * 2) % N].x, 1.15, samples[(ai - 18 + N * 2) % N].z);
          const cpost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.15, 6), steel);
          cpost.position.copy(p).setY(0.57);
          g.add(board, cpost);
        }
      }
    }

    /* bornes de freinage : panneaux 100 / 50 m à l'extérieur de l'abord de chaque virage serré */
    {
      const brakeCv = (label: string) => makeCanvas(128, 128, (c) => {
        c.fillStyle = "#f2f0e6";
        c.fillRect(0, 0, 128, 128);
        c.strokeStyle = "#14161a";
        c.lineWidth = 6;
        c.strokeRect(3, 3, 122, 122);
        c.fillStyle = "#14161a";
        c.font = "900 58px 'Barlow Condensed', 'Arial Narrow', sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(label, 64, 62);
        c.fillStyle = "#d63a2f";
        c.fillRect(14, 104, 100, 10);
      });
      for (const ci of cornerIdx) {
        const outSide = kappa[ci] > 0 ? -1 : 1;
        for (const [d, label] of [[-56, "100"], [-30, "50"]] as const) {
          const bi = (ci + d + N) % N;
          const p = samples[bi].clone().addScaledVector(normals[bi], outSide * (BARRIER_AT + 1.3));
          if (nearBranch(p, 12)) continue;
          const board = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: canvasTex(brakeCv(label)), side: THREE.DoubleSide }));
          board.position.copy(p).setY(1.6);
          board.lookAt(samples[(bi - 14 + N * 2) % N].x, 1.6, samples[(bi - 14 + N * 2) % N].z);
          const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6), steel);
          bp.position.copy(p).setY(0.8);
          g.add(board, bp);
        }
      }
    }

    /* tribunes : grande tribune face à la ligne + 2 gradins répartis sur le circuit */
    const makeStand = (out: number, railColor: number) => {
      const grp = new THREE.Group();
      const concrete = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.9 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(10, 4.4, 58), concrete);
      base.position.y = 2.2;
      base.castShadow = base.receiveShadow = true;
      const seats = new THREE.Mesh(new THREE.PlaneGeometry(58, 6.4), new THREE.MeshBasicMaterial({ map: canvasTex(seatsCanvas(), 4, 1) }));
      seats.rotation.order = "YXZ";
      seats.rotation.y = out > 0 ? Math.PI / 2 : -Math.PI / 2;
      seats.rotation.x = 0.32;
      seats.position.set(out * 5.2, 4.6, 0);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(11, 0.3, 60), steel);
      roof.position.set(-out, 8.4, 0);
      roof.rotation.z = out * 0.12;
      roof.castShadow = true;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 58), new THREE.MeshStandardMaterial({ color: railColor, roughness: 0.6 }));
      rail.position.set(out * 5.4, 1.2, 0);
      grp.add(base, seats, roof, rail);
      for (let k = -2; k <= 2; k++) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 8.4, 6), steel);
        leg.position.set(-out * 4, 4.2, k * 13);
        grp.add(leg);
      }
      return grp;
    };
    for (const [frac, railColor] of [[0, 0xd63a2f], [0.37, 0x2f6bb0], [0.72, 0xd63a2f]] as const) {
      const i0 = (startIdx + 14 + Math.round(frac * N)) % N;
      const s = samples[i0];
      const tn = tangents[i0];
      const nrm = normals[i0];
      const out = nrm.z > 0 ? -1 : 1;
      const stand = makeStand(out, railColor);
      if (frac !== 0) stand.scale.setScalar(0.72);
      stand.position.copy(s.clone().addScaledVector(nrm, out * (frac === 0 ? 30 : 24)));
      stand.rotation.y = Math.atan2(tn.x, tn.z);
      g.add(stand);
    }

    const pitGroup = new THREE.Group();
    {
      const i0 = (startIdx - 26 + N) % N;
      const s = samples[i0];
      const tn = tangents[i0];
      const nrm = normals[i0];
      const out = nrm.z > 0 ? -1 : 1;
      pitGroup.position.copy(s.clone().addScaledVector(nrm, out * 27));
      pitGroup.rotation.y = Math.atan2(tn.x, tn.z);
      const b = new THREE.Mesh(new THREE.BoxGeometry(9, 6.4, 34), new THREE.MeshStandardMaterial({ color: 0x22272f, roughness: 0.7 }));
      b.position.y = 3.2;
      b.castShadow = b.receiveShadow = true;
      pitGroup.add(b);
      const pitCv = makeCanvas(1024, 192, () => undefined);
      const pitTex = canvasTex(pitCv);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(30, 5.4), new THREE.MeshBasicMaterial({ map: pitTex }));
      sign.rotation.y = out > 0 ? Math.PI / 2 : -Math.PI / 2;
      sign.position.set(out * 4.55, 4.4, 0);
      pitGroup.add(sign);
      drawPit(pitCv, pitTex);
    }
    g.add(pitGroup);

    /* publicités */
    const bbTexts: [string, string, string][] = [
      ["APEX", "OVERDRIVE", "#e10600"],
      ["PLEIN GAZ", "CLUB CIRCUIT", "#ffb020"],
      ["N°78", "VIRAGE APRÈS VIRAGE", "#f2f0e6"],
      ["OVERDRIVE", "ÉDITION RALLYE", "#ff7a1f"],
      ["GRIP", "PNEUS DE COMPÉTITION", "#4fc3ff"],
      ["NITRO", "STATION OFFICIELLE", "#2fae76"],
    ];
    const bbGeo = new THREE.PlaneGeometry(7, 1.75);
    let bbk = 0;
    for (let i = 0; i < N; i += 26) {
      if (Math.min(Math.abs(i - startIdx), N - Math.abs(i - startIdx)) < 46) continue;
      if (nearBranch(samples[i], HALF_W + 18)) continue;
      const [big, small, accent] = bbTexts[bbk % bbTexts.length];
      const cv = makeCanvas(512, 128, (c) => {
        c.fillStyle = "#10151c";
        c.fillRect(0, 0, 512, 128);
        c.fillStyle = accent;
        c.fillRect(0, 110, 512, 18);
        c.beginPath();
        c.moveTo(16, 96); c.lineTo(58, 24); c.lineTo(82, 24); c.lineTo(40, 96); c.closePath();
        c.fill();
        c.fillStyle = "#f2f0e6";
        c.font = "italic 800 68px 'Barlow Condensed', 'Arial Narrow', sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(big, 288, 52);
        c.fillStyle = "#8b95a3";
        c.font = "500 24px 'DM Mono', monospace";
        c.fillText(small, 288, 94);
      });
      const bb = new THREE.Mesh(bbGeo, new THREE.MeshStandardMaterial({ map: canvasTex(cv), roughness: 0.7 }));
      const s = samples[i];
      const nrm = normals[i];
      const out = nrm.z > 0 ? -1 : 1;
      bb.position.copy(s.clone().addScaledVector(nrm, out * (HALF_W + 6.2))).setY(1.2);
      bb.lookAt(s.x, 1.2, s.z);
      const legs = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.5, 0.2), steel);
      legs.position.copy(bb.position).setY(0.3);
      legs.rotation.y = bb.rotation.y;
      g.add(bb, legs);
      bbk++;
    }

    /* tours de projecteurs : 4 mâts d'éclairage répartis autour du circuit,
       lampes incandescentes de nuit comme sur un vrai circuit */
    {
      const lampMat = new THREE.MeshStandardMaterial({ color: 0x39404a, emissive: 0xfff2cc, emissiveIntensity: isNight ? 1.7 : 0, roughness: 0.4, metalness: 0.5 });
      for (let q = 0; q < 4; q++) {
        const i0 = (startIdx + Math.round(((q + 0.5) / 4) * N)) % N;
        const s = samples[i0];
        const nrm = normals[i0];
        const out = nrm.z > 0 ? -1 : 1;
        const p = s.clone().addScaledVector(nrm, out * (HALF_W + 14));
        if (nearBranch(p, 10)) continue;
        const tower = new THREE.Group();
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.46, 16, 8), steel);
        mast.position.y = 8;
        mast.castShadow = true;
        tower.add(mast);
        const head = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.5, 0.5), steel);
        head.position.y = 16.2;
        tower.add(head);
        for (const lx of [-1.4, 0, 1.4]) {
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.72, 0.22), lampMat);
          lamp.position.set(lx, 16.2, 0.36);
          tower.add(lamp);
        }
        tower.position.copy(p);
        tower.rotation.y = Math.atan2(s.x - p.x, s.z - p.z);
        g.add(tower);
      }
    }

    /* forêt low-poly */
    const BARK = new THREE.Color(0x6b543a);
    const LEAFS = [0x2c5a22, 0x396f2a, 0x4c8433, 0x23511d, 0x5d9440, 0x356327].map((h) => new THREE.Color(h));
    const colorize = (geo: THREE.BufferGeometry, color: THREE.Color, jitter: number) => {
      const count = geo.attributes.position.count;
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const j = 1 + (Math.random() - 0.5) * 2 * jitter;
        arr[i * 3] = color.r * j;
        arr[i * 3 + 1] = color.g * j;
        arr[i * 3 + 2] = color.b * j;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
      return geo;
    };
    const buildTree = () => {
      const parts: THREE.BufferGeometry[] = [];
      const h = 4 + Math.random() * 1.6;
      const trunk = new THREE.CylinderGeometry(0.09, 0.2, h, 6);
      trunk.translate(0, h / 2, 0);
      parts.push(colorize(trunk, BARK, 0.14));
      const limb = new THREE.CylinderGeometry(0.04, 0.07, 1.6, 5);
      limb.translate(0, 0.8, 0);
      limb.rotateZ(Math.PI / 3.2);
      limb.translate(0.5, h * 0.55, 0.2);
      parts.push(colorize(limb, BARK, 0.14));
      const blobs = 4 + Math.floor(Math.random() * 3);
      for (let b = 0; b < blobs; b++) {
        const r = 1.0 + Math.random() * 1.1;
        const bg = new THREE.IcosahedronGeometry(r, 0);
        bg.scale(1, 0.72 + Math.random() * 0.3, 1);
        bg.translate((Math.random() - 0.5) * 2.1, h + 0.4 + Math.random() * 1.9, (Math.random() - 0.5) * 2.1);
        parts.push(colorize(bg, LEAFS[Math.floor(Math.random() * LEAFS.length)], 0.12));
      }
      return mergeParts(parts);
    };
    /* sapin : tronc + étages de cônes — style forêt/montagne de rallye */
    const PINES = [0x1d4a1c, 0x255c20, 0x2f6b28, 0x1a421a, 0x35603a].map((h) => new THREE.Color(h));
    const buildPine = () => {
      const parts: THREE.BufferGeometry[] = [];
      const h = 5.2 + Math.random() * 2.6;
      const trunk = new THREE.CylinderGeometry(0.08, 0.22, h * 0.4, 6);
      trunk.translate(0, h * 0.2, 0);
      parts.push(colorize(trunk, BARK, 0.14));
      const tiers = 3 + Math.floor(Math.random() * 2);
      for (let ti = 0; ti < tiers; ti++) {
        const f = ti / tiers;
        const cone = new THREE.ConeGeometry(1.6 * (1 - f * 0.68), h * 0.42, 7);
        cone.translate(0, h * 0.3 + f * h * 0.56, 0);
        parts.push(colorize(cone, PINES[Math.floor(Math.random() * PINES.length)], 0.1));
      }
      return mergeParts(parts);
    };
    const buildBush = () => {
      const parts: THREE.BufferGeometry[] = [];
      const blobs = 2 + Math.floor(Math.random() * 2);
      for (let b = 0; b < blobs; b++) {
        const r = 0.5 + Math.random() * 0.6;
        const bg = new THREE.IcosahedronGeometry(r, 0);
        bg.scale(1, 0.62, 1);
        bg.translate((Math.random() - 0.5) * 1.1, r * 0.5, (Math.random() - 0.5) * 1.1);
        parts.push(colorize(bg, LEAFS[Math.floor(Math.random() * LEAFS.length)], 0.14));
      }
      return mergeParts(parts);
    };
    const vegMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
    const pineEnv = track.env === "forest" || track.env === "mountain"; // végétation dense style rallye
    const TREE_N = pineEnv ? 470 : track.env === "coast" ? 300 : 240;
    const BUSH_N = pineEnv ? 410 : 280;
    const treeVariants = pineEnv ? [buildPine(), buildPine(), buildTree()] : [buildTree(), buildTree(), buildTree()];
    const treeMeshes = treeVariants.map((tg) => {
      const im = new THREE.InstancedMesh(tg, vegMat, TREE_N);
      im.count = 0;
      im.castShadow = true;
      im.receiveShadow = true;
      g.add(im);
      return im;
    });
    const bushVariants = [buildBush(), buildBush()];
    const bushMeshes = bushVariants.map((bg) => {
      const im = new THREE.InstancedMesh(bg, vegMat, BUSH_N);
      im.count = 0;
      im.castShadow = true;
      g.add(im);
      return im;
    });
    // aucun végétal ne doit empiéter sur la piste (sécurité + lisibilité)
    const clearOfTrack = (px: number, pz: number, minD: number) => {
      const md = minD * minD;
      for (let i = 0; i < N; i += 5) {
        const s = samples[i];
        const dx = s.x - px;
        const dz = s.z - pz;
        if (dx * dx + dz * dz < md) return false;
      }
      for (const bm of branches) {
        const md2 = (minD + 4) * (minD + 4);
        for (let k = 0; k < bm.m; k += 2) {
          const dx = bm.r.samples[k].x - px;
          const dz = bm.r.samples[k].z - pz;
          if (dx * dx + dz * dz < md2) return false;
        }
      }
      return true;
    };
    {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const sc = new THREE.Vector3();
      const p = new THREE.Vector3();
      const counts = [0, 0, 0];
      for (let t = 0; t < TREE_N; t++) {
        let ok = false;
        for (let a = 0; a < 8 && !ok; a++) {
          const si = Math.floor(Math.random() * N);
          const side = Math.random() < 0.5 ? 1 : -1;
          const near = Math.random() < (pineEnv ? 0.72 : 0.55);
          const off = HALF_W + (pineEnv ? 12.5 : 16) + (near ? Math.random() * 24 : 40 + Math.random() * 95);
          p.copy(samples[si]).addScaledVector(normals[si], side * off);
          ok = clearOfTrack(p.x, p.z, HALF_W + (pineEnv ? 11.5 : 15));
        }
        if (!ok) continue;
        e.set((Math.random() - 0.5) * 0.09, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.09);
        q.setFromEuler(e);
        const s = 0.7 + Math.random() * 0.85;
        sc.set(s, s * (0.85 + Math.random() * 0.4), s);
        m.compose(p, q, sc);
        const v = Math.floor(Math.random() * 3);
        treeMeshes[v].setMatrixAt(counts[v], m);
        treeMeshes[v].count = ++counts[v];
      }
      treeMeshes.forEach((im) => (im.instanceMatrix.needsUpdate = true));
      const bc = [0, 0];
      for (let t = 0; t < BUSH_N; t++) {
        let ok = false;
        for (let a = 0; a < 8 && !ok; a++) {
          const si = Math.floor(Math.random() * N);
          const side = Math.random() < 0.5 ? 1 : -1;
          const off = HALF_W + (pineEnv ? 11.5 : 14) + Math.random() * 70;
          p.copy(samples[si]).addScaledVector(normals[si], side * off);
          ok = clearOfTrack(p.x, p.z, HALF_W + (pineEnv ? 10.5 : 13));
        }
        if (!ok) continue;
        e.set(0, Math.random() * Math.PI * 2, 0);
        q.setFromEuler(e);
        const s = 0.6 + Math.random() * 1.1;
        sc.set(s, s * (0.8 + Math.random() * 0.5), s);
        m.compose(p, q, sc);
        const v = Math.floor(Math.random() * 2);
        bushMeshes[v].setMatrixAt(bc[v], m);
        bushMeshes[v].count = ++bc[v];
      }
      bushMeshes.forEach((im) => (im.instanceMatrix.needsUpdate = true));
    }

    /* radars : panneaux + état logique (amendes) — présents aussi sur les circuits réels */
    const radars: RadarState[] = track.radars.map((r) => ({ idx: Math.floor(r.at * N), limit: r.limit, lastLap: -1 }));
    radars.forEach((r) => {
      const s = samples[r.idx];
      const nrm = normals[r.idx];
      const out = nrm.z > 0 ? -1 : 1;
      const p = s.clone().addScaledVector(nrm, out * (HALF_W + 4.5));
      if (nearBranch(p, 12)) return;
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.8, 1.8),
        new THREE.MeshBasicMaterial({ map: canvasTex(radarSignCanvas(r.limit)), side: THREE.DoubleSide })
      );
      sign.position.copy(p).setY(2.1);
      sign.lookAt(s.x, 2.1, s.z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.1, 6), steel);
      post.position.copy(p).setY(1.05);
      const cam = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.3), new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.4, metalness: 0.6 }));
      cam.position.copy(p).setY(3.3);
      cam.lookAt(s.x, 1.2, s.z);
      const camPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.3, 6), steel);
      camPost.position.copy(p).setY(1.65);
      g.add(sign, post, cam, camPost);
    });

    /* ---- sol + environnement thématique ---- */
    /* circuits réels : tout le décor procédural est remplacé par le GLB du circuit */
    if (!haveMesh) {
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    let maxR = 0;
    for (const s of samples) maxR = Math.max(maxR, Math.hypot(s.x - cx, s.z - cz));

    if (track.env === "coast") {
      const water = new THREE.Mesh(
        new THREE.CircleGeometry(1700, 48),
        new THREE.MeshStandardMaterial({ color: 0x16405c, roughness: 0.18, metalness: 0.35 })
      );
      water.rotation.x = -Math.PI / 2;
      water.position.y = -0.5;
      g.add(water);
      const island = new THREE.Mesh(
        new THREE.CircleGeometry(maxR + 70, 48),
        new THREE.MeshStandardMaterial({ map: photoTex("./textures/ground-coast.jpg", 560), roughness: 1 })
      );
      island.rotation.x = -Math.PI / 2;
      island.position.set(cx, -0.05, cz);
      island.receiveShadow = true;
      g.add(island);
    } else if (track.env === "desert") {
      const sand = new THREE.Mesh(
        new THREE.CircleGeometry(1700, 48),
        new THREE.MeshStandardMaterial({ map: photoTex("./textures/ground-desert.jpg", 220), roughness: 1 })
      );
      sand.rotation.x = -Math.PI / 2;
      sand.position.y = -0.05;
      sand.receiveShadow = true;
      g.add(sand);
      // rochers
      const rockGeo = new THREE.IcosahedronGeometry(1, 0);
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x7a6a52, roughness: 1, flatShading: true });
      const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 90);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e2 = new THREE.Euler();
      const sc2 = new THREE.Vector3();
      const p2 = new THREE.Vector3();
      let rc = 0;
      for (let r = 0; r < 90; r++) {
        let ok = false;
        for (let a = 0; a < 8 && !ok; a++) {
          const si = Math.floor(Math.random() * N);
          const side = Math.random() < 0.5 ? 1 : -1;
          const off = HALF_W + 20 + Math.random() * 130;
          p2.copy(samples[si]).addScaledVector(normals[si], side * off);
          ok = clearOfTrack(p2.x, p2.z, HALF_W + 15);
        }
        if (!ok) continue;
        e2.set(Math.random() * 0.4, Math.random() * Math.PI * 2, Math.random() * 0.4);
        q.setFromEuler(e2);
        const s = 0.8 + Math.random() * 3.2;
        sc2.set(s, s * (0.5 + Math.random() * 0.7), s);
        m.compose(p2, q, sc2);
        rocks.setMatrixAt(rc++, m);
      }
      rocks.count = rc;
      rocks.instanceMatrix.needsUpdate = true;
      rocks.castShadow = true;
      g.add(rocks);
    } else {
      const hardGround = track.env === "city" && (LV_VARIANT === 1 || LV_VARIANT === 2);
      const snowy = (track.env === "mountain" || track.env === "forest") && LV_VARIANT === 2;
      const groundUrl = hardGround
        ? "./textures/ground-city.jpg"
        : snowy
          ? "./textures/ground-snow.jpg"
          : track.env === "mountain"
            ? "./textures/ground-mountain.jpg"
            : "./textures/ground-forest.jpg";
      const grass = new THREE.Mesh(
        new THREE.CircleGeometry(1700, 48),
        new THREE.MeshStandardMaterial({ map: photoTex(groundUrl, hardGround ? 680 : snowy ? 560 : 226), roughness: hardGround ? 0.9 : 1 })
      );
      grass.rotation.x = -Math.PI / 2;
      grass.position.y = -0.05;
      grass.receiveShadow = true;
      g.add(grass);
    }

    if (track.env === "city") {
      const winTex = canvasTex(windowsCanvas());
      const night = track.theme.sunIntensity < 1.6;
      const CITY_TINT = [0xffffff, 0xe0a890, 0xa8c8ea, 0xc9a8ea];
      const street = LV_VARIANT === 1, port = LV_VARIANT === 2;
      const bMat = new THREE.MeshStandardMaterial({
        map: photoTex("./textures/facade-city.jpg", 2),
        color: CITY_TINT[LV_VARIANT % 4],
        emissive: 0xffc46a,
        emissiveMap: winTex,
        emissiveIntensity: night ? 1.1 : 0.05,
        roughness: 0.9,
      });
      const bGeo = new THREE.BoxGeometry(1, 1, 1);
      const BN = street ? 420 : port ? 70 : 160;
      const buildings = new THREE.InstancedMesh(bGeo, bMat, BN);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e3 = new THREE.Euler();
      const sc3 = new THREE.Vector3();
      const p3 = new THREE.Vector3();
      let bcount = 0;
      for (let b = 0; b < BN; b++) {
        let ok = false;
        for (let a = 0; a < 8 && !ok; a++) {
          const si = Math.floor(Math.random() * N);
          const side = Math.random() < 0.5 ? 1 : -1;
          const off = street ? HALF_W + 15 + Math.random() * 55 : port ? HALF_W + 60 + Math.random() * 170 : HALF_W + 34 + Math.random() * 150;
          p3.copy(samples[si]).addScaledVector(normals[si], side * off);
          ok = clearOfTrack(p3.x, p3.z, street ? HALF_W + 11 : HALF_W + 24);
        }
        if (!ok) continue;
        e3.set(0, Math.atan2(p3.x - cx, p3.z - cz) + (Math.random() - 0.5) * 0.5, 0);
        q.setFromEuler(e3);
        const w = port ? 22 + Math.random() * 20 : 9 + Math.random() * 12;
        const h = port ? 8 + Math.random() * 8 : street ? 22 + Math.random() * 60 : 12 + Math.random() * (night ? 52 : 40);
        const d = port ? 20 + Math.random() * 20 : 9 + Math.random() * 12;
        sc3.set(w, h, d);
        p3.y = h / 2;
        m.compose(p3, q, sc3);
        buildings.setMatrixAt(bcount++, m);
      }
      buildings.count = bcount;
      buildings.instanceMatrix.needsUpdate = true;
      g.add(buildings);

      if (port) {
        /* PORT : piles de conteneurs colorés + grues */
        const CN = 150;
        const cont = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.2 }), CN);
        const ccols = [0xc0392b, 0x2e86c1, 0xe5a823, 0x27ae60, 0x7f8c8d, 0xd35400, 0x8e44ad].map((c) => new THREE.Color(c));
        let cc = 0;
        for (let k = 0; k < CN; k++) {
          let ok = false;
          const si = Math.floor(Math.random() * N);
          const side = Math.random() < 0.5 ? 1 : -1;
          const off = HALF_W + 14 + Math.random() * 60;
          p3.copy(samples[si]).addScaledVector(normals[si], side * off);
          ok = clearOfTrack(p3.x, p3.z, HALF_W + 10);
          if (!ok) continue;
          const levels = 1 + Math.floor(Math.random() * 3);
          const yaw = Math.atan2(normals[si].x, normals[si].z) + (Math.random() < 0.5 ? 0 : Math.PI / 2);
          for (let l = 0; l < levels && cc < CN; l++) {
            e3.set(0, yaw, 0); q.setFromEuler(e3);
            sc3.set(6.1, 2.6, 2.5);
            m.compose(new THREE.Vector3(p3.x, 1.3 + l * 2.6, p3.z), q, sc3);
            cont.setMatrixAt(cc, m);
            cont.setColorAt(cc, ccols[Math.floor(Math.random() * ccols.length)]);
            cc++;
          }
        }
        cont.count = cc;
        cont.instanceMatrix.needsUpdate = true;
        if (cont.instanceColor) cont.instanceColor.needsUpdate = true;
        g.add(cont);
        const craneMat = new THREE.MeshStandardMaterial({ color: 0xe8a020, roughness: 0.6 });
        for (let k = 0; k < 7; k++) {
          const si = Math.floor(Math.random() * N);
          const side = Math.random() < 0.5 ? 1 : -1;
          p3.copy(samples[si]).addScaledVector(normals[si], side * (HALF_W + 70 + Math.random() * 90));
          if (!clearOfTrack(p3.x, p3.z, HALF_W + 40)) continue;
          const cr = new THREE.Group();
          const mast = new THREE.Mesh(new THREE.BoxGeometry(2.4, 46, 2.4), craneMat); mast.position.y = 23;
          const boom = new THREE.Mesh(new THREE.BoxGeometry(48, 2, 2), craneMat); boom.position.set(14, 46, 0);
          const cab = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 3), new THREE.MeshStandardMaterial({ color: 0x33414f })); cab.position.set(-4, 44, 0);
          cr.add(mast, boom, cab);
          cr.position.set(p3.x, 0, p3.z);
          cr.rotation.y = Math.random() * Math.PI * 2;
          g.add(cr);
        }
      }
    }

    if (track.env === "mountain" || track.env === "coast" || track.env === "forest") {
      const mtnMat = new THREE.MeshStandardMaterial({
        color: track.env === "coast" ? 0x3c4a58 : track.env === "forest" ? 0x4a5350 : 0x62676f,
        roughness: 1,
        flatShading: true,
      });
      const mtnGeo = new THREE.ConeGeometry(1, 1, 7);
      const MN = track.env === "forest" ? 12 : 18;
      const mtns = new THREE.InstancedMesh(mtnGeo, mtnMat, MN);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e4 = new THREE.Euler();
      const sc4 = new THREE.Vector3();
      // toujours bien au-delà du tracé : silhouettes à l'horizon, jamais sur la piste
      const baseR = maxR + 430;
      for (let i = 0; i < MN; i++) {
        const a = (i / MN) * Math.PI * 2 + Math.random() * 0.5;
        const r = baseR + Math.random() * 340;
        e4.set(0, Math.random() * Math.PI, 0);
        q.setFromEuler(e4);
        const w = 110 + Math.random() * 170;
        const h = 130 + Math.random() * 220;
        sc4.set(w, h, w);
        m.compose(new THREE.Vector3(cx + Math.cos(a) * r, h / 2 - 6, cz + Math.sin(a) * r), q, sc4);
        mtns.setMatrixAt(i, m);
      }
      mtns.instanceMatrix.needsUpdate = true;
      g.add(mtns);

      /* contreforts : collines plus proches qui habillent la base des sommets */
      const MN2 = 26;
      const hills = new THREE.InstancedMesh(mtnGeo, mtnMat, MN2);
      for (let i = 0; i < MN2; i++) {
        const a = (i / MN2) * Math.PI * 2 + Math.random() * 0.4;
        const r = maxR + 150 + Math.random() * 170;
        const w = 60 + Math.random() * 90;
        const h = 34 + Math.random() * 62;
        e4.set(0, Math.random() * Math.PI, 0);
        q.setFromEuler(e4);
        sc4.set(w, h, w);
        m.compose(new THREE.Vector3(cx + Math.cos(a) * r, h / 2 - 6, cz + Math.sin(a) * r), q, sc4);
        hills.setMatrixAt(i, m);
      }
      hills.instanceMatrix.needsUpdate = true;
      g.add(hills);

      /* calottes neigeuses sur les sommets (montagne, et forêt sous la neige) */
      if (track.env === "mountain" || (track.env === "forest" && LV_VARIANT === 2)) {
        const capMat = new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.95, flatShading: true });
        const caps = new THREE.InstancedMesh(mtnGeo, capMat, MN);
        for (let i = 0; i < MN; i++) {
          const mt = new THREE.Matrix4();
          mtns.getMatrixAt(i, mt);
          const pos = new THREE.Vector3(), scl = new THREE.Vector3();
          const qq = new THREE.Quaternion();
          mt.decompose(pos, qq, scl);
          const hc = scl.y * 0.32;
          sc4.set(scl.x * 0.72, hc, scl.z * 0.72);
          m.compose(new THREE.Vector3(pos.x, pos.y + scl.y * 0.5 - hc * 0.5 + 1.5, pos.z), qq, sc4);
          caps.setMatrixAt(i, m);
        }
        caps.instanceMatrix.needsUpdate = true;
        g.add(caps);
      }
    }

    /* étoiles pour les ambiances nocturnes */
    if (track.theme.sunIntensity < 1.6) {
      const starN = 500;
      const sp = new Float32Array(starN * 3);
      for (let i = 0; i < starN; i++) {
        const a = Math.random() * Math.PI * 2;
        const el = 0.12 + Math.random() * 0.8;
        const r = 1200;
        sp[i * 3] = Math.cos(a) * Math.cos(el) * r;
        sp[i * 3 + 1] = Math.sin(el) * r;
        sp[i * 3 + 2] = Math.sin(a) * Math.cos(el) * r;
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
      const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2.2, fog: false, transparent: true, opacity: 0.85 }));
      g.add(stars);
    }

    /* lampadaires le long de la piste (ville / nuit) */
    if (track.env === "city" || track.theme.sunIntensity < 1.6) {
      const poleGeo = new THREE.CylinderGeometry(0.07, 0.09, 7, 6);
      const lampGeo = new THREE.SphereGeometry(0.28, 8, 6);
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
      const LN = 40;
      const poles = new THREE.InstancedMesh(poleGeo, steel, LN);
      const lamps = new THREE.InstancedMesh(lampGeo, lampMat, LN);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3(1, 1, 1);
      let lc = 0;
      for (let i = 0; i < LN; i++) {
        const si = Math.floor((i / LN) * N);
        const side = i % 2 === 0 ? 1 : -1;
        const p = samples[si].clone().addScaledVector(normals[si], side * (HALF_W + 4.5));
        if (nearBranch(p, 14)) continue;
        m.compose(p.clone().setY(3.5), q, sc);
        poles.setMatrixAt(lc, m);
        m.compose(p.clone().setY(7), q, sc);
        lamps.setMatrixAt(lc, m);
        lc++;
      }
      poles.count = lc;
      lamps.count = lc;
      poles.instanceMatrix.needsUpdate = true;
      lamps.instanceMatrix.needsUpdate = true;
      g.add(poles, lamps);
    }

    /* drapeaux */
    const flagCheckTex = canvasTex(checkerCanvas(8));
    const yellowTex = canvasTex(makeCanvas(64, 64, (c) => { c.fillStyle = "#f2c230"; c.fillRect(0, 0, 64, 64); }));
    for (let f = 0; f < 6; f++) {
      const si = (startIdx + Math.floor((f * N) / 6) + 30) % N;
      const s = samples[si];
      const nrm = normals[si];
      const out = nrm.z > 0 ? -1 : 1;
      const p = s.clone().addScaledVector(nrm, out * (HALF_W + 4));
      if (nearBranch(p, 12)) continue;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.2, 6), steel);
      pole.position.copy(p).setY(2.6);
      const geo = new THREE.PlaneGeometry(1.5, 1);
      geo.translate(0.75, 0, 0);
      const flag = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: f === 0 ? flagCheckTex : yellowTex, side: THREE.DoubleSide, roughness: 0.9 }));
      flag.position.copy(p).setY(4.6);
      const baseRot = Math.atan2(-nrm.x * out, -nrm.z * out);
      flag.rotation.y = baseRot;
      g.add(pole, flag);
      flags.push({ mesh: flag, seed: f * 1.7, baseRot });
    }

    /* chevrons bleus posés sur la route avant chaque virage (comme les jeux d'arcade) */
    {
      const absK2 = kappa.map(Math.abs);
      const shape = new THREE.Shape();
      shape.moveTo(0.9, 0); shape.lineTo(-0.05, 1.05); shape.lineTo(-0.75, 1.05); shape.lineTo(0.15, 0);
      shape.lineTo(-0.75, -1.05); shape.lineTo(-0.05, -1.05); shape.closePath();
      const cgeo = new THREE.ShapeGeometry(shape);
      cgeo.rotateX(-Math.PI / 2);
      const cmat = new THREE.MeshBasicMaterial({
        color: 0x39d6ff, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      });
      const ROWS = 3, PER = 5;
      const chev = new THREE.InstancedMesh(cgeo, cmat, cornerIdx.length * ROWS * PER);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const one = new THREE.Vector3(1, 1, 1);
      let c = 0;
      for (const ci of cornerIdx) {
        let e = ci;
        let guard = 0;
        while (absK2[(e - 1 + N) % N] > 0.004 && guard++ < 70) e = (e - 1 + N) % N;
        const dirSign = kappa[ci] > 0 ? 1 : -1;
        for (let r = 0; r < ROWS; r++) {
          const ix = (e - 10 - r * 9 + N * 2) % N;
          const nrm = normals[ix];
          const dx = nrm.x * dirSign, dz = nrm.z * dirSign;
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-dz, dx));
          for (let p = 0; p < PER; p++) {
            const off = (p - (PER - 1) / 2) * 3.1;
            const pos = samples[ix].clone().addScaledVector(nrm, off);
            pos.y = 0.09;
            m.compose(pos, q, one);
            chev.setMatrixAt(c++, m);
          }
        }
      }
      chev.count = c;
      chev.instanceMatrix.needsUpdate = true;
      chev.frustumCulled = false;
      g.add(chev);
    }

    /* ---------- tunnels : voûte sombre + bandeaux lumineux ---------- */
    if (track.tunnels?.length) {
      const TW = BARRIER_AT + 1.6; // demi-largeur intérieure
      const WALL = 3.2;
      const ROOF = 6.2;
      const ARC = 12;
      const pos: number[] = [];
      const idx: number[] = [];
      let rows = 0;
      const lightPos: THREE.Vector3[] = [];
      const lightQ: number[] = [];
      for (const tn of track.tunnels) {
        const i0 = Math.floor(tn.a * N);
        const i1 = Math.floor(tn.b * N);
        const base = rows;
        for (let i = i0; i <= i1; i += 2) {
          const sp = samples[i % N];
          const nr = normals[i % N];
          const prof: [number, number][] = [[TW, -0.4], [TW, WALL]];
          for (let a = 1; a < ARC; a++) {
            const ph = (a / ARC) * Math.PI;
            prof.push([TW * Math.cos(ph), WALL + ROOF * Math.sin(ph)]);
          }
          prof.push([-TW, WALL], [-TW, -0.4]);
          for (const [off, y] of prof) pos.push(sp.x + nr.x * off, y, sp.z + nr.z * off);
          rows++;
          if (((i - i0) / 2) % 4 === 0) { lightPos.push(sp.clone()); lightQ.push(Math.atan2(tangents[i % N].x, tangents[i % N].z)); }
        }
        const P = ARC + 3; // points par section
        const nRows = rows - base;
        for (let r = 0; r < nRows - 1; r++) {
          for (let c = 0; c < P - 1; c++) {
            const a = (base + r) * P + c;
            const b = a + 1;
            const c2 = a + P;
            const d = c2 + 1;
            idx.push(a, c2, b, b, c2, d);
          }
        }
      }
      const tg = new THREE.BufferGeometry();
      tg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      tg.setIndex(idx);
      tg.computeVertexNormals();
      const shell = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ color: 0x2b2e34, roughness: 0.95, metalness: 0.05, side: THREE.DoubleSide }));
      shell.frustumCulled = false;
      g.add(shell);
      /* bandeaux de plafond + balises orange sur les parois */
      const stripGeo = new THREE.BoxGeometry(0.7, 0.12, 4.2);
      const stripMat = new THREE.MeshBasicMaterial({ color: 0xffeccc });
      const strips = new THREE.InstancedMesh(stripGeo, stripMat, Math.max(1, lightPos.length));
      const beaconGeo = new THREE.BoxGeometry(0.16, 0.4, 2.4);
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a });
      const beacons = new THREE.InstancedMesh(beaconGeo, beaconMat, Math.max(1, lightPos.length * 2));
      const mm = new THREE.Matrix4();
      const qq = new THREE.Quaternion();
      const one = new THREE.Vector3(1, 1, 1);
      lightPos.forEach((p, k) => {
        qq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), lightQ[k]);
        mm.compose(new THREE.Vector3(p.x, WALL + ROOF - 0.15, p.z), qq, one);
        strips.setMatrixAt(k, mm);
        const nrm = new THREE.Vector3(Math.cos(lightQ[k]), 0, -Math.sin(lightQ[k]));
        for (let sd = 0; sd < 2; sd++) {
          const o = (sd === 0 ? 1 : -1) * (TW - 0.2);
          mm.compose(new THREE.Vector3(p.x + nrm.x * o, 1.6, p.z + nrm.z * o), qq, one);
          beacons.setMatrixAt(k * 2 + sd, mm);
        }
      });
      strips.count = lightPos.length;
      beacons.count = lightPos.length * 2;
      strips.frustumCulled = beacons.frustumCulled = false;
      g.add(strips, beacons);

      /* portails béton aux entrées / sorties de tunnel */
      const portalMat = new THREE.MeshStandardMaterial({ color: 0x8d8d86, roughness: 0.92 });
      const portalPillarGeo = new THREE.BoxGeometry(1.7, WALL + ROOF + 1.7, 1.7);
      for (const tn of track.tunnels) {
        for (const ii of [Math.floor(tn.a * N), Math.floor(tn.b * N)]) {
          const sp = samples[ii % N];
          const nr = normals[ii % N];
          const grp = new THREE.Group();
          const pl = new THREE.Mesh(portalPillarGeo, portalMat);
          pl.position.set(TW + 0.85, (WALL + ROOF + 1.7) / 2, 0);
          pl.castShadow = true;
          const pr = new THREE.Mesh(portalPillarGeo, portalMat);
          pr.position.set(-TW - 0.85, (WALL + ROOF + 1.7) / 2, 0);
          pr.castShadow = true;
          const lintel = new THREE.Mesh(new THREE.BoxGeometry(TW * 2 + 3.4, 1.7, 2.0), portalMat);
          lintel.position.y = WALL + ROOF + 0.85;
          lintel.castShadow = true;
          grp.add(pl, pr, lintel);
          grp.rotation.y = Math.atan2(nr.x, nr.z);
          grp.position.copy(sp);
          g.add(grp);
        }
      }
    }

    /* ---------- panneaux publicitaires le long de la piste ---------- */
    {
      const ADS = ["APEX", "NITRO+", "VELOCE", "TURBO COLA", "GRIPTONE", "HYPERDRIVE"];
      const AD_COL = ["#e10600", "#1d4ed8", "#0f8a4d", "#b3541e", "#7a4bd0", "#0e7d8a"];
      const postGeo = new THREE.CylinderGeometry(0.18, 0.22, 5.2, 6);
      for (let b = 0; b < 8; b++) {
        const si = Math.floor(((b + 0.5) / 8) * N);
        if (inTunnel[si] || nearTunnel(si, 24) || nearBranch(samples[si], 22)) continue;
        const nr = normals[si];
        const side = b % 2 === 0 ? 1 : -1;
        const p = samples[si].clone().addScaledVector(nr, side * (HALF_W + 15));
        const grp = new THREE.Group();
        const cv = makeCanvas(512, 256, (c) => {
          c.fillStyle = AD_COL[b % AD_COL.length];
          c.fillRect(0, 0, 512, 256);
          c.fillStyle = "rgba(255,255,255,0.13)";
          for (let s = 0; s < 5; s++) c.fillRect(0, 42 + s * 44, 512, 9);
          c.fillStyle = "#ffffff";
          c.font = "italic 900 88px 'Barlow Condensed', 'Arial Narrow', sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(ADS[b % ADS.length], 256, 132);
        });
        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(16, 8, 0.5),
          new THREE.MeshBasicMaterial({ map: canvasTex(cv) })
        );
        panel.position.y = 9.2;
        panel.castShadow = true;
        const pl1 = new THREE.Mesh(postGeo, steel);
        pl1.position.set(6, 2.6, 0);
        const pl2 = new THREE.Mesh(postGeo, steel);
        pl2.position.set(-6, 2.6, 0);
        grp.add(panel, pl1, pl2);
        grp.rotation.y = Math.atan2(nr.x, nr.z);
        grp.position.copy(p).setY(0);
        g.add(grp);
      }
    }

    /* ---------- arches métalliques supplémentaires au-dessus de la piste ---------- */
    for (let a = 1; a <= 3; a++) {
      const si = Math.floor((a / 4) * N);
      if (inTunnel[si] || nearTunnel(si, 40) || nearBranch(samples[si], 16)) continue;
      const arch = new THREE.Group();
      const ap1 = new THREE.Mesh(pillarGeo, steel);
      ap1.position.set(HALF_W + 3.4, 4, 0);
      const ap2 = new THREE.Mesh(pillarGeo, steel);
      ap2.position.set(-HALF_W - 3.4, 4, 0);
      const abeam = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2 + 5.4, 1.2, 0.6), steel);
      abeam.position.y = 7.4;
      abeam.castShadow = true;
      arch.add(ap1, ap2, abeam);
      arch.rotation.y = Math.atan2(tangents[si].x, tangents[si].z);
      arch.position.copy(samples[si]);
      g.add(arch);
    }

    /* ---------- silhouette lointaine de la ville ---------- */
    if (track.env === "city") {
      const nightSky = track.theme.sunIntensity < 1.6;
      const skyMat = new THREE.MeshStandardMaterial({
        color: nightSky ? 0x232b3e : 0x4a5568,
        roughness: 1,
        emissive: 0xffc46a,
        emissiveIntensity: nightSky ? 0.35 : 0,
      });
      const sky = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), skyMat, 90);
      const m5 = new THREE.Matrix4();
      const q5 = new THREE.Quaternion();
      const e5 = new THREE.Euler();
      const s5 = new THREE.Vector3();
      const p5 = new THREE.Vector3();
      for (let k = 0; k < 90; k++) {
        const a = (k / 90) * Math.PI * 2;
        const r = 950 + (k % 3) * 190;
        const w = 40 + ((k * 37) % 80);
        const h = 60 + ((k * 53) % 170);
        p5.set(cx + Math.cos(a) * r, h / 2 - 3, cz + Math.sin(a) * r);
        e5.set(0, a + 0.4, 0);
        q5.setFromEuler(e5);
        s5.set(w, h, w);
        m5.compose(p5, q5, s5);
        sky.setMatrixAt(k, m5);
      }
      sky.instanceMatrix.needsUpdate = true;
      g.add(sky);
    }

    /* ---------- falaises : parois rocheuses déchiquetées le long de la piste ---------- */
    for (const cf of track.cliffs ?? []) {
      const sides = cf.side === 0 ? [1, -1] : [cf.side];
      const i0 = Math.floor(cf.a * N);
      const i1 = Math.floor(cf.b * N);
      for (const sd of sides) {
        const pos: number[] = [];
        const idx: number[] = [];
        let n = 0;
        const hash = (k: number) => { const x = Math.sin(k * 12.9898 + sd * 78.233) * 43758.5453; return x - Math.floor(x); };
        for (let i = i0; i <= i1; i += 3) {
          if (inTunnel[i % N]) continue;
          const sp = samples[i % N];
          const nr = normals[i % N];
          const h = 11 + hash(i) * 20;
          const rows3: [number, number][] = [
            [BARRIER_AT + 4, -1],
            [BARRIER_AT + 6 + hash(i + 7) * 4, h],
            [BARRIER_AT + 17 + hash(i + 3) * 6, h * (0.7 + hash(i + 5) * 0.3)],
            [BARRIER_AT + 30, -2],
          ];
          for (const [off, y] of rows3) pos.push(sp.x + nr.x * off * sd, y, sp.z + nr.z * off * sd);
          if (n > 0) {
            for (let c = 0; c < 3; c++) {
              const a = (n - 1) * 4 + c;
              idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
            }
          }
          n++;
        }
        if (n < 2) continue;
        const cg = new THREE.BufferGeometry();
        cg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        cg.setIndex(idx);
        cg.computeVertexNormals();
        const rock = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({
          color: track.env === "coast" ? 0x6b665c : track.env === "desert" ? 0x9a6a46 : 0x5b5a57, roughness: 1, flatShading: true, side: THREE.DoubleSide,
        }));
        rock.frustumCulled = false;
        g.add(rock);
      }
    }


    /* ---------- décor propre à chaque circuit (graine = identifiant du circuit) ---------- */
    {
      let h = 2166136261;
      for (const ch of track.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
      let st = h >>> 0;
      const sr = () => { st = (Math.imul(st, 1664525) + 1013904223) >>> 0; return st / 4294967296; };
      const clearAll = (px: number, pz: number, d: number): boolean => {
        if (!clearOfTrack(px, pz, d)) return false;
        for (const br of branches) {
          const dd = d * d;
          for (let k = 0; k < br.m; k += 2) {
            const dx = br.r.samples[k].x - px, dz = br.r.samples[k].z - pz;
            if (dx * dx + dz * dz < dd) return false;
          }
        }
        return true;
      };
      const mm = new THREE.Matrix4();
      const qq = new THREE.Quaternion();
      const ee = new THREE.Euler();
      const sc = new THREE.Vector3();
      const pp = new THREE.Vector3();
      /** place `count` objets à côté de la piste (ou loin), renvoie les positions retenues */
      const scatter = (count: number, offMin: number, offMax: number, clear: number): THREE.Vector3[] => {
        const out: THREE.Vector3[] = [];
        for (let n = 0; n < count; n++) {
          for (let a = 0; a < 6; a++) {
            const si = Math.floor(sr() * N);
            if (inTunnel[si]) continue;
            const sd = sr() < 0.5 ? 1 : -1;
            pp.copy(samples[si]).addScaledVector(normals[si], sd * (offMin + sr() * (offMax - offMin)));
            if (clearAll(pp.x, pp.z, clear)) { out.push(pp.clone()); break; }
          }
        }
        return out;
      };
      const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, pts: THREE.Vector3[], fn: (p: THREE.Vector3) => { y: number; s: THREE.Vector3; rx?: number }) => {
        const im = new THREE.InstancedMesh(geo, mat, Math.max(1, pts.length));
        pts.forEach((p, k) => {
          const r = fn(p);
          ee.set(r.rx ?? 0, sr() * Math.PI * 2, 0);
          qq.setFromEuler(ee);
          mm.compose(new THREE.Vector3(p.x, r.y, p.z), qq, r.s);
          im.setMatrixAt(k, mm);
        });
        im.count = pts.length;
        im.instanceMatrix.needsUpdate = true;
        im.frustumCulled = false;
        g.add(im);
        return im;
      };
      const greens = LV_VARIANT === 1 && track.env === "forest" ? [0xc9731f, 0xb5521f, 0xd49a2a, 0xa8442a]
        : LV_VARIANT === 2 && (track.env === "forest" || track.env === "mountain") ? [0xe4edf2, 0xd2dde6, 0xc2d0db]
        : [0x2d5b2f, 0x3a6a36, 0x24502e, 0x4a7a3a];
      const green = greens[Math.floor(sr() * greens.length)];
      if (track.env === "coast") {
        const pts = scatter(70 + Math.floor(sr() * 60), BARRIER_AT + 6, BARRIER_AT + 60, BARRIER_AT + 5);
        inst(new THREE.CylinderGeometry(0.22, 0.38, 7.5, 6), new THREE.MeshStandardMaterial({ color: 0x6b5236, roughness: 1 }), pts, () => ({ y: 3.75, s: sc.set(1, 0.8 + sr() * 0.5, 1).clone() }));
        inst(new THREE.ConeGeometry(3.1, 1.3, 7), new THREE.MeshStandardMaterial({ color: green, roughness: 0.9, flatShading: true }), pts, () => ({ y: 7.4, s: sc.set(1, 1, 1).clone(), rx: 0.15 }));
      } else if (track.env === "forest" || track.env === "mountain") {
        const dense = track.env === "forest";
        const pts = scatter(dense ? 320 : 90, BARRIER_AT + 5, BARRIER_AT + (dense ? 90 : 40), BARRIER_AT + 4);
        inst(new THREE.CylinderGeometry(0.3, 0.45, 3, 6), new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 1 }), pts, () => ({ y: 1.5, s: sc.set(1, 1, 1).clone() }));
        inst(new THREE.ConeGeometry(2.6, 6.5, 7), new THREE.MeshStandardMaterial({ color: green, roughness: 0.95, flatShading: true }), pts, () => { const k = 0.8 + sr() * 0.9; return { y: 3 + 3.25 * k, s: sc.set(k, k, k).clone() }; });
        if (track.env === "mountain") {
          const rk = scatter(70, BARRIER_AT + 4, BARRIER_AT + 40, BARRIER_AT + 3);
          inst(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 1, flatShading: true }), rk, () => { const k = 0.8 + sr() * 2.4; return { y: k * 0.4, s: sc.set(k, k * 0.7, k).clone() }; });
        }
      } else if (track.env === "desert") {
        const cac = scatter(60, BARRIER_AT + 5, BARRIER_AT + 70, BARRIER_AT + 4);
        inst(new THREE.CylinderGeometry(0.35, 0.4, 3.6, 7), new THREE.MeshStandardMaterial({ color: 0x4f7a43, roughness: 1 }), cac, () => ({ y: 1.8, s: sc.set(1, 0.7 + sr() * 0.9, 1).clone() }));
        const mesas = scatter(10 + Math.floor(sr() * 8), 140, 520, 120);
        inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: [0x9a5a3a, 0xb06a44, 0x8c5236][Math.floor(sr() * 3)], roughness: 1, flatShading: true }), mesas, () => {
          const w = 60 + sr() * 100, hh = 22 + sr() * 45;
          return { y: hh / 2 - 1, s: sc.set(w, hh, w * (0.6 + sr() * 0.6)).clone() };
        });
      } else if (track.env === "city") {
        const pan = scatter(8 + Math.floor(sr() * 6), BARRIER_AT + 4, BARRIER_AT + 10, BARRIER_AT + 3);
        const cols = [0xe3b23c, 0x2f7fd0, 0xd63a2f];
        cols.forEach((c, ci) => {
          const mine = pan.filter((_, k) => k % 3 === ci);
          inst(new THREE.BoxGeometry(9, 3.8, 0.3), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: track.theme.sunIntensity < 1.6 ? 0.9 : 0.15, roughness: 0.7 }), mine, () => ({ y: 6.4, s: sc.set(1, 1, 1).clone() }));
          inst(new THREE.CylinderGeometry(0.18, 0.18, 6.4, 6), steel, mine, () => ({ y: 3.2, s: sc.set(1, 1, 1).clone() }));
        });
      }
      /* passerelles au-dessus de la piste (toutes ambiances sauf montagne et désert) */
      if (track.env !== "mountain" && track.env !== "desert") {
        const nOver = 2 + Math.floor(sr() * 3);
        const deckMat = new THREE.MeshStandardMaterial({ color: 0x5b6068, roughness: 0.85 });
        for (let k = 0; k < nOver; k++) {
          for (let a = 0; a < 12; a++) {
            const si = Math.floor(sr() * N);
            const rel = (si - startIdx + N) % N;
            if (inTunnel[si] || nearTunnel(si, 30) || rel > N - 120 || rel < 60) continue;
            let brSkip = false;
            for (const br of branches) {
              const rb = (si - br.a + N) % N;
              if (rb < br.span + 40 || rb > N - 40) { brSkip = true; break; }
            }
            if (brSkip) continue;
            const nr = normals[si];
            const W = (BARRIER_AT + 4) * 2;
            const deck = new THREE.Mesh(new THREE.BoxGeometry(W, 1.1, 7), deckMat);
            deck.position.copy(samples[si]).setY(7.4);
            deck.rotation.y = Math.atan2(-nr.z, nr.x);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(W, 0.5, 7.2), new THREE.MeshStandardMaterial({ color: 0xd8a01d, roughness: 0.7 }));
            rail.position.copy(deck.position).setY(8.2);
            rail.rotation.y = deck.rotation.y;
            rail.scale.set(1, 0.4, 1);
            g.add(deck, rail);
            for (const sd of [1, -1]) {
              const pil = new THREE.Mesh(new THREE.BoxGeometry(1.8, 7.4, 2.4), deckMat);
              pil.position.copy(samples[si]).addScaledVector(nr, sd * (BARRIER_AT + 3.2)).setY(3.7);
              pil.rotation.y = deck.rotation.y;
              g.add(pil);
            }
            break;
          }
        }
      }
    }
    } /* fin décor procédural (if !haveMesh) */

    /* bornes de nitro sur la route : bidons 3D flottants (5 styles), jaune = +25 %, bleu = +50 % (la jauge ne se recharge pas toute seule) */
    padList.length = 0;
    {
      const mk = (hex: number, big: boolean, variant: number): THREE.Group => {
        const grp = new THREE.Group();
        const padMat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending });
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.1, big ? 4 : 6), padMat);
        disc.rotation.y = big ? Math.PI / 4 : 0;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.07, 6, 28), new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.9 }));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.08;
        const glow = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.35, metalness: 0.55, emissive: hex, emissiveIntensity: 0.5 });
        const bright = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 1.5, roughness: 0.3 });
        const can = new THREE.Group();
        if (variant === 0) {
          // bouteille de nitro : corps, épaulement, valve, poignée
          const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.0, 14), glow);
          const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.34, 0.24, 14), glow); sh.position.y = 0.62;
          const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 8), bright); valve.position.y = 0.84;
          const handle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 12, Math.PI), glow);
          handle.position.y = 0.86; handle.rotation.z = Math.PI / 2;
          can.add(cyl, sh, valve, handle);
        } else if (variant === 1) {
          // bidon hexagonal avec bouchon et bec
          const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.95, 6), glow);
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 6), bright); cap.position.y = 0.53;
          const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 8), bright); noz.position.y = 0.68;
          can.add(cyl, cap, noz);
        } else if (variant === 2) {
          // aérosol capsule
          const bod = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.62, 4, 12), glow);
          const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.18, 8), bright); noz.position.y = 0.62;
          can.add(bod, noz);
        } else if (variant === 3) {
          // jerrican avec bec verseur et poignée
          const bx = new THREE.Mesh(roundedBoxGeo(0.62, 0.78, 0.4, 0.07), glow);
          const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.3, 8), bright);
          spout.position.set(0.24, 0.46, 0); spout.rotation.z = -0.7;
          const grip = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 6, 12, Math.PI), glow);
          grip.position.set(-0.1, 0.42, 0); grip.rotation.z = Math.PI / 2;
          can.add(bx, spout, grip);
        } else {
          // cartouche à bandes lumineuses
          const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.05, 12), glow);
          const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.03, 6, 16), bright); r1.rotation.x = Math.PI / 2; r1.position.y = 0.3;
          const r2 = r1.clone(); r2.position.y = -0.3;
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 8), bright); cap.position.y = 0.62;
          can.add(cyl, r1, r2, cap);
        }
        if (big) can.scale.setScalar(1.25);
        can.position.y = 1.5; // flotte au-dessus du pad, bien visible
        grp.add(disc, ring, can);
        grp.userData.can = can;
        return grp;
      };
      let ps = (Math.imul(N + Math.round(samples[3].x * 13 + samples[3].z * 7), 2654435761) >>> 0) || 7;
      const rr = () => { ps = (Math.imul(ps, 1664525) + 1013904223) >>> 0; return ps / 4294967296; };
      const place = (count: number, big: boolean, phase: number) => {
        for (let k = 0; k < count; k++) {
          const si = Math.floor(((k + phase) / count) * N) % N;
          const lat = (rr() - 0.5) * 2 * HALF_W * 0.55;
          const p = samples[si].clone().addScaledVector(normals[si], lat);
          const grp = big ? mk(0x4fc3ff, true, k % 5) : mk(0xffd23a, false, k % 5);
          grp.position.set(p.x, 0.07, p.z);
          g.add(grp);
          padList.push({ x: p.x, z: p.z, big, group: grp, cool: 0, t: rr() * 6, can: grp.userData.can as THREE.Group });
        }
      };
      place(12, false, 0.35);
      place(5, true, 0.75);
    }

    scene.add(g);
    world = g;

    const data: TrackData = { main: { samples, tangents, normals, kappa, n: N, cyc: true }, branches, curve, samples, tangents, normals, kappa, startIdx, trackLen, mapPath, radars, inTunnel, arrivalBanners };
    trackFlags = flags;
    return data;
  }

  let trackFlags: { mesh: THREE.Mesh; seed: number; baseRot: number }[] = [];

  function drawGantry(cv: HTMLCanvasElement, tex: THREE.CanvasTexture, track: TrackDef): void {
    const c = cv.getContext("2d")!;
    c.clearRect(0, 0, 1024, 128);
    c.fillStyle = "#0d1117";
    c.fillRect(0, 0, 1024, 128);
    c.fillStyle = "#e10600";
    c.fillRect(0, 0, 14, 128);
    c.fillRect(1010, 0, 14, 128);
    c.fillStyle = "#f2f0e6";
    c.font = "italic 900 72px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("APEX OVERDRIVE", 512, 56);
    c.fillStyle = "#ffb020";
    c.font = "500 28px 'DM Mono', monospace";
    c.fillText(`LIGNE DE DÉPART — ${track.name} · ${track.style}`, 512, 104);
    tex.needsUpdate = true;
  }

  function drawPit(cv: HTMLCanvasElement, tex: THREE.CanvasTexture): void {
    const c = cv.getContext("2d")!;
    c.clearRect(0, 0, 1024, 192);
    c.fillStyle = "#0d1117";
    c.fillRect(0, 0, 1024, 192);
    c.fillStyle = "#e10600";
    c.beginPath();
    c.moveTo(0, 192); c.lineTo(150, 0); c.lineTo(230, 0); c.lineTo(80, 192); c.closePath();
    c.fill();
    c.fillStyle = "#f2f0e6";
    c.font = "italic 900 110px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("APEX MOTORSPORT", 560, 78);
    c.fillStyle = "#8b95a3";
    c.font = "500 40px 'DM Mono', monospace";
    c.fillText("STANDS · PADDOCK · EST. 1978", 560, 156);
    tex.needsUpdate = true;
  }

  /* ------------------------------------------------------------------ */
  /*  VOITURES                                                            */
  /* ------------------------------------------------------------------ */

  function driftLiveryCanvas(num: string, c1: string, c2: string): HTMLCanvasElement {
    const cv = document.createElement("canvas");
    cv.width = 512; cv.height = 128;
    const g = cv.getContext("2d")!;
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = c1;
    g.beginPath(); g.moveTo(0, 128); g.lineTo(180, 20); g.lineTo(260, 20); g.lineTo(110, 128); g.closePath(); g.fill();
    g.fillStyle = c2;
    g.beginPath(); g.moveTo(120, 128); g.lineTo(280, 36); g.lineTo(330, 36); g.lineTo(210, 128); g.closePath(); g.fill();
    g.fillStyle = "#12161f";
    g.fillRect(300, 70, 190, 12);
    g.font = "900 54px Impact, sans-serif";
    g.textAlign = "center";
    g.fillStyle = "#12161f";
    g.fillText("DRIFT " + num, 395, 56);
    return cv;
  }

  type St = [number, number, number, number]; // z, demi-largeur, y bas, y haut

  function roundedBoxGeo(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
    const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const n = g.attributes.normal as THREE.BufferAttribute;
    const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const ix = Math.max(-hx, Math.min(hx, x));
      const iy = Math.max(-hy, Math.min(hy, y));
      const iz = Math.max(-hz, Math.min(hz, z));
      let dx = x - ix, dy = y - iy, dz = z - iz;
      const l = Math.hypot(dx, dy, dz);
      if (l > 1e-6) {
        dx /= l; dy /= l; dz /= l;
        p.setXYZ(i, ix + dx * r, iy + dy * r, iz + dz * r);
        n.setXYZ(i, dx, dy, dz);
      }
    }
    return g;
  }

  /* surface lissée : sections super-elliptiques le long de l'axe z (avant = +z), interpolées en spline */
  function loftGeo(stIn: St[], e = 2.6, N = 24, sub = 7): THREE.BufferGeometry {
    const first = stIn[0], last = stIn[stIn.length - 1];
    const cap = (s: St, dir: number, k: number): St => {
      const yc = (s[2] + s[3]) / 2, hh = (s[3] - s[2]) / 2;
      const f = k === 1 ? 0.62 : 0.14;
      const dz = k === 1 ? 0.09 : 0.16;
      return [s[0] + dir * dz, s[1] * f, yc - hh * f, yc + hh * f];
    };
    const st: St[] = [cap(first, -1, 2), cap(first, -1, 1), ...stIn, cap(last, 1, 1), cap(last, 1, 2)];
    const get = (i: number) => st[Math.max(0, Math.min(st.length - 1, i))];
    const rows: number[][] = [];
    for (let i = 0; i < st.length - 1; i++) {
      for (let s = 0; s < sub; s++) {
        const u = s / sub;
        const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
        const row: number[] = [p1[0] + (p2[0] - p1[0]) * u];
        for (let k = 1; k < 4; k++) {
          const a = p0[k], b = p1[k], c = p2[k], d = p3[k];
          row.push(0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u));
        }
        rows.push(row);
      }
    }
    rows.push([...st[st.length - 1]]);
    const R = rows.length;
    const pos = new Float32Array(R * N * 3);
    const cen = new Float32Array(R * N * 3);
    const ex = 2 / e;
    for (let j = 0; j < R; j++) {
      const hw = Math.max(0.02, rows[j][1]);
      const y0 = rows[j][2];
      const y1 = Math.max(y0 + 0.03, rows[j][3]);
      const yc = (y0 + y1) / 2, hh = (y1 - y0) / 2;
      for (let k = 0; k < N; k++) {
        const t = (k / N) * Math.PI * 2;
        const c = Math.cos(t), s = Math.sin(t);
        const o = (j * N + k) * 3;
        pos[o] = hw * Math.sign(c) * Math.pow(Math.abs(c), ex);
        pos[o + 1] = yc + hh * Math.sign(s) * Math.pow(Math.abs(s), ex);
        pos[o + 2] = rows[j][0];
        cen[o] = 0; cen[o + 1] = yc; cen[o + 2] = rows[j][0];
      }
    }
    const idx: number[] = [];
    for (let j = 0; j < R - 1; j++) {
      for (let k = 0; k < N; k++) {
        const a = j * N + k, b = j * N + ((k + 1) % N), c = (j + 1) * N + k, d = (j + 1) * N + ((k + 1) % N);
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nr = g.attributes.normal as THREE.BufferAttribute;
    let dot = 0;
    for (let i = 0; i < R * N; i++) {
      dot += nr.getX(i) * (pos[i * 3] - cen[i * 3]) + nr.getY(i) * (pos[i * 3 + 1] - cen[i * 3 + 1]);
    }
    if (dot < 0) {
      for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      g.setIndex(idx);
      g.computeVertexNormals();
    }
    return g;
  }

  /* ---------- modèles GLB (voitures supercar CC0) ---------- */

  const carTemplates = new Map<string, THREE.Group>();
  carTemplateSource = carTemplates;
  const gltfLoader = new GLTFLoader();
  let carModelsRetries = 0;

  function normalizeCarModel(src: THREE.Object3D): THREE.Group {
    const g = new THREE.Group();
    g.add(src);
    g.updateMatrixWorld(true);

    /* certains GLB sont exportés couchés (longueur sur Y ou X, hauteur sur un autre axe)
     * → on les remet à plat : longueur -> +Z, hauteur -> +Y. Le sens (roues en bas) est
     * choisi en comparant la médiane des sommets : une voiture droite a sa matière
     * (châssis + roues) plus près du sol que du toit. */
    const measure = () => { const b = new THREE.Box3().setFromObject(g); const s = new THREE.Vector3(); b.getSize(s); return { box: b, size: s }; };
    let m0 = measure();
    const axisOf = (v: THREE.Vector3) => (v.x >= v.y && v.x >= v.z ? 0 : v.y >= v.z ? 1 : 2);
    const iLong = axisOf(m0.size);
    const iUp = m0.size.x <= m0.size.y && m0.size.x <= m0.size.z ? 0 : m0.size.y <= m0.size.z ? 1 : 2;
    if ((iLong !== 2 || iUp !== 1) && iLong !== iUp) {
      const medY = (q: THREE.Quaternion) => {
        const ys: number[] = [];
        const v = new THREE.Vector3();
        g.updateMatrixWorld(true);
        g.traverse((o) => {
          const me = o as THREE.Mesh;
          if (!me.isMesh || !me.geometry?.attributes?.position) return;
          const pos = me.geometry.attributes.position as THREE.BufferAttribute;
          const step = Math.max(1, Math.floor(pos.count / 150));
          for (let i = 0; i < pos.count; i += step) {
            v.fromBufferAttribute(pos, i).applyMatrix4(me.matrixWorld).applyQuaternion(q);
            ys.push(v.y);
          }
        });
        if (!ys.length) return 0;
        ys.sort((a, b) => a - b);
        const lo = ys[0], hi = ys[ys.length - 1];
        return ys[Math.floor(ys.length / 2)] - (lo + hi) / 2;
      };
      let best: { q: THREE.Quaternion; score: number } | null = null;
      for (const upSign of [1, -1] as const) {
        const cols: (THREE.Vector3 | null)[] = [null, null, null];
        cols[iLong] = new THREE.Vector3(0, 0, 1);
        cols[iUp] = new THREE.Vector3(0, upSign, 0);
        const iRem = [0, 1, 2].find((i) => i !== iLong && i !== iUp)!;
        // Base DIRECTE (déterminant +1) : l'ordre du produit vectoriel dépend de la parité
        // de la permutation (iRem, iLong, iUp). Un ordre fixe donne une matrice indirecte
        // pour la moitié des cas → setFromRotationMatrix renvoie un quaternion invalide
        // (voiture géante / carrosserie déformée).
        const even = iLong === (iRem + 1) % 3 && iUp === (iRem + 2) % 3;
        cols[iRem] = even
          ? new THREE.Vector3().crossVectors(cols[iLong]!, cols[iUp]!).normalize()
          : new THREE.Vector3().crossVectors(cols[iUp]!, cols[iLong]!).normalize();
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(cols[0]!, cols[1]!, cols[2]!));
        const score = medY(q);
        if (!best || score < best.score) best = { q, score };
      }
      if (best) { src.quaternion.premultiply(best.q); g.updateMatrixWorld(true); m0 = measure(); }
    }

    /* roues détachées : certains GLB exportent des pneus loin de la carrosserie — ils ne
     * doivent ni gonfler la bounding box (mauvaise échelle) ni rester éparpillés.
     * On les exclut donc du calcul de la bbox « châssis » qui sert à tout le reste. */
    const isWheelName = (name: string) => /tire|tyre|wheel|roue|jante/i.test(name) && !/steer|stwheel|volant/i.test(name);
    const wheelNodes: THREE.Object3D[] = [];
    g.traverse((o) => { if (isWheelName(o.name)) wheelNodes.push(o); });
    const wheelSet = new Set(wheelNodes);
    const topWheels = wheelNodes.filter((n) => {
      let a = n.parent;
      while (a) { if (wheelSet.has(a)) return false; a = a.parent; }
      return true;
    });
    const underWheel = (o: THREE.Object3D): boolean => {
      let a: THREE.Object3D | null = o;
      while (a) { if (topWheels.includes(a)) return true; a = a.parent; }
      return false;
    };
    const sampleBox = (opts?: { keepWheels?: boolean; skip?: (o: THREE.Object3D) => boolean; exact?: boolean }): THREE.Box3 => {
      /* Par défaut : bbox exacte par mesh (geometry.boundingBox, tous les sommets) puis coins
       * transformés — exact pour les rotations par permutation d'axes, conservateur sinon.
       * exact: balayage complet des sommets (pose au sol précise : le point le plus bas réel
       * est garanti trouvé). Par défaut les roues sont exclues (bbox « châssis ») ; la pose
       * au sol utilise keepWheels pour que les roues bien placées touchent le sol. */
      const keepWheels = opts?.keepWheels ?? false;
      const skip = opts?.skip;
      const exact = opts?.exact ?? false;
      const b = new THREE.Box3();
      const tmp = new THREE.Box3();
      const v = new THREE.Vector3();
      g.updateMatrixWorld(true);
      g.traverse((o) => {
        const me = o as THREE.Mesh;
        if (!me.isMesh || (!keepWheels && underWheel(me)) || skip?.(me)) return;
        const geo = me.geometry;
        const pos = geo?.attributes?.position as THREE.BufferAttribute | undefined;
        if (!pos) return;
        if (exact && pos.count <= 300000) {
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i).applyMatrix4(me.matrixWorld);
            b.expandByPoint(v);
          }
        } else {
          if (!geo.boundingBox) geo.computeBoundingBox();
          tmp.copy(geo.boundingBox!).applyMatrix4(me.matrixWorld);
          b.union(tmp);
        }
      });
      return b.isEmpty() ? new THREE.Box3().setFromObject(g) : b;
    };
    const sampleChassisBox = () => sampleBox();
    const chassisBox = sampleChassisBox();
    const sizeC = new THREE.Vector3();
    chassisBox.getSize(sizeC);

    /* échelle : longueur cible ~ 5 m comme les autres voitures (nez vers +Z), garde-fou largeur */
    const s = Math.min(5.0 / Math.max(0.01, sizeC.z), 2.6 / Math.max(0.01, sizeC.x));
    src.scale.multiplyScalar(s);
    g.updateMatrixWorld(true);

    /* roues égarées : détectées AVANT le centrage — leur écart au châssis est invariant en
     * translation, et il faut les connaître pour qu'elles ne participent ni au centrage ni
     * à la pose au sol (sinon la voiture est décentrée ou flotte au-dessus du sol). */
    const strays: THREE.Object3D[] = [];
    {
      const boxC0 = sampleChassisBox();
      const hw0 = Math.max(0.1, (boxC0.max.x - boxC0.min.x) / 2);
      const hl0 = Math.max(0.1, (boxC0.max.z - boxC0.min.z) / 2);
      const h0 = Math.max(0.1, boxC0.max.y);
      const cx0 = (boxC0.min.x + boxC0.max.x) / 2;
      const cz0 = (boxC0.min.z + boxC0.max.z) / 2;
      for (const n of topWheels) {
        let hasMesh = false;
        n.traverse((o) => { if ((o as THREE.Mesh).isMesh) hasMesh = true; });
        if (!hasMesh) continue;
        const nb = new THREE.Box3().setFromObject(n);
        if (nb.isEmpty()) continue;
        const cen = new THREE.Vector3();
        nb.getCenter(cen);
        const outside = Math.abs(cen.x - cx0) > hw0 * 1.06 || Math.abs(cen.z - cz0) > hl0 * 1.06 || cen.y > h0 * 0.85;
        if (outside) strays.push(n);
      }
    }
    const underStray = (o: THREE.Object3D): boolean => {
      let a: THREE.Object3D | null = o;
      while (a) { if (strays.includes(a)) return true; a = a.parent; }
      return false;
    };

    /* centré, roues au sol (hors roues égarées) — balayage exact pour le point le plus bas */
    const box2 = sampleBox({ keepWheels: true, skip: underStray, exact: true });
    const c = new THREE.Vector3();
    box2.getCenter(c);
    src.position.x -= c.x;
    src.position.y -= box2.min.y;
    src.position.z -= c.z;
    g.updateMatrixWorld(true);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.userData.shared = true; // géométrie partagée : ne jamais la disposer par voiture
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat?.map) { mat.map.anisotropy = Math.max(MAX_ANISO, mat.map.anisotropy); mat.map.needsUpdate = true; }
        // matériaux : certains GLB exportent des emissive à 1.0 qui éblouissent (voiture toute blanche)
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const sm of mats as THREE.MeshStandardMaterial[]) {
          if (!sm?.emissive) continue;
          sm.emissive.r = Math.min(sm.emissive.r, 0.4);
          sm.emissive.g = Math.min(sm.emissive.g, 0.4);
          sm.emissive.b = Math.min(sm.emissive.b, 0.4);
        }
      }
    });

    /* roues égarées : recalees aux quatre coins du châssis (roue au sol, dans l'aile).
     * On déplace le nœud pour amener le CENTRE de sa bbox sur la cible : robuste même si
     * l'origine du nœud n'est pas au moyeu. */
    const boxC = sampleChassisBox();
    const hwC = Math.max(0.1, (boxC.max.x - boxC.min.x) / 2);
    const hlC = Math.max(0.1, (boxC.max.z - boxC.min.z) / 2);
    const cx = (boxC.min.x + boxC.max.x) / 2;
    const cz = (boxC.min.z + boxC.max.z) / 2;
    for (const n of strays) {
      const nb = new THREE.Box3().setFromObject(n);
      if (nb.isEmpty()) continue;
      const cen = new THREE.Vector3();
      nb.getCenter(cen);
      const r = Math.max(0.18, (nb.max.y - nb.min.y) / 2);
      const tx = cx + (cen.x < cx ? -1 : 1) * Math.min(hwC - r * 0.85, hwC * 0.92);
      const tz = cz + (cen.z < cz ? -1 : 1) * hlC * 0.62;
      const parent = n.parent;
      if (!parent) continue;
      const local = parent.worldToLocal(new THREE.Vector3(tx, r, tz));
      const localCen = parent.worldToLocal(cen.clone());
      n.position.add(local.sub(localCen));
      n.updateMatrixWorld(true);
    }
    return g;
  }

  async function loadCarModel(key: string, url: string): Promise<void> {
    try {
      let res: Response | undefined;
      if (typeof caches !== "undefined") {
        const cache = await caches.open(CACHE_NAME);
        res = await cache.match(url, { ignoreVary: true });
      }
      if (!res) res = await fetch(url + "?v=" + CACHE_NAME, { cache: "reload" });
      if (!res || !res.ok) throw new Error(url);
      if (typeof caches !== "undefined") {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(url, res.clone());
        } catch { /* quota : le SW recopiera depuis le réseau */ }
      }
      const buf = await res.arrayBuffer();
      const gltf = await gltfLoader.parseAsync(buf, "");
      const g = normalizeCarModel(gltf.scene);
      buildGlassMask(key, g); // masque vitres par géométrie : repeinture sans jamais teinter les vitres
      carTemplates.set(key, g);
    } catch {
      /* réessaie plus tard : au pire la carrosserie procédurale est utilisée */
    }
  }

  function preloadCarModels(): void {
    const missing = Object.entries(CAR_MODELS).filter(([k]) => !carTemplates.has(k));
    if (!missing.length) return;
    void Promise.allSettled(missing.map(([k, u]) => loadCarModel(k, u))).then(() => {
      if (carTemplates.size < Object.keys(CAR_MODELS).length && carModelsRetries < 20) {
        carModelsRetries++;
        window.setTimeout(preloadCarModels, 2500);
      }
    });
  }

  /* ---------- décors GLB des circuits réels (même stratégie cache-first que les voitures) ---------- */

  const trackTemplates = new Map<string, THREE.Group>();
  let trackModelsRetries = 0;

  async function loadTrackModel(url: string): Promise<void> {
    try {
      let res: Response | undefined;
      if (typeof caches !== "undefined") {
        const cache = await caches.open(CACHE_NAME);
        res = await cache.match(url, { ignoreVary: true });
      }
      if (!res) res = await fetch(url + "?v=" + CACHE_NAME, { cache: "reload" });
      if (!res || !res.ok) throw new Error(url);
      if (typeof caches !== "undefined") {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(url, res.clone());
        } catch { /* quota : le SW recopiera depuis le réseau */ }
      }
      const buf = await res.arrayBuffer();
      const gltf = await gltfLoader.parseAsync(buf, "");
      trackTemplates.set(url, gltf.scene);
    } catch {
      /* réessaie plus tard : au pire le circuit procédural est utilisé */
    }
  }

  function preloadTrackModels(): void {
    const urls = new Set<string>();
    for (const t of REAL_TRACKS) if (t.mesh) urls.add(t.mesh);
    const missing = [...urls].filter((u) => !trackTemplates.has(u));
    if (!missing.length) return;
    void Promise.allSettled(missing.map((u) => loadTrackModel(u))).then(() => {
      if (missing.some((u) => !trackTemplates.has(u)) && trackModelsRetries < 20) {
        trackModelsRetries++;
        window.setTimeout(preloadTrackModels, 2500);
      }
    });
  }

  /* voiture à partir d'un modèle GLB : gabarit cloné, peinture optionnelle + flammes ajoutées */
  function buildGlbCarMesh(def: { model?: string; painted?: boolean; paint: number }, _isPlayer: boolean, tpl: THREE.Group) {
    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const inst = tpl.clone(true);
    const brakes: THREE.MeshStandardMaterial[] = [];
    const fin = (def.model && CAR_FINISH[def.model]) || CAR_FINISH_DEFAULT;
    inst.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      const mat = new THREE.MeshPhysicalMaterial();
      mat.map = src.map ?? null;
      mat.normalMap = src.normalMap ?? null;
      mat.roughnessMap = src.roughnessMap ?? null;
      mat.metalnessMap = src.metalnessMap ?? null;
      mat.aoMap = src.aoMap ?? null;
      mat.transparent = src.transparent;
      mat.opacity = src.opacity;
      mat.alphaTest = src.alphaTest;
      mat.side = src.side;
      mat.vertexColors = src.vertexColors;
      mat.color.copy(src.color);
      mat.envMap = envTex;
      mat.envMapIntensity = isNight ? 0.12 : 0.35;
      mat.metalness = fin.metal;
      mat.roughness = fin.rough;
      mat.clearcoat = fin.coat;
      mat.clearcoatRoughness = 0.12;
      const lightTex = def.model ? lightEmissive(def.model) : undefined;
      if (lightTex) {
        mat.emissiveMap = lightTex;
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = isNight ? 1.1 : 0.12;
        mat.userData.lights = true;
        brakes.push(mat);
      }
      if (def.painted && def.model) {
        // peinture sélective dans la texture : la vitre gardera sa teinte d'origine
        mat.color.setHex(0xffffff);
        requestPaintTexture(def.model, def.paint, (tex) => {
          if (m.material === mat) { mat.map = tex; mat.needsUpdate = true; }
        });
      }
      glbMats.push(mat);
      m.material = mat;
      m.castShadow = true;
    });
    body.add(inst);

    const bb = new THREE.Box3().setFromObject(inst);
    const h = bb.max.y - bb.min.y;
    const zR = bb.min.z;

    /* aucun élément plaqué à l'arrière : barre de feux, diffuseur, échappements et
       projecteurs supprimés — l'arrière est celui du modèle 3D, feux cuits dans la texture */

    const flames: THREE.Mesh[] = [];
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.85 });
    for (const sx of [-0.45, 0.45]) {
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.1, 6), flameMat);
      fl.rotation.x = -Math.PI / 2;
      fl.position.set(sx, bb.min.y + h * 0.4, zR - 0.45);
      fl.visible = false;
      body.add(fl);
      flames.push(fl);
    }

    return { group, body, wheelsSpin: [] as THREE.Mesh[], wheelsSteer: [] as THREE.Group[], brakeMats: brakes, flames };
  }

  function buildCarMesh(def: { style: string; model?: string; painted?: boolean; paint: number; stripe: number | null; number: string; css: string }, isPlayer: boolean) {
    const tpl = def.model ? carTemplates.get(def.model) : undefined;
    if (tpl) return buildGlbCarMesh(def, isPlayer, tpl);
    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const paint = new THREE.MeshStandardMaterial({ color: def.paint, roughness: 0.28, metalness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.6, metalness: 0.3 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0d1116, roughness: 0.15, metalness: 0.7 });
    const wheelsSpin: THREE.Mesh[] = [];
    const wheelsSteer: THREE.Group[] = [];

    const add = (geo0: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      let geo = geo0;
      if (geo0 instanceof THREE.BoxGeometry) {
        const pr = geo0.parameters;
        const m = Math.min(pr.width, pr.height, pr.depth);
        if (m >= 0.08) geo = roundedBoxGeo(pr.width, pr.height, pr.depth, Math.min(m * 0.4, 0.14));
      }
      const ms = new THREE.Mesh(geo, mat);
      ms.position.set(x, y, z);
      ms.castShadow = true;
      body.add(ms);
      return ms;
    };

    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 14);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.92 });
    const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.38, 8);
    const rimMat = new THREE.MeshStandardMaterial({ color: def.style === "classic" ? 0xe6e9ee : def.style === "wedge" ? 0x1a1c20 : def.style === "hyper" ? 0xdfeaf5 : 0x9aa0a8, roughness: 0.35, metalness: 0.8 });
    const trackW = 0.9; // roues rentrées : la face extérieure du pneu reste dans l'aile
    const wp: [number, number, boolean][] = [
      [trackW, 1.5, true], [-trackW, 1.5, true], [trackW, -1.5, false], [-trackW, -1.5, false],
    ];
    for (const [x, z, steer] of wp) {
      const steerG = new THREE.Group();
      steerG.position.set(x, 0.42, z);
      const hub = new THREE.Group();
      hub.rotation.z = Math.PI / 2;
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.castShadow = true;
      hub.add(w, new THREE.Mesh(rimGeo, rimMat));
      steerG.add(hub);
      group.add(steerG);
      wheelsSpin.push(w);
      if (steer) wheelsSteer.push(steerG);
    }

    const brakeMat = new THREE.MeshStandardMaterial({ color: 0x3a0a0a, emissive: 0xff2222, emissiveIntensity: 0.7 });
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: def.style === "coupe65" ? 0xffd75e : 0xffe9b0, emissiveIntensity: isNight ? 2.6 : 0.08 });
    headMats.push(lightMat);

    /* ---------- carrosseries lissées (loft) : sections arrondies, profils différents ---------- */
    const addLoft = (st: St[], mat: THREE.Material, e = 2.6, ox = 0) => {
      const ms = new THREE.Mesh(loftGeo(st, e), mat);
      ms.position.x = ox;
      ms.castShadow = true;
      body.add(ms);
      return ms;
    };
    const topStrip = (st: St[], w: number, mat: THREE.Material, ox = 0, z0 = -9, z1 = 9) =>
      addLoft(st.filter((s) => s[0] >= z0 && s[0] <= z1).map(([z, hw, , y1]) => [z, Math.min(w, hw * 0.6), y1 - 0.01, y1 + 0.012] as St), mat, 2, ox);
    const roofOf = (cb: St[]) => {
      const top = Math.max(...cb.map((s) => s[3]));
      return cb.filter((s) => s[3] >= top - 0.14).map(([z, hw, , y1]) => [z, hw * 0.94, y1 - 0.08, y1 + 0.012] as St);
    };
    const nose = (hu: St[]): St[] => {
      const L = hu[hu.length - 1];
      // museau de 0,5 m en ogive : largeur en ellipse, capot qui plonge et dessous qui remonte (plus de face plate)
      const h = Math.max(0.12, L[3] - L[2]);
      const st = (dz: number, tw: number, th: number, lift: number): St => [L[0] + dz, L[1] * tw, L[2] + h * lift, L[2] + h * lift + h * th];
      noseInfo = { z: L[0] + 0.5, hw: L[1], y: L[2] + h * 0.3, h };
      return [
        ...hu,
        st(0.08, 0.995, 0.93, 0.02),
        st(0.2, 0.965, 0.8, 0.04),
        st(0.34, 0.88, 0.62, 0.08),
        st(0.5, 0.7, 0.46, 0.14),
      ];
    };
    let noseInfo: { z: number; hw: number; y: number; h: number } | null = null;
    const tl = { y: 0.66, z: -2.45, x: 0.6 };
    const sideX = (hu: St[], z: number) => {
      let best = hu[0];
      for (const s of hu) if (Math.abs(s[0] - z) < Math.abs(best[0] - z)) best = s;
      return best[1];
    };

    if (def.style === "coupe65") {
      const HU: St[] = nose([[-2.5, 0.6, 0.38, 0.82], [-2.2, 0.88, 0.32, 0.93], [-1.2, 0.96, 0.3, 0.98], [-0.2, 0.98, 0.3, 0.94], [0.8, 0.98, 0.3, 0.86], [1.8, 0.93, 0.3, 0.78], [2.4, 0.8, 0.32, 0.64], [2.8, 0.52, 0.36, 0.52]]);
      const CB: St[] = [[-1.55, 0.5, 0.9, 0.96], [-1.1, 0.68, 0.88, 1.3], [-0.3, 0.72, 0.88, 1.36], [0.45, 0.7, 0.88, 1.3], [0.95, 0.58, 0.86, 1.0]];
      addLoft(HU, paint, 2.7);
      addLoft(CB, glass, 2.3);
      addLoft(roofOf(CB), paint, 2.3);
      for (const sx of [1, -1]) {
        add(new THREE.BoxGeometry(0.34, 0.42, 1.5), paint, sx * 1.02, 0.52, 1.45);
        add(new THREE.BoxGeometry(0.36, 0.46, 1.7), paint, sx * 1.04, 0.54, -1.45);
      }
      if (def.stripe !== null) {
        const sm = new THREE.MeshStandardMaterial({ color: def.stripe, roughness: 0.5 });
        for (const sx of [-0.3, 0.3]) topStrip(HU, 0.12, sm, sx);
      }
      const hl = new THREE.CylinderGeometry(0.17, 0.17, 0.08, 14);
      hl.rotateX(Math.PI / 2);
      add(hl, lightMat, 0.58, 0.62, 3.22);
      add(hl.clone(), lightMat, -0.58, 0.62, 3.22);
      add(new THREE.BoxGeometry(0.9, 0.14, 0.1), dark, 0, 0.5, 3.28);
      const rt = canvasTex(roundelCanvas(def.number, cssOf(def.stripe ?? 0xf2f0e6), "#14161a"));
      const rm = new THREE.MeshBasicMaterial({ map: rt, transparent: true });
      for (const sx of [1, -1]) {
        const rd = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), rm);
        rd.position.set(sx * 1.075, 0.7, -0.25);
        rd.rotation.y = sx * Math.PI / 2;
        body.add(rd);
      }
    } else if (def.style === "gt") {
      const HU: St[] = nose([[-2.5, 0.55, 0.34, 0.72], [-2.2, 0.92, 0.3, 0.88], [-1.2, 1.0, 0.28, 0.92], [-0.3, 1.0, 0.28, 0.88], [0.8, 1.0, 0.28, 0.78], [1.8, 0.96, 0.28, 0.64], [2.5, 0.82, 0.28, 0.5], [2.85, 0.48, 0.3, 0.42]]);
      const CB: St[] = [[-1.7, 0.55, 0.82, 0.9], [-1.2, 0.74, 0.8, 1.2], [-0.4, 0.76, 0.8, 1.27], [0.35, 0.72, 0.8, 1.18], [0.95, 0.58, 0.78, 0.9]];
      addLoft(HU, paint, 2.9);
      addLoft(CB, glass, 2.3);
      addLoft(roofOf(CB), paint, 2.3);
      for (const sx of [1, -1]) add(new THREE.BoxGeometry(0.2, 0.2, 2.4), dark, sx * 1.01, 0.36, 0);
      add(new THREE.BoxGeometry(2.05, 0.08, 0.62), dark, 0, 1.3, -2.25);
      for (const sx of [0.72, -0.72]) add(new THREE.BoxGeometry(0.09, 0.42, 0.3), dark, sx, 1.07, -2.2);
      add(new THREE.BoxGeometry(1.7, 0.1, 0.36), dark, 0, 0.3, 3.35);
      if (def.stripe !== null) {
        const sm = new THREE.MeshStandardMaterial({ color: def.stripe, roughness: 0.5 });
        topStrip(HU, 0.26, sm, 0);
      }
      add(new THREE.BoxGeometry(0.44, 0.07, 0.07), lightMat, 0.6, 0.5, 3.20);
      add(new THREE.BoxGeometry(0.44, 0.07, 0.07), lightMat, -0.6, 0.5, 3.20);
      tl.y = 0.72;
    } else if (def.style === "drift80") {
      const under = new THREE.MeshStandardMaterial({ color: def.stripe ?? 0x141a3a, roughness: 0.45, metalness: 0.35 });
      const HU: St[] = nose([[-2.15, 0.78, 0.36, 0.86], [-1.95, 0.88, 0.34, 0.94], [-1.0, 0.9, 0.32, 0.98], [0.9, 0.9, 0.32, 0.92], [1.7, 0.88, 0.32, 0.84], [2.1, 0.8, 0.34, 0.76], [2.25, 0.55, 0.38, 0.68]]);
      const CB: St[] = [[-1.55, 0.64, 0.92, 1.1], [-1.3, 0.72, 0.9, 1.46], [0.15, 0.72, 0.9, 1.46], [0.75, 0.64, 0.88, 1.0]];
      addLoft(HU, paint, 3.4);
      addLoft(HU.map(([z, hw, y0]) => [z, hw + 0.012, y0, y0 + 0.18] as St), under, 3.4);
      addLoft(CB, glass, 3.0);
      addLoft(roofOf(CB), paint, 3.0);
      for (const sx of [1, -1]) {
        add(new THREE.BoxGeometry(0.28, 0.38, 1.35), paint, sx * 0.99, 0.58, 1.4);
        add(new THREE.BoxGeometry(0.32, 0.4, 1.5), paint, sx * 1.0, 0.58, -1.4);
      }
      add(new THREE.BoxGeometry(1.76, 0.07, 0.4), under, 0, 1.0, -2.1);
      add(new THREE.BoxGeometry(1.9, 0.07, 0.5), dark, 0, 1.47, -2.2);
      for (const sx of [0.8, -0.8]) add(new THREE.BoxGeometry(0.07, 0.4, 0.3), dark, sx, 1.24, -2.15);
      const lv = canvasTex(driftLiveryCanvas(def.number, "#2bb7a6", "#ff9a1f"));
      const lm = new THREE.MeshBasicMaterial({ map: lv, transparent: true });
      for (const sx of [1, -1]) {
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.6), lm);
        pl.position.set(sx * 0.94, 0.72, 0.05);
        pl.rotation.y = sx * Math.PI / 2;
        body.add(pl);
      }
      add(new THREE.BoxGeometry(0.36, 0.14, 0.06), lightMat, 0.55, 0.78, 2.72);
      add(new THREE.BoxGeometry(0.36, 0.14, 0.06), lightMat, -0.55, 0.78, 2.72);
      tl.z = -2.12; tl.y = 0.72;
    } else if (def.style === "jdm") {
      const trim = new THREE.MeshStandardMaterial({ color: def.stripe ?? 0x14171c, roughness: 0.5, metalness: 0.3 });
      const HU: St[] = nose([[-2.45, 0.8, 0.36, 0.84], [-2.15, 0.93, 0.32, 0.92], [-1.0, 0.98, 0.3, 0.9], [0.2, 0.98, 0.3, 0.84], [1.2, 0.95, 0.3, 0.7], [2.1, 0.88, 0.3, 0.58], [2.55, 0.66, 0.32, 0.48]]);
      const CB: St[] = [[-1.6, 0.58, 0.82, 0.96], [-1.1, 0.7, 0.8, 1.2], [-0.3, 0.72, 0.8, 1.24], [0.4, 0.66, 0.8, 1.0]];
      addLoft(HU, paint, 2.8);
      addLoft(HU.map(([z, hw, y0]) => [z, hw + 0.01, y0, y0 + 0.14] as St), trim, 2.8);
      addLoft(CB, glass, 2.3);
      addLoft(roofOf(CB), paint, 2.3);
      for (const sx of [1, -1]) {
        add(new THREE.BoxGeometry(0.34, 0.42, 1.5), paint, sx * 1.03, 0.54, 1.4);
        add(new THREE.BoxGeometry(0.38, 0.44, 1.6), paint, sx * 1.05, 0.56, -1.4);
      }
      add(new THREE.BoxGeometry(0.5, 0.06, 0.6), trim, 0, 0.74, 1.3);
      add(new THREE.BoxGeometry(1.9, 0.08, 0.34), trim, 0, 0.3, 3.05);
      add(new THREE.BoxGeometry(1.5, 0.12, 0.3), trim, 0, 0.3, -2.45);
      add(new THREE.BoxGeometry(2.0, 0.07, 0.55), trim, 0, 1.3, -2.2);
      for (const sx of [0.72, -0.72]) add(new THREE.BoxGeometry(0.07, 0.42, 0.3), trim, sx, 1.07, -2.2);
      const sm = new THREE.MeshStandardMaterial({ color: 0xf2f0e6, roughness: 0.5 });
      for (const sx of [-0.28, 0.28]) topStrip(HU, 0.07, sm, sx, -1.0, 2.2);
      add(new THREE.BoxGeometry(0.42, 0.12, 0.06), lightMat, 0.62, 0.58, 2.95);
      add(new THREE.BoxGeometry(0.42, 0.12, 0.06), lightMat, -0.62, 0.58, 2.95);
      const rt = canvasTex(roundelCanvas(def.number, "#f2f0e6", "#14161a"));
      const rm = new THREE.MeshBasicMaterial({ map: rt, transparent: true });
      for (const sx of [1, -1]) {
        const rd = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), rm);
        rd.position.set(sx * (sideX(HU, 0) + 0.02), 0.62, 0.0);
        rd.rotation.y = sx * Math.PI / 2;
        body.add(rd);
      }
      tl.z = -2.42;
    } else if (def.style === "classic") {
      const chrome = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.18, metalness: 0.95 });
      const HU: St[] = nose([[-2.5, 0.62, 0.4, 0.86], [-2.2, 0.88, 0.34, 0.95], [-1.3, 0.93, 0.32, 0.98], [-0.2, 0.93, 0.32, 0.92], [1.0, 0.92, 0.32, 0.86], [2.0, 0.88, 0.34, 0.8], [2.55, 0.8, 0.36, 0.72], [2.8, 0.64, 0.4, 0.62]]);
      const CB: St[] = [[-1.55, 0.55, 0.92, 1.0], [-1.05, 0.72, 0.9, 1.36], [-0.2, 0.74, 0.9, 1.4], [0.4, 0.7, 0.9, 1.3], [0.85, 0.58, 0.88, 1.0]];
      addLoft(HU, paint, 2.5);
      addLoft(CB, glass, 2.3);
      addLoft(roofOf(CB), paint, 2.3);
      for (const sx of [1, -1]) {
        add(new THREE.BoxGeometry(0.3, 0.42, 1.4), paint, sx * 0.98, 0.54, 1.5);
        add(new THREE.BoxGeometry(0.32, 0.44, 1.5), paint, sx * 1.0, 0.54, -1.5);
        add(new THREE.BoxGeometry(0.05, 0.05, 4.2), chrome, sx * 0.97, 0.38, 0);
      }
      add(new THREE.BoxGeometry(1.95, 0.1, 0.16), chrome, 0, 0.44, 3.32);
      add(new THREE.BoxGeometry(1.95, 0.1, 0.16), chrome, 0, 0.44, -2.52);
      add(new THREE.BoxGeometry(0.8, 0.3, 0.06), chrome, 0, 0.62, 3.28);
      const hl = new THREE.CylinderGeometry(0.19, 0.19, 0.1, 16);
      hl.rotateX(Math.PI / 2);
      add(hl, lightMat, 0.66, 0.7, 3.18);
      add(hl.clone(), lightMat, -0.66, 0.7, 3.18);
      tl.z = -2.5;
    } else if (def.style === "hyper") {
      const ledMat = new THREE.MeshStandardMaterial({ color: 0xbff6ff, emissive: 0x2fe6ff, emissiveIntensity: 2.2 });
      const accent = new THREE.MeshStandardMaterial({ color: def.stripe ?? 0x1f6bff, roughness: 0.35, metalness: 0.5 });
      const HU: St[] = nose([[-2.5, 0.55, 0.3, 0.62], [-2.15, 0.95, 0.26, 0.8], [-1.0, 1.0, 0.25, 0.82], [0.3, 1.0, 0.25, 0.7], [1.4, 0.96, 0.25, 0.52], [2.3, 0.84, 0.25, 0.4], [2.85, 0.52, 0.28, 0.36]]);
      const CB: St[] = [[-1.6, 0.5, 0.7, 0.82], [-1.0, 0.7, 0.68, 1.12], [-0.1, 0.72, 0.68, 1.2], [0.7, 0.68, 0.66, 0.96], [1.15, 0.55, 0.64, 0.74]];
      addLoft(HU, paint, 3.0);
      addLoft(CB, glass, 2.1);
      addLoft(roofOf(CB), accent, 2.2);
      for (const sx of [1, -1]) {
        add(new THREE.BoxGeometry(0.34, 0.4, 1.6), paint, sx * 1.04, 0.5, -1.35);
        add(new THREE.BoxGeometry(0.1, 0.22, 2.3), accent, sx * 1.02, 0.44, 0.3);
        add(new THREE.BoxGeometry(0.5, 0.05, 0.08), ledMat, sx * 0.58, 0.5, 3.20);
        add(new THREE.BoxGeometry(0.62, 0.04, 0.06), ledMat, sx * 0.52, 0.42, 3.26);
        add(new THREE.BoxGeometry(0.08, 0.5, 0.34), accent, sx * 0.8, 1.17, -2.25);
      }
      add(new THREE.BoxGeometry(2.2, 0.07, 0.75), paint, 0, 1.44, -2.3);
      add(new THREE.BoxGeometry(2.24, 0.03, 0.12), accent, 0, 1.48, -2.64);
      add(new THREE.BoxGeometry(2.1, 0.05, 0.6), accent, 0, 0.24, 3.35);
      topStrip(HU, 0.3, accent, 0, -2.0, 1.2);
      tl.y = 0.62; tl.z = -2.48;
    } else if (def.style === "wedge") {
      const HU: St[] = nose([[-2.5, 0.78, 0.3, 0.88], [-2.2, 0.95, 0.28, 0.92], [-0.8, 1.0, 0.28, 0.92], [0.6, 1.0, 0.28, 0.78], [1.6, 0.95, 0.28, 0.58], [2.4, 0.85, 0.28, 0.42], [2.88, 0.5, 0.3, 0.36]]);
      const CB: St[] = [[-1.5, 0.6, 0.84, 0.96], [-0.9, 0.74, 0.82, 1.24], [0.0, 0.76, 0.82, 1.28], [0.8, 0.7, 0.8, 1.0], [1.3, 0.5, 0.78, 0.84]];
      addLoft(HU, paint, 3.4);
      addLoft(CB, glass, 2.6);
      addLoft(roofOf(CB), paint, 2.6);
      for (const sx of [1, -1]) {
        add(new THREE.BoxGeometry(0.34, 0.34, 1.5), paint, sx * 1.04, 0.52, 1.45);
        add(new THREE.BoxGeometry(0.36, 0.4, 1.7), paint, sx * 1.06, 0.55, -1.45);
        add(new THREE.BoxGeometry(0.26, 0.04, 0.9), dark, sx * 0.4, 0.62, 1.6);
        add(new THREE.BoxGeometry(0.1, 0.4, 0.34), dark, sx * 0.8, 1.12, -2.25);
      }
      add(new THREE.BoxGeometry(2.2, 0.08, 0.7), dark, 0, 1.38, -2.3);
      add(new THREE.BoxGeometry(2.0, 0.06, 0.5), dark, 0, 0.27, 3.35);
      add(new THREE.BoxGeometry(0.5, 0.05, 0.4), dark, 0, 0.76, -0.1);
      if (def.stripe !== null) {
        const sm = new THREE.MeshStandardMaterial({ color: def.stripe, roughness: 0.5 });
        topStrip(HU, 0.1, sm, 0, -2.2, 2.4);
      }
      add(new THREE.BoxGeometry(0.5, 0.07, 0.06), lightMat, 0.6, 0.46, 3.24);
      add(new THREE.BoxGeometry(0.5, 0.07, 0.06), lightMat, -0.6, 0.46, 3.24);
      tl.y = 0.7;
    } else if (def.style === "proto") {
      const HU: St[] = nose([[-2.5, 0.45, 0.3, 0.62], [-2.1, 0.88, 0.26, 0.64], [-0.5, 0.97, 0.26, 0.62], [1.0, 0.92, 0.26, 0.52], [2.0, 0.78, 0.26, 0.4], [2.8, 0.42, 0.28, 0.34]]);
      const CB: St[] = [[-1.4, 0.4, 0.6, 0.72], [-0.5, 0.62, 0.58, 1.02], [0.4, 0.58, 0.58, 0.98], [1.1, 0.36, 0.56, 0.7]];
      addLoft(HU, paint, 3.0);
      addLoft(CB, glass, 2.0);
      add(new THREE.BoxGeometry(0.06, 0.5, 1.6), paint, 0, 0.98, -1.6);
      add(new THREE.BoxGeometry(2.1, 0.06, 0.7), dark, 0, 1.02, -2.4);
      add(new THREE.BoxGeometry(2.2, 0.05, 0.8), dark, 0, 0.22, 3.35);
      if (def.stripe !== null) {
        const sm = new THREE.MeshStandardMaterial({ color: def.stripe, roughness: 0.5 });
        topStrip(HU, 0.22, sm, 0, -2.2, 2.4);
      }
      add(new THREE.BoxGeometry(0.5, 0.07, 0.06), lightMat, 0, 0.4, 3.25);
      tl.y = 0.56; tl.z = -2.48;
    } else {
      // monoplace : pod central lissé, aileron, halo
      const HU: St[] = [[-2.0, 0.2, 0.42, 0.62], [-1.0, 0.36, 0.34, 0.74], [0, 0.4, 0.34, 0.72], [1.0, 0.3, 0.36, 0.56], [2.0, 0.17, 0.4, 0.5], [2.6, 0.1, 0.42, 0.5]];
      addLoft(HU, paint, 2.4);
      for (const sx of [1, -1]) addLoft([[-1.4, 0.2, 0.36, 0.62], [-0.4, 0.3, 0.34, 0.66], [0.6, 0.3, 0.34, 0.58], [1.0, 0.18, 0.36, 0.5]], paint, 2.4, sx * 0.62);
      add(new THREE.SphereGeometry(0.3, 12, 10), glass, 0, 0.82, -0.3).scale.set(1, 0.7, 1.4);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 8, 14, Math.PI), dark);
      halo.position.set(0, 0.95, -0.4);
      halo.rotation.y = Math.PI / 2;
      body.add(halo);
      add(new THREE.BoxGeometry(1.7, 0.05, 0.45), dark, 0, 0.34, 2.55);
      add(new THREE.BoxGeometry(1.5, 0.06, 0.5), dark, 0, 1.1, -1.95);
      add(new THREE.BoxGeometry(0.07, 0.5, 0.25), dark, 0.5, 0.85, -1.95);
      add(new THREE.BoxGeometry(0.07, 0.5, 0.25), dark, -0.5, 0.85, -1.95);
      if (def.stripe !== null) {
        const sm = new THREE.MeshStandardMaterial({ color: def.stripe, roughness: 0.5 });
        topStrip(HU, 0.1, sm, 0, -1.0, 2.0);
      }
      add(new THREE.BoxGeometry(0.2, 0.08, 0.05), lightMat, 0, 0.5, 2.62);
      tl.z = -2.0; tl.y = 0.62;
    }

    if (noseInfo) {
      // prise d'air basse + phares en biseau de chaque côté du museau
      const ni = noseInfo as { z: number; hw: number; y: number; h: number };
      add(new THREE.BoxGeometry(ni.hw * 1.15, Math.max(0.1, ni.h * 0.3), 0.07), dark, 0, ni.y - 0.02, ni.z - 0.02);
      for (const sx of [1, -1]) {
        const lamp = add(new THREE.BoxGeometry(0.34, 0.07, 0.05), lightMat, sx * ni.hw * 0.7, ni.y + ni.h * 0.38, ni.z - 0.06);
        lamp.rotation.y = -sx * 0.5;
        lamp.rotation.z = sx * 0.12;
      }
    }
    add(new THREE.BoxGeometry(0.46, 0.12, 0.06), brakeMat, tl.x, tl.y, tl.z);
    add(new THREE.BoxGeometry(0.46, 0.12, 0.06), brakeMat, -tl.x, tl.y, tl.z);

    // flammes de nitro (toutes les voitures)
    const flames: THREE.Mesh[] = [];
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xffd23a,
      transparent: true,
      opacity: 0.85,
    });
    for (const sx of [-0.45, 0.45]) {
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.1, 6), flameMat);
      fl.rotation.x = -Math.PI / 2;
      fl.position.set(sx, 0.55, -2.95);
      fl.visible = false;
      body.add(fl);
      flames.push(fl);
    }

    return { group, body, wheelsSpin, wheelsSteer, brakeMats: [brakeMat], flames };
  }

  function cssOf(hex: number): string {
    return "#" + hex.toString(16).padStart(6, "0");
  }

  /* ------------------------------------------------------------------ */

  let cars: CarState[] = [];
  let player: CarState | null = null;
  let fines = 0;
  let finishOrder: CarState[] = [];
  let playerStartDamage = 0;

  function disposeCars(): void {
    headMats.length = 0;
    glbMats.length = 0;
    for (const c of cars) {
      scene.remove(c.group);
      c.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry && !mesh.userData.shared) mesh.geometry.dispose(); // GLB : géométrie partagée entre voitures
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    }
    cars = [];
    player = null;
  }

  function buildCars(playerDef: CarDef, aiSkill: number, aiSpeed: number, playerDamage = 0, bossLevel = -1, refCar: { topSpeed: number; accel: number; grip: number } = playerDef): void {
    disposeCars();
    playerStartDamage = playerDamage;
    // Difficulté : l'IA est calée sur la voiture du JOUEUR (même vitesse de pointe, même accélération)
    // et monte en puissance de ~90 % (niveau 1) à ~100 % (niveau 40) de ce que sait faire le joueur.
    const t = clamp((aiSpeed - 62) / 16, 0, 1);
    const playerTop = playerDef.topSpeed * PLAYER_TOP_BOOST;
    const refTop = refCar.topSpeed * PLAYER_TOP_BOOST; // les adversaires suivent le niveau, pas la voiture du joueur
    const pace = lerp(AI_TUNING.paceStart, AI_TUNING.paceEnd, t);
    const gripF = 0.9 + 0.1 * refCar.grip;
    let defs = RIVALS.map((r, i) => ({
      name: r.name,
      css: r.css,
      skill: clamp(aiSkill * (1 - i * 0.012), 0.8, 0.997),
      // r.mult (0.95 → 1.12) sert d'écart entre rivaux, resserré pour qu'ils restent proches du joueur
      top: refTop * pace * (1 + (r.mult - 1) * AI_TUNING.rivalSpread),
      color: r.color,
      isPlayer: false,
    }));
    if (bossLevel >= 0) {
      const b = bossOf(bossLevel);
      defs = [{ name: b.name, css: b.css, skill: 0.997, top: refTop * (1.0 + 0.03 * t), color: b.color, isPlayer: false }]; // duel : le boss seul
    }
    defs.push({ name: "VOUS", css: playerDef.paintCss, skill: 1, top: playerTop, color: playerDef.paint, isPlayer: true });
    /* unicité : un même modèle de carrosserie ne peut pas apparaître deux fois dans une course */
    const rivalPool = RIVAL_MODELS.filter((m) => m !== playerDef.model);
    const bossModel = playerDef.model === "purple" ? "black" : "purple";
    defs.forEach((d) => {
      const ri = cars.length;
      const carDef = d.isPlayer
        ? { style: playerDef.style, model: playerDef.model, painted: playerDef.painted, paint: d.color, stripe: playerDef.stripe, number: playerDef.number, css: d.css }
        : {
            style: bossLevel >= 0 ? "hyper" : "gt",
            model: bossLevel >= 0 ? bossModel : rivalPool[ri % rivalPool.length],
            paint: d.color,
            stripe: ri % 2 === 0 ? 0x111318 : 0xf2f0e6,
            number: String(ri + 1).padStart(2, "0"),
            css: d.css,
          };
      const built = buildCarMesh(carDef, d.isPlayer);
      scene.add(built.group);
      cars.push({
        ...built,
        pos: new THREE.Vector3(),
        heading: 0,
        speed: 0,
        steerVis: 0,
        drift: 0,
        isPlayer: d.isPlayer,
        name: d.name,
        css: d.css,
        skill: d.skill,
        reaction: d.isPlayer ? 0 : 0.08 + (1 - d.skill) * 0.9,
        topSpeed: d.top,
        latAccel: d.isPlayer ? 17.5 * playerDef.grip * playerDef.grip + 3.5 : lerp(AI_TUNING.cornerGripStart, AI_TUNING.cornerGripEnd, t) * gripF * (0.94 + 0.06 * d.skill),
        accel: d.isPlayer ? playerDef.accel : refCar.accel * lerp(AI_TUNING.paceStart, AI_TUNING.paceEnd, t),
        route: 0, wantBranch: !d.isPlayer && Math.random() < 0.3 + 0.5 * d.skill,
        idx: 0, progress: 0, linePasses: 0, lapStart: 0, raceStart: null,
        lapTimes: [], bestLap: Infinity, finished: false, finishTotal: 0, lapValid: true,
        offTrack: false, onCurb: false, lateral: 0, wrongWayT: 0, stuckT: 0, mapX: 0, mapY: 0,
        flames: built.flames, overtakeSide: 0, overtakeT: 0, nitroRes: 100,
        damage: d.isPlayer ? playerDamage : 0,
        lineBias: d.isPlayer ? 0 : (cars.length % 2 === 0 ? -1 : 1) * (0.7 + (cars.length % 4) * 0.5),
        paceSeed: Math.random() * 10,
        kickX: 0, kickZ: 0, hopY: 0, hopV: 0, wallT: 0,
        assist: d.isPlayer ? 0 : AI_TUNING.assistEnd + (AI_TUNING.assistStart - AI_TUNING.assistEnd) * (1 - t) + (ri === 0 ? AI_TUNING.duelExtraAssist : 0),
        duel: !d.isPlayer && ri === 0,
        nitroMult: d.isPlayer ? 1.3 : 1.18 + 0.12 * t,
      });
    });
    player = cars.find((c) => c.isPlayer) ?? cars[cars.length - 1];
  }

  function resetToGrid(): void {
    const tr = T;
    if (!tr) return;
    cars.forEach((car, i) => {
      const gi = (tr.startIdx - 6 - i * 6 + N * 4) % N;
      const lat = i % 2 === 0 ? 2.6 : -2.6;
      car.pos.copy(tr.samples[gi]).addScaledVector(tr.normals[gi], lat);
      car.heading = Math.atan2(tr.tangents[gi].x, tr.tangents[gi].z);
      car.speed = 0;
      car.steerVis = 0;
      car.drift = 0;
      car.idx = gi;
      car.route = 0;
      car.progress = ((gi - tr.startIdx + N) % N) / N;
      car.linePasses = 0;
      car.lapTimes = [];
      car.bestLap = Infinity;
      car.lapValid = true;
      car.finished = false;
      car.finishTotal = 0;
      car.raceStart = null;
      car.lapStart = 0;
      car.wrongWayT = 0;
      car.stuckT = 0;
      car.offTrack = false;
      car.nitroRes = car.isPlayer ? 60 : 100;
      if (car.isPlayer) burstLeft = 0;
      car.damage = car.isPlayer ? playerStartDamage : 0;
      car.kickX = car.kickZ = car.hopY = car.hopV = car.wallT = 0;
    });
    tr.radars.forEach((r) => (r.lastLap = -1));
    fines = 0;
    nitroActive = false;
    finishOrder = [];
    skidCursor = 0;
    skidMesh.count = 0;
  }

  /* effets : pneus + poussière */
  const skidMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.42, 1.7),
    new THREE.MeshBasicMaterial({ color: 0x0b0c0e, transparent: true, opacity: 0.5, depthWrite: false }),
    900
  );
  skidMesh.frustumCulled = false;
  let skidCursor = 0;
  scene.add(skidMesh);
  const skidDummy = new THREE.Object3D();

  function addSkid(car: CarState): void {
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const rx = Math.cos(car.heading);
    const rz = -Math.sin(car.heading);
    for (const side of [-1, 1]) {
      skidDummy.position.set(car.pos.x + rx * 0.98 * side - fx * 1.5, 0.025, car.pos.z + rz * 0.98 * side - fz * 1.5);
      skidDummy.rotation.set(-Math.PI / 2, 0, -car.heading - car.drift * 0.6, "YXZ");
      skidDummy.updateMatrix();
      skidMesh.setMatrixAt(skidCursor % 900, skidDummy.matrix);
      skidCursor++;
      skidMesh.count = Math.min(900, skidCursor);
      skidMesh.instanceMatrix.needsUpdate = true;
    }
  }

  /* particules : poussière (hors piste / vibreurs), fumée de pneus, fumée moteur, étincelles.
     Un seul draw call : anneau de PART_N particules avec taille, couleur et opacité propres. */
  const PART_N = 720;
  const pPos = new Float32Array(PART_N * 3);
  const pVel = new Float32Array(PART_N * 3);
  const pCol = new Float32Array(PART_N * 3);
  const pLife = new Float32Array(PART_N);
  const pMax = new Float32Array(PART_N);
  const pSize = new Float32Array(PART_N);
  const pSize0 = new Float32Array(PART_N);
  const pGrow = new Float32Array(PART_N);
  const pGrav = new Float32Array(PART_N);
  const pAlpha = new Float32Array(PART_N);
  const pAlpha0 = new Float32Array(PART_N);
  for (let i = 0; i < PART_N; i++) pPos[i * 3 + 1] = -50;
  const partGeo = new THREE.BufferGeometry();
  partGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  partGeo.setAttribute("aColor", new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  partGeo.setAttribute("aSize", new THREE.BufferAttribute(pSize, 1).setUsage(THREE.DynamicDrawUsage));
  partGeo.setAttribute("aAlpha", new THREE.BufferAttribute(pAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  const partMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uScale: { value: 600 } },
    vertexShader: `
      attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
      uniform float uScale; varying vec3 vCol; varying float vA;
      void main(){
        vCol = aColor; vA = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(aSize * uScale / max(-mv.z, 1.0), 64.0);
        vA = aAlpha * smoothstep(4.0, 12.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vCol; varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.12, d) * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vCol, a);
      }`,
  });
  const partPoints = new THREE.Points(partGeo, partMat);
  partPoints.frustumCulled = false;
  scene.add(partPoints);
  let partCursor = 0;
  let dirtCol = new THREE.Color(0x8f8266);
  const SMOKE_COL = new THREE.Color(0xdcdcdc);
  const SOOT_COL = new THREE.Color(0x2e2e30);
  const SPARK_COL = new THREE.Color(0xffb04a);
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);

  function emit(
    col: THREE.Color, x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, size: number, grow: number, alpha: number, grav: number
  ): void {
    const i = partCursor++ % PART_N;
    pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z;
    pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz;
    pCol[i * 3] = col.r; pCol[i * 3 + 1] = col.g; pCol[i * 3 + 2] = col.b;
    pLife[i] = pMax[i] = life;
    pSize0[i] = pSize[i] = size;
    pGrow[i] = grow;
    pAlpha0[i] = pAlpha[i] = alpha;
    pGrav[i] = grav;
  }

  function updateParticles(dt: number): void {
    const drag = Math.exp(-1.6 * dt);
    for (let i = 0; i < PART_N; i++) {
      if (pLife[i] <= 0) continue;
      pLife[i] -= dt;
      if (pLife[i] <= 0) { pPos[i * 3 + 1] = -50; pAlpha[i] = 0; continue; }
      const k = pLife[i] / pMax[i]; // 1 -> 0
      pVel[i * 3] *= drag;
      pVel[i * 3 + 2] *= drag;
      pVel[i * 3 + 1] -= pGrav[i] * dt;
      pPos[i * 3] += pVel[i * 3] * dt;
      pPos[i * 3 + 1] = Math.max(0.05, pPos[i * 3 + 1] + pVel[i * 3 + 1] * dt);
      pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      pSize[i] = pSize0[i] + pGrow[i] * (pMax[i] - pLife[i]);
      pAlpha[i] = pAlpha0[i] * (k < 0.35 ? k / 0.35 : 1);
    }
    partGeo.attributes.position.needsUpdate = true;
    partGeo.attributes.aSize.needsUpdate = true;
    partGeo.attributes.aAlpha.needsUpdate = true;
    partGeo.attributes.aColor.needsUpdate = true;
  }

  /** étincelles + petit nuage au point de contact (nx,nz = direction du contact depuis la voiture) */
  function emitImpact(car: CarState, nx: number, nz: number, k: number): void {
    const n = Math.round(6 + 10 * k);
    for (let j = 0; j < n; j++) {
      emit(
        SPARK_COL, car.pos.x + nx * 1.1, rnd(0.2, 0.7), car.pos.z + nz * 1.1,
        -nx * rnd(1, 5) + rnd(-3, 3), rnd(1.5, 5), -nz * rnd(1, 5) + rnd(-3, 3),
        rnd(0.25, 0.55), rnd(0.18, 0.32), 0, 1, 14
      );
    }
    for (let j = 0; j < 3; j++) {
      emit(
        dirtCol, car.pos.x + nx * 1.1, 0.4, car.pos.z + nz * 1.1,
        rnd(-1.5, 1.5), rnd(0.6, 1.6), rnd(-1.5, 1.5), rnd(0.7, 1.2), rnd(1.4, 2.0), 2.4, 0.5, -0.4
      );
    }
  }

  /** effets continus d'une voiture : poussière hors piste, vibreurs, fumée de pneus, fumée moteur */
  function carFx(car: CarState, inp: { brake: number; handbrake: boolean }, dt: number): void {
    if (!player) return;
    const sp = Math.abs(car.speed);
    if (sp < 4) return;
    // les IA lointaines n'émettent rien (budget de particules)
    if (!car.isPlayer && car.pos.distanceToSquared(player.pos) > 150 * 150) return;
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const rx = Math.cos(car.heading);
    const rz = -Math.sin(car.heading);
    const rear = (side: number): [number, number] => [
      car.pos.x - fx * 1.5 + rx * 0.95 * side,
      car.pos.z - fz * 1.5 + rz * 0.95 * side,
    ];
    const rate = (perSec: number) => Math.random() < perSec * dt;
    for (const side of [-1, 1]) {
      const [wx, wz] = rear(side);
      if (car.offTrack && sp > 5 && rate(34 * Math.min(1, sp / 28))) {
        emit(dirtCol, wx, 0.25, wz, -fx * sp * 0.22 + rnd(-1.2, 1.2), rnd(1.4, 3.2), -fz * sp * 0.22 + rnd(-1.2, 1.2),
          rnd(0.7, 1.1), rnd(0.8, 1.3), 1.6, 0.3, 1.0);
      } else if (car.onCurb && sp > 14 && rate(10)) {
        emit(dirtCol, wx, 0.15, wz, rnd(-0.8, 0.8), rnd(0.6, 1.4), rnd(-0.8, 0.8), rnd(0.5, 0.8), 0.9, 1.6, 0.35, 1.0);
      }
      const sliding = (inp.handbrake && sp > 8) || (Math.abs(car.drift) > 0.16 && sp > 15) || (inp.brake > 0.8 && sp > 34);
      if (sliding && !car.offTrack && rate(45)) {
        emit(SMOKE_COL, wx, 0.2, wz, rnd(-0.5, 0.5), rnd(0.6, 1.3), rnd(-0.5, 0.5), rnd(0.6, 1.0), 1.0, 3.2, 0.42, -0.3);
      }
    }
    if (car.damage > 55 && sp > 8 && rate(8 + (car.damage - 55) * 0.5)) {
      emit(SOOT_COL, car.pos.x + fx * 1.6, 0.9, car.pos.z + fz * 1.6, rnd(-0.4, 0.4), rnd(1.2, 2.2), rnd(-0.4, 0.4),
        rnd(0.8, 1.3), 1.0, 2.8, 0.5, -0.2);
    }
  }

  /* ------------------------------------------------------------------ */
  /*  PHYSIQUE                                                            */
  /* ------------------------------------------------------------------ */

  interface Inputs { throttle: number; brake: number; steer: number; handbrake: boolean; reverse: boolean; nitro: boolean }

  const keys = { up: false, down: false, left: false, right: false, hand: false, nitro: false, rev: false };
  let nitroActive = false;
  let nitroTurbo = false;
  let lastNitroDown = 0;
  let burstLeft = 0;
  let burstTurbo = false;
  function setNitroKey(on: boolean): void {
    if (on && !keys.nitro) {
      const now = performance.now();
      if (now - lastNitroDown < 380) { burstTurbo = true; burstLeft = 50; } else { burstTurbo = false; burstLeft = 25; }
      lastNitroDown = now;
    }
    keys.nitro = on;
  }
  let steerOverride: number | null = null; // pilotage analogique (gyroscope mobile)
  let autoThrottle = false; // accélération automatique (mobile)
  let autoSteer = false; // direction automatique (mode « Auto »)
  let camMode: "behind" | "up" = "behind";
  let quality: "medium" | "high" = "high";
  let showroomDef: CarDef | null = null;
  let showroomPainted = false;
  let showroomPaintHex = 0;

  function onKeyDown(e: KeyboardEvent): void {
    switch (e.code) {
      case "KeyW": case "KeyZ": case "ArrowUp": keys.up = true; e.preventDefault(); break;
      case "KeyS": case "ArrowDown": keys.down = true; e.preventDefault(); break;
      case "KeyA": case "KeyQ": case "ArrowLeft": keys.left = true; e.preventDefault(); break;
      case "ArrowRight": case "KeyD": keys.right = true; e.preventDefault(); break;
      case "Space": keys.hand = true; e.preventDefault(); break;
      case "ShiftLeft": case "ShiftRight": case "KeyN": if (!e.repeat) setNitroKey(true); e.preventDefault(); break;
      case "KeyR": respawnPlayer(); break;
      case "Escape": togglePause(); break;
    }
  }
  function respawnPlayer(): void {
    if (mode !== "race" || paused || !player || !T || player.finished) return;
    const PR = rt(player);
    const tan = PR.tangents[player.idx];
    player.pos.copy(PR.samples[player.idx]);
    player.heading = Math.atan2(tan.x, tan.z);
    player.speed = 0;
    player.drift = 0;
    player.offTrack = false;
    player.wrongWayT = 0;
    camPos.copy(player.pos);
  }
  function onKeyUp(e: KeyboardEvent): void {
    switch (e.code) {
      case "KeyW": case "KeyZ": case "ArrowUp": keys.up = false; break;
      case "KeyS": case "ArrowDown": keys.down = false; break;
      case "KeyA": case "KeyQ": case "ArrowLeft": keys.left = false; break;
      case "ArrowRight": case "KeyD": keys.right = false; break;
      case "Space": keys.hand = false; break;
      case "ShiftLeft": case "ShiftRight": case "KeyN": setNitroKey(false); break;
    }
  }
  function onBlurClear(): void { keys.up = keys.down = keys.left = keys.right = keys.hand = false; }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlurClear);

  function rt(c: { route: number }): Route {
    const b = c.route ? T!.branches[c.route - 1] : undefined;
    return b ? b.r : T!.main;
  }

  /** Indice équivalent sur la piste principale (sert à la progression et aux classements). */
  function eqIdx(c: CarState): number {
    const B = c.route ? T!.branches[c.route - 1] : undefined;
    if (!B) return c.idx;
    return (B.a + (Math.min(c.idx, B.m - 1) / (B.m - 1)) * B.span) % N;
  }

  function nearestIdx(car: CarState): void {
    if (!T) return;
    const r = rt(car);
    let best = car.idx;
    let bestD = Infinity;
    // fenêtre volontairement courte : évite de "sauter" sur un autre
    // segment du tracé dans les chicanes (faux hors-piste)
    for (let o = -14; o <= 14; o++) {
      const i = rix(r, car.idx + o);
      const d = r.samples[i].distanceToSquared(car.pos);
      if (d < bestD) { bestD = d; best = i; }
    }
    car.idx = best;
  }

  /** Passage piste principale <-> embranchement : géométrique pour tous, volontaire pour les IA. */
  function switchRoute(car: CarState): void {
    const BL = T!.branches;
    if (!BL.length) return;
    const Mn = T!.main;
    if (!car.route) {
      let cand = -1, bk = 0, bd = Infinity;
      for (let bi = 0; bi < BL.length; bi++) {
        const B = BL[bi];
        const rel = (car.idx - B.a + N) % N;
        if (rel > 90 || rel > B.span - 3) continue;
        if (!car.isPlayer && car.wantBranch && rel <= 3) { car.route = bi + 1; car.idx = 0; return; }
        const br = B.r;
        const kmax = Math.min(B.m - 1, 85);
        let d0 = Infinity, k0 = 0;
        for (let k = 0; k <= kmax; k++) {
          const d = br.samples[k].distanceToSquared(car.pos);
          if (d < d0) { d0 = d; k0 = k; }
        }
        const dm = Mn.samples[car.idx].distanceToSquared(car.pos);
        if (k0 > 1 && Math.sqrt(d0) + 1 < Math.sqrt(dm) && d0 < bd) { bd = d0; bk = k0; cand = bi; }
      }
      if (cand >= 0) { car.route = cand + 1; car.idx = bk; }
    } else {
      const B = BL[car.route - 1];
      if (!B) { car.route = 0; return; }
      const br = B.r;
      const k = car.idx;
      if (k >= B.m - 1) {
        car.route = 0;
        car.idx = B.b;
        if (!car.isPlayer) car.wantBranch = Math.random() < 0.3 + 0.5 * car.skill;
        return;
      }
      let lo: number, hi: number;
      if (k > B.m - 90) { lo = B.b - 75; hi = B.b + 4; }
      else if (k < 75) { lo = B.a - 4; hi = B.a + 85; }
      else return;
      let bd = Infinity, bi = 0;
      for (let i = lo; i <= hi; i++) {
        const ii = (i + N * 2) % N;
        const d = Mn.samples[ii].distanceToSquared(car.pos);
        if (d < bd) { bd = d; bi = ii; }
      }
      const dbr = br.samples[k].distanceToSquared(car.pos);
      if (Math.sqrt(bd) + 1 < Math.sqrt(dbr)) {
        car.route = 0;
        car.idx = bi;
        if (!car.isPlayer && k > B.m - 90) car.wantBranch = Math.random() < 0.3 + 0.5 * car.skill;
      }
    }
  }

  function updatePads(car: CarState, dt: number): void {
    for (const p of padList) {
      p.group.rotation.y += dt * 1.6;
      p.t += dt;
      if (p.can) {
        p.can.rotation.y += dt * 2.4;
        p.can.position.y = 1.5 + Math.sin(p.t * 2.2) * 0.14; // flottement doux
      }
      if (p.cool > 0) {
        p.cool -= dt;
        if (p.cool <= 0) p.group.visible = true;
        continue;
      }
      const dx = car.pos.x - p.x, dz = car.pos.z - p.z;
      if (dx * dx + dz * dz < 3.3 * 3.3) {
        car.nitroRes = Math.min(100, car.nitroRes + (p.big ? 50 : 25));
        p.group.visible = false;
        p.cool = 25;
        cb.onSession(p.big ? "+50 % NITRO" : "+25 % NITRO");
      }
    }
  }

  function stepCar(car: CarState, inp: Inputs, dt: number, raceT: number): void {
    if (!T) return;
    let vmax = car.topSpeed * (1 - car.damage * 0.0025); // dégâts => perte de pointe
    if (car.route) vmax *= 0.92; // piste de terre : plus lente
    const dmgAccel = 1 - car.damage * 0.002;
    // NITRO (tous les pilotes) — recharge lente, consommation rapide
    let carNitro = false;
    let carTurbo = false;
    if (car.isPlayer) {
      // joueur : un appui lance une poussée jaune (25 % de la jauge) qui part toute seule ;
      // un double appui la passe en bleu (50 %, 2x plus puissante et 2x plus rapide). Pas de recharge : il faut ramasser les bornes.
      if (inp.brake > 0) burstLeft = 0;
      if (burstLeft > 0 && car.nitroRes > 0 && inp.throttle > 0) {
        carNitro = true;
        carTurbo = burstTurbo;
        const use = Math.min((carTurbo ? 24 : 12) * dt, burstLeft, car.nitroRes);
        car.nitroRes -= use;
        burstLeft -= use;
        vmax *= carTurbo ? car.nitroMult : 1 + (car.nitroMult - 1) * 0.5;
        car.speed += (carTurbo ? 30 : 15) * dt;
      } else if (car.nitroRes <= 0) burstLeft = 0;
      const drifting = (inp.handbrake && Math.abs(car.speed) > 8) || (Math.abs(car.drift) > 0.18 && Math.abs(car.speed) > 15);
      if (!carNitro && drifting) car.nitroRes = Math.min(100, car.nitroRes + 14 * dt);
    } else if (inp.nitro && car.nitroRes > 1) {
      carNitro = true;
      carTurbo = true;
      car.nitroRes = Math.max(0, car.nitroRes - 40 * dt);
      vmax *= car.nitroMult;
      car.speed += 24 * dt;
    } else {
      car.nitroRes = Math.min(100, car.nitroRes + 4 * dt);
    }
    if (car.flames) car.flames.forEach((f) => {
      f.visible = carNitro;
      if (car.isPlayer) {
        (f.material as THREE.MeshBasicMaterial).color.setHex(carTurbo ? 0x4fc3ff : 0xffd23a);
        f.scale.set(carTurbo ? 1.35 : 0.85, carTurbo ? 1.6 : 0.9, carTurbo ? 1.35 : 0.85);
      }
    });
    if (car.isPlayer) { nitroActive = carNitro; nitroTurbo = carTurbo; }
    if (inp.throttle > 0) {
      car.speed += inp.throttle * 26 * car.accel * dmgAccel * Math.max(0.12, 1 - car.speed / vmax) * dt;
    }
    if (inp.brake > 0 && car.speed > 0.5) {
      car.speed -= inp.brake * 42 * rainK * dt;
    }
    if (inp.reverse && car.speed <= 0.5) {
      car.speed = Math.max(car.speed - 14 * dt, -13);
    }
    if (inp.handbrake) car.speed -= Math.sign(car.speed) * 16 * dt;
    car.speed -= car.speed * (0.28 + Math.abs(car.speed) * 0.006) * dt;

    if (car.offTrack) {
      if (car.speed > 0) {
        car.speed -= 22 * dt;
        if (car.speed > 24) car.speed = 24;
      } else if (car.speed < -8) {
        car.speed = -8; // marche arrière possible hors piste, à allure réduite
      }
    }

    const steerTarget = clamp(inp.steer, -1, 1);
    car.steerVis = lerp(car.steerVis, steerTarget, Math.min(1, dt * 9));
    const steerAngle = (car.steerVis * 0.68) / (1 + Math.abs(car.speed) * 0.04);
    let yawRate = (car.speed / 2.7) * Math.tan(steerAngle);
    if (inp.handbrake && Math.abs(car.speed) > 4) yawRate *= 1.6;
    car.heading -= yawRate * dt; // D => droite

    const driftTarget = inp.handbrake && Math.abs(car.speed) > 7 ? car.steerVis * 0.42 : car.steerVis * Math.abs(car.speed) * 0.0022;
    car.drift = lerp(car.drift, driftTarget, Math.min(1, dt * 6));

    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const rx = Math.cos(car.heading);
    const rz = -Math.sin(car.heading);
    car.pos.x += (fx * car.speed + rx * car.drift * Math.abs(car.speed) * 0.5 + car.kickX) * dt;
    car.pos.z += (fz * car.speed + rz * car.drift * Math.abs(car.speed) * 0.5 + car.kickZ) * dt;
    const kd = Math.exp(-4.5 * dt); // le rebond s'éteint en ~0,6 s
    car.kickX *= kd;
    car.kickZ *= kd;
    // suspension : petit saut amorti (impacts, vibreurs)
    car.hopV -= 16 * dt;
    car.hopY += car.hopV * dt;
    if (car.hopY < 0) {
      car.hopY = 0;
      car.hopV = Math.abs(car.hopV) > 1.4 ? -car.hopV * 0.32 : 0;
    }
    if (car.onCurb && Math.abs(car.speed) > 18 && car.hopY === 0 && Math.random() < 6 * dt) car.hopV = 1.1 + Math.random() * 0.9;

    nearestIdx(car);
    switchRoute(car);
    const Rr = rt(car);
    const s = Rr.samples[car.idx];
    const nrm = Rr.normals[car.idx];
    const lat = (car.pos.x - s.x) * nrm.x + (car.pos.z - s.z) * nrm.z;
    car.lateral = lat;
    const aLat = Math.abs(lat);
    const hwR = car.route ? HALF_B : HALF_W;
    const batR = car.route ? BAT_B : BARRIER_AT;
    car.onCurb = aLat > hwR - 0.4 && aLat <= hwR + 1.4;
    car.offTrack = aLat > hwR + 1.4;
    car.wallT = Math.max(0, car.wallT - dt);
    if (aLat > batR - 0.8) {
      const side = Math.sign(lat);
      const cl = side * (batR - 0.8);
      car.pos.x = s.x + nrm.x * cl;
      car.pos.z = s.z + nrm.z * cl;
      // angle d'attaque : 0 = on frotte la glissière, 1 = on la percute de face
      const tg = Rr.tangents[car.idx];
      const along = Math.sin(car.heading) * tg.x + Math.cos(car.heading) * tg.z;
      const sinA = Math.sqrt(Math.max(0, 1 - along * along));
      const sp = Math.abs(car.speed);
      if (car.wallT <= 0 && sp > 6) {
        // vrai impact : dégâts selon la composante normale, rebond vers le centre, cap redressé
        const impactN = sp * sinA;
        car.damage = clamp(car.damage + (impactN > 14 ? (impactN - 14) * 0.6 + 0.5 : 0), 0, 100);
        car.speed *= 1 - (0.06 + 0.5 * sinA);
        car.kickX = -nrm.x * side * clamp(impactN * 0.45, 2, 14);
        car.kickZ = -nrm.z * side * clamp(impactN * 0.45, 2, 14);
        const trackHeading = Math.atan2(tg.x, tg.z) + (car.speed < 0 ? Math.PI : 0);
        car.heading += wrapAngle(trackHeading - car.heading) * (0.35 + 0.25 * sinA);
        car.hopV = clamp(impactN * 0.12, 1.6, 3.4);
        car.wallT = 0.3;
        emitImpact(car, nrm.x * side, nrm.z * side, clamp(impactN / 30, 0.3, 1.2));
        if (car.isPlayer) {
          audio.thud(clamp(impactN / 40, 0.35, 1));
          shake = Math.min(1.4, shake + impactN * 0.025);
          vibe(30);
        }
      } else if (sp > 2) {
        // frottement continu (par seconde) : ralentit et abîme doucement
        car.speed -= Math.sign(car.speed) * 14 * dt;
        car.damage = clamp(car.damage + (sp > 40 ? 0.8 * dt : 0), 0, 100);
        if (Math.random() < 14 * dt) emitImpact(car, nrm.x * side, nrm.z * side, 0.3);
      }
    }

    const prev = car.progress;
    // progression relative à la VRAIE ligne de départ : 0 sur la ligne, continue sur tout le tour
    car.progress = ((eqIdx(car) - T.startIdx + N) % N) / N;
    const lpPrev = prev;
    const lpNew = car.progress;
    if (lpPrev > 0.92 && lpNew < 0.08 && raceT > 0.4) {
      car.linePasses++;
      if (car.linePasses === 1) {
        car.raceStart = raceT;
        car.lapStart = raceT;
        ghostRec = [];
        ghostAcc = 0;
      } else {
        const lapTime = raceT - car.lapStart;
        const wasValid = car.lapValid;
        car.lapValid = true;
        car.lapStart = raceT;
        if (wasValid) {
          car.lapTimes.push(lapTime);
          car.bestLap = Math.min(car.bestLap, lapTime);
        }
        if (car.isPlayer) {
          cb.onLap(car.linePasses, wasValid ? lapTime * 1000 : null, car.bestLap * 1000, lapsTotal);
          const ms = lapTime * 1000;
          if (wasValid && ghostRec.length > 8 && (!ghostTime || ms < ghostTime)) {
            ghostTime = ms;
            ghostPts = ghostRec.slice();
            saveGhost(ms, ghostPts);
            buildGhostMesh();
          }
          ghostRec = [];
          ghostAcc = 0;
        }
      }
      if (car.linePasses === lapsTotal + 1 && !car.finished) {
        car.finished = true;
        car.finishTotal = raceT; // chrono depuis le FEU VERT : comparable entre toutes les voitures (pas de départ lancé)
        finishOrder.push(car);
      }
    } else if (lpPrev < 0.08 && lpNew > 0.92) {
      if (car.linePasses > 0) {
        car.linePasses--;
        car.lapTimes.pop();
        car.bestLap = car.lapTimes.length ? Math.min(...car.lapTimes) : Infinity;
        car.lapValid = false;
        if (car.isPlayer) { ghostRec = []; ghostAcc = 0; }
      }
    }

    car.group.position.copy(car.pos);
    car.group.position.y += car.hopY;
    car.group.rotation.y = car.heading;
    car.body.rotation.y = -car.drift * 0.9;
    car.body.rotation.z = -car.steerVis * Math.abs(car.speed) * 0.0022;
    const braking = inp.brake > 0 || inp.handbrake || inp.reverse;
    for (const bm of car.brakeMats) bm.emissiveIntensity = braking ? 3.2 : 0.7;
    const spin = (car.speed / 0.42) * dt;
    for (const w of car.wheelsSpin) w.rotation.y += spin;
    for (const st of car.wheelsSteer) st.rotation.y = -car.steerVis * 0.42;
  }

  function aiInputs(car: CarState, raceT: number, dt: number): Inputs {
    const inp: Inputs = { throttle: 0, brake: 0, steer: 0, handbrake: false, reverse: false, nitro: false };
    if (!T || !player) return inp;
    if (raceT < car.reaction) return inp;

    if (Math.abs(car.speed) < 0.8 && raceT > 2) car.stuckT += dt;
    else car.stuckT = 0;
    if (car.stuckT > 5.5) {
      // sauvetage : recentrage sur la piste pour garantir la fin de course
      const RR = rt(car);
      const s = RR.samples[car.idx];
      car.pos.copy(s);
      car.heading = Math.atan2(RR.tangents[car.idx].x, RR.tangents[car.idx].z);
      car.speed = 0;
      car.stuckT = 0;
      inp.throttle = 1;
      return inp;
    }
    if (car.stuckT > 2) {
      if (car.stuckT % 4 < 1.7) {
        inp.reverse = true;
        inp.steer = car.lateral > 0 ? 1 : -1;
        return inp;
      }
    }

    const horizon = 12 + Math.abs(car.speed) * 1.15;
    let minV = car.topSpeed;
    const AR = rt(car);
    for (let o = 0; o < horizon; o += 2) {
      const j = rix(AR, car.idx + o);
      const k = Math.abs(AR.kappa[j]);
      if (k > 0.0004) {
        const v = Math.sqrt((car.latAccel * rainK) / k);
        if (v < minV) minV = v;
      }
    }
    const myProg = car.linePasses + car.progress;
    // vitesse cible de chaque pilote : variation de rythme propre (±2 %)
    minV *= 1 + Math.sin(raceT * 0.13 + car.paceSeed) * 0.022;
    // ajustement dynamique face au JOUEUR : le rival trop loin devant lève le pied, trop loin
    // derrière il pousse. Très marqué aux premiers niveaux, presque nul au niveau max.
    const relP = myProg - (player.linePasses + player.progress);
    if (relP > 0.04) minV *= 1 - car.assist * clamp(relP / 0.2, 0, 1);
    else if (relP < -0.04) minV *= 1 + car.assist * clamp(-relP / 0.2, 0, 1);
    // attaque dans le sillage de la voiture qui précède (joueur compris)
    let aheadGap = Infinity;
    for (const c of cars) {
      if (c === car) continue;
      const g = c.linePasses + c.progress - myProg;
      if (g > 0.0005 && g < aheadGap) aheadGap = g;
    }
    const chasing = aheadGap < 0.05;
    if (chasing) minV *= 1.02;
    // aspiration (slipstream) : collé derrière une voiture en ligne droite, on gagne encore plus
    if (chasing && aheadGap < 0.018) minV *= 1.035;
    // le rival principal colle au joueur : jamais plus de ~6 % de tour derrière tant qu'il est proche
    if (car.duel && relP < 0 && relP > -0.06) minV *= 1.015;

    if (car.speed < minV - 1.5) inp.throttle = 1;
    else if (car.speed < minV) inp.throttle = 0.45;
    if (car.speed > minV + 2.5) inp.brake = clamp((car.speed - minV - 2.5) / 14, 0.25, 1);

    // dépassement : on garde une distance de sécurité derrière la voiture qui précède,
    // et on se décale pour la doubler au lieu de lui rentrer dedans
    let blocked = false;
    const sx = Math.sin(car.heading);
    const sz = Math.cos(car.heading);
    for (const other of cars) {
      if (other === car) continue;
      const dx = other.pos.x - car.pos.x;
      const dz = other.pos.z - car.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= 144) continue;
      const fwdDist = dx * sx + dz * sz; // distance devant moi (m)
      const latDist = dx * Math.cos(car.heading) - dz * Math.sin(car.heading); // + = à ma droite
      if (fwdDist <= 0 || Math.abs(latDist) > 3.4) continue;
      blocked = true;
      const closing = car.speed - other.speed;
      // choix d'un côté stable pour passer
      if (car.overtakeT <= 0) {
        car.overtakeSide = latDist > 0 ? -1 : 1;
        // stratégie : dans un virage qui arrive, on attaque par l'intérieur plutôt que par le côté libre
        const kA = AR.kappa[rix(AR, car.idx + 8)];
        if (Math.abs(kA) > 0.0018) car.overtakeSide = kA > 0 ? -1 : 1;
        car.overtakeT = 1.6;
      }
      inp.steer += car.overtakeSide * 1.0;
      // trop près pour la vitesse relative : on freine (évite le tamponnage)
      const safe = (5.0 + Math.max(0, closing) * 0.55) * (chasing ? 0.78 : 1); // freinage tardif quand on attaque
      if (fwdDist < safe && Math.abs(latDist) < 2.3) {
        inp.throttle = 0;
        inp.brake = Math.max(inp.brake, clamp(0.25 + closing * 0.07, 0.25, 1));
      } else if (other.speed < car.speed - 6) {
        inp.brake = Math.max(inp.brake, 0.45);
      } else {
        inp.throttle = Math.max(inp.throttle, 0.85);
      }
    }
    car.overtakeT -= dt;
    if (!blocked) car.overtakeT = Math.min(car.overtakeT, 0.2);

    // distance de visée : proportionnelle à la vitesse, mais limitée dans les virages serrés
    // (sinon la voiture vise en travers du virage et coupe à travers la glissière intérieure)
    const dsStep = T.trackLen / N;
    let kLook = 0;
    for (let o = 0; o < 16; o += 2) kLook = Math.max(kLook, Math.abs(AR.kappa[rix(AR, car.idx + o)]));
    const sagLimit = kLook > 0.002 ? Math.sqrt(5 / kLook) : Infinity; // flèche de la corde <= 2,5 m
    const lookM = Math.max(5, Math.min(6 + Math.abs(car.speed) * 0.5, sagLimit));
    const la = Math.max(2, Math.round(lookM / dsStep));
    const j = rix(AR, car.idx + la);
    // ligne de course personnalisée : certains cordent serré, d'autres roulent large
    const off = clamp(-clamp(AR.kappa[j] * 260, -3.2, 3.2) + car.lineBias, car.route ? -HALF_B + 1.2 : -HALF_W + 2, car.route ? HALF_B - 1.2 : HALF_W - 2);
    const tp = AR.samples[j].clone().addScaledVector(AR.normals[j], off);
    const err = wrapAngle(Math.atan2(tp.x - car.pos.x, tp.z - car.pos.z) - car.heading);
    inp.steer = clamp(inp.steer + err * 2.1, -1, 1);
    // convention : steer positif => gauche ; physique tourne avec -steer
    inp.steer = -inp.steer;

    // nitro IA : ligne droite dégagée ou attaque en cours
    let straight = true;
    for (let o = 2; o < 24; o += 4) {
      if (Math.abs(AR.kappa[rix(AR, car.idx + o)]) > 0.0045) { straight = false; break; }
    }
    inp.nitro =
      (straight && inp.throttle > 0.5 && car.nitroRes > 20) ||
      (blocked && car.nitroRes > 35) ||
      (chasing && (straight || car.nitroRes > 45) && car.nitroRes > 15); // le nitro sert à doubler
    return inp;
  }

  /* Collisions voiture/voiture : chaque voiture est une "capsule" de 2 cercles (avant/arrière),
     donc plus de chevauchement de carrosserie. Échange d'impulsion avec restitution (rebond),
     dégâts proportionnels à la vitesse d'impact, frottement continu compté par seconde. */
  const CAR_HALF_LEN = 1.2;
  const CAR_R = 1.0;
  function collideCars(dt: number): void {
    for (let a = 0; a < cars.length; a++) {
      for (let b = a + 1; b < cars.length; b++) {
        const A = cars[a];
        const B = cars[b];
        if ((A.pos.x - B.pos.x) ** 2 + (A.pos.z - B.pos.z) ** 2 > 36) continue; // trop loin
        const fAx = Math.sin(A.heading), fAz = Math.cos(A.heading);
        const fBx = Math.sin(B.heading), fBz = Math.cos(B.heading);
        for (const ia of [-CAR_HALF_LEN, CAR_HALF_LEN]) {
          for (const ib of [-CAR_HALF_LEN, CAR_HALF_LEN]) {
            const dx = B.pos.x + fBx * ib - (A.pos.x + fAx * ia);
            const dz = B.pos.z + fBz * ib - (A.pos.z + fAz * ia);
            const d2 = dx * dx + dz * dz;
            const minD = CAR_R * 2;
            if (d2 >= minD * minD || d2 < 1e-6) continue;
            const d = Math.sqrt(d2);
            const nx = dx / d;
            const nz = dz / d;
            const push = (minD - d) / 2;
            A.pos.x -= nx * push; A.pos.z -= nz * push;
            B.pos.x += nx * push; B.pos.z += nz * push;
            // vitesses monde (cap + rebond en cours)
            const vAx = fAx * A.speed + A.kickX, vAz = fAz * A.speed + A.kickZ;
            const vBx = fBx * B.speed + B.kickX, vBz = fBz * B.speed + B.kickZ;
            const rel = (vAx - vBx) * nx + (vAz - vBz) * nz; // > 0 : elles se rapprochent
            if (rel > 0.5) {
              const j = ((1 + 0.32) * rel) / 2; // masses égales, restitution 0,32
              const dAx = -j * nx, dAz = -j * nz;
              const dBx = j * nx, dBz = j * nz;
              const aAlong = dAx * fAx + dAz * fAz;
              const bAlong = dBx * fBx + dBz * fBz;
              A.speed += aAlong; A.kickX += dAx - fAx * aAlong; A.kickZ += dAz - fAz * aAlong;
              B.speed += bAlong; B.kickX += dBx - fBx * bAlong; B.kickZ += dBz - fBz * bAlong;
              // léger décalage de cap (la voiture touchée à l'arrière se met en travers)
              const crossA = fAx * nz - fAz * nx;
              const crossB = fBx * nz - fBz * nx;
              A.heading += clamp(crossA * j * 0.012, -0.12, 0.12);
              B.heading -= clamp(crossB * j * 0.012, -0.12, 0.12);
              const dmg = rel > 13 ? ((rel - 13) * 0.45 + 0.5) * (A.isPlayer || B.isPlayer ? 1 : 0.2) : 0;
              A.damage = clamp(A.damage + dmg, 0, 100);
              B.damage = clamp(B.damage + dmg, 0, 100);
              A.hopV = Math.max(A.hopV, clamp(rel * 0.12, 1.0, 2.6));
              B.hopV = Math.max(B.hopV, clamp(rel * 0.12, 1.0, 2.6));
              if (rel > 2.5) {
                const mx = (A.pos.x + B.pos.x) / 2, mz = (A.pos.z + B.pos.z) / 2;
                const ref = A.isPlayer ? A : B;
                if (A.isPlayer || B.isPlayer || ref.pos.distanceToSquared(player ? player.pos : ref.pos) < 120 * 120) {
                  for (let q = 0; q < 6; q++) {
                    emit(SPARK_COL, mx, rnd(0.25, 0.7), mz, rnd(-4, 4), rnd(1.5, 4.5), rnd(-4, 4), rnd(0.2, 0.45), rnd(0.16, 0.28), 0, 1, 14);
                  }
                  emit(SMOKE_COL, mx, 0.5, mz, rnd(-1, 1), rnd(0.5, 1.2), rnd(-1, 1), 0.8, 1.3, 2.6, 0.35, -0.2);
                }
                if (A.isPlayer || B.isPlayer) {
                  audio.thud(clamp(rel / 18, 0.3, 0.8));
                  shake = Math.min(1, shake + clamp(rel * 0.04, 0.1, 0.5));
                  vibe(30);
                }
              }
            } else {
              // frottement / appui prolongé : dégâts par seconde, indépendants du framerate
              const rub = 0 * dt;
              A.damage = clamp(A.damage + rub, 0, 100);
              B.damage = clamp(B.damage + rub, 0, 100);
            }
          }
        }
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /*  ÉTATS                                                               */
  /* ------------------------------------------------------------------ */

  type Mode = "attract" | "intro" | "guide" | "showroom" | "countdown" | "race" | "finished" | "flyover";
  let mode: Mode = "attract";
  let paused = false;
  let raceT = 0;
  let cdT = 0;
  let cdLast = -1;
  let shake = 0;
  let flyT = 0;
  let resultsSent = false;
  let wrecked = false; // voiture trop abîmée : course terminée
  let finishDelay = 0;
  let wrongWaySent = false;
  let lapsTotal = 3;

  function totalProg(car: CarState): number {
    return car.linePasses - 1 + car.progress;
  }
  function playerPosition(): number {
    if (!player) return cars.length || 9;
    if (player.finished) return finishOrder.indexOf(player) + 1;
    // non terminé : derrière tous les finishers + ceux qui ont plus d'avance
    let pos = finishOrder.length + 1;
    for (const c of cars) {
      if (c === player || c.finished) continue;
      if (totalProg(c) > totalProg(player)) pos++;
    }
    return pos;
  }

  function togglePause(): void {
    if (mode !== "race" && mode !== "countdown" && mode !== "flyover") return;
    paused = !paused;
    if (paused) { audio.suspend(); cb.onSession("PAUSE"); }
    else { audio.resume(); cb.onSession(mode === "countdown" ? "DÉPART IMMINENT" : "EN PISTE"); }
    cb.onPauseChange(paused);
  }

  function buildResults(): ResultsData {
    const raw = cars.map((c) => {
      const completed = Math.max(0, c.linePasses - 1);
      const behind = lapsTotal - completed;
      let status: string;
      if (c.finished) status = "TERMINÉ";
      else if (behind >= 1) status = `+ ${behind} TOUR${behind > 1 ? "S" : ""}`;
      else status = "EN PISTE";
      return {
        name: c.name, colorCss: c.css, isPlayer: c.isPlayer,
        bestMs: c.bestLap === Infinity ? null : c.bestLap * 1000,
        totalMs: c.finished ? c.finishTotal * 1000 : null,
        finished: c.finished, status, prog: totalProg(c),
        fidx: c.finished ? finishOrder.indexOf(c) : 999,
      };
    });
    raw.sort((a, b) => {
      if (a.finished && b.finished) return a.fidx - b.fidx; // ordre réel de passage
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.prog - a.prog;
    });
    const standings: Standing[] = raw.map(({ prog: _p, ...rest }) => rest);
    if (wrecked) {
      const pi = standings.findIndex((s) => s.isPlayer);
      const me = standings.splice(pi, 1)[0];
      me.status = "ABANDON";
      me.finished = false;
      standings.push(me); // voiture détruite : dernier du classement
    }
    const position = standings.findIndex((s) => s.isPlayer) + 1;
    return {
      position,
      totalMs: (player?.finishTotal ?? 0) * 1000,
      bestMs: !player || player.bestLap === Infinity ? null : player.bestLap * 1000,
      lapTimes: (player?.lapTimes ?? []).map((t) => t * 1000),
      standings,
      fines,
      damage: Math.round(player?.damage ?? 0),
      wrecked,
    };
  }

  const GEAR_TOPS = [45, 82, 122, 168, 218, 278];
  function gearOf(kmh: number, speed: number): { g: string; rpm: number } {
    if (speed < -0.6) return { g: "R", rpm: clamp(0.3 + (-speed / 13) * 0.5, 0.2, 0.8) };
    if (kmh < 2) return { g: "N", rpm: 0.12 };
    for (let i = 0; i < GEAR_TOPS.length; i++) {
      if (kmh <= GEAR_TOPS[i]) {
        const lo = i === 0 ? 0 : GEAR_TOPS[i - 1];
        return { g: String(i + 1), rpm: 0.28 + 0.72 * ((kmh - lo) / (GEAR_TOPS[i] - lo)) };
      }
    }
    return { g: "6", rpm: 1 };
  }

  /* ------------------------------------------------------------------ */
  /*  BOUCLE                                                              */
  /* ------------------------------------------------------------------ */

  const clock = new THREE.Clock();
  let raf = 0;
  let disposed = false;
  let readySent = false;
  let renderErrorLogged = false;
  const camPos = new THREE.Vector3(-60, 55, -160);

  function resize(): void {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();
  // garantie de mise à l'échelle une fois la mise en page stabilisée
  requestAnimationFrame(() => resize());
  window.setTimeout(() => resize(), 120);

  let introT = 0;
  let flyoverT = 0;
  const FLYOVER_CD = 7; // le décompte (3 s) démarre à 7 s de survol : 10 s au total
  function updateCamera(dt: number, t: number): void {
    if (!T || !player) return;
    if (mode === "flyover") {
      flyoverT += dt;
      const u = clamp(flyoverT / (FLYOVER_CD + 3), 0, 1);
      const sm = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
      const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
      const dsStep = T.trackLen / N;
      const e1 = sm(0, 0.45, u); // grand plan large qui descend
      const e2 = sm(0.45, 0.78, u); // rasant au-dessus de la grille
      const e3 = sm(0.78, 1, u); // pose derrière le joueur
      // A : plan large en orbite haute autour de la grille
      const ang = player.heading + Math.PI * (0.32 + 0.68 * e1);
      const rA = 88 - 58 * e1, hA = 48 - 30 * e1;
      const ax = player.pos.x + Math.sin(ang) * rA, az = player.pos.z + Math.cos(ang) * rA;
      // B : passage bas le long de la grille, au-dessus des voitures alignées
      const bi = rix(rt(player), player.idx - Math.round((36 - 26 * e2) / dsStep));
      const bp = rt(player).samples[bi];
      // C : position de chasse finale
      const cx = player.pos.x - fx * 9.6, cz = player.pos.z - fz * 9.6;
      const px = ax + (bp.x - ax) * e2, pz = az + (bp.z - az) * e2, ph = hA + ((9 - 4.5 * e2) - hA) * e2;
      const dx = px + (cx - px) * e3, dz = pz + (cz - pz) * e3, dh = ph + (3.7 - ph) * e3;
      camPos.lerp(new THREE.Vector3(dx, dh, dz), 1 - Math.exp(-9 * dt));
      camera.position.copy(camPos);
      const lookT = 0.8 - 0.55 * e3;
      camera.lookAt(player.pos.x + fx * lookT * 14, 0.9 + 2.4 * (1 - e3) * (1 - e2) + e3 * 0.9, player.pos.z + fz * lookT * 14);
      camera.fov = lerp(camera.fov, 55 - 13 * e3, dt * 2);
      camera.updateProjectionMatrix();
      return;
    }
    if (mode === "intro") {
      introT += dt;
      if (introT >= 10) mode = "attract";
      const u = clamp(introT / 9.6, 0, 1);
      const e = u * u * (3 - 2 * u);
      const c = player.pos;
      const phi = player.heading + 2.4 + e * 3.2;
      const r = 10.5 - 3.9 * e + Math.sin(e * Math.PI) * 0.9;
      const h = 1.15 + 2.1 * e + Math.sin(e * Math.PI) * 0.35;
      const desired = new THREE.Vector3(c.x + Math.cos(phi) * r, h, c.z + Math.sin(phi) * r);
      camPos.lerp(desired, 1 - Math.exp(-7 * dt));
      camera.position.copy(camPos);
      camera.lookAt(c.x, 0.72 + e * 0.28, c.z);
      camera.fov = lerp(camera.fov, 42, dt * 2);
      camera.updateProjectionMatrix();
      return;
    }
    if (mode === "attract") {
      const a = t * 0.04;
      const target = trackCenter;
      const desired = new THREE.Vector3(target.x + Math.cos(a) * 360, 80, target.z + Math.sin(a) * 300);
      camPos.lerp(desired, 1 - Math.exp(-1.6 * dt));
      camera.position.copy(camPos);
      camera.lookAt(target.x, 2, target.z);
      camera.fov = lerp(camera.fov, 55, dt * 2);
      camera.updateProjectionMatrix();
      return;
    }
    if (mode === "showroom") {
      const a = t * 0.32 + 0.9;
      const c = player.pos;
      player.group.visible = true;
      player.group.position.copy(c);
      player.group.rotation.y = player.heading;
      const desired = new THREE.Vector3(c.x + Math.cos(a) * 7.4, 2.1 + Math.sin(t * 0.5) * 0.25, c.z + Math.sin(a) * 7.4);
      camPos.lerp(desired, 1 - Math.exp(-5 * dt));
      camera.position.copy(camPos);
      camera.lookAt(c.x, 0.75, c.z);
      camera.fov = lerp(camera.fov, 40, dt * 3);
      camera.updateProjectionMatrix();
      return;
    }
    if (mode === "guide") {
      flyT = (flyT + dt * 0.016) % 1;
      const p = T.curve.getPointAt(flyT);
      const tan = T.curve.getTangentAt(flyT).setY(0).normalize();
      const nrm = new THREE.Vector3(-tan.z, 0, tan.x);
      const desired = p.clone().add(new THREE.Vector3(0, 6.5, 0)).addScaledVector(nrm, 3.2);
      camPos.lerp(desired, 1 - Math.exp(-4 * dt));
      camera.position.copy(camPos);
      camera.lookAt(T.curve.getPointAt((flyT + 0.02) % 1).add(new THREE.Vector3(0, 1.2, 0)));
      camera.fov = lerp(camera.fov, 60, dt * 2);
      camera.updateProjectionMatrix();
      return;
    }

    const car = player;
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const stretch = Math.abs(car.speed) * 0.045;
    const back = camMode === "up" ? 13.5 : 9.6;
    const high = camMode === "up" ? 9.2 : 3.7;
    const desired = new THREE.Vector3(
      car.pos.x - fx * (back + stretch),
      high + Math.abs(car.speed) * 0.012,
      car.pos.z - fz * (back + stretch)
    );
    camPos.lerp(desired, 1 - Math.exp(-6.5 * dt));
    camera.position.set(
      camPos.x + (Math.random() - 0.5) * shake * 0.5,
      camPos.y + (Math.random() - 0.5) * shake * 0.4,
      camPos.z + (Math.random() - 0.5) * shake * 0.3
    );
    camera.lookAt(car.pos.x + fx * (camMode === "up" ? 9 : 6), 1.2, car.pos.z + fz * (camMode === "up" ? 9 : 6));
    camera.rotateZ(car.drift * 0.12);
    camera.fov = lerp(camera.fov, 62 + Math.abs(car.speed) * 0.16, 1 - Math.exp(-4 * dt));
    camera.updateProjectionMatrix();
    shake *= Math.exp(-3.2 * dt);
    sun.position.copy(car.pos).addScaledVector(SUN_DIR, 190);
    sun.target.position.copy(car.pos);
  }

  let lastInRadar: number | null = null;

  function frame(): void {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    /* ambiance de tunnel : lumière du jour et brouillard s'éteignent progressivement */
    if (T && player) {
      const k = !player.route && T.inTunnel[player.idx] && mode !== "showroom" && mode !== "attract" && mode !== "intro" ? 1 : 0;
      tunnelK += (k - tunnelK) * Math.min(1, dt * 3.5);
      sun.intensity = baseSun * (1 - 0.94 * tunnelK);
      hemi.intensity = baseHemi * (1 - tunnelK) + 1.05 * tunnelK;
      (scene.fog as THREE.Fog).color.copy(baseFog).multiplyScalar(1 - 0.88 * tunnelK);
    }

    try {
    if (!paused) {
      for (const f of trackFlags) f.mesh.rotation.y = f.baseRot + Math.sin(t * 5 + f.seed) * 0.45;
      cloudGroup.rotation.y += dt * 0.004;
      updateParticles(dt);
      updateRain(dt);
      updateRainVisible();

      if (mode === "flyover" && flyoverT >= FLYOVER_CD) {
        cdT += dt;
        const n = 3 - Math.floor(cdT);
        if (n !== cdLast) {
          cdLast = n;
          if (n >= 1) { cb.onCountdown(n); audio.beep(466, 0.18, 0.2); cb.onSession("DÉPART IMMINENT"); }
        }
        if (cdT >= 3) {
          mode = "race";
          flyoverT = 0;
          raceT = 0;
          audio.beep(932, 0.5, 0.26);
          cb.onCountdown(0);
          cb.onGo();
          cb.onSession("EN PISTE");
          cb.onFlyover(false);
        }
      } else if (mode === "countdown") {
        cdT += dt;
        const n = 3 - Math.floor(cdT);
        if (n !== cdLast) {
          cdLast = n;
          if (n >= 1) { cb.onCountdown(n); audio.beep(466, 0.18, 0.2); }
        }
        if (cdT >= 3) {
          mode = "race";
          raceT = 0;
          audio.beep(932, 0.5, 0.26);
          cb.onCountdown(0);
          cb.onGo();
          cb.onSession("EN PISTE");
        }
      }

      if (mode === "race" || mode === "finished" || mode === "countdown" || mode === "flyover") {
        if (mode === "race" || mode === "finished") raceT += dt; // le chrono des IA continue après l'arrivée du joueur
        for (const car of cars) {
          let inp: Inputs;
          if (car.isPlayer) {
            const locked = mode === "countdown" || mode === "flyover" || (mode === "finished" && (car.finished || wrecked));
            inp = locked
              ? { throttle: 0, brake: mode === "finished" ? 0.4 : 1, steer: 0, handbrake: false, reverse: false, nitro: false }
              : (() => {
                  const base: Inputs = {
                    throttle: keys.rev ? 0 : keys.up || autoThrottle ? 1 : 0,
                    brake: keys.down ? 1 : 0,
                    steer: steerOverride !== null ? steerOverride : (keys.left ? -1 : 0) + (keys.right ? 1 : 0),
                    handbrake: keys.hand,
                    reverse: keys.rev || (keys.down && !autoThrottle),
                    nitro: keys.nitro,
                  };
                  if (autoSteer && mode === "race") {
                    const ai = aiInputs(car, raceT, dt);
                    base.steer = ai.steer;
                    base.brake = Math.max(base.brake, ai.brake * 0.85);
                    base.reverse = false;
                  }
                  return base;
                })();
          } else {
            inp = mode === "countdown" || mode === "flyover"
              ? { throttle: 0, brake: 1, steer: 0, handbrake: false, reverse: false, nitro: false }
              : aiInputs(car, raceT, dt);
          }
          stepCar(car, inp, dt, raceT);
          if (car.isPlayer && (mode === "race" || mode === "countdown")) updatePads(car, dt);
          carFx(car, inp, dt);
          if (car.isPlayer) {
            const slipping = (inp.handbrake && Math.abs(car.speed) > 8) || (car.offTrack && Math.abs(car.speed) > 5);
            if (slipping && Math.abs(car.speed) > 6 && !car.offTrack) addSkid(car);
          }
        }
        collideCars(dt);

        /* bannière ARRIVÉE : visible dès le dernier tour entamé */
        if (T) {
          const lastLap = !!player && player.linePasses >= lapsTotal;
          for (const b of T.arrivalBanners) b.visible = lastLap;
        }

        if (mode === "race" && player && !player.finished && player.linePasses >= 1) {
          ghostAcc += dt;
          while (ghostAcc >= GHOST_STEP && ghostRec.length < GHOST_MAX * 3) {
            ghostAcc -= GHOST_STEP;
            ghostRec.push(player.pos.x, player.pos.z, player.heading);
          }
        }
        if (ghostMesh) {
          const show = mode === "race" && !!player && !player.finished && player.linePasses >= 1
            && ghostPts.length > 8 && raceT - player.lapStart < (ghostPts.length / 3) * GHOST_STEP;
          if (show && player) {
            const fi = (raceT - player.lapStart) / GHOST_STEP;
            const i0 = Math.floor(fi) * 3;
            const i1 = Math.min(i0 + 3, ghostPts.length - 3);
            const k = clamp(fi - Math.floor(fi), 0, 1);
            if (i0 >= 0 && i0 + 2 < ghostPts.length && i1 >= 0 && i1 + 2 < ghostPts.length) {
              ghostMesh.position.set(ghostPts[i0] + (ghostPts[i1] - ghostPts[i0]) * k, 0, ghostPts[i0 + 1] + (ghostPts[i1 + 1] - ghostPts[i0 + 1]) * k);
              ghostMesh.rotation.y = ghostPts[i0 + 2] + (ghostPts[i1 + 2] - ghostPts[i0 + 2]) * k;
            }
            if (ghostMat) {
              const d = Math.hypot(ghostMesh.position.x - player.pos.x, ghostMesh.position.z - player.pos.z);
              ghostMat.opacity = clamp((d - 3.5) / 7, 0, 0.28);
            }
          }
          ghostMesh.visible = show;
        }

        if (mode === "race" && !autoQualityDone && raceT > 3 && raceT < 12) {
          qFrames++;
          qAccum += dt;
          if (qAccum >= 3) {
            const fps = qFrames / qAccum;
            qFrames = 0;
            qAccum = 0;
            if (fps < 34) {
              autoQualityDone = true;
              if (quality === "high") pendingQualityDrop = true;
            }
          }
        }

        if (mode === "race" && player) {
          const tan = rt(player).tangents[player.idx];
          const dot = Math.sin(player.heading) * tan.x + Math.cos(player.heading) * tan.z;
          if (dot < -0.2 && player.speed > 3) player.wrongWayT += dt;
          else if (dot > 0.2) player.wrongWayT = 0;
          const ww = player.wrongWayT > 1.1;
          if (ww !== wrongWaySent) { wrongWaySent = ww; cb.onWrongWay(ww); }

          // radars
          let inRadar: number | null = null;
          for (const r of T!.radars) {
            const d = (Math.floor(eqIdx(player)) - r.idx + N) % N;
            if (d >= N - 38 || d <= 8) inRadar = r.limit;
            if (d <= 8 && r.lastLap !== player.linePasses) {
              r.lastLap = player.linePasses;
              const kmh = Math.abs(player.speed) * 3.6;
              if (kmh > r.limit) {
                fines += RADAR_FINE;
                cb.onRadar({ speed: Math.round(kmh), limit: r.limit, fine: RADAR_FINE });
                audio.beep(1600, 0.3, 0.3);
                window.setTimeout(() => audio.beep(1200, 0.25, 0.25), 140);
                shake = Math.min(1, shake + 0.4);
                vibe([50, 40, 50]);
              }
            }
          }
          if (inRadar !== lastInRadar) { lastInRadar = inRadar; }
          currentRadarLimit = inRadar;
        }

        if (mode === "race" && player && !player.finished && player.damage >= 100) {
          wrecked = true;
          mode = "finished";
          finishDelay = 0;
          cb.onSession("VOITURE HORS D'ÉTAT");
          audio.setSkid(0);
        }
        if (mode === "race" && player?.finished) {
          mode = "finished";
          finishDelay = 0;
          cb.onSession("DRAPEAU À DAMIER");
          audio.setSkid(0);
        }
        if (mode === "finished") {
          finishDelay += dt;
          if (finishDelay > 1.6 && !resultsSent) {
            resultsSent = true;
            audio.raceEnd();
            cb.onResults(buildResults());
          }
        }

        if (player) {
          const kmh = Math.abs(player.speed) * 3.6;
          const gr = gearOf(kmh, player.speed);
          audio.setEngine(gr.rpm, keys.up ? 1 : 0, Math.abs(player.speed) / player.topSpeed, gr.g);
          audio.setWind(Math.abs(player.speed) / player.topSpeed);
          const skidAmt =
            (keys.hand && Math.abs(player.speed) > 8 ? 1 : 0) +
            (Math.abs(player.drift) > 0.12 ? 0.7 : 0) +
            (player.onCurb && Math.abs(player.speed) > 10 ? 0.45 : 0);
          audio.setSkid(clamp(skidAmt, 0, 1));
          audio.setRumble(player.offTrack && Math.abs(player.speed) > 4 ? 1 : player.onCurb && Math.abs(player.speed) > 8 ? 0.5 : 0);
          audio.setNitro(nitroActive);
          let rivalProx = 0;
          for (const c of cars) {
            if (c.isPlayer) continue;
            const d = Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z);
            rivalProx = Math.max(rivalProx, 1 - d / 30);
          }
          audio.setRival(rivalProx);
          if (nitroActive) shake = Math.max(shake, 0.16);
          if (player.offTrack && Math.abs(player.speed) > 8) shake = Math.max(shake, 0.22);
        }
      }
    }

    try {
      updateCamera(dt, t);
      partMat.uniforms.uScale.value =
        ((container.clientHeight || 1) * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      composer.render();
    } catch (err) {
      if (!renderErrorLogged) {
        renderErrorLogged = true;
        console.error("APEX render error:", err);
        cb.onSession("ERREUR RENDU");
      }
    }

    if (player) {
      const kmh = Math.abs(player.speed) * 3.6;
      const gr = gearOf(kmh, player.speed);
      const timerMs =
        player.raceStart !== null && !player.finished
          ? (raceT - player.lapStart) * 1000
          : player.finished
            ? (player.lapTimes[player.lapTimes.length - 1] ?? 0) * 1000
            : 0;
      for (const c of cars) {
        if (!T) break;
        const span = trackMapSpan;
        c.mapX = clamp(span ? span.x(c.pos.x, c.pos.z) : 50, 4, 96);
        c.mapY = clamp(span ? span.y(c.pos.x, c.pos.z) : 33, 4, 62);
      }
      let turnDir = 0, turnDist = 0, turnSharp = false;
      const ahead: number[] = [];
      if (T) {
        const ds = T.trackLen / N;
        const PV = rt(player);
        for (let o = 2; o < 130; o += 2) {
          const k = PV.kappa[rix(PV, player.idx + o)];
          if (Math.abs(k) > 0.0075) { turnDir = k > 0 ? 1 : -1; turnDist = o * ds; turnSharp = Math.abs(k) > 0.014; break; }
        }
        const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
        for (let o = 0; o <= 150; o += 10) {
          const sp = PV.samples[rix(PV, player.idx + o)];
          const rx = sp.x - player.pos.x, rz = sp.z - player.pos.z;
          ahead.push(rz * fx - rx * fz, rx * fx + rz * fz);
        }
      }
      const myProg = totalProg(player);
      let progAhead = Infinity;
      let progBehind = -Infinity;
      for (const c of cars) {
        if (c === player) continue;
        const p = totalProg(c);
        if (p > myProg) progAhead = Math.min(progAhead, p);
        else progBehind = Math.max(progBehind, p);
      }
      const gapSpd = Math.max(Math.abs(player.speed), 8);
      const gapAhead = progAhead === Infinity || !T ? null : ((progAhead - myProg) * T.trackLen) / gapSpd;
      const gapBehind = progBehind === -Infinity || !T ? null : ((myProg - progBehind) * T.trackLen) / gapSpd;
      cb.onFrame({
        turn: { dir: turnDir, dist: turnDist, sharp: turnSharp },
        finished: player.finished,
        ahead,
        speedKmh: kmh,
        gear: gr.g,
        rpm: mode === "attract" ? 0.05 : gr.rpm,
        rpmLabel: gr.g === "N" ? "IDLE" : `${Math.round(900 + gr.rpm * 7400)} TR/MIN`,
        timerMs,
        bestMs: player.bestLap === Infinity ? null : player.bestLap * 1000,
        lap: clamp(Math.max(1, player.linePasses), 1, lapsTotal),
        position: playerPosition(),
        cars: cars.map((c) => ({ x: c.mapX, y: c.mapY })),
        offTrack: player.offTrack,
        speed01: clamp(Math.abs(player.speed) / player.topSpeed, 0, 1),
        inRadar: currentRadarLimit,
        nitro: player.nitroRes / 100,
        nitroActive,
        nitroTurbo,
        damage: player.damage,
        gapAhead,
        gapBehind,
      });
    }

    if (!readySent) {
      readySent = true;
      cb.onReady(T ? T.mapPath : "");
    }
    } catch (err) {
      if (!renderErrorLogged) {
        renderErrorLogged = true;
        console.error("APEX frame error:", err);
        cb.onSession("ERREUR — VOIR CONSOLE");
      }
    }
  }

  let currentRadarLimit: number | null = null;
  let trackMapSpan: { x: (wx: number, wz: number) => number; y: (wx: number, wz: number) => number } | null = null;
  let trackCenter = new THREE.Vector3(-10, 0, 38);

  /* chargement initial */
  preloadCarModels(); // modèles GLB des voitures (cache-first, retombe sur les carrosseries procédurales)
  preloadTrackModels(); // décors GLB des circuits réels (cache-first, retombe sur le circuit procédural)

  function setupMapSpan(): void {
    if (!T) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of T.samples) {
      minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
      minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z);
    }
    const MW = 100, MH = 66;
    const sc = Math.min((MW - 10) / (maxX - minX), (MH - 10) / (maxZ - minZ));
    const ox = (MW - (maxX - minX) * sc) / 2;
    const oy = (MH - (maxZ - minZ) * sc) / 2;
    trackMapSpan = {
      x: (wx) => (wx - minX) * sc + ox,
      y: (_wx, wz) => (maxZ - wz) * sc + oy,
    };
    trackCenter = new THREE.Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  }

  function applyQuality(med: boolean): void {
    quality = med ? "medium" : "high";
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, med ? 1.25 : 2.6));
    bloom.enabled = !med;
    const sz = med ? 1024 : 3072;
    sun.shadow.mapSize.set(sz, sz);
    sun.shadow.map?.dispose();
    (sun.shadow as unknown as { map: unknown }).map = null;
    resize();
  }

  raf = requestAnimationFrame(frame);

  /* l'app passe en arrière-plan : on coupe tout de suite (pause + audio suspendu) ; au retour, l'écran pause permet de reprendre */
  const onVisibility = () => {
    if (document.hidden && (mode === "race" || mode === "countdown" || mode === "flyover") && !paused) togglePause();
  };
  document.addEventListener("visibilitychange", onVisibility);

  return {
    loadLevel(level: LevelDef, car: CarDef, damage = 0): void {
      if (pendingQualityDrop && quality === "high") {
        pendingQualityDrop = false;
        applyQuality(true);
      }
      applyTheme(level.track.theme);
      LV_VARIANT = level.index % 4;
      disposeWorld();
      lapsTotal = level.laps;
      dirtCol = new THREE.Color(
        level.track.env === "desert" ? 0xc9a977 : level.track.env === "mountain" ? 0x9a9488 : level.track.env === "coast" ? 0xb9ab8c : 0x8f8266
      );
      for (let i = 0; i < PART_N; i++) { pLife[i] = 0; pPos[i * 3 + 1] = -50; pAlpha[i] = 0; }
      mode = "attract";
      paused = false;
      resultsSent = false;
      wrecked = false;
      showroomDef = null;
      audio.setPattern(level.index);
      rainK = LV_VARIANT === 1 ? 0.9 : 1;
      T = buildWorld(level.track);
      setupMapSpan();
      loadGhost(level.track.id);
      buildGhostMesh();
      ghostRec = [];
      ghostAcc = 0;
      buildRain();
      wrecked = false;
      buildCars(car, level.aiSkill, level.aiSpeed, damage, level.boss ? level.index : -1, levelRefCar(level.index));
      resetToGrid();
      wrongWaySent = false;
      lastInRadar = null;
      currentRadarLimit = null;
      cb.onReady(T.mapPath);
    },
    startRace(): void {
      audio.ensure();
      if (audio.musicOn) audio.startMusic();
      resultsSent = false;
      wrecked = false;
      wrongWaySent = false;
      cb.onWrongWay(false);
      cars.forEach((c) => { c.group.visible = true; });
      resetToGrid();
      mode = "countdown";
      paused = false;
      cdT = 0;
      cdLast = -1;
      raceT = 0;
      cb.onPauseChange(false);
      cb.onSession("DÉPART IMMINENT");
    },
    /* classement vivant : les IA continuent de courir après l'arrivée du joueur, leurs temps
       s'affichent au fur et à mesure qu'elles franchissent la ligne */
    getResults(): ResultsData {
      return buildResults();
    },
    startRaceFlyover(): void {
      this.startRace();
      mode = "flyover";
      flyoverT = 0;
      cdT = 0;
      cdLast = -1;
      cb.onSession("SURVOL DE LA PISTE");
      cb.onFlyover(true);
    },
    skipFlyover(): void {
      if (mode === "flyover" && flyoverT < FLYOVER_CD) flyoverT = FLYOVER_CD;
    },
    openGuide(): void {
      audio.ensure();
      cars.forEach((c) => { c.group.visible = true; });
      mode = "guide";
      flyT = T ? T.startIdx / N : 0;
      cb.onSession("RECONNAISSANCE");
    },
    closeGuide(): void {
      mode = "attract";
      cb.onSession("PRÊT À ROULER");
    },
    startIntro(): void {
      if (!T || !player) return;
      introT = 0;
      mode = "intro";
      player.group.visible = true;
      player.group.position.copy(player.pos);
      player.group.rotation.y = player.heading;
    },
    endIntro(): void { if (mode === "intro") { mode = "attract"; } },
    pause(): void { if (!paused) togglePause(); },
    resume(): void { if (paused) togglePause(); },
    restart(): void { audio.resume(); this.startRace(); },
    toMenu(): void {
      audio.resume();
      audio.silenceRace();
      paused = false;
      cb.onPauseChange(false);
      mode = "attract";
      cars.forEach((c) => { c.group.visible = true; });
      showroomDef = null;
      resetToGrid();
      cb.onWrongWay(false);
      wrongWaySent = false;
      cb.onSession("PRÊT À ROULER");
    },
    setSound(on: boolean): void { audio.setEnabled(on); },
    setMusic(on: boolean): void { audio.setMusic(on); },
    ensureAudio(): void {
      audio.ensure();
      if (audio.musicOn) audio.startMusic();
    },
    setVolume(v: number): void { audio.setMasterVolume(v); },
    setMusicLevel(v: number): void { audio.setMusicLevel(v); },
    input(name: "up" | "down" | "left" | "right" | "hand" | "nitro" | "rev", on: boolean): void {
      if (name === "nitro") setNitroKey(on); else keys[name] = on;
    },
    setSteer(v: number | null): void {
      steerOverride = v;
    },
    respawn(): void {
      respawnPlayer();
    },
    setMobile(on: boolean): void {
      autoThrottle = on;
      if (!on) steerOverride = null;
    },
    setOptions(o: { camera?: "behind" | "up"; quality?: "medium" | "high"; autoSteer?: boolean }): void {
      if (o.camera) camMode = o.camera;
      if (typeof o.autoSteer === "boolean") autoSteer = o.autoSteer;
      if (o.quality && o.quality !== quality) {
        applyQuality(o.quality === "medium");
      }
    },
    showroom(def: CarDef): void {
      if (!player || !T) return;
      audio.ensure();
      if (showroomDef?.id !== def.id || showroomPainted !== !!def.painted || showroomPaintHex !== def.paint || !player.group.visible) {
        detachGlbMats(player.group);
        scene.remove(player.group);
        player.group.traverse((ob) => {
          const mesh = ob as THREE.Mesh;
          if (mesh.geometry && !mesh.userData.shared) mesh.geometry.dispose();
          const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else if (mat) mat.dispose();
        });
        const built = buildCarMesh({ style: def.style, model: def.model, painted: def.painted, paint: def.paint, stripe: def.stripe, number: def.number, css: def.paintCss }, true);
        scene.add(built.group);
        Object.assign(player, built);
        showroomDef = def;
        showroomPainted = !!def.painted;
        showroomPaintHex = def.paint;
      }
      /* la nouvelle carrosserie est créée à l'origine : on la pose sur la grille, sinon on ne voit rien */
      player.group.visible = true;
      player.group.position.copy(player.pos);
      player.group.rotation.y = player.heading;
      mode = "showroom";
      cars.forEach((c) => { c.group.visible = c.isPlayer; });
      cb.onSession("SALLE D'EXPOSITION");
    },
    dispose(): void {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlurClear);
      document.removeEventListener("visibilitychange", onVisibility);
      audio.dispose();
      disposeCars();
      disposeWorld();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === container) container.removeChild(renderer.domElement);
    },
  };
}
