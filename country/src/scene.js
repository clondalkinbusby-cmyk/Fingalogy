// The realistic road scene. Units are metres. The road runs along x; the camera looks towards -z.
// Sky and surface photos: Poly Haven (CC0), stored in assets/scene.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dwell, reduced, shots, trip } from './core.js';
import wordmarkDark from '../../shared/brand/wordmark-dark.svg';
import wordmarkWhite from '../../shared/brand/wordmark-white.svg';

const files = import.meta.glob('../assets/scene/*', { eager: true, query: '?url', import: 'default' });
const file = (name) => files[`../assets/scene/${name}`];

const canvas = document.querySelector('.pin canvas');
const small = innerWidth <= 800;
const isIreland = document.documentElement.dataset.site === 'ie';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 1.75));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.84;
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 1500);
const GAP = 46, END = GAP * 3;

// ---------- photos ----------
const texLoader = new THREE.TextureLoader();
// Decodes the photo away from the main thread, so the page keeps responding.
const picture = async (url) => {
  const blob = await (await fetch(url)).blob();
  const t = new THREE.Texture(await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false; t.needsUpdate = true; return t;
};
const load = (url, color, rx = 1, ry = 1) => picture(url).catch(() => texLoader.loadAsync(url)).then((t) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = aniso;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}).catch(() => null);
const tex = (n, k) => file(`${n}_${k}.jpg`);
const [hdr, sky, grassMap, grassNor, roadMap, roadNor, gravelMap, gravelNor, ironNor, concMap] = await Promise.all([
  new HDRLoader().loadAsync(file('light.hdr')).catch(() => null),
  load(file('sky-4k.jpg'), true),
  load(tex('leafy_grass', 'diff'), true), load(tex('leafy_grass', 'nor_gl'), false),
  load(tex('clean_asphalt', 'diff'), true), load(tex('clean_asphalt', 'nor_gl'), false),
  load(tex('gravel_floor', 'diff'), true), load(tex('gravel_floor', 'nor_gl'), false),
  load(tex('corrugated_iron_02', 'nor_gl'), false), load(tex('concrete_floor_worn_001', 'diff'), true),
]);
if (hdr) { hdr.mapping = THREE.EquirectangularReflectionMapping; scene.environment = hdr; scene.environmentIntensity = 0.75; }
else scene.add(new THREE.HemisphereLight(0xdfeeff, 0x66753f, 2));
const showSky = (t) => { t.mapping = THREE.EquirectangularReflectionMapping; scene.background = t; };
if (sky) showSky(sky);
else scene.background = new THREE.Color(0xa9d5ee);
const TURN = -0.3; // turns the panorama so trees and clouds sit behind the road
scene.backgroundRotation.y = scene.environmentRotation.y = TURN;

const sunDir = new THREE.Vector3(0.62, 0.72, 0.62).normalize();
const sun = new THREE.DirectionalLight(0xfff1dc, 3.6);
sun.castShadow = true; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 24, bottom: -18, near: 1, far: 120 });
sun.shadow.normalBias = 0.04; sun.shadow.bias = -0.0003; sun.shadow.radius = 3;
scene.add(sun, sun.target);

// ---------- materials ----------
const S = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const mat = {
  white: S(0xe9ebea, 0.42), off: S(0xcfd4d3, 0.5), grey: S(0x7f878a, 0.55, 0.2), dark: S(0x1b2023, 0.55), rubber: S(0x101213, 0.88),
  galv: S(0xaeb5b8, 0.42, 0.75), alu: S(0xc9cdcf, 0.28, 0.95), conc: S(0xb9b5ac, 0.92, 0, concMap ? { map: concMap } : {}),
  tank: S(0x77837f, 0.5, 0.15), porcelain: S(0x5b2f22, 0.22), copper: S(0xb8734a, 0.3, 0.9), yellow: S(0xf2b705, 0.5), blue: S(0x1d4f8c, 0.5),
  green: S(0x2e6e45, 0.5), board: S(0x12613f, 0.45), wood: S(0x9a6d43, 0.7), screen: S(0x07131a, 0.2, 0, { emissive: 0x3fd0a4, emissiveIntensity: 0.55 }),
  lamp: S(0xffffff, 0.4, 0, { emissive: 0xfff3dd, emissiveIntensity: 3 }), glass: S(0x4a5c66, 0.05, 0.9),
  fence: S(0x3d5248, 0.6, 0.3),
};
if (concMap) concMap.repeat.set(1, 1);

// Collects parts per material and merges them, so a whole site costs a few draw calls.
class Kit {
  constructor() { this.parts = new Map(); this.m = new THREE.Matrix4(); this.e = new THREE.Euler(); this.q = new THREE.Quaternion(); }
  geo(m, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    this.m.compose(new THREE.Vector3(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(this.m);
    if (!this.parts.has(m)) this.parts.set(m, []);
    this.parts.get(m).push(g); return this;
  }
  box(m, w, h, d, x, y, z, rx, ry, rz) { return this.geo(m, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  round(m, w, h, d, r, x, y, z, rx, ry, rz) { return this.geo(m, new RoundedBoxGeometry(w, h, d, 3, r), x, y, z, rx, ry, rz); }
  cyl(m, r, R, h, x, y, z, rx, ry, rz, n = 24) { return this.geo(m, new THREE.CylinderGeometry(r, R, h, n), x, y, z, rx, ry, rz); }
  bar(m, a, b, t = 0.05) { // square bar between two points
    const v = new THREE.Vector3().subVectors(b, a), g = new THREE.BoxGeometry(t, v.length(), t);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()));
    return this.geo(m, g, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  }
  build(x = 0, y = 0, z = 0, cast = true) {
    const g = new THREE.Group();
    for (const [m, list] of this.parts) { const o = new THREE.Mesh(mergeGeometries(list), m); o.castShadow = cast; o.receiveShadow = true; g.add(o); }
    g.position.set(x, y, z); scene.add(g); return g;
  }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const paint = (w, h, draw, srgb = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
};
const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);

// ---------- ground ----------
let grass; const camX = { value: 0 }, clock = { value: 0 };
{
  const g = S(0xffffff, 0.95, 0, { map: grassMap, normalMap: grassNor, transparent: true });
  g.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
        vec3 a=texture2D(map,vW.xz*.31).rgb, b=texture2D(map,vec2(vW.z*.8+vW.x*.6,vW.x*.8-vW.z*.6)*.043).rgb;
        #else
        vec3 a=vec3(.2),b=vec3(.2);
        #endif
        float l=dot(a,vec3(.33))*1.5+dot(b,vec3(.33))*1.8;
        vec3 green=mix(vec3(.075,.125,.022),vec3(.17,.23,.05),smoothstep(.2,.75,l));
        float d=distance(vW,cameraPosition);
        diffuseColor.rgb=mix(green*(.22+l*.5),vec3(.115,.175,.032),smoothstep(12.,120.,d));
        diffuseColor.a=1.-smoothstep(90.,210.,d);`);
  };
  const o = new THREE.Mesh(new THREE.PlaneGeometry(END + 700, 460).rotateX(-Math.PI / 2), g);
  const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 260, uv.getY(i) * 130);
  o.position.set(END / 2, 0, -200); o.receiveShadow = true; o.renderOrder = -1; scene.add(o);
}
{
  const L = END + 414, w = 7.2;
  const m = S(0xb4b4b4, 0.88, 0, { map: roadMap, normalMap: roadNor }); [roadMap, roadNor].forEach((t) => t && t.repeat.set(L / 4, w / 4));
  const o = new THREE.Mesh(new THREE.PlaneGeometry(L, w).rotateX(-Math.PI / 2), m); o.position.set(END / 2, 0.03, 0); o.receiveShadow = true; scene.add(o);
  const line = S(0xe4e4de, 0.8), edge = isIreland ? S(0xd9a520, 0.8) : line, k = new Kit();
  for (let x = -90; x < END + 150; x += 6) k.box(line, 3, 0.006, 0.11, x, 0.035, 0);
  if (isIreland) for (let x = -90; x < END + 150; x += 4) for (const z of [-3.2, 3.2]) k.box(edge, 2, 0.006, 0.1, x, 0.035, z);
  else for (const z of [-3.2, 3.2]) k.box(edge, L, 0.006, 0.1, END / 2, 0.035, z);
  k.build(0, 0, 0, false);
}
// gravel yards for the sites
const gravel = S(0x9fabb5, 0.95, 0, { map: gravelMap, normalMap: gravelNor });
[gravelMap, gravelNor].forEach((t) => t && t.repeat.set(12, 8));
const yard = (x, w, z, d) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), gravel); o.position.set(x, 0.02, z); o.receiveShadow = true; scene.add(o); };
yard(GAP * 2, 36, -20, 24); yard(GAP * 3, 36, -20, 24);

// verge grass: tufts wrap around the camera, so a small field covers the whole trip
{
  const pos = [], nor = [], col = [], idx = [];
  for (let b = 0; b < 13; b++) {
    const a = rnd() * 6.28, r = rnd() * 0.3, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.12 + rnd() * 0.2, dir = rnd() * 6.28, w = 0.005 + rnd() * 0.005;
    const lx = Math.cos(dir), lz = Math.sin(dir), bend = 0.05 + rnd() * 0.14, n = pos.length / 3;
    for (const [t, ww] of [[0, 1], [0.55, 0.8], [1, 0]]) for (const s of ww ? [-1, 1] : [0]) {
      pos.push(x + lz * w * ww * s + lx * bend * t * t, h * t, z - lx * w * ww * s + lz * bend * t * t); nor.push(lx * 0.25, 1, lz * 0.25);
      const c = 0.5 + t * 0.75; col.push(c, c, c);
    }
    idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4);
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const N = small ? 7000 : 26000, L = 64;
  const m = S(0xffffff, 0.75, 0, { vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uCam: camX, uT: clock });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uCam,uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 o=instanceMatrix[3].xyz; float sc=instanceMatrix[1][1];
        float nx=mod(o.x-uCam+${L / 2}.,${L}.)+uCam-${L / 2}.;
        float an=fract(sin(dot(o.xz,vec2(12.9,78.2)))*43758.5)*6.283;
        transformed.xz=mat2(cos(an),-sin(an),sin(an),cos(an))*transformed.xz;
        float wind=sin(uT*1.6+nx*.5+o.z*.3)*.05+sin(uT*3.1+nx*1.7)*.02;
        transformed.x+=wind*position.y*position.y*9.;
        float site=step(${GAP * 1.5}.,nx)*step(o.z,-8.)*(1.-step(18.5,abs(mod(nx+${GAP / 2}.,${GAP}.)-${GAP / 2}.)));
        transformed*=1.-site;
        transformed.x+=(nx-o.x)/sc;`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); // back faces keep the sunlit normal
  };
  const o = new THREE.InstancedMesh(g, m, N), M = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const near = i % 5 < 2, t = rnd(), z = near ? 3.75 + t * 7 : -3.75 - t * t * 24, s = 0.75 + rnd() * 0.8;
    M.makeScale(s, s, s).setPosition(rnd() * L, 0, z); o.setMatrixAt(i, M);
    o.setColorAt(i, c.setHSL(0.2 + rnd() * 0.07, 0.48 + rnd() * 0.2, 0.13 + rnd() * 0.12));
  }
  o.frustumCulled = false; o.receiveShadow = true; scene.add(o); grass = o;
}

// ---------- shared site parts ----------
const fence = (x, w, z) => {
  const k = new Kit();
  for (let i = 0; i <= w / 2.5; i++) k.box(mat.fence, 0.06, 2.1, 0.06, -w / 2 + i * 2.5, 1.05, 0);
  for (let i = 0; i <= w / 0.1; i++) k.box(mat.fence, 0.008, 1.95, 0.008, -w / 2 + i * 0.1, 1.02, 0);
  for (let i = 0; i < 9; i++) k.box(mat.fence, w, 0.01, 0.01, 0, 0.1 + i * 0.235, 0.01);
  k.build(x, 0, z, false);
};
const lattice = (k, m, h, base, top, t, n = 8) => {
  const w = (y) => base + (top - base) * Math.min(1, y / (h * 0.72));
  for (let i = 0; i < n; i++) {
    const y0 = (h * i) / n, y1 = (h * (i + 1)) / n, a = w(y0) / 2, b = w(y1) / 2;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.bar(m, V(sx * a, y0, sz * a), V(sx * b, y1, sz * b), t * 1.5);
    for (const s of [1, -1]) {
      k.bar(m, V(-a, y0, s * a), V(b, y1, s * b), t).bar(m, V(a, y0, s * a), V(-b, y1, s * b), t);
      k.bar(m, V(s * a, y0, -a), V(s * b, y1, b), t).bar(m, V(s * a, y0, a), V(s * b, y1, -b), t);
      k.bar(m, V(-b, y1, s * b), V(b, y1, s * b), t);
    }
  }
};

// ---------- stop 1: solar field and wind turbines ----------
const rotors = [];
{
  const cell = paint(512, 1024, (c, w, h) => {
    c.fillStyle = '#c3c8ca'; c.fillRect(0, 0, w, h); c.fillStyle = '#0a1424'; c.fillRect(12, 12, w - 24, h - 24);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) {
      const x = 18 + i * 79.5, y = 18 + j * 82.6; c.fillStyle = `hsl(217 48% ${9 + ((i * 7 + j * 5) % 4)}%)`; c.fillRect(x, y, 76, 79);
      c.fillStyle = 'rgba(190,205,220,.33)'; for (let b = 1; b < 6; b++) c.fillRect(x + b * 12.6, y, 1, 79);
    }
  });
  cell.wrapS = cell.wrapT = THREE.RepeatWrapping;
  const pv = new THREE.MeshPhysicalMaterial({ map: cell, roughness: 0.32, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 });
  const k = new Kit(), tilt = 0.44;
  for (let r = 0; r < 6; r++) for (let t = 0; t < 4; t++) {
    const x = -17.1 + t * 11.4, z = -11 - r * 7.6, g = new THREE.BoxGeometry(11.2, 0.04, 4.5), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 10, uv.getY(i) * 2);
    k.geo(pv, g, x, 1.65, z, tilt);
    for (let p = -2; p < 3; p++) k.box(mat.galv, 0.09, 2.5, 0.09, x + p * 2.3, 1.1, z - 0.9).box(mat.galv, 0.09, 1.2, 0.09, x + p * 2.3, 0.55, z + 1.2).box(mat.galv, 0.06, 0.1, 4.2, x + p * 2.3, 1.57, z, tilt);
    for (const s of [-1, 1]) k.box(mat.galv, 11.2, 0.07, 0.05, x, 1.58 - s * 0.55, z + s * 1.2, tilt);
  }
  k.round(mat.off, 1.6, 1.9, 0.9, 0.03, 13, 1.05, -8.3).box(mat.conc, 2, 0.16, 1.2, 13, 0.08, -8.3).box(mat.dark, 0.012, 1.7, 0.01, 13, 1.05, -7.845);
  k.build(GAP, 0, 0);
  // turbine, 85 m to the hub
  const shape = new THREE.Shape(); shape.moveTo(-0.9, 0); shape.lineTo(0.9, 0); shape.bezierCurveTo(1.5, 5, 2.1, 8, 2, 11); shape.lineTo(0.15, 52); shape.lineTo(-0.1, 52); shape.lineTo(-0.9, 11); shape.closePath();
  const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.25, bevelSegments: 3 });
  const far = S(0xe4e9ec, 0.5);
  for (const [x, z, s, a] of [[-70, -520, 1, 0.3], [60, -430, 1, 1.2], [150, -560, 1, 2.2], [260, -470, 1, 0.7], [-190, -600, 1, 1.9]]) {
    const g = new THREE.Group(); g.position.set(GAP + x, -4, z); g.scale.setScalar(s);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.6, 88, 32), far); tower.position.y = 44;
    const nac = new THREE.Mesh(new RoundedBoxGeometry(4, 4.2, 12, 4, 1), far); nac.position.set(0, 89, 0);
    const r = new THREE.Group(); r.position.set(0, 89, 7.5); r.rotation.z = a;
    const hub = new THREE.Mesh(new THREE.SphereGeometry(2, 24, 16), far); r.add(hub);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(blade, far); b.rotation.order = 'ZXY'; b.rotation.set(0, 0.25, (i * Math.PI * 2) / 3); r.add(b); }
    g.add(tower, nac, r); scene.add(g); rotors.push(r);
  }
}

// ---------- stop 2: battery storage ----------
{
  const front = paint(2048, 1024, (c, w, h) => {
    c.fillStyle = '#e7e9e8'; c.fillRect(0, 0, w, h);
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.85, 'rgba(60,50,35,.03)'); g.addColorStop(1, 'rgba(60,50,35,.22)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      const x = 24 + i * 334, dw = 326; c.strokeStyle = '#30373a'; c.lineWidth = 5; c.strokeRect(x, 50, dw, h - 96);
      c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2; c.strokeRect(x + 6, 56, dw - 12, h - 108);
      c.fillStyle = '#2b3134'; for (const y of [130, 480, 850]) c.fillRect(x + 4, y, 10, 54);
      if (i < 5) for (let v = 0; v < 20; v++) { c.fillStyle = '#51595c'; c.fillRect(x + 60, 640 + v * 13, dw - 120, 7); c.fillStyle = '#fafafa'; c.fillRect(x + 60, 647 + v * 13, dw - 120, 2); }
      c.fillStyle = '#efb60a'; c.beginPath(); c.moveTo(x + dw / 2, 210); c.lineTo(x + dw / 2 + 32, 264); c.lineTo(x + dw / 2 - 32, 264); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.moveTo(x + dw / 2 + 5, 222); c.lineTo(x + dw / 2 - 8, 243); c.lineTo(x + dw / 2, 243); c.lineTo(x + dw / 2 - 5, 258); c.lineTo(x + dw / 2 + 9, 237); c.lineTo(x + dw / 2 + 1, 237); c.fill();
    }
  });
  const fm = S(0xffffff, 0.42, 0.05, { map: front });
  const k = new Kit();
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
    const x = -13.2 + i * 7.2 + r * 1.5, z = -13.5 - r * 6.2;
    k.box(mat.conc, 6.4, 0.3, 2.8, x, 0.15, z).round(mat.white, 6.06, 2.75, 2.44, 0.05, x, 1.72, z);
    k.geo(fm, new THREE.PlaneGeometry(5.96, 2.66), x, 1.72, z + 1.226);
    k.box(mat.off, 6.1, 0.1, 2.48, x, 3.08, z).box(mat.grey, 6.08, 0.14, 2.46, x, 0.38, z);
    for (const s of [-3, 3]) for (const q of [-1.2, 1.2]) k.box(mat.grey, 0.16, 2.75, 0.16, x + s, 1.72, z + q);
    for (let d = 0; d < 6; d++) k.round(mat.dark, 0.035, 0.26, 0.06, 0.012, x - 2.12 + d * 0.97, 1.78, z + 1.27);
    for (let f = 0; f < 3; f++) {
      const fx = x - 1.9 + f * 1.9; k.round(mat.off, 1.6, 0.42, 1.7, 0.04, fx, 3.33, z).cyl(mat.dark, 0.56, 0.56, 0.03, fx, 3.55, z).geo(mat.grey, new THREE.TorusGeometry(0.57, 0.035, 8, 32), fx, 3.56, z, Math.PI / 2);
      for (let a = 0; a < 6; a++) k.box(mat.grey, 1.12, 0.012, 0.012, fx, 3.575, z, 0, (a * Math.PI) / 6);
    }
    k.box(mat.galv, 0.5, 0.12, 2.4, x + 3.6, 0.36, z);
  }
  // power conversion skid and control cabinet
  k.box(mat.conc, 3, 0.25, 2.4, 14.9, 0.12, -13.4).round(mat.tank, 2.4, 2.1, 1.7, 0.04, 14.9, 1.3, -13.4);
  for (let i = 0; i < 14; i++) k.box(mat.dark, 0.9, 0.03, 0.02, 14.4, 0.7 + i * 0.07, -12.54, -0.4);
  k.box(mat.dark, 0.012, 1.9, 0.01, 15, 1.3, -12.545).round(mat.dark, 0.04, 0.22, 0.05, 0.01, 15.15, 1.35, -12.52).box(mat.yellow, 0.26, 0.2, 0.01, 15.6, 1.8, -12.545);
  k.build(GAP * 2, 0, 0); fence(GAP * 2, 36, -26);
}

// ---------- power lines in the distance ----------
{
  const p = new Kit(); lattice(p, mat.galv, 42, 7, 1.6, 0.16, 10);
  const arms = []; for (const [y, w] of [[26, 13], [32, 10], [38, 7.5]]) for (const s of [-1, 1]) {
    const e = V((s * w) / 2, y, 0); for (const q of [-0.8, 0.8]) p.bar(mat.galv, V(s * 0.8, y, q), e, 0.16).bar(mat.galv, V(s * 0.8, y + 2.2, q), e, 0.13);
    p.cyl(mat.dark, 0.13, 0.13, 2.4, e.x, y - 1.2, 0); arms.push([e.x, y - 2.4]);
  }
  const src = p.build(0, 0, 0, false); scene.remove(src);
  const spots = [[-230, -210], [-40, -150], [150, -190], [350, -260]].map(([x, z]) => { const g = src.clone(); g.position.set(GAP * 3 + x, -1, z); g.rotation.y = 1.45; scene.add(g); return g.position; });
  const cable = S(0x2a3033, 0.6);
  for (let i = 0; i < spots.length - 1; i++) for (const [ax, ay] of arms) {
    const a = V(spots[i].x + ax * Math.cos(1.45), ay - 1, spots[i].z - ax * Math.sin(1.45)), b = V(spots[i + 1].x + ax * Math.cos(1.45), ay - 1, spots[i + 1].z - ax * Math.sin(1.45));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, a.clone().add(b).multiplyScalar(0.5).setY(ay - 12), b), 40, 0.05, 4), cable));
  }
}

// ---------- stop 3: workshop ----------
{
  const clad = (w, h) => { const n = ironNor?.clone(); if (n) { n.repeat.set(w / 2.4, h / 2.4); n.rotation = 0; n.needsUpdate = true; } return S(0x3a454c, 0.5, 0.35, { normalMap: n }); };
  const ribs = paint(256, 32, (c) => { for (let x = 0; x < 256; x++) { const v = Math.pow(Math.max(0, Math.sin((x / 32) * Math.PI)), 0.5); c.fillStyle = `rgb(${v * 255},${v * 255},${v * 255})`; c.fillRect(x, 0, 1, 32); } }, false);
  ribs.wrapS = ribs.wrapT = THREE.RepeatWrapping;
  const wall = (w) => { const b = ribs.clone(); b.repeat.set(w / 1.6, 1); b.needsUpdate = true; return S(0x46525a, 0.48, 0.4, { bumpMap: b, bumpScale: 6 }); };
  const k = new Kit(), z0 = -10.5, W = 22, H = 6.6, D = 13, dw = 9, dh = 4.4;
  const side = (W - dw) / 2, wm = wall(side), tm = wall(dw);
  for (const s of [-1, 1]) k.box(wm, side, H, 0.18, s * (dw / 2 + side / 2), H / 2, z0).box(mat.grey, 0.18, H, D, (s * W) / 2, H / 2, z0 - D / 2).box(mat.dark, 0.2, dh, 0.3, s * (dw / 2 + 0.1), dh / 2, z0 + 0.02);
  k.box(tm, dw, H - dh, 0.18, 0, dh + (H - dh) / 2, z0).box(mat.grey, W, H, 0.18, 0, H / 2, z0 - D).box(mat.dark, W + 0.5, 0.3, D + 0.5, 0, H + 0.1, z0 - D / 2).box(mat.dark, W + 0.4, 0.42, 0.16, 0, H - 0.05, z0 + 0.16);
  k.box(mat.off, dw, 0.5, 0.4, 0, dh + 0.02, z0 + 0.12).box(mat.conc, W, 0.06, D, 0, 0.03, z0 - D / 2).box(mat.conc, dw + 1, 0.05, 6, 0, 0.03, z0 + 3);
  for (let i = 0; i < 3; i++) k.box(mat.lamp, 7, 0.05, 0.16, 0, 5.4, z0 - 2.5 - i * 3.4);
  k.box(mat.off, W - 0.6, H - 0.2, 0.05, 0, H / 2, z0 - D + 0.15);
  // window and personnel door
  k.box(mat.glass, 3.2, 1.2, 0.05, 7.6, 2.3, z0 + 0.1).box(mat.off, 3.4, 0.08, 0.1, 7.6, 2.94, z0 + 0.12).box(mat.off, 3.4, 0.08, 0.1, 7.6, 1.66, z0 + 0.12).box(mat.off, 0.06, 1.3, 0.1, 7.6, 2.3, z0 + 0.12);
  k.box(mat.blue, 1, 2.1, 0.06, -7, 1.08, z0 + 0.11).box(mat.galv, 0.05, 0.2, 0.08, -6.62, 1.1, z0 + 0.16);
  // benches, screens, racks
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = -2.4 + i * 4.6, z = z0 - 2.6 - j * 3.6; k.box(mat.wood, 3.4, 0.06, 1.1, x, 0.95, z);
    for (const s of [-1.6, 1.6]) for (const q of [-0.48, 0.48]) k.box(mat.blue, 0.07, 0.92, 0.07, x + s, 0.46, z + q);
    k.box(mat.blue, 3.4, 0.08, 0.06, x, 1.75, z - 0.5).box(mat.blue, 0.06, 1.7, 0.06, x - 1.65, 1.4, z - 0.5).box(mat.blue, 0.06, 1.7, 0.06, x + 1.65, 1.4, z - 0.5).box(mat.lamp, 2.6, 0.03, 0.1, x, 2.2, z - 0.3).box(mat.off, 3.4, 0.05, 0.35, x, 1.55, z - 0.4);
    k.round(mat.dark, 0.62, 0.42, 0.24, 0.02, x - 0.95, 1.2, z - 0.15).box(mat.screen, 0.36, 0.26, 0.01, x - 1.03, 1.22, z - 0.025).box(mat.board, 0.6, 0.02, 0.4, x + 0.1, 1, z + 0.15).box(mat.dark, 0.12, 0.05, 0.12, x + 0.02, 1.03, z + 0.12).box(mat.copper, 0.1, 0.09, 0.1, x + 0.26, 1.04, z + 0.2).round(mat.grey, 0.5, 0.3, 0.36, 0.02, x + 1, 1.13, z - 0.1);
    for (let b = 0; b < 5; b++) k.box([mat.yellow, mat.blue, mat.off][b % 3], 0.4, 0.2, 0.24, x - 1.2 + b * 0.55, 1.68, z - 0.4);
  }
  for (let s = 0; s < 4; s++) { k.box(mat.blue, 8, 0.06, 0.8, 0, 0.6 + s * 1.1, z0 - D + 0.8); for (let b = 0; b < 11; b++) k.box([mat.off, mat.wood, mat.grey, mat.yellow][(b * 3 + s) % 4], 0.5, 0.45 + (b % 3) * 0.1, 0.6, -3.6 + b * 0.72, 0.9 + s * 1.1, z0 - D + 0.8); }
  k.build(END, 0, 0);
  // sign above the door
  const img = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = wordmarkWhite; });
  const t = paint(1024, 128, (c) => { c.fillStyle = '#1b2529'; c.fillRect(0, 0, 1024, 128); if (img) c.drawImage(img, 152, 25, 720, 78); });
  const sg = new THREE.Mesh(new THREE.BoxGeometry(8, 1, 0.1), S(0xffffff, 0.5, 0, { map: t })); sg.position.set(END, 5.65, z0 + 0.2); sg.castShadow = true; scene.add(sg);
  for (const x of [-2.5, 2.5]) { const l = new THREE.PointLight(0xffedd0, 60, 16, 1.8); l.position.set(END + x, 4.8, z0 - 4); scene.add(l); }
}

// ---------- stop 4: electric cars and commercial vehicles ----------
// Lofted vehicle body: a side profile swept with a width function, plus painted side and top skins.
const makeBody = ({ segs, half, y0, X0, L, HT, ZW, R, side, top }) => {
  const path = new THREE.CurvePath(); segs.forEach((s) => { const q = s.map(([x, y]) => V(x, y, 0)); path.add(q.length === 2 ? new THREE.LineCurve3(...q) : new THREE.QuadraticBezierCurve3(...q)); });
  const nS = 130, nY = 22, nC = 7, nT = 12, ring = nY * 2 + nC * 2 + nT + 1, prof = path.getSpacedPoints(nS), total = path.getLength(), pos = [];
  prof.forEach((p) => {
    const h = Math.max(p.y, y0 + 0.002), r = Math.min(R, (h - y0) * 0.45), wc = half(p.x, h - r), a = [];
    for (let j = 0; j < nY; j++) { const y = y0 + ((h - r - y0) * j) / nY; a.push([half(p.x, y), y]); }
    for (let j = 0; j < nC; j++) { const t = (j / nC) * Math.PI / 2; a.push([wc - r + r * Math.cos(t), h - r + r * Math.sin(t)]); }
    const b = a.map(([z, y]) => [-z, y]).reverse(), roof = [];
    for (let j = 0; j <= nT; j++) { const q = 1 - (2 * j) / nT; roof.push([(wc - r) * q, h + 0.03 * Math.min(1, h - y0) * (1 - q * q)]); }
    [...a, ...roof, ...b].forEach(([z, y]) => pos.push(p.x, y, z));
  });
  const idx = []; for (let i = 0; i < nS; i++) for (let j = 0; j < ring - 1; j++) { const a = i * ring + j, b = a + ring; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g0 = new THREE.BufferGeometry(); g0.setIndex(idx); g0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g0.computeVertexNormals();
  const n = g0.attributes.normal, cut = nY + 3, g = new THREE.Group(), mats = [];
  const sx = (x) => ((x - X0) / L) * 2048, sy = (y) => 1024 - (y / HT) * 1024, PX = 2048 / L, PY = 1024 / HT, tx = (s) => (s / total) * 2048, zz = (z) => ((z + ZW) / (2 * ZW)) * 512;
  const at = (x, y) => { let b = 0, q = 1e9; prof.forEach((p, i) => { const e = (p.x - x) ** 2 + (p.y - y) ** 2; if (e < q) { q = e; b = i; } }); return tx((b / nS) * total); };
  const poly = (c, pts, r) => { c.beginPath(); pts.forEach((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], z = pts[(i + 1) % pts.length]; if (!i) c.moveTo((a[0] + p[0]) / 2, (a[1] + p[1]) / 2); c.arcTo(p[0], p[1], (p[0] + z[0]) / 2, (p[1] + z[1]) / 2, r); }); c.closePath(); };
  const P = (c, pts, r = 12) => poly(c, pts.map(([x, y]) => [sx(x), sy(y)]), r), B = (c, s0, s1, w0, w1, r = 18) => poly(c, [[s0, zz(-w0)], [s1, zz(-w1)], [s1, zz(w1)], [s0, zz(w0)]], r);
  const arch = (c, k, x, y, r) => { for (const [e, f, s] of [[0.045, '#1d2123', 'rgb(0,190,0)'], [0, '#050606', 'rgb(0,255,0)']]) { c.fillStyle = k(f, s); c.beginPath(); c.ellipse(sx(x), sy(y), (r + e) * PX, (r + e) * PY, 0, 0, 7); c.fill(); } };
  const tools = { sx, sy, zz, at, P, B, arch, PX };
  for (const [test, uv, draw, h] of [
    [(j) => j < cut || j >= ring - 1 - cut, (v) => [(pos[v * 3] - X0) / L, pos[v * 3 + 1] / HT], side, 1024],
    [(j) => j >= cut && j < ring - 1 - cut, (v) => [Math.floor(v / ring) / nS, 0.5 - pos[v * 3 + 2] / (2 * ZW)], top, 512]]) {
    const A = [], N = [], U = [];
    for (let i = 0; i < nS; i++) for (let j = 0; j < ring - 1; j++) if (test(j)) { const a = i * ring + j, b = a + ring; for (const v of [a, b, a + 1, b, b + 1, a + 1]) { A.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N.push(n.getX(v), n.getY(v), n.getZ(v)); U.push(...uv(v)); } }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    const map = paint(2048, h, (c) => draw(c, (f) => f, tools)), rm = paint(2048, h, (c) => draw(c, (_, s) => s || 'rgb(0,85,40)', tools), false);
    const m = new THREE.MeshPhysicalMaterial({ map, roughnessMap: rm, metalnessMap: rm, roughness: 1, metalness: 1, clearcoat: 0.9, clearcoatRoughness: 0.05, side: THREE.DoubleSide });
    const o = new THREE.Mesh(q, m); o.castShadow = o.receiveShadow = true; g.add(o); mats.push(m);
  }
  return { g, mats };
};
const xrayMats = []; let xrayNow = 0;
const setXray = (x) => { // 0 = painted body, 1 = see-through body that shows the battery
  if (x === xrayNow) return; const flip = x > 0 !== xrayNow > 0; xrayNow = x;
  for (const m of xrayMats) { m.opacity = 1 - 0.86 * x; if (flip) { m.transparent = x > 0; m.depthWrite = x === 0; m.needsUpdate = true; } }
};
{
  const X = GAP * 4, GL = 'rgb(0,10,20)', PL = 'rgb(0,190,0)';
  const cm = concMap?.clone(); if (cm) { cm.repeat.set(9, 6); cm.needsUpdate = true; }
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(36, 24).rotateX(-Math.PI / 2), S(0xa9a9a4, 0.92, 0, cm ? { map: cm } : {})); apron.position.set(X, 0.025, -20); apron.receiveShadow = true; scene.add(apron);
  const orange = S(0xff6a00, 0.45, 0, { emissive: 0xff5a00, emissiveIntensity: 0.25 }), cell = S(0x35b873, 0.35, 0.3, { emissive: 0x1f9c5a, emissiveIntensity: 0.35 });
  const cable = (k, pts, r = 0.022, m = orange) => k.geo(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), 32, r, 8));
  const pack = (k, x, y, z, l, w, nx, nz, h = 0.12) => {
    k.round(mat.alu, l, 0.05, w, 0.02, x, y, z);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.round(cell, l / nx - 0.035, h, w / nz - 0.035, 0.012, x - l / 2 + (l / nx) * (i + 0.5), y + 0.03 + h / 2, z - w / 2 + (w / nz) * (j + 0.5));
    k.round(mat.dark, 0.2, h + 0.03, 0.34, 0.02, x + l / 2 + 0.11, y + 0.02 + h / 2, z);
    for (const s of [-0.07, 0.07]) cable(k, [[x - l / 2 + 0.1, y + h + 0.05, z + s], [x, y + h + 0.06, z + s], [x + l / 2 + 0.05, y + h + 0.05, z + s]], 0.014);
  };
  const wheel = (g, x, r, z, w) => {
    const s = Math.sign(z), q = new THREE.Group(); q.position.set(x, r, z);
    const t = new THREE.Mesh(new THREE.LatheGeometry([[0.66, -0.5], [0.92, -0.52], [0.985, -0.42], [1, -0.25], [1, 0.25], [0.985, 0.42], [0.92, 0.52], [0.66, 0.5]].map(([a, b]) => new THREE.Vector2(a * r, b * w)), 48).rotateX(Math.PI / 2), mat.rubber); t.castShadow = true;
    const sh = new THREE.Shape(); sh.absarc(0, 0, r * 0.69, 0, Math.PI * 2); for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5, h = new THREE.Path(); h.absarc(0, 0, r * 0.58, a + 0.2, a + 1.02, false); h.absarc(0, 0, r * 0.24, a + 0.85, a + 0.38, true); h.closePath(); sh.holes.push(h); }
    const rim = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 24 }), mat.alu); rim.position.z = s > 0 ? w * 0.36 : -w * 0.36 - 0.02;
    q.add(t, rim, new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w * 0.4, 32).rotateX(Math.PI / 2), mat.dark)); g.add(q);
  };
  const lens = new THREE.MeshPhysicalMaterial({ color: 0xe6eef2, roughness: 0.05, metalness: 0.2, clearcoat: 1, emissive: 0xffffff, emissiveIntensity: 0.6 });

  // private car
  const COL = '#2b5f8c', car = makeBody({
    y0: 0.27, X0: -2.16, L: 4.32, HT: 1.7, ZW: 1, R: 0.1,
    segs: [[[-2.06, 0.27], [-2.15, 0.62]], [[-2.15, 0.62], [-2.17, 0.95], [-2.03, 1.06]], [[-2.03, 1.06], [-1.8, 1.3], [-1.5, 1.46]], [[-1.5, 1.46], [-1.0, 1.6], [-0.2, 1.57]], [[-0.2, 1.57], [0.35, 1.54], [0.72, 1.3]], [[0.72, 1.3], [1.0, 1.1], [1.25, 1.0]], [[1.25, 1.0], [1.8, 0.93], [2.02, 0.77]], [[2.02, 0.77], [2.15, 0.66], [2.15, 0.52]], [[2.15, 0.52], [2.08, 0.27]]],
    half: (x, y) => {
      const f = THREE.MathUtils.clamp((x - 1.15) / 1, 0, 1), r = THREE.MathUtils.clamp((-1.35 - x) / 0.8, 0, 1); let w = 0.92 - 0.27 * f ** 3 - 0.2 * r ** 3;
      w -= 0.33 * Math.max(0, (y - 0.96) / 0.62) ** 1.15; w -= 0.05 * Math.max(0, (0.55 - y) / 0.28) ** 2; return w;
    },
    side: (c, k, t) => {
      c.fillStyle = k(COL); c.fillRect(0, 0, 2048, 1024); c.fillStyle = k('#1d2123', PL); c.fillRect(0, t.sy(0.4), 2048, 400);
      c.fillStyle = k('#111618', PL); t.P(c, [[-1.86, 1.03], [-1.42, 1.42], [-0.9, 1.5], [0.2, 1.48], [0.66, 1.25], [1.02, 1.03]], 30); c.fill();
      c.fillStyle = k('#22323b', GL); t.P(c, [[-1.62, 1.06], [-1.32, 1.38], [-0.92, 1.45], [-0.36, 1.45], [-0.36, 1.06]], 16); c.fill(); t.P(c, [[-0.28, 1.06], [-0.28, 1.45], [0.16, 1.43], [0.6, 1.21], [0.86, 1.06]], 16); c.fill();
      c.strokeStyle = k('#142f47', PL); c.lineWidth = 4; t.P(c, [[-0.32, 0.42], [-0.32, 1.02], [1.0, 1.02], [0.98, 0.62], [0.9, 0.42]], 26); c.stroke(); t.P(c, [[-0.32, 0.42], [-0.32, 1.02], [-1.5, 1.02], [-1.42, 0.86], [-0.92, 0.42]], 26); c.stroke();
      c.strokeStyle = k('rgba(255,255,255,.16)'); c.beginPath(); c.moveTo(t.sx(-1.95), t.sy(0.93)); c.lineTo(t.sx(1.75), t.sy(0.86)); c.stroke();
      c.fillStyle = k('#1b3a55', PL); c.fillRect(t.sx(-0.22), t.sy(0.9), 95, 12); c.fillRect(t.sx(-1.36), t.sy(0.9), 95, 12);
      c.strokeStyle = k('#142f47', PL); c.lineWidth = 3; c.strokeRect(t.sx(-1.78), t.sy(0.94), 78, 80); // charge port
      c.fillStyle = k('#a01818', GL); t.P(c, [[-2.16, 0.86], [-2.16, 0.96], [-1.88, 0.95], [-1.95, 0.88]], 6); c.fill();
      for (const x of [-1.32, 1.36]) t.arch(c, k, x, 0.34, 0.375);
    },
    top: (c, k, t) => {
      c.fillStyle = k(COL); c.fillRect(0, 0, 2048, 512); c.fillStyle = k('#1d2123', PL); c.fillRect(0, 0, t.at(-2.13, 0.5), 512); c.fillRect(t.at(2.14, 0.45), 0, 400, 512);
      c.fillStyle = k('#1a272e', GL); t.B(c, t.at(-1.96, 1.13), t.at(-1.5, 1.46), 0.62, 0.56); c.fill(); t.B(c, t.at(-1.25, 1.53), t.at(0.05, 1.56), 0.52, 0.52); c.fill(); t.B(c, t.at(0.28, 1.5), t.at(1.12, 1.05), 0.56, 0.74); c.fill();
      c.strokeStyle = k('#142f47', PL); c.lineWidth = 4; t.B(c, t.at(1.2, 1.02), t.at(1.98, 0.82), 0.8, 0.62, 30); c.stroke();
      c.fillStyle = k('#a01818', GL); t.B(c, t.at(-2.15, 0.84), t.at(-2.13, 0.93), 0.8, 0.8, 4); c.fill(); c.fillStyle = k('#1d2123', PL); t.B(c, t.at(2.13, 0.62), t.at(2.15, 0.52), 0.46, 0.46, 6); c.fill();
    },
  });
  {
    const k = new Kit(); pack(k, -0.05, 0.31, 0, 1.75, 1.24, 6, 2);
    k.cyl(mat.alu, 0.15, 0.15, 0.5, -1.32, 0.36, 0, Math.PI / 2).cyl(mat.alu, 0.06, 0.06, 1.4, -1.32, 0.34, 0, Math.PI / 2).round(mat.alu, 0.5, 0.18, 0.6, 0.03, 1.3, 0.62, 0);
    cable(k, [[-0.95, 0.42, 0.1], [-1.15, 0.5, 0.1], [-1.32, 0.48, 0.05]]); cable(k, [[1.05, 0.4, 0], [1.2, 0.48, 0], [1.3, 0.56, 0]]); cable(k, [[-0.9, 0.42, -0.3], [-1.3, 0.62, 0.3], [-1.68, 0.86, 0.72]]);
    for (const s of [-1, 1]) { const e = new THREE.SphereGeometry(1, 20, 12); e.scale(0.2, 0.055, 0.09); k.geo(lens, e, 1.93, 0.77, s * 0.72, 0, s * 0.6, -0.3); k.round(mat.dark, 0.13, 0.11, 0.18, 0.035, 0.72, 1.12, s * 0.99); }
    car.g.add(k.build()); for (const x of [-1.32, 1.36]) for (const s of [-1, 1]) wheel(car.g, x, 0.34, s * (x > 0 ? 0.785 : 0.79), 0.21);
  }
  car.g.position.set(X + 9, 0.03, -10.4); car.g.rotation.y = -0.42; scene.add(car.g); xrayMats.push(...car.mats);

  // commercial vehicle: electric box truck
  const cab = makeBody({
    y0: 0.5, X0: 1.28, L: 1.92, HT: 2.8, ZW: 1.12, R: 0.12,
    segs: [[[1.34, 0.5], [1.32, 2.2]], [[1.32, 2.2], [1.33, 2.5], [1.6, 2.53]], [[1.6, 2.53], [2.1, 2.58], [2.5, 2.52]], [[2.5, 2.52], [2.72, 2.48], [2.8, 2.28]], [[2.8, 2.28], [2.98, 1.85], [3.08, 1.42]], [[3.08, 1.42], [3.18, 1.1], [3.17, 0.8]], [[3.17, 0.8], [3.12, 0.5]]],
    half: (x, y) => 1.05 - 0.2 * THREE.MathUtils.clamp((x - 2.45) / 0.72, 0, 1) ** 3 - 0.08 * Math.max(0, (y - 1.4) / 1.1) ** 1.3,
    side: (c, k, t) => {
      c.fillStyle = k('#e8ecec'); c.fillRect(0, 0, 2048, 1024); c.fillStyle = k('#1d2123', PL); c.fillRect(0, t.sy(0.72), 2048, 400);
      c.fillStyle = k('#111618', PL); t.P(c, [[1.66, 1.36], [1.66, 2.26], [2.66, 2.26], [2.98, 1.42], [2.98, 1.36]], 40); c.fill(); c.fillStyle = k('#22323b', GL); t.P(c, [[1.71, 1.42], [1.71, 2.2], [2.6, 2.2], [2.86, 1.42]], 34); c.fill();
      c.strokeStyle = k('#6d7678', PL); c.lineWidth = 6; t.P(c, [[1.6, 0.76], [1.6, 2.34], [2.72, 2.34], [3.02, 1.42], [3.0, 0.76]], 40); c.stroke(); c.fillStyle = k('#1d2123', PL); c.fillRect(t.sx(1.7), t.sy(1.2), 190, 26);
      c.fillStyle = k('#2e8b57'); c.fillRect(0, t.sy(0.98), 2048, 40); t.arch(c, k, 2.3, 0.42, 0.47);
    },
    top: (c, k, t) => {
      c.fillStyle = k('#e8ecec'); c.fillRect(0, 0, 2048, 512); c.fillStyle = k('#111618', PL); t.B(c, t.at(2.8, 2.3), t.at(3.08, 1.38), 0.86, 0.96, 26); c.fill(); c.fillStyle = k('#1a272e', GL); t.B(c, t.at(2.82, 2.24), t.at(3.06, 1.46), 0.82, 0.92, 22); c.fill();
      c.fillStyle = k('#1d2123', PL); c.fillRect(t.at(3.165, 0.76), 0, 600, 512); c.fillStyle = k('#2e8b57'); c.fillRect(t.at(3.175, 1.0), 0, 18, 512);
    },
  });
  const boxMat = new THREE.MeshPhysicalMaterial({ color: 0xe9eced, roughness: 0.4, clearcoat: 0.4 }), truck = cab.g;
  {
    const k = new Kit(), skirt = S(0x2a3033, 0.5); k.round(boxMat, 4.5, 2.35, 2.2, 0.04, -1.1, 2.12, 0).round(skirt, 2.35, 0.44, 2.02, 0.05, -0.25, 0.62, 0); xrayMats.push(skirt); const b = k.build(); truck.add(b);
    const q = new Kit(); for (const s of [-1, 1]) { q.box(mat.alu, 4.52, 0.07, 0.04, -1.1, 0.98, s * 1.09).box(mat.alu, 4.52, 0.06, 0.04, -1.1, 3.27, s * 1.09).box(mat.dark, 6, 0.16, 0.09, -0.4, 0.78, s * 0.4); for (const x of [-3.33, 1.13]) q.box(mat.alu, 0.05, 2.35, 0.05, x, 2.12, s * 1.09); q.box(mat.alu, 1.9, 0.05, 0.03, -0.3, 0.42, s * 1.02).round(mat.dark, 0.1, 0.42, 0.2, 0.04, 2.92, 1.85, s * 1.18).round(lens, 0.06, 0.13, 0.3, 0.025, 3.12, 0.95, s * 0.72); }
    q.box(mat.alu, 0.04, 2.3, 2.16, -3.36, 2.12, 0); pack(q, -0.3, 0.46, 0, 1.95, 1.75, 6, 3, 0.2); q.cyl(mat.alu, 0.2, 0.2, 0.6, -2.1, 0.5, 0, Math.PI / 2); cable(q, [[-1.25, 0.72, 0], [-1.6, 0.76, 0.05], [-2.1, 0.68, 0.05]], 0.03); cable(q, [[0.75, 0.7, 0], [1.4, 0.8, 0], [2.3, 0.9, 0]], 0.03); q.round(mat.alu, 0.6, 0.25, 0.8, 0.03, 2.4, 0.95, 0);
    truck.add(q.build()); for (const x of [-2.1, 2.3]) for (const s of [-1, 1]) wheel(truck, x, 0.42, s * 0.92, 0.27);
  }
  truck.position.set(X - 11, 0.03, -12.6); truck.rotation.y = -0.3; scene.add(truck); xrayMats.push(...cab.mats, boxMat);

  // chargers, a battery on a lift table, a tool cabinet
  const k = new Kit();
  for (const [x, z] of [[5.6, -13.6], [-5.6, -14.6]]) {
    k.box(mat.conc, 1.1, 0.14, 0.8, x, 0.09, z).round(mat.off, 0.72, 1.95, 0.5, 0.05, x, 1.12, z).round(mat.dark, 0.6, 0.9, 0.02, 0.01, x, 1.5, z + 0.25).box(mat.screen, 0.4, 0.26, 0.01, x, 1.68, z + 0.264).box(mat.green, 0.72, 0.06, 0.51, x, 0.62, z);
    for (const s of [-0.62, 0.62]) k.cyl(mat.yellow, 0.06, 0.06, 0.95, x + s, 0.5, z + 0.75).cyl(mat.dark, 0.062, 0.062, 0.14, x + s, 0.7, z + 0.75);
  }
  cable(k, [[5.95, 1.2, -13.5], [6.4, 0.5, -13], [7, 0.06, -12.3], [7.35, 0.3, -11.4], [7.86, 0.86, -10.55]], 0.024, mat.rubber); k.round(mat.dark, 0.14, 0.12, 0.2, 0.03, 7.82, 0.89, -10.48, 0, -0.42);
  const lx = 13.2, lz = -11.4; k.round(mat.blue, 2, 0.08, 1.3, 0.02, lx, 0.72, lz).round(mat.blue, 2, 0.14, 1.2, 0.03, lx, 0.18, lz); for (const s of [-0.55, 0.55]) for (const a of [-0.36, 0.36]) k.box(mat.yellow, 1.55, 0.06, 0.05, lx, 0.45, lz + s, 0, 0, a);
  pack(k, lx, 0.79, lz, 1.75, 1.2, 6, 2, 0.13); k.round(mat.blue, 0.75, 0.95, 0.5, 0.02, lx + 1.9, 0.56, lz - 0.6); for (let i = 0; i < 5; i++) k.box(mat.alu, 0.62, 0.02, 0.02, lx + 1.9, 0.26 + i * 0.17, lz - 0.34);
  k.build(X, 0, 0); fence(X, 36, -27);
}

// ---------- the service van: a lofted panel-van body with painted panel lines ----------
const van = new THREE.Group(), wheels = []; scene.add(van);
{
  const wm = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = wordmarkDark; });
  const Y0 = 0.36, X0 = -2.95, X1 = 2.95, WX = 1.95, AR = 0.46;
  const curve = new THREE.CurvePath();
  const pts = [[-2.93, Y0], [-2.95, 0.9], [-2.93, 2.25]];
  curve.add(new THREE.LineCurve3(V(-2.93, Y0, 0), V(-2.95, 0.8, 0))); curve.add(new THREE.LineCurve3(V(-2.95, 0.8, 0), V(-2.9, 2.32, 0)));
  curve.add(new THREE.QuadraticBezierCurve3(V(-2.9, 2.32, 0), V(-2.89, 2.52, 0), V(-2.68, 2.54, 0)));
  curve.add(new THREE.QuadraticBezierCurve3(V(-2.68, 2.54, 0), V(-0.8, 2.64, 0), V(0.55, 2.52, 0)));
  curve.add(new THREE.QuadraticBezierCurve3(V(0.55, 2.52, 0), V(0.95, 2.47, 0), V(1.12, 2.25, 0)));
  curve.add(new THREE.QuadraticBezierCurve3(V(1.12, 2.25, 0), V(1.52, 1.78, 0), V(1.9, 1.42, 0)));
  curve.add(new THREE.QuadraticBezierCurve3(V(1.9, 1.42, 0), V(2.45, 1.32, 0), V(2.7, 1.1, 0)));
  curve.add(new THREE.QuadraticBezierCurve3(V(2.7, 1.1, 0), V(2.9, 0.92, 0), V(2.94, 0.68, 0)));
  curve.add(new THREE.LineCurve3(V(2.94, 0.68, 0), V(2.9, Y0, 0)));
  const nS = 150, prof = curve.getSpacedPoints(nS), total = curve.getLength();
  const half = (x, y) => {
    let w = 1.0; const f = THREE.MathUtils.clamp((x - 1.7) / 1.25, 0, 1); w -= 0.3 * Math.pow(f, 3.2);
    const r = THREE.MathUtils.clamp((-2.83 - x) / 0.12, 0, 1); w -= 0.09 * r * r;
    w -= 0.12 * Math.pow(Math.max(0, (y - 1.15) / 1.4), 1.35); w -= 0.03 * Math.pow(Math.max(0, (0.75 - y) / 0.4), 2); return w;
  };
  // each ring: right side bottom to top, corner, roof, corner, left side top to bottom
  const nY = 20, nC = 8, nT = 14, ring = nY * 2 + nC * 2 + nT + 1, pos = [], info = [];
  prof.forEach((p, i) => {
    const h = Math.max(p.y, Y0 + 0.002), R = Math.min(0.15, (h - Y0) * 0.45), pt = [];
    for (let j = 0; j < nY; j++) { const y = Y0 + ((h - R - Y0) * j) / nY; pt.push([half(p.x, y), y]); }
    const wc = half(p.x, h - R); for (let j = 0; j < nC; j++) { const a = (j / nC) * Math.PI / 2; pt.push([wc - R + R * Math.cos(a), h - R + R * Math.sin(a)]); }
    const crown = 0.035 * Math.min(1, (h - Y0) / 1.2);
    for (let j = 0; j <= nT; j++) { const z = (wc - R) * (1 - (2 * j) / nT); pt.push([z, h + crown * (1 - Math.pow(z / (wc - R), 2))]); }
    for (let j = nC - 1; j >= 0; j--) { const a = (j / nC) * Math.PI / 2; pt.push([-(wc - R + R * Math.cos(a)), h - R + R * Math.sin(a)]); }
    for (let j = nY - 1; j >= 0; j--) { const y = Y0 + ((h - R - Y0) * j) / nY; pt.push([-half(p.x, y), y]); }
    pt.forEach(([z, y]) => { pos.push(p.x, y, z); info.push((i / nS) * total); });
  });
  const idx = []; for (let i = 0; i < nS; i++) for (let j = 0; j < ring - 1; j++) { const a = i * ring + j, b = a + ring; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g0 = new THREE.BufferGeometry(); g0.setIndex(idx); g0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g0.computeVertexNormals();
  const nn = g0.attributes.normal, cut = nY + 4;
  const part = (test, uvf) => {
    const P = [], N = [], U = [];
    for (let i = 0; i < nS; i++) for (let j = 0; j < ring - 1; j++) if (test(j)) for (const v of [i * ring + j, (i + 1) * ring + j, i * ring + j + 1, (i + 1) * ring + j, (i + 1) * ring + j + 1, i * ring + j + 1]) {
      P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N.push(nn.getX(v), nn.getY(v), nn.getZ(v)); U.push(...uvf(v));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
  };
  // draws colour and surface (roughness in green, metalness in blue) with the same shapes
  const skin = (w, h, draw) => ({
    map: paint(w, h, (c) => draw(c, (col) => col)),
    rm: paint(w, h, (c) => draw(c, (_, surf) => surf || 'rgb(0,95,0)'), false),
  });
  const PX = 2048 / 5.9, sx = (x) => (x - X0) * PX, sy = (y) => 1024 - (y / 2.7) * 1024;
  const GL = 'rgb(0,10,20)', PL = 'rgb(0,190,0)';
  const side = skin(2048, 1024, (c, k) => {
    c.fillStyle = k('#eef0ef'); c.fillRect(0, 0, 2048, 1024);
    const poly = (p, r = 14) => { c.beginPath(); p.forEach(([x, y], i) => { const a = p[(i + p.length - 1) % p.length], m = [(a[0] + x) / 2, (a[1] + y) / 2]; if (!i) c.moveTo(sx(m[0]), sy(m[1])); const n = p[(i + 1) % p.length]; c.arcTo(sx(x), sy(y), sx((x + n[0]) / 2), sy((y + n[1]) / 2), r); }); c.closePath(); };
    // livery band
    c.fillStyle = k('#f2b705'); poly([[-2.95, 0.98], [0.3, 0.98], [2.95, 0.8], [2.95, 0.68], [0.3, 0.8], [-2.95, 0.8]], 2); c.fill();
    // lower cladding
    c.fillStyle = k('#24292c', PL); c.fillRect(0, sy(0.6), 2048, 400); c.fillRect(sx(-2.95), sy(0.72), 120, 200);
    c.fillRect(sx(2.62), sy(0.72), 300, 300);
    // door gaps
    c.strokeStyle = k('#50575a', PL); c.lineWidth = 4; c.lineJoin = 'round';
    poly([[0.52, 0.52], [0.52, 2.3], [1.0, 2.3], [1.82, 1.46], [1.9, 1.2], [1.86, 0.52]], 26); c.stroke();
    poly([[-0.85, 0.52], [-0.85, 2.36], [0.42, 2.36], [0.42, 0.52]], 26); c.stroke();
    c.beginPath(); c.moveTo(sx(-2.78), sy(0.6)); c.lineTo(sx(-2.78), sy(2.4)); c.moveTo(sx(1.95), sy(1.3)); c.lineTo(sx(2.62), sy(1.08)); c.lineTo(sx(2.66), sy(0.72)); c.stroke();
    c.lineWidth = 6; c.beginPath(); c.moveTo(sx(-2.6), sy(1.42)); c.lineTo(sx(-0.88), sy(1.42)); c.stroke();
    c.strokeStyle = k('rgba(120,130,134,.4)'); c.lineWidth = 3; c.beginPath(); c.moveTo(0, sy(1.16)); c.lineTo(sx(2.55), sy(1.12)); c.stroke();
    // front window
    c.fillStyle = k('#15191b', PL); poly([[0.6, 1.42], [0.6, 2.12], [1.02, 2.14], [1.72, 1.45], [1.72, 1.42]], 14); c.fill();
    c.fillStyle = k('#1c272c', GL); poly([[0.65, 1.46], [0.65, 2.07], [0.99, 2.08], [1.38, 1.7], [1.38, 1.46]], 12); c.fill(); poly([[1.42, 1.46], [1.42, 1.65], [1.62, 1.46]], 4); c.fill();
    // handles, filler flap
    c.fillStyle = k('#1c2022', PL); c.fillRect(sx(0.6), sy(1.27), 62, 15); c.fillRect(sx(-0.76), sy(1.27), 62, 15);
    c.strokeStyle = k('#8d9598'); c.lineWidth = 2; c.strokeRect(sx(0.72), sy(1.02), 50, 52);
    // rear lamp
    c.fillStyle = k('#8e1717', GL); c.fillRect(0, sy(1.75), 34, 190);
    // wheel arches
    for (const x of [-1.72, WX]) { c.fillStyle = k('#24292c', PL); c.beginPath(); c.arc(sx(x), sy(0.36), (AR + 0.06) * PX, 0, 7); c.fill(); c.fillStyle = k('#060707', 'rgb(0,255,0)'); c.beginPath(); c.arc(sx(x), sy(0.36), AR * PX, 0, 7); c.fill(); }
    if (k('a', 'b') === 'a') { if (wm) c.drawImage(wm, sx(-2.62), sy(2.0), 590, 64); c.fillStyle = '#26343f'; c.font = '600 38px Barlow, sans-serif'; c.fillText('Energy storage and EV service', sx(-2.62), sy(1.61)); }
  });
  const TW = 512, tx = (s) => (s / total) * 2048;
  const at = (x, y) => { let b = 0, d = 1e9; prof.forEach((p, i) => { const q = (p.x - x) ** 2 + (p.y - y) ** 2; if (q < d) { d = q; b = i; } }); return (b / nS) * total; };
  const top = skin(2048, TW, (c, k) => {
    c.fillStyle = k('#eef0ef'); c.fillRect(0, 0, 2048, TW); const zz = (z) => ((z + 1) / 2) * TW;
    const band = (s0, s1, w0, w1, fill, r = 16) => { c.fillStyle = fill; c.beginPath(); c.moveTo(tx(s0) + r, zz(-w0)); c.lineTo(tx(s1) - r, zz(-w1)); c.quadraticCurveTo(tx(s1), zz(-w1), tx(s1), zz(-w1) + r); c.lineTo(tx(s1), zz(w1) - r); c.quadraticCurveTo(tx(s1), zz(w1), tx(s1) - r, zz(w1)); c.lineTo(tx(s0) + r, zz(w0)); c.quadraticCurveTo(tx(s0), zz(w0), tx(s0), zz(w0) - r); c.lineTo(tx(s0), zz(-w0) + r); c.quadraticCurveTo(tx(s0), zz(-w0), tx(s0) + r, zz(-w0)); c.fill(); };
    band(at(1.02, 2.38), at(1.86, 1.45), 0.76, 0.9, k('#14181a', PL)); band(at(1.1, 2.28), at(1.82, 1.49), 0.72, 0.86, k('#1a262c', GL));
    c.strokeStyle = k('#667073', PL); c.lineWidth = 3; for (const z of [-0.5, -0.17, 0.17, 0.5]) { c.strokeStyle = k('rgba(120,130,134,.45)'); c.beginPath(); c.moveTo(tx(at(-2.5, 2.54)), zz(z)); c.lineTo(tx(at(0.4, 2.53)), zz(z)); c.stroke(); }
    c.strokeStyle = k('#50575a', PL); c.beginPath(); c.moveTo(tx(at(2.68, 1.12)), zz(-0.8)); c.lineTo(tx(at(2.68, 1.12)), zz(0.8)); c.stroke();
    band(at(2.8, 1.02), at(2.93, 0.78), 0.5, 0.48, k('#14181a', PL), 8); band(at(2.94, 0.66), total, 1, 1, k('#24292c', PL), 2); band(0, at(-2.94, 0.62), 1, 1, k('#24292c', PL), 2);
    c.strokeStyle = k('#50575a', PL); c.beginPath(); c.moveTo(tx(at(-2.95, 0.7)), zz(0)); c.lineTo(tx(at(-2.9, 2.35)), zz(0)); c.stroke();
  });
  const bodyMat = ({ map, rm }) => new THREE.MeshPhysicalMaterial({ map, roughnessMap: rm, metalnessMap: rm, roughness: 1, metalness: 1, clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 1.05 });
  const sideG = part((j) => j < cut || j >= ring - 1 - cut, (v) => [(pos[v * 3] - X0) / 5.9, pos[v * 3 + 1] / 2.7]);
  const topG = part((j) => j >= cut && j < ring - 1 - cut, (v) => [info[v] / total, 0.5 - pos[v * 3 + 2] / 2]);
  for (const [g, m] of [[sideG, side], [topG, top]]) { const o = new THREE.Mesh(g, bodyMat(m)); o.castShadow = o.receiveShadow = true; o.material.side = THREE.DoubleSide; van.add(o); }
  const k = new Kit(), lens = new THREE.MeshPhysicalMaterial({ color: 0xdfe8ec, roughness: 0.06, metalness: 0.2, clearcoat: 1, emissive: 0xffffff, emissiveIntensity: 0.25 });
  k.box(mat.dark, 5.3, 0.16, 1.7, 0, 0.34, 0);
  for (const s of [-1, 1]) {
    const e = new THREE.SphereGeometry(1, 24, 16); e.scale(0.27, 0.12, 0.09); k.geo(lens, e, 2.63, 1.0, s * 0.735, 0, s * 0.62, -0.32);
    k.round(mat.dark, 0.13, 0.36, 0.2, 0.05, 1.47, 1.68, s * 1.17).box(mat.dark, 0.05, 0.05, 0.22, 1.5, 1.52, s * 1.02);
    k.box(mat.dark, 0.03, 0.03, 3.1, -1.05, 2.68, s * 0.66, 0, Math.PI / 2);
    for (const x of [-1.72, WX]) k.geo(mat.dark, new THREE.TorusGeometry(AR + 0.03, 0.035, 8, 32, Math.PI), x, 0.36, s * 0.985);
  }
  // roof rack, ladder, pipe tube, beacon
  for (const x of [-2.4, -1.05, 0.3]) k.round(mat.alu, 0.06, 0.05, 1.55, 0.015, x, 2.74, 0);
  for (const z of [0.12, 0.5]) k.round(mat.alu, 3.1, 0.07, 0.03, 0.01, -1.05, 2.81, z); for (let i = 0; i < 11; i++) k.cyl(mat.alu, 0.015, 0.015, 0.38, -2.5 + i * 0.29, 2.81, 0.31, Math.PI / 2, 0, 0, 8);
  k.cyl(mat.grey, 0.08, 0.08, 2.9, -1.05, 2.85, -0.45, 0, 0, Math.PI / 2, 20);
  const amber = S(0xe07a00, 0.2, 0, { emissive: 0xff8a00, emissiveIntensity: 0.4 }); k.round(amber, 0.16, 0.09, 0.9, 0.035, 0.55, 2.62, 0);
  const extras = k.build(); van.add(extras);
  // wheels
  const tyre = new THREE.LatheGeometry([[0.225, -0.11], [0.32, -0.118], [0.35, -0.1], [0.36, -0.06], [0.36, 0.06], [0.35, 0.1], [0.32, 0.118], [0.225, 0.11]].map(([r, y]) => new THREE.Vector2(r, y)), 48).rotateX(Math.PI / 2);
  const rim = new THREE.Shape(); rim.absarc(0, 0, 0.235, 0, Math.PI * 2);
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, h = new THREE.Path(); h.absarc(0, 0, 0.195, a + 0.2, a + 0.85, false); h.absarc(0, 0, 0.095, a + 0.72, a + 0.33, true); h.closePath(); rim.holes.push(h); }
  const rimG = new THREE.ExtrudeGeometry(rim, { depth: 0.02, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 24 });
  for (const x of [-1.72, WX]) for (const s of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(x, 0.36, s * 0.89);
    const a = new THREE.Mesh(tyre, mat.rubber), b = new THREE.Mesh(rimG, mat.alu), d = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 32).rotateX(Math.PI / 2), mat.dark), c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.05, 20).rotateX(Math.PI / 2), mat.dark);
    b.position.z = s > 0 ? 0.07 : -0.09; c.position.z = s * 0.1; w.add(a, b, c, d); a.castShadow = true; van.add(w); wheels.push(w);
  }
}

// ---------- daylight by hour, and small shots for the services section ----------
const night = new THREE.PointLight(0xffdfb0, 0, 40, 1.6); night.position.set(GAP * 2 - 9, 4.6, -8.5); scene.add(night);
const sunNow = new THREE.Vector3();
const light = (hour) => {
  const t = THREE.MathUtils.clamp((hour - 6) / 13, 0, 1), up = Math.sin(t * Math.PI), day = Math.min(1, up * 2.4);
  const fixed = hour === 13; // the main drive keeps the light that matches the photo
  if (fixed) sunNow.copy(sunDir); else sunNow.set(Math.cos(t * Math.PI) * 0.95, 0.08 + up * 0.85, 0.35 + up * 0.35).normalize();
  sun.intensity = fixed ? 3.6 : 3.8 * Math.min(1, up * 3); sun.color.setRGB(1, 0.62 + 0.32 * day, 0.35 + 0.5 * day);
  scene.environmentIntensity = 0.04 + 0.71 * day; scene.backgroundIntensity = 0.05 + 0.95 * day; night.intensity = (1 - day) * 160;
  return { up, day };
};
const cam2 = new THREE.PerspectiveCamera(40, 1, 0.3, 1500); let turn = 0;
function smallShots() {
  const dt = Math.min(0.1, timer.getDelta()); if (!reduced) { clock.value += dt; rotors.forEach((r) => (r.rotation.z -= dt * 0.75)); }
  const live = shots.filter((s) => s.visible()); if (!live.length) return;
  const { canvas: out, get, after } = live[turn++ % live.length], { p, l, fov, hour, xray = 0 } = get(dt), A = out.width / out.height;
  const sh = Math.min(H, W / A), sw = sh * A, x = (W - sw) / 2, y = (H - sh) / 2, k = renderer.getPixelRatio(), v = light(hour);
  cam2.aspect = W / H; cam2.fov = THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(fov / 2)) * H) / sh)); cam2.updateProjectionMatrix();
  cam2.position.set(...p); cam2.lookAt(...l); camX.value = p[0]; van.visible = false; setXray(xray);
  sun.position.set(p[0], 0, -14).addScaledVector(sunNow, 60); sun.target.position.set(p[0], 0, -14);
  renderer.setScissorTest(true); renderer.setScissor(x, y, sw, sh); renderer.render(scene, cam2); renderer.setScissorTest(false);
  const c = out.getContext('2d'); c.drawImage(canvas, x * k, y * k, sw * k, sh * k, 0, 0, out.width, out.height);
  if (hour !== 13 && v.day < 1) { c.globalCompositeOperation = 'multiply'; c.fillStyle = v.up > 0.02 ? `rgba(255,190,130,${0.55 * (1 - v.day)})` : 'rgba(120,150,230,.6)'; c.fillRect(0, 0, out.width, out.height); c.globalCompositeOperation = 'source-over'; }
  after?.(c);
}

// ---------- camera and loop ----------
//            home  solar  storage  workshop  vehicles
const shot = { d: [14.5, 19, 18, 18, 17], h: [1.9, 3.3, 2.5, 2.2, 3], ty: [2.2, 2.7, 2.5, 2.7, 2.1], ox: [4.6, 5, 5, 4.5, 6] };
const mix = (a, s) => { const i = Math.min(3, Math.floor(s)), f = s - i; return a[i] + (a[i + 1] - a[i]) * f; };
let W, H;
function size() { W = canvas.clientWidth; H = canvas.clientHeight; renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = W > 800 ? 34 : 60; camera.updateProjectionMatrix(); }
size(); addEventListener('resize', size);
const mouse = { x: 0, y: 0 }; addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });
let vx = 0, mx = 0, my = 0, slow = 0.016, frames = 0, ratio = renderer.getPixelRatio(); const timer = new THREE.Timer(); timer.connect(document);
// Prepare the materials and photos before the first frame. The still picture in the page shows until then.
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
light(13); setXray(0);
await Promise.race([renderer.compileAsync(scene, camera).catch(() => {}), pause(6000)]);
for (const t of [sky, grassMap, grassNor, roadMap, roadNor, gravelMap, gravelNor, ironNor, concMap]) if (t) { renderer.initTexture(t); await pause(0); }
let started = false;
renderer.setAnimationLoop(() => {
  if (!started) { started = true; requestAnimationFrame(() => canvas.classList.add('ready')); }
  timer.update(); if (scrollY > innerHeight * 6.3) { smallShots(); return; }
  light(13); setXray(0); van.visible = true;
  const dt = Math.min(0.25, timer.getDelta()), still = reduced, goal = dwell(trip.p) * GAP, last = vx;
  vx = still ? goal : vx + (goal - vx) * (1 - Math.exp(-6 * dt)); const dx = vx - last, s = vx / GAP;
  if (!still) { clock.value += dt; mx += (mouse.x - mx) * (1 - Math.exp(-3 * dt)); my += (mouse.y - my) * (1 - Math.exp(-3 * dt)); rotors.forEach((r) => (r.rotation.z -= dt * 0.75)); }
  const lead = W > 800 ? 1.2 : 0;
  van.position.set(vx + lead, 0.03 + (still ? 0 : Math.min(0.012, Math.abs(dx) * 0.03) * Math.sin(clock.value * 30)), -1.7);
  van.rotation.z = -THREE.MathUtils.clamp(dx * 0.012, -0.018, 0.018); wheels.forEach((o) => (o.rotation.z -= dx / 0.36));
  const cx = vx + mix(shot.ox, s) * (W > 800 ? 1 : 0.5); camX.value = vx;
  camera.position.set(cx + mx * 1.4, mix(shot.h, s) - my * 0.5, mix(shot.d, s)); camera.lookAt(vx + (W > 800 ? 0.4 : 0), mix(shot.ty, s) + (W > 800 ? 0 : 1.6), -6);
  sun.position.set(vx, 0, -6).addScaledVector(sunDir, 60); sun.target.position.set(vx, 0, -6);
  renderer.render(scene, camera);
  // slow device: lower the resolution, then thin out the grass
  if (dt < 0.2) slow += (dt - slow) * 0.03; if (++frames > 90 && slow > 0.03 && ratio > 0.85) { frames = 0; ratio *= 0.8; renderer.setPixelRatio(ratio); grass.count = Math.floor(grass.count * 0.7); size(); }
});
// Large screens get the sharper sky once the page has settled.
if (sky && !small && !navigator.connection?.saveData && renderer.capabilities.maxTextureSize >= 8192) {
  await pause(2500);
  const sharp = await load(file('sky-8k.jpg'), true);
  if (sharp) { renderer.initTexture(sharp); showSky(sharp); sky.dispose(); }
}
