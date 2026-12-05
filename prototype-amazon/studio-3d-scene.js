/*
 * Live 3D studio: a wheel assembly rendered in real time with physically based materials.
 * The alloy wheel, tire, brake disc and caliper are generated here as real geometry;
 * the spike lug nuts are Matías's own Blender model (creatives/3d/spike_lug_nut_M14x1_5.glb).
 */
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/addons/controls/OrbitControls.js';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from '../vendor/three/addons/environments/RoomEnvironment.js';
import { mergeVertices } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '../vendor/three/addons/geometries/RoundedBoxGeometry.js';

const NUT_MODEL = '/creatives/3d/spike_lug_nut_M14x1_5.glb';
const TIRE_OUTER = 0.33;
const TIRE_INNER = 0.214;
const TIRE_HALF_WIDTH = 0.112;
const HUB_FACE = 0.036;
const PCD_RADIUS = 0.05715; // 5 x 114.3 mm bolt pattern
const NUT_LENGTH = 0.119;   // 119 mm spike nut, as modeled

const FINISHES = {
  nut: {
    chrome: { color: 0xf3f5f7, metalness: 1, roughness: 0.06 },
    black: { color: 0x15171a, metalness: 0.85, roughness: 0.3 },
    gold: { color: 0xe3b25c, metalness: 1, roughness: 0.16 },
    red: { color: 0xc0161f, metalness: 0.75, roughness: 0.24 }
  },
  rim: {
    silver: { face: { color: 0xeef1f4, metalness: 1, roughness: 0.14 }, body: { color: 0xb9c0c7, metalness: 1, roughness: 0.32 } },
    graphite: { face: { color: 0xc9ced3, metalness: 1, roughness: 0.12 }, body: { color: 0x3a4047, metalness: 0.9, roughness: 0.34 } },
    black: { face: { color: 0x22262b, metalness: 0.8, roughness: 0.2 }, body: { color: 0x101214, metalness: 0.7, roughness: 0.42 } }
  }
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* Tire: superellipse cross-section revolved around the axle, resampled by arc length, with a directional tread carved into the crown. */
function tireGeometry(segments, profileCount) {
  const dense = [];
  const rc = (TIRE_OUTER + TIRE_INNER) / 2, h = (TIRE_OUTER - TIRE_INNER) / 2, n = 5;
  for (let i = 0; i < 2400; i++) {
    const t = (i / 2400) * Math.PI * 2, s = Math.sin(t), c = Math.cos(t);
    dense.push([rc + h * Math.sign(s) * Math.pow(Math.abs(s), 2 / n), TIRE_HALF_WIDTH * Math.sign(c) * Math.pow(Math.abs(c), 2 / n)]);
  }
  const lengths = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    lengths.push(lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = lengths[lengths.length - 1], profile = [];
  for (let k = 0, j = 0; k < profileCount; k++) {
    const target = (k / profileCount) * total;
    while (lengths[j + 1] < target) j++;
    const a = dense[j], b = dense[(j + 1) % dense.length], f = (target - lengths[j]) / (lengths[j + 1] - lengths[j] || 1);
    profile.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  const blocks = 58, depth = 0.0105;
  const positions = new Float32Array(segments * profileCount * 3);
  let p = 0;
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2, cos = Math.cos(theta), sin = Math.sin(theta);
    for (let k = 0; k < profileCount; k++) {
      let [r, z] = profile[k];
      const az = Math.abs(z);
      const crown = smooth(TIRE_OUTER - 0.022, TIRE_OUTER - 0.006, r);
      if (crown > 0) {
        const ribs = 1 - smooth(0.0045, 0.0075, Math.abs(az - 0.04));
        const u = theta * blocks / (Math.PI * 2) + az * 7.5 + (z < 0 ? 0.5 : 0);
        const s = Math.abs((u - Math.floor(u)) - 0.5) * 2;
        const lateral = smooth(0.7, 0.8, s) * smooth(0.012, 0.018, az) * (1 - smooth(0.098, 0.106, az) * 0.6);
        const sipe = smooth(0.93, 0.97, Math.abs(((u + 0.5) - Math.floor(u + 0.5)) - 0.5) * 2) * smooth(0.05, 0.056, az) * 0.5;
        r -= crown * depth * Math.max(ribs, lateral, sipe);
      }
      // Raised sidewall rib, the kind that carries a tire's lettering.
      const rib = smooth(0.003, 0, Math.abs(r - 0.262)) * smooth(TIRE_HALF_WIDTH * 0.6, TIRE_HALF_WIDTH * 0.9, az);
      z += Math.sign(z) * rib * 0.0022;
      positions[p++] = r * cos; positions[p++] = r * sin; positions[p++] = z;
    }
  }
  const indices = new Uint32Array(segments * profileCount * 6);
  let q = 0;
  for (let i = 0; i < segments; i++) {
    const i2 = (i + 1) % segments;
    for (let k = 0; k < profileCount; k++) {
      const k2 = (k + 1) % profileCount;
      const a = i * profileCount + k, b = i2 * profileCount + k, c = i2 * profileCount + k2, d = i * profileCount + k2;
      indices[q++] = a; indices[q++] = d; indices[q++] = b;
      indices[q++] = b; indices[q++] = d; indices[q++] = c;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

/* Revolve an (r, z) profile around the axle (Z). */
function lathe(points, segments) {
  const geometry = new THREE.LatheGeometry(points.map(([r, z]) => new THREE.Vector2(r, z)), segments);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

function barrelGeometry(segments) {
  return lathe([
    [0.188, -0.112], [0.214, -0.112], [0.222, -0.108], [0.223, -0.1], [0.216, -0.094], [0.206, -0.086], [0.198, -0.07],
    [0.196, 0.0], [0.196, 0.05], [0.203, 0.072], [0.214, 0.086], [0.224, 0.093], [0.229, 0.1], [0.229, 0.108],
    [0.224, 0.114], [0.212, 0.115], [0.204, 0.11], [0.198, 0.1], [0.19, 0.08], [0.186, 0.05], [0.186, -0.104], [0.188, -0.112]
  ], segments);
}

/* One spoke: a tapered blade extruded with bevels, then bent into the wheel's concave dish. */
function spokeGeometry() {
  const r0 = 0.05, r1 = 0.2, steps = 40, shape = new THREE.Shape();
  const half = x => { const t = (x - r0) / (r1 - r0); return 0.0118 - 0.0036 * t + 0.0062 * Math.pow(t, 8); };
  for (let i = 0; i <= steps; i++) { const x = r0 + (r1 - r0) * i / steps; i ? shape.lineTo(x, half(x)) : shape.moveTo(x, half(x)); }
  for (let i = steps; i >= 0; i--) { const x = r0 + (r1 - r0) * i / steps; shape.lineTo(x, -half(x)); }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.0045, bevelSegments: 4, curveSegments: 4 });
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), t = Math.min(1, Math.max(0, (x - r0) / (r1 - r0)));
    const thin = 1 - 0.35 * t;
    position.setZ(i, position.getZ(i) * thin + 0.008 + 0.064 * Math.pow(t, 1.4));
  }
  // Weld the extruded triangles so the bent face shades as one smooth, machined surface.
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  const welded = mergeVertices(geometry, 1e-5);
  welded.computeVertexNormals();
  return welded;
}

function hubGeometry() {
  return lathe([
    [0.0, 0.052], [0.018, 0.051], [0.027, 0.048], [0.031, 0.044], [0.033, HUB_FACE + 0.002], [0.074, HUB_FACE],
    [0.082, HUB_FACE - 0.004], [0.086, HUB_FACE - 0.014], [0.088, -0.02], [0.08, -0.03], [0.0, -0.03]
  ], 96);
}

function prepareNutGeometry(gltf) {
  let source = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(node => {
    if (node.isMesh && !/ground|floor/i.test(node.name + (node.parent ? node.parent.name : '')) && (!source || node.geometry.attributes.position.count > source.geometry.attributes.position.count)) source = node;
  });
  if (!source) throw new Error('Lug nut mesh not found');
  const geometry = source.geometry.clone();
  geometry.applyMatrix4(source.matrixWorld);
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  if (size.y >= size.x && size.y >= size.z) geometry.rotateX(Math.PI / 2);
  else if (size.x >= size.y && size.x >= size.z) geometry.rotateY(-Math.PI / 2);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox, center = box.getCenter(new THREE.Vector3());
  geometry.translate(-center.x, -center.y, -box.min.z);
  const length = box.max.z - box.min.z, position = geometry.attributes.position;
  let base = 0, tip = 0, baseCount = 0, tipCount = 0;
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i) / length, radius = Math.hypot(position.getX(i), position.getY(i));
    if (z < 0.12) { base += radius; baseCount++; } else if (z > 0.88) { tip += radius; tipCount++; }
  }
  // The wide hex/seat end goes against the wheel; the spike points outward.
  if (tip / (tipCount || 1) > base / (baseCount || 1)) { geometry.rotateX(Math.PI); geometry.translate(0, 0, length); }
  geometry.scale(NUT_LENGTH / length, NUT_LENGTH / length, NUT_LENGTH / length);
  geometry.computeVertexNormals();
  return geometry;
}

function blobShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d'), gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(0,0,0,0.55)'); gradient.addColorStop(0.5, 'rgba(0,0,0,0.18)'); gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = gradient; context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export function mountStudio(stage) {
  const lang = document.documentElement.lang === 'en' ? 'en' : 'es';
  const copy = {
    es: { loading: 'Cargando las tuercas modeladas en Blender…', tris: 'triángulos', live: 'render en vivo', failed: 'No se pudo cargar el modelo de la tuerca.', label: 'Modelo 3D interactivo de una rueda: llanta de aleación, neumático, disco de freno y tuercas spike M14×1.5' },
    en: { loading: 'Loading the lug nuts modeled in Blender…', tris: 'triangles', live: 'live render', failed: 'The lug nut model could not be loaded.', label: 'Interactive 3D model of a wheel: alloy rim, tire, brake disc and M14×1.5 spike lug nuts' }
  }[lang];
  const section = stage.closest('[data-studio-root]') || document;
  const canvas = stage.querySelector('canvas');
  const status = stage.querySelector('[data-studio-status]');
  const stats = section.querySelector('[data-studio-stats]');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const compact = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', copy.label);
  if (status) status.textContent = copy.loading;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Machines without a GPU (software WebGL) get a still, on-demand render so the page stays responsive.
  const softwareGL = (() => {
    const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(name));
  })();
  if (softwareGL) { renderer.setPixelRatio(1); renderer.shadowMap.enabled = false; }

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.03).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 20);
  camera.position.set(0.95, 0.2, 1.55).multiplyScalar(compact ? 0.84 : 1);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.minDistance = 0.75;
  controls.maxDistance = 2.6;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.target.set(0, -0.01, 0.02);
  controls.autoRotate = !reduceMotion && !softwareGL;
  controls.autoRotateSpeed = 0.9;
  controls.touches.ONE = THREE.TOUCH.ROTATE;

  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(1.2, 2.2, 1.4);
  key.castShadow = true;
  key.shadow.mapSize.set(compact ? 1024 : 2048, compact ? 1024 : 2048);
  key.shadow.camera.near = 0.5; key.shadow.camera.far = 5;
  Object.assign(key.shadow.camera, { left: -0.7, right: 0.7, top: 0.7, bottom: -0.7 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01; key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd2a1, 1.6);
  rim.position.set(-1.6, 0.8, -1.2);
  scene.add(rim);

  const floorY = -TIRE_OUTER;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.12 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = floorY; floor.receiveShadow = true;
  scene.add(floor);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = floorY + 0.001;
  scene.add(contact);

  const materials = {
    tire: new THREE.MeshPhysicalMaterial({ color: 0x1b1c1e, roughness: 0.86, metalness: 0, sheen: 0.4, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x3a3a3a) }),
    face: new THREE.MeshPhysicalMaterial({ ...FINISHES.rim.graphite.face, clearcoat: 0.6, clearcoatRoughness: 0.1 }),
    body: new THREE.MeshPhysicalMaterial({ ...FINISHES.rim.graphite.body, clearcoat: 0.5, clearcoatRoughness: 0.2 }),
    nut: new THREE.MeshPhysicalMaterial({ ...FINISHES.nut.chrome, clearcoat: 0.3 }),
    disc: new THREE.MeshStandardMaterial({ color: 0x8d9296, metalness: 1, roughness: 0.42 }),
    bell: new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.6, roughness: 0.5 }),
    caliper: new THREE.MeshPhysicalMaterial({ color: 0xf29d38, metalness: 0.1, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0c0d0e, metalness: 0.3, roughness: 0.7 })
  };
  // Lathed parts are thin shells, so shade both sides.
  [materials.body, materials.disc, materials.bell, materials.tire].forEach(material => { material.side = THREE.DoubleSide; });
  const wireMaterial = new THREE.MeshBasicMaterial({ color: 0x1f2935, wireframe: true, transparent: true, opacity: 0.32, depthWrite: false });

  const wheel = new THREE.Group();
  scene.add(wheel);
  const parts = { tire: new THREE.Group(), rim: new THREE.Group(), brake: new THREE.Group(), caliper: new THREE.Group(), nuts: new THREE.Group() };
  Object.values(parts).forEach(group => wheel.add(group));
  const add = (group, geometry, material) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh; };

  const tireMesh = add(parts.tire, tireGeometry(compact ? 480 : 760, compact ? 150 : 190), materials.tire);
  add(parts.rim, barrelGeometry(compact ? 128 : 192), materials.body);
  // Five twin spokes: two parallel blades per pair, splaying slightly toward the lip.
  const spoke = spokeGeometry();
  const twins = [spoke.clone().translate(0, 0.0128, 0), spoke.clone().translate(0, -0.0128, 0)];
  for (let i = 0; i < 5; i++) {
    twins.forEach((geometry, side) => {
      const mesh = add(parts.rim, geometry, [materials.face, materials.body]);
      mesh.rotation.z = (i / 5) * Math.PI * 2 + Math.PI / 2 + (side ? -0.035 : 0.035);
    });
  }
  add(parts.rim, hubGeometry(), materials.body);
  const cap = add(parts.rim, new THREE.CylinderGeometry(0.024, 0.026, 0.006, 48).rotateX(Math.PI / 2), materials.caliper);
  cap.position.z = 0.0525;
  const seat = new THREE.TorusGeometry(0.0105, 0.0032, 12, 32);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + Math.PI / 2;
    const ring = add(parts.rim, seat, materials.dark);
    ring.position.set(Math.cos(angle) * PCD_RADIUS, Math.sin(angle) * PCD_RADIUS, HUB_FACE + 0.0005);
  }

  // Brake: drilled rotor with a hub bell, and a caliper clamping the top of the disc.
  const rotor = add(parts.brake, lathe([[0.075, -0.07], [0.168, -0.07], [0.17, -0.068], [0.17, -0.046], [0.168, -0.044], [0.075, -0.044], [0.075, -0.07]], 128), materials.disc);
  rotor.receiveShadow = true;
  add(parts.brake, lathe([[0.0, -0.02], [0.062, -0.02], [0.07, -0.026], [0.078, -0.044], [0.078, -0.07], [0.0, -0.07]], 64), materials.bell);
  const holes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.028, 12).rotateX(Math.PI / 2), materials.dark, 72);
  const matrix = new THREE.Matrix4();
  for (let i = 0, n = 0; i < 24; i++) {
    for (let ring = 0; ring < 3; ring++) {
      const angle = (i / 24) * Math.PI * 2 + ring * 0.09, radius = 0.105 + ring * 0.02;
      matrix.makeTranslation(Math.cos(angle) * radius, Math.sin(angle) * radius, -0.057);
      holes.setMatrixAt(n++, matrix);
    }
  }
  parts.brake.add(holes);
  const caliperBody = add(parts.caliper, new RoundedBoxGeometry(0.15, 0.05, 0.062, 4, 0.012), materials.caliper);
  caliperBody.position.set(0, 0.163, -0.057);
  const bridge = add(parts.caliper, new RoundedBoxGeometry(0.11, 0.022, 0.03, 3, 0.008), materials.caliper);
  bridge.position.set(0, 0.178, -0.022);
  parts.caliper.rotation.z = -0.62;

  const nutMeshes = [];
  const nutAngles = Array.from({ length: 5 }, (_, i) => (i / 5) * Math.PI * 2 + Math.PI / 2);

  // Mesh view: a matte clay pass with the triangle wireframe drawn over it, the way a model is reviewed in Blender.
  const clayMaterial = new THREE.MeshStandardMaterial({ color: 0xe7eaed, roughness: 0.62, metalness: 0 });
  const originals = new Map(), overlays = [];
  function setWire(on) {
    if (on) {
      wheel.traverse(node => {
        if (!node.isMesh || overlays.includes(node) || originals.has(node)) return;
        originals.set(node, node.material);
        node.material = clayMaterial;
        if (node !== tireMesh && !node.isInstancedMesh) {
          const overlay = new THREE.Mesh(node.geometry, wireMaterial);
          overlay.raycast = () => {};
          node.add(overlay); overlays.push(overlay);
        }
      });
    } else {
      originals.forEach((material, node) => { node.material = material; });
      originals.clear();
      overlays.splice(0).forEach(overlay => overlay.removeFromParent());
    }
    requestRender();
  }
  function applyFinish(material, finish) {
    material.color.setHex(finish.color); material.metalness = finish.metalness; material.roughness = finish.roughness;
    requestRender();
  }

  let explodeTarget = 0, explode = 0;
  function layout() {
    const e = easeInOut(explode);
    parts.tire.position.z = -0.3 * e;
    parts.brake.position.z = -0.52 * e;
    parts.caliper.position.set(0.12 * e, 0.1 * e, -0.66 * e);
    nutMeshes.forEach((mesh, i) => {
      const local = Math.min(1, Math.max(0, explode * 1.4 - i * 0.08)), k = easeInOut(local);
      mesh.position.z = HUB_FACE - 0.003 + 0.24 * k;
      mesh.rotation.z = nutAngles[i] - k * Math.PI * 7; // unscrew while backing out
    });
  }

  section.querySelectorAll('[data-studio-explode]').forEach(button => button.addEventListener('click', () => {
    explodeTarget = explodeTarget ? 0 : 1;
    button.setAttribute('aria-pressed', explodeTarget ? 'true' : 'false');
    if (reduceMotion) { explode = explodeTarget; layout(); }
    requestRender();
  }));
  section.querySelectorAll('[data-studio-wire]').forEach(button => button.addEventListener('click', () => {
    const on = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    setWire(on);
  }));
  const bindSwatches = (attribute, apply) => section.querySelectorAll(`[${attribute}]`).forEach(button => button.addEventListener('click', () => {
    section.querySelectorAll(`[${attribute}]`).forEach(other => other.setAttribute('aria-pressed', other === button ? 'true' : 'false'));
    apply(button.getAttribute(attribute));
  }));
  bindSwatches('data-studio-nut', name => FINISHES.nut[name] && applyFinish(materials.nut, FINISHES.nut[name]));
  bindSwatches('data-studio-rim', name => {
    const finish = FINISHES.rim[name];
    if (finish) { applyFinish(materials.face, finish.face); applyFinish(materials.body, finish.body); }
  });

  // Render only while visible and while something is moving.
  let visible = true, dirty = true, idleFrames = 0, last = performance.now();
  function requestRender() { dirty = true; idleFrames = 0; }
  controls.addEventListener('change', requestRender);
  // Keyboard: arrows orbit, + and - zoom, Enter takes the wheel apart.
  const spherical = new THREE.Spherical(), offset = new THREE.Vector3();
  canvas.addEventListener('keydown', event => {
    const turn = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[event.key];
    const zoom = { '+': 0.88, '=': 0.88, '-': 1.14 }[event.key];
    if (!turn && !zoom && event.key !== 'Enter') return;
    event.preventDefault();
    controls.autoRotate = false;
    if (event.key === 'Enter') { section.querySelector('[data-studio-explode]')?.click(); return; }
    offset.copy(camera.position).sub(controls.target);
    spherical.setFromVector3(offset);
    if (turn) { spherical.theta += turn[0]; spherical.phi = Math.min(controls.maxPolarAngle, Math.max(0.2, spherical.phi + turn[1])); }
    if (zoom) spherical.radius = Math.min(controls.maxDistance, Math.max(controls.minDistance, spherical.radius * zoom));
    camera.position.copy(controls.target).add(offset.setFromSpherical(spherical));
    controls.update();
    requestRender();
  });
  // Wheel zoom only after the visitor engages with the model, so scrolling past the page is never hijacked.
  controls.enableZoom = false;
  canvas.addEventListener('pointerdown', () => { controls.autoRotate = false; controls.enableZoom = true; });
  canvas.addEventListener('pointerleave', () => { controls.enableZoom = false; });
  const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; if (visible) requestRender(); });
  observer.observe(stage);

  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 0.9 ? 40 : 28;
    camera.updateProjectionMatrix();
    requestRender();
  }
  new ResizeObserver(resize).observe(stage);
  resize();
  layout();

  if (/[?&]studio-debug\b/.test(location.search)) window.__studio = { camera, controls, scene, requestRender };
  let lastStats = 0;
  // If frames turn out too expensive on this device, drop to 1x pixels without shadows and stop the idle spin.
  let slowFrames = 0, degraded = softwareGL, lastRendered = 0;
  function watchFrameCost(ms) {
    if (degraded) return;
    slowFrames = ms > 45 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames < 8) return;
    degraded = true;
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    controls.autoRotate = false;
    resize();
  }
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible || document.hidden) return;
    if (explode !== explodeTarget) {
      explode = explodeTarget > explode ? Math.min(explodeTarget, explode + dt / 1.6) : Math.max(explodeTarget, explode - dt / 1.6);
      layout(); dirty = true;
    }
    const moving = controls.update() || controls.autoRotate;
    if (!dirty && !moving && ++idleFrames > 2) return;
    dirty = false;
    renderer.render(scene, camera);
    if (lastRendered) watchFrameCost(now - lastRendered);
    lastRendered = now;
    if (stats && now - lastStats > 500) {
      lastStats = now;
      const tris = renderer.info.render.triangles;
      stats.textContent = `${(tris / 1000).toFixed(0)}k ${copy.tris} · ${copy.live}`;
    }
  });

  new GLTFLoader().load(NUT_MODEL, gltf => {
    const geometry = prepareNutGeometry(gltf);
    nutAngles.forEach(angle => {
      const mesh = add(parts.nuts, geometry, materials.nut);
      mesh.position.set(Math.cos(angle) * PCD_RADIUS, Math.sin(angle) * PCD_RADIUS, HUB_FACE);
      nutMeshes.push(mesh);
    });
    if (originals.size) { setWire(false); setWire(true); }
    layout();
    stage.dataset.state = 'ready';
    requestRender();
  }, undefined, () => {
    stage.dataset.state = 'ready';
    if (status) status.textContent = copy.failed;
  });
  stage.dataset.state = 'rendering';
}
