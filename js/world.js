// Procedural 3D world inspired by the reference screenshots: a floating
// Mediterranean island village above a sea of clouds, a stone path leading to a
// curving glass-and-wood projects museum, a clock-tower post office, and Rim's
// illustrated character riding a glowing hoverboard. Everything is generated in
// code; the only image assets are Rim's character cutouts.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { projects } from './content.js';
import { drawProjectArt } from './art.js';
import * as TX from './textures.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const rng = TX.rng;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

// ---------------------------------------------------------------- layout
export const ISLAND_R = 112;
export const MUSEUM = { x: 0, z: -96, r: 34 };
export const DESTINATIONS = {
  about: { x: -48, z: -16, door: { x: -38.5, z: -16, heading: -Math.PI / 2 }, label: 'About', y: 17 },
  projects: { x: 0, z: -96, door: { x: 0, z: -56, heading: Math.PI }, label: 'Projects', y: 20 },
  contact: { x: 48, z: -20, door: { x: 38.5, z: -20, heading: Math.PI / 2 }, label: 'Contact', y: 26 },
};
const START = { x: 0, z: 46, heading: Math.PI };
const CHAR_H = 1.9, CHAR_W = CHAR_H * (166 / 445);

const PATHS = [
  { w: 10, pts: [[0, 70], [0, 48], [-2.5, 30], [2, 12], [-1, -8], [1.5, -32], [0, -60]] },
  { w: 6, pts: [[-3, 6], [-15, 0], [-27, -9], [-39, -16]] },
  { w: 6, pts: [[3, 1], [15, -5], [27, -14], [39, -20]] },
];

const FLAT = [
  { x: MUSEUM.x, z: MUSEUM.z, r: 46 },
  { x: -48, z: -16, r: 15 },
  { x: 48, z: -20, r: 15 },
  { x: 0, z: 46, r: 11 },
];

function baseH(x, z) {
  return 1.1 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.038) + 0.6 * Math.sin((x + z) * 0.07) + 0.3 * Math.cos(x * 0.15 - z * 0.11);
}
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  let h = baseH(x, z) + 0.9 + 3.2 * smooth(40, 100, Math.abs(x)) * smooth(-90, 20, z);
  for (const f of FLAT) h = lerp(0, h, smooth(f.r, f.r + 14, Math.hypot(x - f.x, z - f.z)));
  if (r > 112) h -= (r - 112) * (r - 112) * 0.07;
  return h;
}

const pathSamples = [];
const pathCurves = PATHS.map((p) => {
  const curve = new THREE.CatmullRomCurve3(p.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const n = Math.ceil(curve.getLength() / 0.8);
  const pts = curve.getSpacedPoints(n);
  pts.forEach((v) => pathSamples.push({ x: v.x, z: v.z, w: p.w }));
  return { curve, pts, w: p.w };
});
export function pathDist(x, z) {
  let best = 1e9;
  for (const s of pathSamples) {
    const d = Math.hypot(x - s.x, z - s.z) - s.w / 2;
    if (d < best) best = d;
  }
  return best;
}
const plazaDist = (x, z) => Math.min(
  Math.hypot(x - MUSEUM.x, z - MUSEUM.z) - (MUSEUM.r + 9),
  Math.hypot(x - START.x, z - START.z) - 8,
);
const pavedDist = (x, z) => Math.min(pathDist(x, z), plazaDist(x, z));

// Static batching: merge many small meshes that share a material.
class Batcher {
  constructor() { this.groups = new Map(); }
  add(geo, mat, matrix) {
    let list = this.groups.get(mat);
    if (!list) { list = []; this.groups.set(mat, list); }
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    g.morphAttributes = {};
    list.push(g);
  }
  addObject(obj) { obj.updateMatrixWorld(true); obj.traverse((o) => { if (o.isMesh) this.add(o.geometry, o.material, o.matrixWorld); }); }
  build(parent, { cast = true, receive = true } = {}) {
    for (const [mat, list] of this.groups) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = cast && !mat.transparent && !mat.userData.noShadow;
      m.receiveShadow = receive;
      parent.add(m);
    }
    this.groups.clear();
  }
}

// ------------------------------------------------------------- world
export async function createWorld({ canvas, labelsEl, isMobile = false, reducedMotion = false, lockQuality = false, onProgress = () => {}, callbacks = {} }) {
  const progress = async (p, label) => { onProgress(p, label); await nextFrame(); };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' });
  const DPR = Math.min(window.devicePixelRatio, isMobile ? 1.5 : 1.75);
  renderer.setPixelRatio(DPR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !isMobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#d3e6f7', 160, 700);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2600);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.5, 0.55, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const envMats = [];
  const std = (color, o = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, envMapIntensity: 0.3, ...o }); envMats.push(m); return m; };
  const tex = {
    stuccoW: TX.stucco('#f4ede2'), stuccoC: TX.stucco('#efdcc0'), stuccoO: TX.stucco('#e9c99c'),
    roof: TX.roofTiles(), pavers: TX.pavers(), grass: TX.grass(), trav: TX.travertine(), slats: TX.woodSlats(), floor: TX.floorTiles(),
  };
  for (const t of [tex.stuccoW, tex.stuccoC, tex.stuccoO]) t.repeat.set(0.25, 0.25);
  tex.roof.repeat.set(0.35, 0.35);
  const M = {
    wallW: std('#ffffff', { map: tex.stuccoW }), wallC: std('#ffffff', { map: tex.stuccoC }), wallO: std('#ffffff', { map: tex.stuccoO }),
    roof: std('#ffffff', { map: tex.roof, roughness: 0.7 }),
    trim: std('#efe6d6', { roughness: 0.7 }),
    door: std('#5a3a26', { roughness: 0.6 }), shutter: std('#4d7a5b', { roughness: 0.7 }), shutterB: std('#3f6f8f', { roughness: 0.7 }),
    window: std('#2d3444', { emissive: new THREE.Color('#ffbf73'), emissiveIntensity: 0.1, roughness: 0.15, metalness: 0.3 }),
    stone: std('#e0d0b6', { roughness: 0.8 }), stoneDark: std('#b8a58a', { roughness: 0.85 }),
    trav: std('#ffffff', { map: tex.trav, roughness: 0.55 }),
    rock: std('#8e8073', { flatShading: true, roughness: 1 }), rockDark: std('#6f6358', { flatShading: true, roughness: 1 }),
    cypress: std('#2f5a33', { roughness: 0.9 }), olive: std('#8ea474', { roughness: 0.9 }), leaf: std('#5d8c45', { roughness: 0.9 }),
    trunk: std('#6b4f3a'), blossomA: std('#f3a8c4', { roughness: 0.9 }), blossomB: std('#f7c7d9', { roughness: 0.9 }),
    metal: std('#23262a', { metalness: 0.7, roughness: 0.35, envMapIntensity: 0.8 }),
    gold: std('#d4a64e', { metalness: 1, roughness: 0.22, envMapIntensity: 1.2 }),
    bronze: std('#5b4630', { metalness: 0.8, roughness: 0.35, envMapIntensity: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ color: '#d8ecff', metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
    caseGlass: new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0, roughness: 0.02, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2 }),
    burgundy: std('#7d2235'), red: std('#b8322f', { roughness: 0.45 }),
    floor: std('#ffffff', { map: tex.floor, roughness: 0.12, envMapIntensity: 0.9 }),
    slats: std('#ffffff', { map: tex.slats, roughness: 0.6, side: THREE.DoubleSide }),
    roofTop: std('#f1ebe1', { roughness: 0.6 }),
    lampGlass: std('#fff3dc', { emissive: new THREE.Color('#ffc477'), emissiveIntensity: 0.4, roughness: 0.2 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc983').multiplyScalar(1.4), toneMapped: false }),
    curb: std('#d9ccb5', { roughness: 0.75 }),
    curbLight: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd08a'), toneMapped: false }),
    planter: std('#7a5234', { roughness: 0.6 }), soil: std('#4a3526'),
  };
  M.glass.userData.noShadow = true; M.caseGlass.userData.noShadow = true;

  const colliders = [];
  const occluders = [];
  const addCircle = (x, z, r) => colliders.push({ t: 'c', x, z, r, b: r });
  const addBox = (x, z, hw, hd, rot) => colliders.push({ t: 'b', x, z, hw, hd, c: Math.cos(rot), s: Math.sin(rot), b: Math.hypot(hw, hd) });
  const occBox = (x, y, z, w, h, d, rot) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.position.set(x, y, z); m.rotation.y = rot; m.updateMatrixWorld(true); occluders.push(m);
  };
  const occupied = [];
  const isFree = (x, z, rad, pathMargin = 1) => {
    if (Math.hypot(x, z) > ISLAND_R - 4 - rad) return false;
    if (pavedDist(x, z) < rad + pathMargin) return false;
    for (const [k, d] of Object.entries(DESTINATIONS)) if (k !== 'projects' && Math.hypot(x - d.x, z - d.z) < 12 + rad) return false;
    for (const o of occupied) if (Math.hypot(x - o.x, z - o.z) < o.r + rad) return false;
    return true;
  };
  const village = new Batcher();

  await progress(0.42, 'Painting the sky');

  // ---------------------------------------------------------- sky
  const skyUniforms = {
    top: { value: new THREE.Color('#3f86d8') }, horizon: { value: new THREE.Color('#d9e9f8') },
    bottom: { value: new THREE.Color('#eef4fb') }, sunDir: { value: new THREE.Vector3(0.3, 0.6, -0.4).normalize() },
    sunColor: { value: new THREE.Color('#fff1d6') }, glow: { value: 1 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(2000, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor; uniform float glow; varying vec3 vP;
        void main(){ vec3 d = normalize(vP); float h = d.y;
          vec3 col = mix(horizon, top, pow(smoothstep(-0.03, 0.42, h), 0.6));
          col = mix(col, bottom, smoothstep(0.0, -0.3, h));
          float s = max(dot(d, normalize(sunDir)), 0.0);
          col += sunColor * (pow(s, 1400.0) * 6.0 + pow(s, 14.0) * 0.32 * glow + pow(s, 3.0) * 0.08 * glow);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );
  sky.renderOrder = -10;
  scene.add(sky);

  const starGeo = new THREE.BufferGeometry();
  { const R = rng(5); const arr = new Float32Array(2200 * 3);
    for (let i = 0; i < 2200; i++) { const th = R() * TAU, y = 0.04 + R() * 0.96, rr = Math.sqrt(1 - y * y); arr.set([Math.cos(th) * rr * 1800, y * 1800, Math.sin(th) * rr * 1800], i * 3); }
    starGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3)); }
  const starMat = new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);
  const moonGroup = new THREE.Group(); scene.add(moonGroup);
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(38, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color('#f4f1e6').multiplyScalar(1.6), transparent: true, fog: false, toneMapped: false, depthWrite: false }));
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowTexture('200,215,255'), color: '#c8d6ff', transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  moonGlow.scale.setScalar(420);
  moonGroup.add(moonGlow, moonDisc);

  const hemi = new THREE.HemisphereLight('#cfe3ff', '#b8a27a', 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff3e0', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 260 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  await progress(0.48, 'Raising the island');

  // ---------------------------------------------------------- terrain
  {
    const size = 300, seg = isMobile ? 130 : 190;
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, uv = g.attributes.uv;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color(), grassA = new THREE.Color('#d6e6b0'), grassB = new THREE.Color('#a9c486'), sand = new THREE.Color('#efe2c6'), rockC = new THREE.Color('#a89a8a');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
      let y = heightAt(x, z);
      if (r > 132) y = -45;
      pos.setY(i, y);
      uv.setXY(i, x / 6, z / 6);
      const n = 0.5 + 0.5 * Math.sin(x * 0.11 + Math.cos(z * 0.09) * 2) * Math.cos(z * 0.07);
      c.copy(grassA).lerp(grassB, n);
      const pd = pavedDist(x, z);
      if (pd < 3) c.lerp(sand, smooth(3, 0.5, pd) * 0.6);
      if (r > 110) c.lerp(rockC, smooth(110, 118, r));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const terrain = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.grass, roughness: 1, envMapIntensity: 0.3 }));
    terrain.receiveShadow = true;
    scene.add(terrain);

    const cone = new THREE.ConeGeometry(126, 110, 56, 10, true);
    cone.rotateX(Math.PI);
    const cp = cone.attributes.position; const R = rng(3);
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i);
      const k = 1 + (R() - 0.5) * 0.14 + Math.sin(y * 0.3) * 0.03;
      cp.setXYZ(i, x * k, y + (R() - 0.5) * 3, z * k);
    }
    cone.computeVertexNormals();
    const under = new THREE.Mesh(cone, M.rock);
    under.position.y = -59;
    scene.add(under);
  }

  // ---------------------------------------------------------- paths, plazas, curbs
  const pathMat = std('#ffffff', { map: tex.pavers, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  function ribbon(pts, width, offset = 0, lift = 0.1) {
    const verts = [], uvs = [], idx = [];
    let dist = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
      const tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      if (i) dist += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      for (const side of [-1, 1]) {
        const x = p.x + nx * (offset + side * width / 2), z = p.z + nz * (offset + side * width / 2);
        verts.push(x, heightAt(x, z) + lift, z);
        uvs.push((side < 0 ? 0 : width) / 5, dist / 5);
      }
      if (i < pts.length - 1) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  for (const p of pathCurves) { const m = new THREE.Mesh(ribbon(p.pts, p.w), pathMat); m.receiveShadow = true; scene.add(m); }
  function plaza(x, z, r, y = 0.08, inner = 0) {
    const g = inner ? new THREE.RingGeometry(inner, r, 96, 3) : new THREE.CircleGeometry(r, 72); g.rotateX(-Math.PI / 2);
    const pa = g.attributes.position, ua = g.attributes.uv;
    for (let i = 0; i < pa.count; i++) { const px = pa.getX(i) + x, pz = pa.getZ(i) + z; pa.setY(i, heightAt(px, pz) + y); ua.setXY(i, px / 5, pz / 5); }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, pathMat); m.position.set(x, 0, z); m.receiveShadow = true; scene.add(m);
  }
  plaza(START.x, START.z, 8);
  plaza(MUSEUM.x, MUSEUM.z, MUSEUM.r + 9, 0.06, MUSEUM.r + 0.5);

  // curbstones and night lights along the path edges
  const curbs = [], curbLights = [];
  pathCurves.forEach((p) => {
    for (let i = 1; i < p.pts.length - 1; i++) {
      const a = p.pts[i - 1], b = p.pts[i + 1], c = p.pts[i];
      const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl, rot = Math.atan2(tx, tz);
      for (const s of [-1, 1]) {
        const x = c.x + nx * s * (p.w / 2 + 0.22), z = c.z + nz * s * (p.w / 2 + 0.22);
        if (pavedDist(x, z) < -0.5 || plazaDist(x, z) < 0.6) continue;
        if (p.w < 10 && pathDist(x, z) < -0.1) continue;
        const y = heightAt(x, z);
        curbs.push({ x, y: y + 0.14, z, ry: rot });
        if (i % 6 === 0) curbLights.push({ x: x - nx * s * 0.05, y: y + 0.3, z: z - nz * s * 0.05, ry: rot });
      }
    }
  });
  const dummy = new THREE.Object3D();
  function instanced(geo, mat, list, { shadow = true, colors = null } = {}) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
      dummy.scale.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
      if (colors) im.setColorAt(i, colors[i]);
    });
    im.castShadow = shadow; im.receiveShadow = true;
    scene.add(im); return im;
  }
  instanced(new THREE.BoxGeometry(0.42, 0.34, 0.86), M.curb, curbs, { shadow: false });
  instanced(new THREE.BoxGeometry(0.16, 0.06, 0.16), M.curbLight, curbLights, { shadow: false });

  // ornate lamp posts
  const lampGlowMat = new THREE.SpriteMaterial({ map: TX.glowTexture('255,205,140'), color: '#ffd29a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.1 });
  const poolMat = new THREE.MeshBasicMaterial({ map: TX.glowTexture('255,190,120'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const lamps = [];
  {
    const post = new THREE.CylinderGeometry(0.06, 0.09, 3.6, 8);
    const base = new THREE.CylinderGeometry(0.2, 0.26, 0.55, 8);
    const glassG = new THREE.CylinderGeometry(0.2, 0.15, 0.5, 6);
    const cap = new THREE.ConeGeometry(0.3, 0.32, 6);
    const pools = [];
    const place = (x, z) => {
      const y = heightAt(x, z);
      const g = new THREE.Group(); g.position.set(x, y, z);
      const m1 = new THREE.Mesh(base, M.metal); m1.position.y = 0.27; g.add(m1);
      const m2 = new THREE.Mesh(post, M.metal); m2.position.y = 2.1; g.add(m2);
      const m3 = new THREE.Mesh(glassG, M.lampGlass); m3.position.y = 4.1; g.add(m3);
      const m4 = new THREE.Mesh(cap, M.metal); m4.position.y = 4.5; g.add(m4);
      village.addObject(g);
      const glow = new THREE.Sprite(lampGlowMat); glow.position.set(x, y + 4.1, z); glow.scale.setScalar(3.6); scene.add(glow);
      pools.push({ x, y: y + 0.14, z, rx: -Math.PI / 2, s: 1 });
      addCircle(x, z, 0.35); occupied.push({ x, z, r: 1.2 });
      lamps.push({ x, z, y: y + 4.1 });
    };
    pathCurves.forEach((p) => {
      const step = Math.round(12 / 0.8);
      for (let i = 4; i < p.pts.length - 3; i += step) {
        const a = p.pts[i], b = p.pts[i + 1];
        const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
        for (const side of p.w >= 10 ? [-1, 1] : [((i / step) % 2) ? 1 : -1]) {
          const x = a.x + (-tz / tl) * side * (p.w / 2 + 1.1), z = a.z + (tx / tl) * side * (p.w / 2 + 1.1);
          if (plazaDist(x, z) < 1) continue;
          place(x, z);
        }
      }
    });
    for (const a of [0.25, -0.25]) place(START.x + Math.sin(a) * 9.5, START.z + 9.5);
    instanced(new THREE.PlaneGeometry(9, 9), poolMat, pools, { shadow: false }).receiveShadow = false;
  }
  // a few real lights follow the nearest lamps at night
  const lampLights = [];
  for (let i = 0; i < (isMobile ? 2 : 4); i++) { const l = new THREE.PointLight('#ffc47a', 0, 16, 1.6); scene.add(l); lampLights.push(l); }

  await progress(0.54, 'Building the village');

  // ---------------------------------------------------------- architecture helpers
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const halfCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1, false, -Math.PI / 2, Math.PI); halfCyl.rotateX(Math.PI / 2);
  const box = (mat, w, h, d, x, y, z, parent) => { const m = new THREE.Mesh(boxGeo, mat); m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m; };
  function gable(w, d, h, over = 0.5) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2 - over, 0); s.lineTo(w / 2 + over, 0); s.lineTo(0, h); s.lineTo(-w / 2 - over, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: d + over * 2, bevelEnabled: false });
    g.translate(0, 0, -(d + over * 2) / 2);
    return g;
  }
  function archWindow(g, x, y, z, ry, w = 0.9, h = 1.3, shutterMat = M.shutter, box2 = true) {
    const win = new THREE.Group(); win.position.set(x, y, z); win.rotation.y = ry; g.add(win);
    box(M.window, w, h, 0.08, 0, 0, 0.02, win);
    const arch = new THREE.Mesh(halfCyl, M.window); arch.scale.set(w, w, 0.08); arch.position.set(0, h / 2, 0.02); win.add(arch);
    box(M.trim, w + 0.2, 0.12, 0.2, 0, -h / 2 - 0.06, 0.08, win);
    box(shutterMat, w * 0.5, h + 0.2, 0.06, -w * 0.78, 0.05, 0.07, win);
    box(shutterMat, w * 0.5, h + 0.2, 0.06, w * 0.78, 0.05, 0.07, win);
    if (box2) { box(M.planter, w + 0.1, 0.25, 0.3, 0, -h / 2 - 0.22, 0.2, win); }
    return win;
  }
  const windowBoxes = [];
  function house(x, z, rot, w, d, floors, { mat = M.wallW, tower = false, shutter = M.shutter, chimney = true } = {}) {
    const g = new THREE.Group();
    const y0 = heightAt(x, z);
    g.position.set(x, y0, z); g.rotation.y = rot;
    const h = floors * 2.8 + 0.6;
    box(mat, w, h + 3, d, 0, h / 2 - 1.5, 0, g);
    box(M.trim, w + 0.24, 0.22, d + 0.24, 0, h, 0, g);
    const rf = w > d ? new THREE.Mesh(gable(d, w, d * 0.38, 0.45), M.roof) : new THREE.Mesh(gable(w, d, w * 0.38, 0.45), M.roof);
    rf.position.y = h + 0.1; if (w > d) rf.rotation.y = Math.PI / 2; g.add(rf);
    // arched door
    box(M.door, 1.2, 2.1, 0.12, 0, 1.05, d / 2 + 0.02, g);
    const da = new THREE.Mesh(halfCyl, M.door); da.scale.set(1.2, 1.2, 0.12); da.position.set(0, 2.1, d / 2 + 0.02); g.add(da);
    box(M.stone, 2, 0.22, 0.7, 0, 0.11, d / 2 + 0.35, g);
    for (let f = 0; f < floors; f++) {
      const y = 1.5 + f * 2.8;
      const n = Math.max(1, Math.floor(w / 2.4));
      for (let i = 0; i < n; i++) {
        const wx = -w / 2 + (w / n) * (i + 0.5);
        if (f === 0 && Math.abs(wx) < 1) continue;
        archWindow(g, wx, y, d / 2 + 0.03, 0, 0.8, 1.15, shutter, f > 0);
        if (f > 0) windowBoxes.push(new THREE.Vector3(wx, y - 0.9, d / 2 + 0.4).applyMatrix4(new THREE.Matrix4().makeRotationY(rot)).add(new THREE.Vector3(x, y0, z)));
      }
      const m = Math.max(1, Math.floor(d / 2.8));
      for (let i = 0; i < m; i++) {
        const wz = -d / 2 + (d / m) * (i + 0.5);
        archWindow(g, w / 2 + 0.03, y, wz, Math.PI / 2, 0.75, 1.1, shutter, false);
        archWindow(g, -w / 2 - 0.03, y, wz, -Math.PI / 2, 0.75, 1.1, shutter, false);
      }
    }
    if (chimney) box(M.wallW, 0.6, 1.4, 0.6, w * 0.25, h + 1.1, -d * 0.2, g);
    if (tower) {
      const tw = 2.8, th = h + 4.5;
      box(mat, tw, th + 2, tw, w / 2 - tw / 2, th / 2 - 1, -d / 2 + tw / 2, g);
      box(M.trim, tw + 0.3, 0.25, tw + 0.3, w / 2 - tw / 2, th, -d / 2 + tw / 2, g);
      const tr = new THREE.Mesh(new THREE.ConeGeometry(tw * 0.85, 2.2, 4), M.roof); tr.rotation.y = Math.PI / 4; tr.position.set(w / 2 - tw / 2, th + 1.2, -d / 2 + tw / 2); g.add(tr);
      archWindow(g, w / 2 - tw / 2, th - 1.3, -d / 2 + tw + 0.03, 0, 0.7, 1, shutter, false);
    }
    village.addObject(g);
    addBox(x, z, w / 2 + 0.25, d / 2 + 0.25, rot);
    occBox(x, y0 + h / 2, z, w, h, d, rot);
    occupied.push({ x, z, r: Math.hypot(w, d) / 2 + 1.5 });
    return g;
  }

  const houses = [];
  {
    const R = rng(42);
    let tries = 0;
    const want = isMobile ? 18 : 28;
    while (houses.length < want && tries++ < 4000) {
      const a = R() * TAU, r = 20 + R() * 82;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) < 15 && z > -60 && z < 70) continue; // keep the central vista open
      if (Math.hypot(x - MUSEUM.x, z - MUSEUM.z) < MUSEUM.r + 14) continue;
      const w = 5.5 + R() * 3, d = 5 + R() * 2.5, floors = 1 + Math.floor(R() * 2.2);
      const rad = Math.hypot(w, d) / 2;
      if (!isFree(x, z, rad + 1.5, 4)) continue;
      let best = null, bd = 1e9;
      for (const s of pathSamples) { const dd = Math.hypot(s.x - x, s.z - z); if (dd < bd) { bd = dd; best = s; } }
      const rot = Math.atan2(best.x - x, best.z - z);
      const v = R();
      house(x, z, rot, w, d, floors, { mat: v < 0.45 ? M.wallW : v < 0.75 ? M.wallC : M.wallO, tower: R() < 0.15, shutter: R() < 0.5 ? M.shutter : M.shutterB });
      houses.push({ x, z, w, d, rot });
    }
  }

  // About villa with wisteria pergola and banner
  const wisteriaCards = [];
  {
    const d = DESTINATIONS.about;
    const g = house(d.x, d.z, Math.PI / 2, 13, 10, 2, { mat: M.wallO, tower: true, shutter: M.shutter });
    houses.push({ x: d.x, z: d.z, w: 13, d: 10, rot: Math.PI / 2, special: true });
    const y0 = heightAt(d.x, d.z);
    // pergola in front of the door
    const pg = new THREE.Group(); pg.position.set(d.x + 6.6, y0, d.z);
    for (const [px, pz] of [[0.5, -3], [0.5, 3], [3.4, -3], [3.4, 3]]) box(M.trim, 0.3, 3.2, 0.3, px, 1.6, pz, pg);
    for (let k = -3; k <= 3; k += 0.75) box(M.door, 3.6, 0.14, 0.14, 1.95, 3.25, k, pg);
    box(M.door, 0.16, 0.2, 6.6, 0.5, 3.15, 0, pg); box(M.door, 0.16, 0.2, 6.6, 3.4, 3.15, 0, pg);
    village.addObject(pg);
    for (let k = -2.8; k <= 2.8; k += 0.7) for (const px of [0.6, 1.6, 2.6, 3.3]) wisteriaCards.push({ x: d.x + 6.6 + px, y: y0 + 2.1, z: d.z + k, s: 1.25, ry: (k * 3 + px) % TAU });
    for (const pz of [-3, 3]) for (const px of [0.5, 3.4]) addCircle(d.x + 6.6 + px, d.z + pz, 0.3);
    // banner pole
    const bp = new THREE.Group(); bp.position.set(d.x + 10.5, y0, d.z + 4.8);
    box(M.metal, 0.14, 7, 0.14, 0, 3.5, 0, bp); box(M.gold, 1.7, 0.1, 0.1, -0.85, 6.6, 0, bp);
    village.addObject(bp);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.2), std('#ffffff', {
      map: TX.textTexture(['R', 'M'], { w: 256, h: 512, font: '600 170px "Playfair Display", Georgia, serif', color: '#f2cf86', bg: '#7d2235' }), side: THREE.DoubleSide, roughness: 0.9,
    }));
    banner.position.set(d.x + 10.5 - 0.85, y0 + 4.95, d.z + 4.8); banner.rotation.y = Math.PI / 2; scene.add(banner);
    addCircle(d.x + 10.5, d.z + 4.8, 0.4);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.9), new THREE.MeshStandardMaterial({ map: TX.textTexture(['About Rim'], { w: 1024, h: 224, font: 'italic 600 130px "Playfair Display", Georgia, serif', color: '#7d2235', bg: '#f7ecdc' }) }));
    sign.position.set(d.x + 5.08, y0 + 3.05, d.z); sign.rotation.y = Math.PI / 2; scene.add(sign);
  }

  // Contact: post office with a tall clock tower
  let clockHands = [];
  {
    const d = DESTINATIONS.contact;
    house(d.x, d.z, -Math.PI / 2, 12, 9, 1, { mat: M.wallC, shutter: M.shutterB, chimney: false });
    houses.push({ x: d.x, z: d.z, w: 12, d: 9, rot: -Math.PI / 2, special: true });
    const y0 = heightAt(d.x, d.z);
    const tx = d.x + 2, tz = d.z - 7.5, tw = 4.4, th = 19;
    const t = new THREE.Group(); t.position.set(tx, y0, tz);
    box(M.stone, tw, th + 2, tw, 0, th / 2 - 1, 0, t);
    box(M.stoneDark, tw + 0.5, 0.5, tw + 0.5, 0, 0.25, 0, t);
    box(M.trim, tw + 0.5, 0.35, tw + 0.5, 0, th - 5.6, 0, t);
    box(M.trim, tw + 0.6, 0.4, tw + 0.6, 0, th, 0, t);
    // belfry: four corner piers and an arched open stage
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(M.stone, 0.8, 3.6, 0.8, px * (tw / 2 - 0.4), th + 2, pz * (tw / 2 - 0.4), t);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; const ar = new THREE.Mesh(halfCyl, M.stone); ar.scale.set(tw - 1.6, tw - 1.6, 0.5); ar.position.set(Math.sin(a) * (tw / 2 - 0.25), th + 3.1, Math.cos(a) * (tw / 2 - 0.25)); ar.rotation.y = a; ar.rotation.z = Math.PI; t.add(ar); }
    box(M.trim, tw + 0.6, 0.45, tw + 0.6, 0, th + 4, 0, t);
    const tr = new THREE.Mesh(new THREE.ConeGeometry(tw * 0.78, 4.2, 4), M.roof); tr.rotation.y = Math.PI / 4; tr.position.set(0, th + 6.3, 0); t.add(tr);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), M.gold); fin.position.y = th + 8.6; t.add(fin);
    // windows down the tower
    for (let k = 0; k < 3; k++) archWindow(t, 0, 3.5 + k * 3.4, tw / 2 + 0.03, 0, 0.6, 1, M.shutterB, false);
    village.addObject(t);
    // clock faces with moving hands
    const faceTex = TX.canvasTex(256, 256, (ctx) => {
      ctx.fillStyle = '#fbf5ea'; ctx.beginPath(); ctx.arc(128, 128, 122, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#3a2a22'; ctx.lineWidth = 10; ctx.stroke();
      ctx.fillStyle = '#3a2a22'; ctx.font = '600 30px "Playfair Display", Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ['XII', 'III', 'VI', 'IX'].forEach((s, i) => { const a = i / 4 * TAU; ctx.fillText(s, 128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92); });
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ctx.fillRect(128 + Math.sin(a) * 108 - 3, 128 - Math.cos(a) * 108 - 3, 6, 6); }
    });
    const faceMat = std('#ffffff', { map: faceTex, emissive: new THREE.Color('#ffe2a8'), emissiveIntensity: 0.05, emissiveMap: faceTex });
    M.clockFace = faceMat;
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2;
      const f = new THREE.Group(); f.position.set(tx + Math.sin(a) * (tw / 2 + 0.06), y0 + th - 3.1, tz + Math.cos(a) * (tw / 2 + 0.06)); f.rotation.y = a; scene.add(f);
      const face = new THREE.Mesh(new THREE.CircleGeometry(1.45, 40), faceMat); f.add(face);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.08, 6, 40), M.gold); f.add(rim);
      const hh = new THREE.Group(); hh.position.z = 0.05; f.add(hh); box(M.metal, 0.1, 0.8, 0.04, 0, 0.34, 0, hh);
      const mh = new THREE.Group(); mh.position.z = 0.08; f.add(mh); box(M.metal, 0.07, 1.15, 0.04, 0, 0.5, 0, mh);
      clockHands.push({ hh, mh });
    }
    addBox(tx, tz, tw / 2 + 0.4, tw / 2 + 0.4, 0);
    occBox(tx, y0 + th / 2, tz, tw, th, tw, 0);
    occupied.push({ x: tx, z: tz, r: 5 });
    // mailbox + sign
    const mb = new THREE.Group(); mb.position.set(d.x - 7.2, y0, d.z + 3.6);
    box(M.red, 0.7, 1.3, 0.6, 0, 0.65, 0, mb); box(M.red, 0.8, 0.12, 0.7, 0, 1.36, 0, mb); box(M.metal, 0.4, 0.06, 0.04, 0.36, 1.05, 0, mb);
    village.addObject(mb); addCircle(d.x - 7.2, d.z + 3.6, 0.6);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.9), new THREE.MeshStandardMaterial({ map: TX.textTexture(['Contact · Post'], { w: 1024, h: 224, font: 'italic 600 120px "Playfair Display", Georgia, serif', color: '#7d2235', bg: '#f7ecdc' }) }));
    sign.position.set(d.x - 4.58, y0 + 3.05, d.z); sign.rotation.y = -Math.PI / 2; scene.add(sign);
  }

  await progress(0.62, 'Opening the museum');

  // ---------------------------------------------------------- museum
  const museum = new THREE.Group();
  museum.position.set(MUSEUM.x, 0, MUSEUM.z);
  scene.add(museum);
  const mb = new Batcher();
  const mroot = new THREE.Group(); // temp holder for batched parts
  let shaftMatRef = null;
  const exhibitScreens = [];
  const exhibits = [];
  const spinning = [];
  const museumLights = [];
  const dayOnly = [];
  const museumPlants = [];
  {
    const R = MUSEUM.r, H = 10;
    const open = 15 * DEG;
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.6, R + 0.6, 0.4, 96), M.floor);
    floor.position.y = -0.14; floor.receiveShadow = true; museum.add(floor);
    { const g = floor.geometry.attributes.uv; const p = floor.geometry.attributes.position; for (let i = 0; i < g.count; i++) g.setXY(i, p.getX(i) / 6, p.getZ(i) / 6); }
    // gold inlay curves in the floor
    for (const rr of [12.5, 21]) { const ring = new THREE.Mesh(new THREE.RingGeometry(rr - 0.06, rr + 0.06, 120), M.gold); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.075; museum.add(ring); }

    // glass curtain wall with bronze mullions
    const glassWall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 120, 1, true, open, TAU - open * 2), M.glass);
    glassWall.position.y = H / 2; museum.add(glassWall);
    for (let a = open; a <= TAU - open + 1e-6; a += 4 * DEG) box(M.bronze, 0.12, H, 0.18, Math.sin(a) * R, H / 2, Math.cos(a) * R, mroot).rotation.y = a;
    for (const y of [0.25, H - 0.2]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.05, R + 0.05, y < 1 ? 0.5 : 0.4, 120, 1, true, open, TAU - open * 2), y < 1 ? M.stoneDark : M.bronze);
      band.position.y = y; mroot.add(band);
    }
    for (let a = open; a <= TAU - open; a += 1.4 / R) addCircle(MUSEUM.x + Math.sin(a) * R, MUSEUM.z + Math.cos(a) * R, 0.8);
    const occ = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 48, 1, true, open, TAU - open * 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); occ.position.set(MUSEUM.x, H / 2, MUSEUM.z); occ.updateMatrixWorld(true); occluders.push(occ);

    // stone-clad wings either side of the entrance with the gallery name
    for (const s of [1, -1]) {
      const a0 = s > 0 ? open : TAU - open - 34 * DEG;
      const wing = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.6, R + 0.6, H + 0.8, 40, 1, true, a0, 34 * DEG), M.trav);
      wing.position.y = (H + 0.8) / 2; wing.castShadow = true; museum.add(wing);
      { const g = wing.geometry.attributes.uv; for (let i = 0; i < g.count; i++) g.setXY(i, g.getX(i) * 4, g.getY(i) * 2); }
    }
    const signTex = TX.textTexture(['PROJECTS', 'GALLERY'], { w: 1024, h: 420, font: '600 150px "Playfair Display", Georgia, serif', color: '#7a5a34', lineH: 1.12, letter: 10 });
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, transparent: true, metalness: 0.6, roughness: 0.35, color: '#e9c98f' });
    for (const s of [1, -1]) {
      const sa = s * 29 * DEG;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 3.5), signMat);
      sign.position.set(Math.sin(sa) * (R + 0.7), 5.6, Math.cos(sa) * (R + 0.7)); sign.rotation.y = sa; museum.add(sign);
    }

    // flowing roof: cream top, warm wood slat ceiling, LED edges
    const top = [[11, 11.1], [16, 11.5], [26, 11.4], [R + 6, 10.7], [R + 7, 10.1], [R + 6.4, 9.7]].map(([x, y]) => new THREE.Vector2(x, y));
    const ceil = [[R + 6.4, 9.7], [R + 2, 9.6], [R, 9.7], [26, 10.2], [18, 10.7], [11.4, 11.0], [11, 11.1]].map(([x, y]) => new THREE.Vector2(x, y));
    const roofTop = new THREE.Mesh(new THREE.LatheGeometry(top, 128), M.roofTop); roofTop.castShadow = true; museum.add(roofTop);
    const ceiling = new THREE.Mesh(new THREE.LatheGeometry(ceil, 128), M.slats); museum.add(ceiling);
    { const uv = ceiling.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 140, uv.getY(i) * 26); }
    for (const [r, y, t] of [[R + 6.9, 10.05, 0.1], [11.2, 11.05, 0.12], [R - 0.3, 9.68, 0.07]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 160), M.led); ring.rotation.x = Math.PI / 2; ring.position.y = y; museum.add(ring);
    }
    // wavy LED line across the ceiling
    { const pts = []; for (let i = 0; i <= 200; i++) { const a = i / 200 * TAU; const r = 19 + Math.sin(a * 3) * 3.2; pts.push(new THREE.Vector3(Math.sin(a) * r, 10.62 - (r - 16) * 0.05, Math.cos(a) * r)); }
      museum.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 300, 0.06, 5, true), M.led)); }
    // oval skylight with lattice
    const dome = new THREE.Mesh(new THREE.SphereGeometry(11, 48, 12, 0, TAU, 0, Math.PI / 2), M.glass);
    dome.scale.set(1, 0.32, 1); dome.position.y = 11.05; museum.add(dome);
    const lattice = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(11.02, 24, 6, 0, TAU, 0, Math.PI / 2)), new THREE.LineBasicMaterial({ color: '#cfa65a' }));
    lattice.scale.copy(dome.scale); lattice.position.copy(dome.position); museum.add(lattice);
    // sunlight through the skylight
    const dap = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshBasicMaterial({ map: TX.dapple(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9, toneMapped: false }));
    dap.rotation.x = -Math.PI / 2; dap.position.set(2, 0.09, 3); museum.add(dap); dayOnly.push(dap.material);
    const shaftMat = new THREE.MeshBasicMaterial({ map: TX.canvasTex(32, 256, (ctx, w, h) => { const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,236,200,0.5)'); g.addColorStop(1, 'rgba(255,236,200,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0.35, toneMapped: false, fog: false });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(10, 14, 11, 40, 1, true), shaftMat); shaft.position.set(1.5, 5.5, 2); museum.add(shaft); dayOnly.push(shaftMat); shaftMatRef = shaftMat;

    // outer columns under the overhang
    for (let a = 24 * DEG; a < TAU - 23 * DEG; a += 16 * DEG) {
      const x = Math.sin(a) * (R + 4.6), z = Math.cos(a) * (R + 4.6);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 9.8, 12), M.trav); col.position.set(x, 4.9, z); mroot.add(col);
      addCircle(MUSEUM.x + x, MUSEUM.z + z, 0.45);
    }
    // central golden ribbon sculpture
    const helix = [];
    for (let i = 0; i <= 160; i++) { const t = i / 160; helix.push(new THREE.Vector3(Math.cos(t * TAU * 2.2) * (1.9 - t * 0.7), 0.9 + t * 8, Math.sin(t * TAU * 2.2) * (1.9 - t * 0.7))); }
    const ribbonShape = new THREE.Shape(); ribbonShape.moveTo(-0.08, -0.45); ribbonShape.lineTo(0.08, -0.45); ribbonShape.lineTo(0.08, 0.45); ribbonShape.lineTo(-0.08, 0.45);
    const spiral = new THREE.Mesh(new THREE.ExtrudeGeometry(ribbonShape, { steps: 320, bevelEnabled: false, extrudePath: new THREE.CatmullRomCurve3(helix) }), M.gold);
    spiral.castShadow = true; museum.add(spiral); spinning.push({ o: spiral, s: 0.12 });
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.8, 0.8, 48), M.trav); planter.position.y = 0.4; mroot.add(planter);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 0.1, 40), M.soil); soil.position.y = 0.82; mroot.add(soil);
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.05, 6, 80), M.led); ledRing.rotation.x = Math.PI / 2; ledRing.position.y = 0.06; museum.add(ledRing);
    addCircle(MUSEUM.x, MUSEUM.z, 4.1);

    for (const [x, z] of (isMobile ? [[0, 8], [0, -14]] : [[0, 12], [-14, -10], [14, -10]])) {
      const l = new THREE.PointLight('#ffcf9a', 40, 34, 1.5); l.position.set(x, 8.4, z); museum.add(l); museumLights.push(l);
    }

    // exhibits: travertine walls facing the centre, each with a framed piece and a vitrine
    const n = projects.length;
    const a0 = 56 * DEG, a1 = TAU - 56 * DEG;
    const step = (a1 - a0) / (n - 1);
    projects.forEach((p, i) => {
      const a = a0 + i * step;
      const sx = Math.sin(a), sz = Math.cos(a);
      const ry = a + Math.PI;
      const wr = 25.5;
      const wall = new THREE.Group(); wall.position.set(sx * wr, 0, sz * wr); wall.rotation.y = ry; museum.add(wall);
      const slab = new THREE.Mesh(boxGeo, M.trav); slab.scale.set(10.5, 7.4, 0.9); slab.position.y = 3.7; slab.castShadow = true; slab.receiveShadow = true; wall.add(slab);
      { const g = slab.geometry; void g; }
      box(M.led, 10.3, 0.05, 0.05, 0, 0.12, 0.5, wall);
      box(M.bronze, 8.2, 4.7, 0.12, 0, 3.4, 0.5, wall);
      const art = TX.canvasTex(1024, 576, (ctx, w, h) => drawProjectArt(ctx, w, h, p));
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(7.9, 4.4), new THREE.MeshBasicMaterial({ map: art, toneMapped: false, color: new THREE.Color(0.92, 0.92, 0.92) }));
      screen.position.set(0, 3.4, 0.57); screen.userData.projectId = p.id; wall.add(screen); exhibitScreens.push(screen);
      const num = String(i + 1).padStart(2, '0');
      const title = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.1), new THREE.MeshStandardMaterial({
        map: TX.textTexture([`${num}  ${p.title.toUpperCase()}`], { w: 2048, h: 236, font: '600 92px "Playfair Display", Georgia, serif', color: '#6b4b2a', align: 'left', letter: 4 }),
        transparent: true, metalness: 0.5, roughness: 0.4, color: '#f1d6a0',
      }));
      title.position.set(-0.1, 6.55, 0.47); wall.add(title);
      // vitrine
      const vx = 4.4, vz = 3.2;
      const ped = new THREE.Mesh(boxGeo, M.trav); ped.scale.set(1.6, 1.1, 1.6); ped.position.set(vx, 0.55, vz); wall.add(ped);
      const vit = new THREE.Mesh(boxGeo, M.caseGlass); vit.scale.set(1.5, 1.5, 1.5); vit.position.set(vx, 1.86, vz); wall.add(vit);
      const obj = exhibitObject(p); obj.position.set(vx, 1.2, vz); wall.add(obj); spinning.push({ o: obj, s: 0.45 });
      wall.updateMatrixWorld(true);
      const wp = new THREE.Vector3(vx, 0, vz).applyMatrix4(wall.matrixWorld); addCircle(wp.x, wp.z, 1.3);
      // wall collider: oriented box
      addBox(MUSEUM.x + sx * wr, MUSEUM.z + sz * wr, 5.3, 0.6, ry);
      occBox(MUSEUM.x + sx * wr, 3.7, MUSEUM.z + sz * wr, 10.5, 7.4, 0.9, ry);
      // light pool in front
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(11, 6), new THREE.MeshBasicMaterial({ map: TX.glowTexture('255,200,140'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35, toneMapped: false }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.09, 2.6); wall.add(pool);
      // track spotlights on the ceiling
      for (const k of [-3, 0, 3]) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.5, 10), M.metal); sp.position.set(k, 9.5, 3.4); sp.rotation.x = -0.5; wall.add(sp); }
      const zr = 19;
      exhibits.push({ id: p.id, title: p.title, x: MUSEUM.x + sx * zr, z: MUSEUM.z + sz * zr, a });
      // planters with olive trees between exhibits, along the glass
      if (i < n - 1) {
        const pa = a + step / 2, pr = 30.5;
        const pl = new THREE.Group(); pl.position.set(Math.sin(pa) * pr, 0, Math.cos(pa) * pr); pl.rotation.y = pa;
        const bx = new THREE.Mesh(boxGeo, M.planter); bx.scale.set(4.8, 0.9, 2); bx.position.y = 0.45; pl.add(bx);
        const so = new THREE.Mesh(boxGeo, M.soil); so.scale.set(4.5, 0.1, 1.7); so.position.y = 0.92; pl.add(so);
        mroot.add(pl);
        addCircle(MUSEUM.x + Math.sin(pa) * pr, MUSEUM.z + Math.cos(pa) * pr, 2.3);
        museumPlants.push({ a: pa, r: pr });
      }
    });
    mb.addObject(mroot);
    mb.build(museum);
  }
  function exhibitObject(p) {
    const g = new THREE.Group();
    const acc = std(p.accent, { roughness: 0.35, metalness: 0.3 });
    switch (p.motif) {
      case 'cloud': {
        ['#2f6fb5', '#5aa1e8', '#e98a4f', '#f2c14e'].forEach((c, i) => box(std(c, { roughness: 0.4 }), 0.32, 0.24, 0.32, (i % 2 - 0.5) * 0.38, 0.14 + Math.floor(i / 2) * 0.26, 0, g));
        for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.2 + (i % 2) * 0.07, 16, 12), M.wallW); s.position.set(-0.36 + i * 0.18, 1.0 + Math.sin(i) * 0.05, 0); g.add(s); }
        break;
      }
      case 'restaurant': {
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 24), M.door); top.position.y = 0.5; g.add(top);
        box(M.metal, 0.05, 0.5, 0.05, 0, 0.25, 0, g);
        for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; box(acc, 0.22, 0.28, 0.22, Math.cos(a) * 0.6, 0.14, Math.sin(a) * 0.6, g); }
        break;
      }
      case 'chat': {
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 14), M.wallW); b1.scale.set(1.2, 0.8, 0.5); b1.position.set(-0.15, 0.5, 0); g.add(b1);
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), acc); b2.scale.set(1.2, 0.8, 0.5); b2.position.set(0.26, 1.05, 0); g.add(b2);
        break;
      }
      case 'face': {
        const h = new THREE.Mesh(new THREE.IcosahedronGeometry(0.48, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#6fffe0').multiplyScalar(1.5), wireframe: true, toneMapped: false }));
        h.scale.set(0.85, 1.05, 0.85); h.position.y = 0.65; g.add(h);
        break;
      }
      case 'water': {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 24, 1, true), M.caseGlass); t.position.y = 0.52; g.add(t);
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.6, 24), std('#3fa9e0', { roughness: 0.1, transparent: true, opacity: 0.85 })); w.position.y = 0.3; g.add(w);
        break;
      }
      case 'jobs': {
        const R = rng(9); const pts = [];
        for (let i = 0; i < 9; i++) { const v = new THREE.Vector3((R() - 0.5) * 1, 0.2 + R() * 1, (R() - 0.5) * 1); pts.push(v); const s = new THREE.Mesh(new THREE.SphereGeometry(0.06 + R() * 0.05, 10, 8), i % 3 ? M.gold : acc); s.position.copy(v); g.add(s); }
        const seg = []; pts.forEach((a, i) => pts.forEach((b, j) => { if (j > i && a.distanceTo(b) < 0.7) seg.push(a, b); }));
        g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineBasicMaterial({ color: '#f3d29a' })));
        break;
      }
      case 'calendar': {
        const cols = ['#e9a0a8', '#f3c27a', '#9cc9e6', '#b5d9a8'];
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) box(std(cols[(r + c) % 4], { roughness: 0.5 }), 0.25, 0.25, 0.1, (c - 1) * 0.3, 0.22 + r * 0.3, 0, g);
        break;
      }
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  await progress(0.7, 'Planting gardens');

  // ---------------------------------------------------------- vegetation
  const cards = TX.flowerCards();
  function cardGeo(w, h) {
    const a = new THREE.PlaneGeometry(w, h); a.translate(0, h / 2, 0);
    const b = a.clone(); b.rotateY(Math.PI / 2);
    const g = mergeGeometries([a, b]);
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    return g;
  }
  const cardMat = (map) => { const m = std('#ffffff', { map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.4 }); return m; };
  const beds = { lavender: [], roses: [], daisies: [], hydrangea: [], boxwood: [] };
  {
    const R = rng(77);
    const bedNoise = (x, z) => Math.sin(x * 0.13 + 1.7) * Math.cos(z * 0.11) + Math.sin((x - z) * 0.07);
    const pick = (x, z) => {
      const n = bedNoise(x, z) + (R() - 0.5) * 0.6;
      if (n > 0.8) return 'lavender';
      if (n > 0.1) return 'roses';
      if (n > -0.6) return 'daisies';
      if (n > -1.1) return 'hydrangea';
      return 'lavender';
    };
    const okSpot = (x, z) => {
      if (Math.hypot(x, z) > ISLAND_R - 2) return false;
      if (pavedDist(x, z) < 0.6) return false;
      for (const h of houses) if (Math.hypot(x - h.x, z - h.z) < Math.max(h.w, h.d) / 2 + 0.7) return false;
      for (const c of colliders) if (c.t === 'c' && Math.hypot(x - c.x, z - c.z) < c.r + 0.3) return false;
      return true;
    };
    const per = isMobile ? 2 : 3;
    for (const s of pathSamples) {
      for (let k = 0; k < per; k++) {
        const a = R() * TAU, off = s.w / 2 + 0.9 + R() * 5;
        const x = s.x + Math.cos(a) * off, z = s.z + Math.sin(a) * off;
        if (!okSpot(x, z)) continue;
        const type = pathDist(x, z) > 4.2 && R() < 0.35 ? 'boxwood' : pick(x, z);
        beds[type].push({ x, y: heightAt(x, z) - 0.05, z, s: 0.8 + R() * 0.7, ry: R() * TAU });
      }
    }
    // museum plaza beds and start plaza ring
    for (let i = 0; i < (isMobile ? 500 : 900); i++) {
      const a = (R() - 0.5) * 320 * DEG, r = MUSEUM.r + 9.6 + R() * 4.5;
      const x = MUSEUM.x + Math.sin(a) * r, z = MUSEUM.z + Math.cos(a) * r;
      if (!okSpot(x, z)) continue;
      beds[pick(x, z)].push({ x, y: heightAt(x, z) - 0.05, z, s: 0.8 + R() * 0.6, ry: R() * TAU });
    }
    for (let i = 0; i < 260; i++) {
      const a = R() * TAU, r = 8.6 + R() * 4.5;
      const x = START.x + Math.cos(a) * r, z = START.z + Math.sin(a) * r;
      if (!okSpot(x, z)) continue;
      beds[pick(x, z)].push({ x, y: heightAt(x, z) - 0.05, z, s: 0.9 + R() * 0.7, ry: R() * TAU });
    }
    // foreground beds framing the hero shot (camera looks back toward the village)
    for (let i = 0; i < 160; i++) {
      const side = R() < 0.5 ? -1 : 1;
      const x = START.x + side * (3.2 + R() * 4), z = START.z + 4 + R() * 6;
      if (!okSpot(x, z)) continue;
      beds[R() < 0.45 ? 'lavender' : R() < 0.6 ? 'roses' : 'daisies'].push({ x, y: heightAt(x, z) - 0.05, z, s: 0.9 + R() * 0.6, ry: R() * TAU });
    }
    // planters inside the museum
    for (const p of museumPlants) {
      for (let k = 0; k < 10; k++) {
        const t = (k / 9 - 0.5) * 4.2;
        const x = MUSEUM.x + Math.sin(p.a) * p.r + Math.cos(p.a) * t, z = MUSEUM.z + Math.cos(p.a) * p.r - Math.sin(p.a) * t;
        beds[k % 3 ? 'boxwood' : 'hydrangea'].push({ x, y: 0.85, z, s: 0.7, ry: R() * TAU });
      }
    }
    for (let i = 0; i < 30; i++) { const a = R() * TAU, r = R() * 3; beds.boxwood.push({ x: MUSEUM.x + Math.cos(a) * r, y: 0.82, z: MUSEUM.z + Math.sin(a) * r, s: 0.6 + R() * 0.4, ry: R() * TAU }); }
    const sizes = { lavender: [1.3, 1.1], roses: [1.5, 1.2], daisies: [1.3, 0.9], hydrangea: [1.6, 1.25], boxwood: [1.8, 1.4] };
    for (const [k, list] of Object.entries(beds)) if (list.length) instanced(cardGeo(...sizes[k]), cardMat(cards[k]), list, { shadow: false });
    if (wisteriaCards.length) {
      const wg = new THREE.PlaneGeometry(1.4, 1.9); wg.translate(0, -0.95, 0);
      const ww = mergeGeometries([wg, wg.clone().rotateY(Math.PI / 2)]);
      instanced(ww, cardMat(cards.wisteria), wisteriaCards.map((c) => ({ ...c, y: c.y + 1.15 })), { shadow: false });
    }
    // wisteria and flower boxes on house fronts
    const wb = windowBoxes.map((v) => ({ x: v.x, y: v.y - 0.15, z: v.z, s: 0.45, ry: R() * TAU }));
    if (wb.length) instanced(cardGeo(1.4, 0.8), cardMat(cards.roses), wb, { shadow: false });

    // trees
    const cyp = [], oliveT = [], oliveC = [], blossomT = [], blossomC = [], blossomCards = [];
    const place = (n, rad, cb, margin = 2) => { let k = 0, tries = 0; while (k < n && tries++ < n * 80) { const a = R() * TAU, r = 14 + Math.sqrt(R()) * 92; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (!isFree(x, z, rad, margin)) continue; if (Math.abs(x) < 9 && z > -60 && z < 60) continue; if (Math.hypot(x - MUSEUM.x, z - MUSEUM.z) < MUSEUM.r + 13) continue; occupied.push({ x, z, r: rad }); cb(x, z, heightAt(x, z)); k++; } };
    // cypress avenue flanking the main path toward the museum
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
      const z = -48 + i * 4.2, x = s * (9.8 + (i % 2) * 0.3);
      const y = heightAt(x, z); cyp.push({ x, y, z, sx: 1, sy: 1 + (i % 3) * 0.12, sz: 1 }); addCircle(x, z, 0.7); occupied.push({ x, z, r: 1.6 });
    }
    // cypress rows flanking the museum
    for (const s of [-1, 1]) for (let k = 0; k < 7; k++) { const a = s * (40 + k * 9) * DEG, r = MUSEUM.r + 15.5; const x = MUSEUM.x + Math.sin(a) * r, z = MUSEUM.z + Math.cos(a) * r; if (Math.hypot(x, z) > ISLAND_R - 4) continue; cyp.push({ x, y: heightAt(x, z), z, s: 1.15 }); addCircle(x, z, 0.7); }
    place(isMobile ? 40 : 70, 1.2, (x, z, y) => { const s = 0.8 + R() * 0.5; cyp.push({ x, y, z, sx: s, sy: s * (0.9 + R() * 0.4), sz: s }); addCircle(x, z, 0.7); });
    place(isMobile ? 18 : 32, 2.8, (x, z, y) => {
      const s = 0.9 + R() * 0.5; oliveT.push({ x, y: y + 1.1 * s, z, s, ry: R() * TAU });
      for (let k = 0; k < 5; k++) oliveC.push({ x: x + (R() - 0.5) * 2.6 * s, y: y + (2.5 + R() * 1.1) * s, z: z + (R() - 0.5) * 2.6 * s, s: (0.9 + R() * 0.6) * s, ry: R() * 3 });
      addCircle(x, z, 0.6);
    });
    place(isMobile ? 12 : 22, 2.8, (x, z, y) => {
      const s = 1 + R() * 0.5; blossomT.push({ x, y: y + 1.1 * s, z, s });
      for (let k = 0; k < 6; k++) blossomC.push({ x: x + (R() - 0.5) * 3 * s, y: y + (2.7 + R() * 1.2) * s, z: z + (R() - 0.5) * 3 * s, s: (0.9 + R() * 0.6) * s });
      for (let k = 0; k < 4; k++) blossomCards.push({ x: x + (R() - 0.5) * 3 * s, y: y + (2.2 + R() * 1.2) * s, z: z + (R() - 0.5) * 3 * s, s: 1.6 * s, ry: R() * TAU });
      addCircle(x, z, 0.6);
    });
    // olive trees inside the museum planters
    for (const p of museumPlants) {
      const x = MUSEUM.x + Math.sin(p.a) * p.r, z = MUSEUM.z + Math.cos(p.a) * p.r;
      oliveT.push({ x, y: 2, z, s: 0.95 });
      for (let k = 0; k < 5; k++) oliveC.push({ x: x + (R() - 0.5) * 2.2, y: 3.3 + R() * 1, z: z + (R() - 0.5) * 2.2, s: 0.8 + R() * 0.4, ry: R() * 3 });
    }
    const cypGeo = new THREE.LatheGeometry([[0, 0], [0.55, 0.4], [1.0, 1.6], [1.05, 3], [0.85, 4.8], [0.45, 6.3], [0.06, 7.2]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
    { const p = cypGeo.attributes.position; const RR = rng(2); for (let i = 0; i < p.count; i++) { const k = 1 + (RR() - 0.5) * 0.16; p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } cypGeo.computeVertexNormals(); }
    instanced(cypGeo, M.cypress, cyp);
    instanced(new THREE.CylinderGeometry(0.16, 0.3, 2.2, 7), M.trunk, oliveT.concat(blossomT));
    let blob = mergeVertices(new THREE.IcosahedronGeometry(1, 2).deleteAttribute('normal').deleteAttribute('uv'));
    { const p = blob.attributes.position; const RR = rng(6); for (let i = 0; i < p.count; i++) { const k = 1 + (RR() - 0.5) * 0.2; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k); } blob.computeVertexNormals(); }
    instanced(blob, M.olive, oliveC);
    instanced(blob, M.blossomA, blossomC);
    instanced(cardGeo(1.6, 1.6), cardMat(cards.blossom), blossomCards, { shadow: false });
  }

  village.build(scene);

  await progress(0.78, 'Floating islands & clouds');

  // ---------------------------------------------------------- floating islands
  const floaters = [];
  const windmills = [];
  const cypGeo_small = new THREE.ConeGeometry(0.9, 5, 8); cypGeo_small.translate(0, 2.5, 0);
  {
    const R = rng(1234);
    const spots = [[-170, 40, -40], [180, 55, -60], [-130, 75, -230], [150, 30, 150], [-220, 22, 130], [40, 90, -300], [250, 70, 60], [-70, 45, 240], [-280, 60, -120], [100, 20, 270], [-40, 120, -420], [300, 95, -220]];
    spots.forEach(([x, y, z], i) => {
      const g = new THREE.Group(); g.position.set(x, y, z);
      const ib = new Batcher(); const tmp = new THREE.Group();
      const r = 11 + R() * 16;
      const topG = new THREE.CylinderGeometry(r, r * 0.95, 2.4, 18, 1);
      { const p = topG.attributes.position; for (let k = 0; k < p.count; k++) { const f = 1 + Math.sin(Math.atan2(p.getZ(k), p.getX(k)) * 3 + i) * 0.08; p.setXYZ(k, p.getX(k) * f, p.getY(k), p.getZ(k) * f); } topG.computeVertexNormals(); }
      const topM = new THREE.Mesh(topG, std('#93b86a')); tmp.add(topM);
      const ug = new THREE.ConeGeometry(r * 0.95, r * 2, 16, 5); ug.rotateX(Math.PI);
      const up = ug.attributes.position; for (let k = 0; k < up.count; k++) { const f = 1 + (R() - 0.5) * 0.24; up.setXYZ(k, up.getX(k) * f, up.getY(k), up.getZ(k) * f); }
      ug.computeVertexNormals();
      const under = new THREE.Mesh(ug, i % 2 ? M.rock : M.rockDark); under.position.y = -1.2 - r; tmp.add(under);
      for (let k = 0; k < 4 + R() * 6; k++) { const t = new THREE.Mesh(cypGeo_small, M.cypress); const a = R() * TAU, rr = (0.3 + R() * 0.6) * r; t.position.set(Math.cos(a) * rr, 1.2, Math.sin(a) * rr); t.scale.setScalar(0.8 + R() * 0.6); tmp.add(t); }
      const kind = i % 4;
      if (kind === 0) { // domed observatory
        box(M.wallW, 5, 4, 5, 0, 3.2, 0, tmp);
        const dm = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 12, 0, TAU, 0, Math.PI / 2), M.wallC); dm.position.y = 5.2; tmp.add(dm);
      } else if (kind === 1) { // village cluster
        for (let k = 0; k < 3; k++) { const hx = (k - 1) * 4.5, hz = (R() - 0.5) * 4; box(k % 2 ? M.wallC : M.wallW, 3.6, 3.2, 3.2, hx, 2.8, hz, tmp); const rf = new THREE.Mesh(gable(3.6, 3.2, 1.3, 0.3), M.roof); rf.position.set(hx, 4.4, hz); tmp.add(rf); }
      } else if (kind === 2) { // windmill
        const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2, 7, 14), M.wallW); tw.position.y = 4.6; tmp.add(tw);
        const cp = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.8, 14), M.roof); cp.position.y = 9; tmp.add(cp);
      } else { // tower
        box(M.wallC, 3, 9, 3, 0, 5.6, 0, tmp); const tr = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.4, 4), M.roof); tr.rotation.y = Math.PI / 4; tr.position.y = 11.2; tmp.add(tr);
      }
      ib.addObject(tmp); ib.build(g, { cast: false });
      if (kind === 2) {
        const hub = new THREE.Group(); hub.position.set(0, 7.6, 1.8); g.add(hub);
        for (let k = 0; k < 4; k++) { const bl = new THREE.Mesh(boxGeo, M.trim); bl.scale.set(0.5, 5, 0.06); bl.position.y = 2.6; const arm = new THREE.Group(); arm.rotation.z = k * Math.PI / 2; arm.add(bl); hub.add(arm); }
        windmills.push(hub);
      }
      if (i % 2 === 0) {
        const fall = new THREE.Mesh(new THREE.PlaneGeometry(1.8, r * 2.6), new THREE.MeshBasicMaterial({ color: '#eef8ff', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
        fall.position.set(r * 0.88, -r * 1.25, 0); fall.rotation.y = Math.PI / 2; g.add(fall);
      }
      scene.add(g); floaters.push({ g, y, p: R() * TAU });
    });
  }

  // ---------------------------------------------------------- clouds
  const clouds = [];
  const cloudMats = [TX.cloudTexture(1), TX.cloudTexture(2), TX.cloudTexture(3), TX.cloudTexture(4)].map((map) => new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, color: '#ffffff' }));
  {
    const R = rng(99);
    const add = (n, rMin, rMax, yMin, yMax, sMin, sMax, zBias = 0) => {
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, r = rMin + R() * (rMax - rMin);
        const s = new THREE.Sprite(cloudMats[i % 4]);
        const sc = sMin + R() * (sMax - sMin); s.scale.set(sc * 1.6, sc, 1);
        let y = yMin + R() * (yMax - yMin);
        if (yMax < 0) y = Math.min(y, yMax - sc * 0.38); // keep low clouds below the island rim
        s.position.set(Math.cos(a) * r, y, Math.sin(a) * r + zBias);
        scene.add(s); clouds.push({ s, a, r, sp: (R() - 0.5) * 0.004, zb: zBias });
      }
    };
    add(isMobile ? 70 : 130, 150, 700, -70, -12, 80, 190);
    add(44, 125, 200, -26, -6, 30, 60);
    add(40, 320, 900, 40, 220, 110, 260);
  }

  // ---------------------------------------------------------- envelopes, butterflies, petals
  const envelopes = [];
  let envelopeMat = null;
  {
    const tex = TX.canvasTex(128, 88, (ctx, w, h) => {
      ctx.fillStyle = '#fffaf2'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d9c6b0'; ctx.lineWidth = 3; ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.beginPath(); ctx.moveTo(2, 2); ctx.lineTo(w / 2, h * 0.6); ctx.lineTo(w - 2, 2); ctx.stroke();
      ctx.fillStyle = '#b8322f'; ctx.beginPath(); ctx.arc(w / 2, h * 0.58, 9, 0, TAU); ctx.fill();
    });
    const mat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.4 });
    envelopeMat = mat;
    const geo = new THREE.PlaneGeometry(0.7, 0.48);
    const R = rng(8);
    const spots = [];
    for (let i = 0; i < 9; i++) spots.push([DESTINATIONS.contact.x + (R() - 0.5) * 16, 4 + R() * 10, DESTINATIONS.contact.z + (R() - 0.5) * 16]);
    for (let i = 0; i < 7; i++) spots.push([(R() - 0.5) * 14, 2.5 + R() * 4, 36 + R() * 12]);
    for (let i = 0; i < 6; i++) spots.push([(R() - 0.5) * 30, 5 + R() * 6, -10 - R() * 40]);
    spots.forEach(([x, y, z]) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, heightAt(x, z) + y, z); scene.add(m); envelopes.push({ m, y: m.position.y, p: R() * TAU }); });
  }
  const butterflies = [];
  {
    const R = rng(21);
    const mats = [['#ff9a3c', '#ffd27a'], ['#6fa8ff', '#c3e0ff'], ['#ff8fb8', '#ffe0ee'], ['#ffffff', '#f2e6ff']].map(([a, b]) => new THREE.MeshBasicMaterial({
      map: TX.canvasTex(64, 64, (ctx) => { const g = ctx.createLinearGradient(0, 0, 64, 64); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 30); ctx.bezierCurveTo(10, -6, 66, -4, 58, 26); ctx.bezierCurveTo(64, 40, 40, 64, 0, 36); ctx.fill(); ctx.fillStyle = 'rgba(40,20,10,.7)'; ctx.beginPath(); ctx.arc(44, 18, 4, 0, TAU); ctx.fill(); }),
      transparent: true, alphaTest: 0.3, side: THREE.DoubleSide,
    }));
    const wingGeo = new THREE.PlaneGeometry(0.4, 0.4); wingGeo.translate(0.2, 0, 0); wingGeo.rotateX(-Math.PI / 2);
    const centers = [[0, 50], [-5, 40], [5, 38], [-6, 20], [6, 8], [-38, -12], [38, -16], [-8, -48], [8, -52], [0, 56]];
    for (let i = 0; i < (isMobile ? 10 : 20); i++) {
      const g = new THREE.Group();
      const m = mats[i % mats.length];
      const l = new THREE.Mesh(wingGeo, m), r = new THREE.Mesh(wingGeo, m); r.scale.x = -1;
      g.add(l, r);
      const [cx, cz] = centers[i % centers.length];
      scene.add(g);
      butterflies.push({ g, l, r, cx: cx + (R() - 0.5) * 6, cz: cz + (R() - 0.5) * 6, p: R() * TAU, s: 0.4 + R() * 0.4, rad: 2 + R() * 4 });
    }
  }
  const PETALS = isMobile ? 160 : 340;
  const petalGeo = new THREE.BufferGeometry();
  const petalPos = new Float32Array(PETALS * 3);
  const petalSeed = new Float32Array(PETALS);
  { const R = rng(31); for (let i = 0; i < PETALS; i++) { petalPos.set([(R() - 0.5) * 60, R() * 14, (R() - 0.5) * 60], i * 3); petalSeed[i] = R() * TAU; } }
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  const petals = new THREE.Points(petalGeo, new THREE.PointsMaterial({
    map: TX.canvasTex(32, 32, (ctx) => { ctx.fillStyle = '#ffc1d6'; ctx.beginPath(); ctx.ellipse(16, 16, 12, 7, 0.6, 0, TAU); ctx.fill(); }),
    size: 0.3, transparent: true, depthWrite: false, alphaTest: 0.2,
  }));
  petals.frustumCulled = false;
  scene.add(petals);

  await progress(0.86, 'Waking up Rim');

  // ---------------------------------------------------------- Rim: illustrated character on a hoverboard
  const loader = new THREE.TextureLoader();
  const loadTex = (url) => new Promise((res, rej) => loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; res(t); }, undefined, rej));
  const [charFront, charBack] = await Promise.all([loadTex('assets/img/rim-character.webp'), loadTex('assets/img/rim-character-back.webp')]);
  const rider = makeRider();
  scene.add(rider.root, rider.figure);
  function makeRider() {
    const root = new THREE.Group();
    const board = new THREE.Group();
    const deckShape = new THREE.Shape();
    const L = 0.95, Wd = 0.34;
    deckShape.moveTo(-Wd, -L + Wd); deckShape.absarc(0, -L + Wd, Wd, Math.PI, TAU, false); deckShape.lineTo(Wd, L - Wd); deckShape.absarc(0, L - Wd, Wd, 0, Math.PI, false); deckShape.lineTo(-Wd, -L + Wd);
    const deckGeo = new THREE.ExtrudeGeometry(deckShape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 });
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, new THREE.MeshStandardMaterial({ color: '#2a2f3a', metalness: 0.85, roughness: 0.25, envMapIntensity: 1.6 })); deck.castShadow = true; board.add(deck);
    const gripGeo = new THREE.ShapeGeometry(deckShape); gripGeo.rotateX(-Math.PI / 2);
    const grip = new THREE.Mesh(gripGeo, new THREE.MeshStandardMaterial({ color: '#3b4150', roughness: 0.95 })); grip.scale.set(0.86, 1, 0.9); grip.position.y = 0.035; board.add(grip);
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#5ff3ff').multiplyScalar(2.2), toneMapped: false });
    const rimG = new THREE.Mesh(gripGeo, glowMat); rimG.scale.set(1.02, 1, 1.01); rimG.position.y = -0.11; board.add(rimG);
    const ringGeo = new THREE.TorusGeometry(0.24, 0.035, 8, 32); ringGeo.rotateX(Math.PI / 2);
    for (const z of [-0.55, 0.55]) { const rg = new THREE.Mesh(ringGeo, glowMat); rg.position.set(0, -0.13, z); board.add(rg); }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowTexture('110,240,255'), color: '#7af6ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 }));
    glow.scale.set(3.2, 3.2, 1); glow.position.y = -0.3; board.add(glow);
    const light = new THREE.PointLight('#63f3ff', 6, 7, 1.6); light.position.y = -0.35; board.add(light);
    root.add(board);
    const figure = new THREE.Group();
    const geo = new THREE.PlaneGeometry(CHAR_W, CHAR_H); geo.translate(0, CHAR_H / 2, 0);
    const mat = new THREE.MeshBasicMaterial({ map: charFront, transparent: true, alphaTest: 0.2, toneMapped: false, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(geo, mat); plane.castShadow = true;
    plane.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: charFront, alphaTest: 0.5 });
    const tilt = new THREE.Group(); tilt.add(plane); figure.add(tilt);
    return { root, board, figure, tilt, plane, mat, glow, light };
  }

  const TRAIL = 80;
  function makeTrail(cA, cB, width, offset) {
    const pos = new Float32Array(TRAIL * 2 * 3), col = new Float32Array(TRAIL * 2 * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const idx = []; for (let i = 0; i < TRAIL - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.frustumCulled = false; scene.add(m);
    return { g, pos, col, cA: new THREE.Color(cA), cB: new THREE.Color(cB), width, offset };
  }
  const trails = [makeTrail('#59f4ff', '#7a5cff', 0.1, -0.18), makeTrail('#c46bff', '#ff6bd8', 0.08, 0.18)];
  const trailHist = [];

  // ---------------------------------------------------------- hero title in the sky
  let titleMesh = null;
  function buildTitle(twoLines) {
    if (titleMesh) { scene.remove(titleMesh); titleMesh.material.map.dispose(); }
    const t = twoLines
      ? TX.textTexture(['Rim', 'Mazgout'], { w: 1024, h: 900, font: '500 330px "Playfair Display", Georgia, serif', color: '#2a1e2c', lineH: 0.95 })
      : TX.textTexture(['Rim Mazgout'], { w: 2048, h: 420, font: '500 330px "Playfair Display", Georgia, serif', color: '#2a1e2c' });
    titleMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    titleMesh.userData.aspect = twoLines ? 1024 / 900 : 2048 / 420;
    titleMesh.renderOrder = 1;
    scene.add(titleMesh);
  }

  // ---------------------------------------------------------- labels
  const labels = [];
  if (labelsEl) {
    for (const [id, d] of Object.entries(DESTINATIONS)) {
      const b = document.createElement('button');
      b.className = 'world-label'; b.type = 'button';
      b.innerHTML = `<span class="pin" aria-hidden="true"></span>${d.label}`;
      b.setAttribute('aria-label', `Travel to ${d.label}`);
      b.addEventListener('click', () => callbacks.onDestination?.(id));
      labelsEl.appendChild(b);
      labels.push({ el: b, pos: new THREE.Vector3(d.x + (id === 'contact' ? 2 : 0), heightAt(d.x, d.z) + d.y, d.z + (id === 'contact' ? -7.5 : 0)) });
    }
  }

  const zones = [
    { id: 'about', x: DESTINATIONS.about.door.x, z: DESTINATIONS.about.door.z, r: 5, text: 'About Rim', kind: 'section' },
    { id: 'contact', x: DESTINATIONS.contact.door.x, z: DESTINATIONS.contact.door.z, r: 5, text: 'Contact', kind: 'section' },
    { id: 'projects', x: 0, z: -56, r: 4.5, text: 'Projects overview', kind: 'section' },
    ...exhibits.map((e) => ({ id: e.id, x: e.x, z: e.z, r: 4.4, text: e.title, kind: 'project' })),
  ];

  await progress(0.95, 'Almost there');

  // ---------------------------------------------------------- state
  const input = { f: 0, t: 0, boost: false, jump: false, interact: false };
  const player = { x: START.x, z: START.z, y: heightAt(START.x, START.z) + 0.5, vy: 0, vx: 0, vz: 0, heading: 0, grounded: true, speed: 0, roll: 0, pitch: 0 };
  const cam = { yawOff: 0, pitch: 0.26, dist: 7.5, dragging: false, lastX: 0, lastY: 0, moved: 0 };
  let mode = 'intro'; // intro | hero | transition | follow
  let transT = 0;
  let controlsEnabled = false;
  let paused = false;
  let timeMode = reducedMotion ? 'day' : 'auto';
  let dayT = 0.14;
  let hopT = 0;
  let currentZone = null;
  let elapsed = 0;
  const mouse = { x: 0, y: 0 };
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();

  function resolveCollisions(p, rad) {
    let nx = 0, nz = 0;
    for (const c of colliders) {
      const dx = p.x - c.x, dz = p.z - c.z;
      if (Math.abs(dx) > c.b + rad || Math.abs(dz) > c.b + rad) continue;
      if (c.t === 'c') {
        const d = Math.hypot(dx, dz), min = c.r + rad;
        if (d < min && d > 1e-6) { const k = (min - d) / d; p.x += dx * k; p.z += dz * k; nx += dx / d; nz += dz / d; }
      } else {
        let lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
        const ex = c.hw + rad, ez = c.hd + rad;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          let nlx = 0, nlz = 0;
          if (ex - Math.abs(lx) < ez - Math.abs(lz)) { nlx = Math.sign(lx) || 1; lx = nlx * ex; } else { nlz = Math.sign(lz) || 1; lz = nlz * ez; }
          p.x = c.x + lx * c.c + lz * c.s; p.z = c.z - lx * c.s + lz * c.c;
          nx += nlx * c.c + nlz * c.s; nz += -nlx * c.s + nlz * c.c;
        }
      }
    }
    const r = Math.hypot(p.x, p.z);
    if (r > ISLAND_R - 6) { const k = (ISLAND_R - 6) / r; p.x *= k; p.z *= k; nx -= p.x / r; nz -= p.z / r; }
    const nl = Math.hypot(nx, nz);
    return nl > 0 ? { x: nx / nl, z: nz / nl } : null;
  }
  const inMuseum = (x, z) => Math.hypot(x - MUSEUM.x, z - MUSEUM.z) < MUSEUM.r;
  const groundAt = (x, z) => (inMuseum(x, z) ? 0.06 : heightAt(x, z));

  function teleport(x, z, heading) {
    player.x = x; player.z = z; player.heading = heading; player.vx = player.vz = 0; player.vy = 0;
    player.y = groundAt(x, z) + 0.5; cam.yawOff = 0; trailHist.length = 0;
    snapCamera();
  }

  function followTarget(out, look) {
    const h = player.heading + cam.yawOff;
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    let dist = cam.dist;
    const inside = inMuseum(player.x, player.z);
    if (inside) dist = Math.min(dist, 10);
    look.set(player.x, player.y + (inside ? 2.4 : 1.5), player.z);
    out.set(player.x - Math.sin(h) * cp * dist, player.y + 1.5 + sp * dist, player.z - Math.cos(h) * cp * dist);
    tmpV2.copy(out).sub(look); const len = tmpV2.length(); tmpV2.divideScalar(len);
    raycaster.set(look, tmpV2); raycaster.far = len;
    const hit = raycaster.intersectObjects(occluders, false)[0];
    if (hit) out.copy(look).addScaledVector(tmpV2, Math.max(1.6, hit.distance - 0.6));
    const gy = groundAt(out.x, out.z) + 0.8; if (out.y < gy) out.y = gy;
    if (inside && out.y > 8.6) out.y = 8.6;
  }
  // Hero framing: Rim faces the camera, the village and museum spread out behind her.
  function heroTarget(out, look) {
    const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
    const portrait = camera.aspect < 0.9;
    const d = portrait ? 5.2 : 3.9;
    look.set(player.x + mouse.x * 0.1, player.y + (portrait ? 0.95 : 0.85) - mouse.y * 0.06, player.z);
    out.set(player.x + fx * d + mouse.x * 0.35, player.y + 0.55 - mouse.y * 0.15, player.z + fz * d);
  }
  const camLook = new THREE.Vector3();
  function snapCamera() { followTarget(camera.position, camLook); camera.lookAt(camLook); }

  // ---------------------------------------------------------- pointer
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'follow' || e.button > 0) return;
    cam.dragging = true; cam.lastX = e.clientX; cam.lastY = e.clientY; cam.moved = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!cam.dragging) return;
    const dx = e.clientX - cam.lastX, dy = e.clientY - cam.lastY;
    cam.moved += Math.abs(dx) + Math.abs(dy);
    cam.yawOff -= dx * 0.006; cam.pitch = clamp(cam.pitch + dy * 0.004, 0.02, 1.15);
    cam.lastX = e.clientX; cam.lastY = e.clientY;
  });
  const endDrag = (e) => {
    if (!cam.dragging) return;
    cam.dragging = false;
    if (cam.moved < 6) {
      const ndc = new THREE.Vector2((e.clientX / canvas.clientWidth) * 2 - 1, -(e.clientY / canvas.clientHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, camera); raycaster.far = 60;
      const hit = raycaster.intersectObjects(exhibitScreens, false)[0];
      if (hit) callbacks.onInteract?.({ kind: 'project', id: hit.object.userData.projectId });
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', () => { cam.dragging = false; });
  canvas.addEventListener('wheel', (e) => {
    if (mode !== 'follow') return;
    e.preventDefault();
    cam.dist = clamp(cam.dist * (1 + Math.sign(e.deltaY) * 0.1), 3.5, 28);
  }, { passive: false });
  window.addEventListener('pointermove', (e) => { mouse.x = (e.clientX / window.innerWidth) * 2 - 1; mouse.y = (e.clientY / window.innerHeight) * 2 - 1; });

  // ---------------------------------------------------------- time of day
  const C = (h) => new THREE.Color(h);
  const COL = {
    topDay: C('#2a6dcf'), topNight: C('#081638'), horDay: C('#bfdaf5'), horNight: C('#26407a'), horSet: C('#f6b48a'),
    fogDay: C('#d3e6f7'), fogNight: C('#1b2c58'), fogSet: C('#f0c4a6'),
    hemiSkyDay: C('#d4e6ff'), hemiSkyNight: C('#3a4f8e'), hemiGrDay: C('#c2ad86'), hemiGrNight: C('#1e1c2a'),
    sunDay: C('#fff0da'), sunSet: C('#ffb27a'), moon: C('#a8bcff'),
    cloudDay: C('#ffffff'), cloudNight: C('#5a6a9c'), cloudSet: C('#ffd3c0'),
    charDay: C('#ffffff'), charNight: C('#c9cfe8'),
  };
  const tc = new THREE.Color();
  let nightness = 0;
  let lampLightT = 0;
  function applyTime(dt) {
    const a = dayT * TAU;
    const elev = Math.sin(a) * 0.85 + 0.25;
    const sunDir = tmpV.set(Math.cos(a) * 0.8, elev, -0.6).normalize();
    const day = smooth(-0.12, 0.3, elev);
    const set = (1 - smooth(0.05, 0.45, elev)) * smooth(-0.22, 0.05, elev);
    nightness = 1 - day;
    skyUniforms.sunDir.value.copy(sunDir);
    skyUniforms.top.value.copy(COL.topNight).lerp(COL.topDay, day);
    skyUniforms.horizon.value.copy(COL.horNight).lerp(COL.horDay, day).lerp(COL.horSet, set * 0.8);
    skyUniforms.bottom.value.copy(skyUniforms.horizon.value);
    skyUniforms.sunColor.value.copy(COL.sunDay).lerp(COL.sunSet, set).multiplyScalar(day);
    skyUniforms.glow.value = 1 + set * 2;
    scene.fog.color.copy(COL.fogNight).lerp(COL.fogDay, day).lerp(COL.fogSet, set * 0.7);
    hemi.color.copy(COL.hemiSkyNight).lerp(COL.hemiSkyDay, day);
    hemi.groundColor.copy(COL.hemiGrNight).lerp(COL.hemiGrDay, day);
    hemi.intensity = 0.4 + 0.55 * day;
    if (envelopeMat) { envelopeMat.emissiveIntensity = 0.02 + 0.38 * day; envelopeMat.color.setScalar(0.35 + 0.65 * day); }
    const sunUp = elev > 0;
    const ld = sunUp ? sunDir : tmpV2.copy(sunDir).negate();
    sun.color.copy(sunUp ? tc.copy(COL.sunDay).lerp(COL.sunSet, set) : COL.moon);
    sun.intensity = sunUp ? 2.8 * smooth(0, 0.25, elev) : 0.7 * smooth(0, 0.25, -elev);
    sun.position.set(player.x + ld.x * 100, Math.max(ld.y, 0.2) * 100 + player.y, player.z + ld.z * 100);
    sun.target.position.set(player.x, player.y, player.z);
    starMat.opacity = smooth(0.4, 0.95, nightness);
    const mdir = tmpV3.set(-0.35, 0.32, -1).normalize();
    moonGroup.position.copy(camera.position).addScaledVector(mdir, 1500);
    moonGroup.lookAt(camera.position);
    moonDisc.material.opacity = smooth(0.35, 0.9, nightness); moonGlow.material.opacity = moonDisc.material.opacity * 0.6;
    M.window.emissiveIntensity = 0.08 + 2.6 * nightness;
    M.lampGlass.emissiveIntensity = 0.3 + 4 * nightness;
    if (M.clockFace) M.clockFace.emissiveIntensity = 0.05 + 0.9 * nightness;
    lampGlowMat.opacity = 0.05 + 0.85 * nightness;
    poolMat.opacity = 0.55 * nightness;
    M.curbLight.color.setRGB(1, 0.82, 0.55).multiplyScalar(0.6 + 2.4 * nightness);
    M.led.color.setRGB(1, 0.79, 0.51).multiplyScalar(1.2 + 1.6 * nightness);
    pathMat.roughness = 0.75 - 0.45 * nightness;
    // fade the light shaft out when the camera is inside it, so it doesn't wash out the view
    const sd = Math.hypot(camera.position.x - MUSEUM.x - 1.5, camera.position.z - MUSEUM.z - 2);
    for (const m of dayOnly) m.opacity = 0.9 * day * (m === shaftMatRef ? 0.4 * smooth(15, 20, sd) : 1);
    for (const l of museumLights) l.intensity = 30 + 50 * nightness;
    rider.light.intensity = 3 + 9 * nightness;
    rider.mat.color.copy(COL.charNight).lerp(COL.charDay, day);
    for (const m of cloudMats) m.color.copy(COL.cloudNight).lerp(COL.cloudDay, day).lerp(COL.cloudSet, set * 0.7);
    for (const m of envMats) m.envMapIntensity = (m.userData.env ?? 1) * (0.25 + 0.75 * day);
    bloom.strength = 0.18 + 0.42 * nightness;
    bloom.threshold = 1.1 - 0.25 * nightness;
    bloom.radius = 0.4 + 0.2 * nightness;
    renderer.toneMappingExposure = 0.92 + 0.08 * day;
    // move a few real point lights to the lamps nearest the player at night
    lampLightT -= dt;
    if (lampLightT <= 0) {
      lampLightT = 0.4;
      const sorted = lamps.map((l) => ({ l, d: (l.x - player.x) ** 2 + (l.z - player.z) ** 2 })).sort((a, b) => a.d - b.d);
      lampLights.forEach((pl, i) => { const s = sorted[i]; if (s) pl.position.set(s.l.x, s.l.y - 0.4, s.l.z); });
    }
    for (const pl of lampLights) pl.intensity = 14 * smooth(0.35, 0.8, nightness);
  }
  for (const m of envMats) m.userData.env = m.envMapIntensity;

  // ---------------------------------------------------------- update loop
  function updatePlayer(dt) {
    const fwdX = Math.sin(player.heading), fwdZ = Math.cos(player.heading);
    const rightX = Math.cos(player.heading), rightZ = -Math.sin(player.heading);
    let along = player.vx * fwdX + player.vz * fwdZ;
    let lat = player.vx * rightX + player.vz * rightZ;
    const active = controlsEnabled && !paused && mode === 'follow';
    const f = active ? input.f : 0, t = active ? input.t : 0;
    const boost = active && input.boost;
    const maxF = boost ? 28 : 15;
    const turnRate = 2.6 - Math.min(Math.abs(along) / 30, 0.9);
    player.heading -= t * turnRate * dt;
    if (f > 0) along += f * (boost ? 34 : 20) * dt * (1 - Math.max(0, along) / (maxF + 4));
    else if (f < 0) along += f * (along > 0 ? 34 : 12) * dt;
    else along = damp(along, 0, 1.8, dt);
    along = clamp(along, -6, maxF);
    lat = damp(lat, 0, 7, dt);
    const nfx = Math.sin(player.heading), nfz = Math.cos(player.heading);
    const nrx = Math.cos(player.heading), nrz = -Math.sin(player.heading);
    player.vx = nfx * along + nrx * lat;
    player.vz = nfz * along + nrz * lat;
    const steps = Math.ceil(Math.hypot(player.vx, player.vz) * dt / 0.4) || 1;
    for (let i = 0; i < steps; i++) {
      player.x += player.vx * dt / steps; player.z += player.vz * dt / steps;
      const n = resolveCollisions(player, 0.6);
      if (n) { const vn = player.vx * n.x + player.vz * n.z; if (vn < 0) { player.vx -= vn * n.x * 1.2; player.vz -= vn * n.z * 1.2; } }
    }
    player.speed = Math.hypot(player.vx, player.vz);
    const ground = groundAt(player.x, player.z);
    const heroLift = mode === 'intro' || mode === 'hero' ? 0.35 : 0;
    const hover = ground + 0.5 + heroLift + Math.sin(elapsed * 2.4) * 0.07;
    if (active && input.jump && player.grounded) { player.vy = 9.5; player.grounded = false; callbacks.onJump?.(); }
    input.jump = false;
    if (!player.grounded) {
      player.vy -= 26 * dt; player.y += player.vy * dt;
      if (player.y <= hover) { player.y = hover; player.vy = 0; player.grounded = true; }
    } else player.y = damp(player.y, hover, 10, dt);
    player.roll = damp(player.roll, t * clamp(along / 12, -0.4, 1) * 0.3, 6, dt);
    player.pitch = damp(player.pitch, (f > 0 ? 0.08 : f < 0 ? -0.08 : 0) * (boost ? 1.6 : 1), 4, dt);
    if (active && !cam.dragging && player.speed > 2) cam.yawOff = damp(cam.yawOff, 0, 1.6, dt);
  }

  function animateRider(dt, rdt) {
    const r = rider;
    r.root.position.set(player.x, player.y, player.z);
    r.root.rotation.set(0, player.heading, 0);
    r.board.rotation.set(player.pitch * 0.6, 0, -player.roll);
    // billboard the illustration toward the camera; swap to the back view when seen from behind
    const toCamX = camera.position.x - player.x, toCamZ = camera.position.z - player.z;
    const yaw = Math.atan2(toCamX, toCamZ);
    const facing = (Math.sin(player.heading) * toCamX + Math.cos(player.heading) * toCamZ) / (Math.hypot(toCamX, toCamZ) || 1);
    const map = facing >= 0 ? charFront : charBack;
    if (r.mat.map !== map) { r.mat.map = map; r.plane.customDepthMaterial.map = map; r.mat.needsUpdate = true; }
    let hop = 0;
    if (hopT > 0) { hopT = Math.max(0, hopT - rdt); const t = 1 - hopT / 1.6; hop = Math.max(0, Math.sin(t * Math.PI * 2)) * 0.28 * (1 - t); }
    r.figure.position.set(player.x, player.y + 0.08 + hop, player.z);
    r.figure.rotation.set(0, yaw, 0);
    const sideK = Math.max(0.42, Math.abs(facing));
    const breathe = 1 + Math.sin(elapsed * 2.1) * 0.006;
    r.tilt.scale.set(sideK, breathe, 1);
    r.tilt.rotation.z = player.roll * 0.9 * (facing >= 0 ? -1 : 1) + Math.sin(elapsed * 1.3) * 0.01;
    r.tilt.rotation.x = -player.pitch * 0.5;
    const sp = clamp(player.speed / 15, 0, 1.6);
    r.glow.material.opacity = 0.55 + sp * 0.3 + Math.sin(elapsed * 8) * 0.05;
    r.board.visible = true;
  }

  function updateTrail() {
    const sp = clamp(player.speed / 16, 0, 1);
    const g = groundAt(player.x, player.z);
    trailHist.unshift({ x: player.x - Math.sin(player.heading) * 0.8, z: player.z - Math.cos(player.heading) * 0.8, y: Math.max(g + 0.12, player.y - 0.35), h: player.heading });
    if (trailHist.length > TRAIL) trailHist.length = TRAIL;
    for (const tr of trails) {
      for (let i = 0; i < TRAIL; i++) {
        const p = trailHist[Math.min(i, trailHist.length - 1)];
        const w = tr.width * (1 - i / TRAIL) + 0.02;
        const rx = Math.cos(p.h), rz = -Math.sin(p.h);
        const wob = Math.sin(i * 0.25 + elapsed * 3) * 0.15 * (i / TRAIL);
        const cx = p.x + rx * (tr.offset + wob), cz = p.z + rz * (tr.offset + wob);
        tr.pos.set([cx - rx * w, p.y, cz - rz * w, cx + rx * w, p.y, cz + rz * w], i * 6);
        const k = (1 - i / TRAIL) * sp * 1.6;
        tc.copy(tr.cA).lerp(tr.cB, i / TRAIL).multiplyScalar(k);
        tr.col.set([tc.r, tc.g, tc.b, tc.r, tc.g, tc.b], i * 6);
      }
      tr.g.attributes.position.needsUpdate = true; tr.g.attributes.color.needsUpdate = true;
    }
  }

  function updateZones() {
    let z = null;
    if (mode === 'follow') for (const zn of zones) if (Math.hypot(player.x - zn.x, player.z - zn.z) < zn.r) { z = zn; break; }
    if (z !== currentZone) { currentZone = z; callbacks.onZone?.(z); }
    if (input.interact) { input.interact = false; if (currentZone && controlsEnabled && !paused) callbacks.onInteract?.(currentZone); }
  }

  const proj = new THREE.Vector3();
  function updateLabels() {
    const show = mode === 'follow';
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const l of labels) {
      proj.copy(l.pos).project(camera);
      const dist = camera.position.distanceTo(l.pos);
      const sy = (-proj.y * 0.5 + 0.5) * h;
      const visible = show && proj.z < 1 && Math.abs(proj.x) < 1.05 && sy > 110 && sy < h - 40 && dist < 190;
      l.el.classList.toggle('is-visible', visible);
      l.el.tabIndex = visible ? 0 : -1;
      if (visible) l.el.style.transform = `translate(${(proj.x * 0.5 + 0.5) * w}px, ${sy}px) translate(-50%, -100%)`;
    }
  }

  function updateAmbient(dt) {
    for (const f of floaters) { f.g.position.y = f.y + Math.sin(elapsed * 0.35 + f.p) * 1.6; f.g.rotation.y += dt * 0.008; }
    for (const w of windmills) w.rotation.z += dt * 0.6;
    for (const c of clouds) { c.a += c.sp * dt; c.s.position.x = Math.cos(c.a) * c.r; c.s.position.z = Math.sin(c.a) * c.r + c.zb; }
    for (const e of envelopes) { e.m.position.y = e.y + Math.sin(elapsed * 1.1 + e.p) * 0.5; e.m.rotation.set(Math.sin(elapsed * 0.7 + e.p) * 0.4, elapsed * 0.4 + e.p, Math.cos(elapsed * 0.8 + e.p) * 0.3); }
    for (const b of butterflies) {
      const t = elapsed * b.s + b.p;
      const x = b.cx + Math.cos(t) * b.rad, z = b.cz + Math.sin(t * 1.3) * b.rad;
      b.g.position.set(x, heightAt(x, z) + 1.3 + Math.sin(t * 2.3) * 0.5, z);
      b.g.rotation.y = -t + Math.PI / 2;
      const flap = Math.sin(elapsed * 16 + b.p) * 0.9;
      b.l.rotation.z = flap; b.r.rotation.z = -flap;
    }
    for (const s of spinning) s.o.rotation.y += dt * s.s;
    const now = new Date(); const hrs = (now.getHours() % 12) + now.getMinutes() / 60;
    for (const c of clockHands) { c.hh.rotation.z = -hrs / 12 * TAU; c.mh.rotation.z = -now.getMinutes() / 60 * TAU - elapsed * 0.02; }
    const pa = petalGeo.attributes.position.array;
    for (let i = 0; i < PETALS; i++) {
      let x = pa[i * 3], y = pa[i * 3 + 1], z = pa[i * 3 + 2];
      x += (0.8 + Math.sin(elapsed + petalSeed[i]) * 0.5) * dt; y -= 0.5 * dt; z += Math.cos(elapsed * 0.7 + petalSeed[i]) * 0.4 * dt;
      if (y < 0) y = 14;
      if (x > 30) x -= 60; if (x < -30) x += 60; if (z > 30) z -= 60; if (z < -30) z += 60;
      pa[i * 3] = x; pa[i * 3 + 1] = y; pa[i * 3 + 2] = z;
    }
    petals.position.set(player.x, player.y - 3, player.z);
    petalGeo.attributes.position.needsUpdate = true;
  }

  function updateTitle() {
    if (!titleMesh) return;
    const dist = camera.position.distanceTo(rider.root.position) + 16;
    camera.getWorldDirection(tmpV2);
    titleMesh.position.copy(camera.position).addScaledVector(tmpV2, dist);
    titleMesh.quaternion.copy(camera.quaternion);
    const viewH = 2 * dist * Math.tan((camera.fov * DEG) / 2);
    const viewW = viewH * camera.aspect;
    const twoLines = camera.aspect < 0.9;
    let w = viewW * (twoLines ? 0.92 : 0.9);
    let h = w / titleMesh.userData.aspect;
    if (h > viewH * 0.6) { h = viewH * 0.6; w = h * titleMesh.userData.aspect; }
    titleMesh.scale.set(w, h, 1);
    tmpV.set(0, 1, 0).applyQuaternion(camera.quaternion);
    titleMesh.position.addScaledVector(tmpV, viewH * (twoLines ? 0.17 : 0.06));
  }

  // screen rectangle of the character (used to align the HTML intro image with the 3D figure)
  const rectPts = [new THREE.Vector3(), new THREE.Vector3()];
  function riderRect() {
    rider.figure.updateMatrixWorld(true);
    rectPts[0].set(-CHAR_W / 2, 0, 0); rectPts[1].set(CHAR_W / 2, CHAR_H, 0);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const out = rectPts.map((p) => { const v = p.clone().applyMatrix4(rider.plane.matrixWorld).project(camera); return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h }; });
    return { left: Math.min(out[0].x, out[1].x), top: out[1].y, width: Math.abs(out[1].x - out[0].x), height: out[0].y - out[1].y };
  }

  let last = performance.now();
  let running = false;
  let quality = 2, perfAcc = 0, perfN = 0;
  function setQuality(q) {
    quality = q;
    const pr = q === 2 ? DPR : q === 1 ? Math.min(DPR, 1) : Math.min(DPR, 0.75);
    renderer.setPixelRatio(pr); composer.setPixelRatio(pr);
    if (q === 0) { bloom.enabled = false; sun.castShadow = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; }
    resize();
  }
  const camPos = new THREE.Vector3(), camTarget = new THREE.Vector3(), heroPos = new THREE.Vector3(), heroLook = new THREE.Vector3();
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (document.hidden || paused) { last = now; return; }
    const rdt = Math.min((now - last) / 1000, 0.5);
    const dt = Math.min(rdt, 0.05);
    last = now;
    elapsed += dt;
    if (timeMode === 'auto' && mode === 'follow') dayT = (dayT + rdt / 30) % 1;
    else if (timeMode === 'day' || (timeMode === 'auto' && mode !== 'follow')) dayT = damp(dayT, 0.14, 2, rdt);
    else if (timeMode === 'night') dayT = damp(dayT, 0.7, 2, rdt);

    updatePlayer(dt);

    if (mode === 'intro' || mode === 'hero') {
      heroTarget(heroPos, heroLook);
      camera.position.lerp(heroPos, 1 - Math.exp(-3 * rdt));
      camLook.lerp(heroLook, 1 - Math.exp(-3 * rdt));
      camera.lookAt(camLook);
    } else if (mode === 'transition') {
      transT = Math.min(1, transT + rdt / (reducedMotion ? 0.01 : 2.0));
      const e = transT < 0.5 ? 4 * transT ** 3 : 1 - (-2 * transT + 2) ** 3 / 2;
      player.heading = lerp(0, START.heading, smooth(0.05, 0.55, transT));
      heroTarget(heroPos, heroLook); followTarget(camPos, camTarget);
      camera.position.copy(heroPos).lerp(camPos, e);
      camera.position.y += Math.sin(e * Math.PI) * 1.5;
      camLook.copy(heroLook).lerp(camTarget, e);
      camera.lookAt(camLook);
      if (titleMesh) titleMesh.material.opacity = 1 - smooth(0, 0.5, transT);
      if (transT >= 1) { mode = 'follow'; if (titleMesh) titleMesh.visible = false; callbacks.onExploreReady?.(); }
    } else {
      followTarget(camPos, camTarget);
      camera.position.lerp(camPos, 1 - Math.exp(-7 * dt));
      camLook.lerp(camTarget, 1 - Math.exp(-12 * dt));
      camera.lookAt(camLook);
    }
    animateRider(dt, rdt);
    updateTrail();
    if (mode !== 'follow') updateTitle();
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);
    applyTime(rdt);
    updateAmbient(dt);
    updateZones();
    updateLabels();
    callbacks.onFrame?.({ speed: player.speed, night: nightness, rect: mode === 'intro' || mode === 'hero' ? riderRect() : null });
    if (bloom.enabled) composer.render(); else renderer.render(scene, camera);
    // adaptive quality: step down resolution, then bloom and shadows, if frames are slow
    if (!lockQuality && quality > 0) {
      perfAcc += rdt; perfN++;
      if (perfN >= 45) { if (perfAcc / perfN > 0.042) setQuality(quality - 1); perfAcc = 0; perfN = 0; }
    }
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 60 : 48;
    camera.updateProjectionMatrix();
    const two = camera.aspect < 0.9;
    if (!titleMesh || titleMesh.userData.two !== two) { buildTitle(two); titleMesh.userData.two = two; titleMesh.visible = mode !== 'follow'; }
  }
  window.addEventListener('resize', resize);
  resize();
  heroTarget(camera.position, camLook); camera.lookAt(camLook);
  applyTime(0);
  rider.figure.visible = false;
  renderer.compile(scene, camera);
  await progress(1, 'Ready');

  return {
    input,
    start() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } },
    stop() { running = false; },
    renderOnce() { composer.render(); },
    showRider(v) { rider.figure.visible = v; },
    showBoard(v) { rider.root.visible = v; },
    riderRect,
    setHero() { if (mode === 'intro') mode = 'hero'; rider.figure.visible = true; rider.root.visible = true; },
    wave() { hopT = reducedMotion ? 0 : 1.6; },
    explore() {
      if (mode !== 'hero' && mode !== 'intro') return;
      rider.figure.visible = true;
      mode = 'transition'; transT = 0; controlsEnabled = true;
      if (titleMesh) titleMesh.material.opacity = 1;
    },
    isExploring: () => mode === 'transition' || mode === 'follow',
    setPaused(p) { paused = p; },
    setTimeMode(m, snap = false) { timeMode = m; if (snap && m !== 'auto') { dayT = m === 'night' ? 0.7 : 0.14; applyTime(0); } },
    getTimeMode: () => timeMode,
    travel(id) {
      rider.figure.visible = true;
      if (mode !== 'follow') { mode = 'follow'; controlsEnabled = true; if (titleMesh) titleMesh.visible = false; callbacks.onExploreReady?.(); }
      if (id === 'start') return teleport(START.x, START.z, START.heading);
      const d = DESTINATIONS[id];
      if (d) return teleport(d.door.x, d.door.z, d.door.heading);
      const ex = exhibits.find((e) => e.id === id);
      if (ex) teleport(MUSEUM.x + Math.sin(ex.a) * 16, MUSEUM.z + Math.cos(ex.a) * 16, ex.a);
    },
    reset() { teleport(START.x, START.z, START.heading); },
    getMap() {
      return {
        radius: ISLAND_R, paths: pathCurves.map((p) => ({ w: p.w, pts: p.pts.filter((_, i) => i % 3 === 0).map((v) => [v.x, v.z]) })),
        houses, museum: MUSEUM, destinations: DESTINATIONS, exhibits,
        player: { x: player.x, z: player.z, heading: player.heading },
      };
    },
    resize,
  };
}
