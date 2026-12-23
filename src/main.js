import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CACHED_OPACITY,
  EVICT_AFTER,
  EVICT_COLOR,
  EVICT_WARNING,
  EVICTING_OPACITY,
  MAX_LEVEL,
  OPACITY_EASING,
  PALETTE,
  ROOT_SIZE,
  TILE_OPACITY,
  cameraDistance,
  placeBuildings,
  selectTiles,
  splitDistanceAt,
  terrainHeight,
  terrainSegments,
} from './hlod.js';
import { createLesson } from './lesson.js';

const style = document.createElement('style');
style.textContent = `
  :root {
    --ink: #101512;
    --paper: #edf0e8;
    --panel: #f7f8f3;
    --line: #c8cec3;
    --muted: #687269;
    --acid: #c6f34a;
    --green: #163f2c;
    --cyan: #4ecdc4;
    --yellow: #ffd166;
    --coral: #ff6b5e;
    --blue: #5a8dee;
  }
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; width: 100%; min-height: 100%; background: var(--paper); color: var(--ink); }
  body {
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    overflow: hidden;
  }
  button, input { font: inherit; }
  button:focus-visible, input:focus-visible {
    outline: 3px solid rgba(90, 141, 238, 0.45);
    outline-offset: 2px;
  }
  #app {
    display: grid;
    grid-template: 86px minmax(0, 1fr) / minmax(0, 1fr) 340px;
    width: 100vw;
    height: 100vh;
    border: 1px solid var(--ink);
  }
  #masthead {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 24px;
    background: var(--panel);
    border-bottom: 1px solid var(--ink);
    z-index: 5;
  }
  h1, h2, p { margin: 0; }
  h1 {
    font-size: clamp(1.55rem, 2.5vw, 2.35rem);
    line-height: 1;
    letter-spacing: -0.06em;
    font-weight: 800;
  }
  h1 span {
    display: inline-block;
    margin-left: 0.32rem;
    padding: 0.1em 0.28em 0.15em;
    background: var(--acid);
    border: 1px solid var(--ink);
    border-radius: 99px;
    font-size: 0.42em;
    letter-spacing: 0.06em;
    vertical-align: middle;
  }
  .eyebrow, .panel-index {
    margin-bottom: 5px;
    color: var(--muted);
    font-family: "SFMono-Regular", Consolas, monospace;
    font-size: 0.63rem;
    font-weight: 700;
    letter-spacing: 0.13em;
    text-transform: uppercase;
  }
  .header-actions { display: flex; align-items: center; gap: 10px; }
  .live-indicator {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: "SFMono-Regular", Consolas, monospace;
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
  }
  .live-indicator span {
    width: 8px;
    height: 8px;
    background: #4ea76e;
    border-radius: 50%;
    box-shadow: 0 0 0 4px rgba(78, 167, 110, 0.15);
  }
  .icon-button {
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    padding: 0;
    border: 1px solid var(--ink);
    border-radius: 50%;
    background: var(--acid);
    cursor: pointer;
    font-size: 1.15rem;
    box-shadow: 3px 3px 0 var(--ink);
    transition: transform 150ms ease, box-shadow 150ms ease;
  }
  .icon-button:hover { transform: translate(2px, 2px); box-shadow: 1px 1px 0 var(--ink); }
  #viewport {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    background: #152019;
    border-right: 1px solid var(--ink);
  }
  #canvas { display: block; width: 100%; height: 100%; }
  #viewport-hint {
    position: absolute;
    left: 18px;
    bottom: 16px;
    padding: 8px 11px;
    border: 1px solid rgba(255,255,255,0.25);
    border-radius: 4px;
    background: rgba(16, 21, 18, 0.66);
    color: rgba(255,255,255,0.78);
    backdrop-filter: blur(8px);
    font-family: "SFMono-Regular", Consolas, monospace;
    font-size: 0.62rem;
    letter-spacing: 0.04em;
    pointer-events: none;
  }
  #scale-legend {
    position: absolute;
    top: 16px;
    left: 18px;
    display: flex;
    gap: 7px;
    padding: 7px;
    border: 1px solid rgba(255,255,255,0.25);
    border-radius: 5px;
    background: rgba(16, 21, 18, 0.68);
    backdrop-filter: blur(8px);
  }
  #scale-legend span {
    display: flex;
    align-items: center;
    gap: 5px;
    color: rgba(255,255,255,0.82);
    font-family: "SFMono-Regular", Consolas, monospace;
    font-size: 0.58rem;
  }
  #scale-legend i { width: 8px; height: 8px; border-radius: 2px; }
  .level-0 { background: var(--blue); }
  .level-1 { background: #72c286; }
  .level-2 { background: var(--yellow); }
  .level-3 { background: var(--coral); }
  #tile-info[hidden] { display: none; }
  #tile-info {
    position: absolute;
    z-index: 4;
    width: 218px;
    padding: 12px;
    border: 1px solid rgba(255,255,255,0.42);
    border-radius: 5px;
    background: rgba(10, 18, 13, 0.92);
    color: #f4f7ef;
    box-shadow: 4px 4px 0 rgba(198, 243, 74, 0.8);
    backdrop-filter: blur(10px);
    pointer-events: none;
  }
  #tile-info .tile-info-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 9px;
    padding-bottom: 8px;
    border-bottom: 1px solid rgba(255,255,255,0.2);
  }
  #tile-info .tile-info-heading strong {
    overflow: hidden;
    font-family: "SFMono-Regular", Consolas, monospace;
    font-size: 0.68rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  #tile-info .tile-state {
    flex: 0 0 auto;
    padding: 3px 5px;
    border-radius: 3px;
    background: var(--acid);
    color: var(--ink);
    font-size: 0.53rem;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  #tile-info dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 5px 12px;
    margin: 0;
    font-family: "SFMono-Regular", Consolas, monospace;
    font-size: 0.6rem;
  }
  #tile-info dt { color: rgba(255,255,255,0.52); }
  #tile-info dd { margin: 0; text-align: right; }
  #sidebar {
    min-height: 0;
    overflow-y: auto;
    background: var(--panel);
  }
  .panel { padding: 20px; }
  .panel + .panel { border-top: 1px solid var(--ink); }
  .panel-heading {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 20px;
  }
  .panel-heading h2 { font-size: 1rem; letter-spacing: -0.02em; }
  .text-button {
    border: 0;
    border-bottom: 1px solid var(--ink);
    background: transparent;
    color: var(--ink);
    padding: 2px 0;
    cursor: pointer;
    font-size: 0.7rem;
    font-weight: 700;
  }
  .control-row {
    display: grid;
    gap: 10px;
    padding: 11px 0;
    border-top: 1px solid var(--line);
  }
  .control-row > span, .toggle-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.74rem;
    font-weight: 650;
  }
  output {
    min-width: 42px;
    padding: 3px 6px;
    border-radius: 3px;
    background: #e3e7dd;
    font-family: "SFMono-Regular", Consolas, monospace;
    text-align: center;
  }
  input[type="range"] {
    width: 100%;
    height: 3px;
    appearance: none;
    background: var(--line);
    cursor: pointer;
  }
  input[type="range"]::-webkit-slider-thumb {
    width: 14px;
    height: 14px;
    appearance: none;
    border: 1px solid var(--ink);
    border-radius: 50%;
    background: var(--acid);
    box-shadow: 1px 1px 0 var(--ink);
  }
  .toggle-row { padding: 14px 0 2px; border-top: 1px solid var(--line); }
  .switch { position: relative; display: inline-flex; }
  .switch input { position: absolute; opacity: 0; }
  .switch-track {
    position: relative;
    width: 36px;
    height: 20px;
    border: 1px solid var(--ink);
    border-radius: 20px;
    background: #d2d7cf;
    cursor: pointer;
  }
  .switch-track::after {
    content: "";
    position: absolute;
    top: 3px;
    left: 3px;
    width: 12px;
    height: 12px;
    border: 1px solid var(--ink);
    border-radius: 50%;
    background: white;
    transition: transform 150ms ease;
  }
  .switch input:checked + .switch-track { background: var(--acid); }
  .switch input:checked + .switch-track::after { transform: translateX(16px); }
  #frame-rate {
    padding: 4px 7px;
    background: var(--green);
    color: white;
    border-radius: 3px;
    font-family: "SFMono-Regular", Consolas, monospace;
    font-size: 0.62rem;
  }
  .metric-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    border-top: 1px solid var(--ink);
    border-left: 1px solid var(--ink);
  }
  .metric-grid article {
    display: grid;
    min-height: 96px;
    padding: 11px;
    border-right: 1px solid var(--ink);
    border-bottom: 1px solid var(--ink);
  }
  .metric-grid span, .budget span { color: var(--muted); font-size: 0.66rem; font-weight: 700; text-transform: uppercase; }
  .metric-grid strong {
    align-self: end;
    font-family: "SFMono-Regular", Consolas, monospace;
    font-size: 1.7rem;
    line-height: 1;
  }
  .metric-grid small, .budget small { color: var(--muted); font-size: 0.62rem; }
  .budget { margin-top: 18px; }
  .budget > div:first-child { display: flex; align-items: baseline; justify-content: space-between; }
  .budget strong { font-family: "SFMono-Regular", Consolas, monospace; font-size: 0.8rem; }
  .budget-track {
    height: 7px;
    margin: 9px 0 6px;
    overflow: hidden;
    border: 1px solid var(--ink);
    border-radius: 9px;
    background: #d7dcd2;
  }
  .budget-track span {
    display: block;
    width: 0;
    height: 100%;
    background: var(--acid);
    transition: width 200ms ease;
  }
  @media (max-width: 860px) {
    body { overflow: auto; }
    #app {
      grid-template: 76px 58vh auto / 1fr;
      width: 100%;
      height: auto;
      min-height: 100vh;
    }
    #masthead { grid-column: 1; }
    #viewport { border-right: 0; border-bottom: 1px solid var(--ink); }
    #sidebar { overflow: visible; }
  }
  @media (max-width: 520px) {
    .live-indicator { display: none; }
    #scale-legend span { font-size: 0; }
    #scale-legend i { width: 12px; height: 12px; }
    .panel { padding: 16px; }
  }
`;
document.head.appendChild(style);

const $ = (selector) => document.querySelector(selector);
const dom = {
  canvas: $('#canvas'),
  viewport: $('#viewport'),
  radius: $('#visible-radius'),
  radiusValue: $('#visible-radius-value'),
  threshold: $('#split-threshold'),
  thresholdValue: $('#split-threshold-value'),
  altitude: $('#camera-altitude'),
  altitudeValue: $('#camera-altitude-value'),
  wireframe: $('#wireframe-toggle'),
  reset: $('#reset-camera'),
  footprint: $('#footprint-count'),
  wanted: $('#wanted-count'),
  resident: $('#resident-count'),
  evicted: $('#evicted-count'),
  memory: $('#memory-value'),
  memoryBar: $('#memory-bar'),
  saving: $('#budget-saving'),
  fps: $('#frame-rate'),
  tileInfo: $('#tile-info'),
  modal: $('#math-modal'),
  openMath: $('#open-math'),
};

const renderer = new THREE.WebGLRenderer({ canvas: dom.canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x152019);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 700);
camera.position.set(90, 82, 112);

const controls = new OrbitControls(camera, dom.canvas);
controls.target.set(0, 0, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 22;
controls.maxDistance = Infinity;
controls.maxPolarAngle = Math.PI * 0.47;

scene.add(new THREE.HemisphereLight(0xdff5e4, 0x182119, 2.15));
const sun = new THREE.DirectionalLight(0xfff3d6, 3.2);
sun.position.set(-48, 90, 34);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -90;
sun.shadow.camera.right = 90;
sun.shadow.camera.top = 90;
sun.shadow.camera.bottom = -90;
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(540, 540),
  new THREE.MeshStandardMaterial({ color: 0x1b2a20, roughness: 1 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -6;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(512, 64, 0x5c7c67, 0x304638);
grid.position.y = -5.98;
grid.material.transparent = true;
grid.material.opacity = 0.24;
scene.add(grid);

const tilesGroup = new THREE.Group();
scene.add(tilesGroup);
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let hoveredMesh = null;
let hoverOutline = null;
const pressedMovementKeys = new Set();
const movementForward = new THREE.Vector3();
const movementRight = new THREE.Vector3();
const movementDelta = new THREE.Vector3();
const nextFocusTarget = new THREE.Vector3();

const footprintGeometry = new THREE.RingGeometry(0.992, 1, 128);
const footprintMaterial = new THREE.MeshBasicMaterial({
  color: 0xc6f34a,
  transparent: true,
  opacity: 0.68,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const footprintRing = new THREE.Mesh(footprintGeometry, footprintMaterial);
footprintRing.rotation.x = -Math.PI / 2;
footprintRing.position.y = -1.9;
scene.add(footprintRing);

const resident = new Map();
let wantedIds = new Set();
let evaluatedCount = 0;
let evictedTotal = 0;
let simulationFrame = 0;

function evaluateQuadtree() {
  const { wanted: nextWanted, evaluated } = selectTiles({
    centerX: controls.target.x,
    centerZ: controls.target.z,
    eye: camera.position,
    radius: Number(dom.radius.value),
    splitThreshold: Number(dom.threshold.value),
  });
  evaluatedCount = evaluated;
  wantedIds = new Set(nextWanted.keys());

  nextWanted.forEach((node) => {
    const existing = resident.get(node.id);
    if (existing) {
      existing.lastWanted = simulationFrame;
      existing.evicting = false;
      existing.mesh.material.color.setHex(PALETTE[node.level]);
      existing.buildings.material.color.setHex(PALETTE[node.level]);
      return;
    }
    addResidentTile(node);
  });

  resident.forEach((entry, id) => {
    if (wantedIds.has(id)) return;
    const age = simulationFrame - entry.lastWanted;
    if (age > EVICT_AFTER - EVICT_WARNING && !entry.evicting) {
      entry.evicting = true;
      entry.mesh.material.color.setHex(EVICT_COLOR);
      entry.buildings.material.color.setHex(EVICT_COLOR);
    }
    if (age > EVICT_AFTER) removeResidentTile(id);
  });
}

function createTerrainGeometry(node) {
  const segments = terrainSegments(node.level);
  const geometry = new THREE.PlaneGeometry(node.size * 0.965, node.size * 0.965, segments, segments);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    const localX = positions.getX(i);
    const localY = positions.getY(i);
    positions.setZ(i, terrainHeight(node.x + localX, node.z - localY));
  }
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

function createBuildings(node) {
  const placements = placeBuildings(node);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({
    color: PALETTE[node.level],
    roughness: 0.72,
    metalness: 0.04,
    wireframe: dom.wireframe.checked,
    transparent: true,
    opacity: 0,
  });
  const buildings = new THREE.InstancedMesh(geometry, material, placements.length);
  const transform = new THREE.Object3D();

  placements.forEach((building, index) => {
    const groundHeight = terrainHeight(node.x + building.localX, node.z + building.localZ);
    transform.position.set(building.localX, groundHeight + building.height / 2 + 0.15, building.localZ);
    transform.rotation.set(0, building.rotation, 0);
    transform.scale.set(building.width, building.height, building.depth);
    transform.updateMatrix();
    buildings.setMatrixAt(index, transform.matrix);
  });

  buildings.instanceMatrix.needsUpdate = true;
  buildings.computeBoundingBox();
  buildings.computeBoundingSphere();
  buildings.castShadow = !dom.wireframe.checked && node.level > 1;
  buildings.receiveShadow = !dom.wireframe.checked;
  buildings.userData.houseCount = placements.length;
  return buildings;
}

function addResidentTile(node) {
  const material = new THREE.MeshStandardMaterial({
    color: PALETTE[node.level],
    roughness: 0.8,
    metalness: 0.03,
    wireframe: dom.wireframe.checked,
    transparent: true,
    opacity: 0,
  });
  const mesh = new THREE.Mesh(createTerrainGeometry(node), material);
  mesh.position.set(node.x, 0, node.z);
  mesh.castShadow = !dom.wireframe.checked && node.level > 1;
  mesh.receiveShadow = !dom.wireframe.checked;
  mesh.userData.targetOpacity = TILE_OPACITY;
  mesh.userData.node = node;
  const buildings = createBuildings(node);
  mesh.add(buildings);
  tilesGroup.add(mesh);
  resident.set(node.id, {
    mesh,
    buildings,
    node,
    born: simulationFrame,
    lastWanted: simulationFrame,
    evicting: false,
  });
}

function removeResidentTile(id) {
  const entry = resident.get(id);
  if (!entry) return;
  if (hoveredMesh === entry.mesh) clearTileHover();
  tilesGroup.remove(entry.mesh);
  entry.mesh.remove(entry.buildings);
  entry.buildings.geometry.dispose();
  entry.buildings.material.dispose();
  entry.mesh.geometry.dispose();
  entry.mesh.material.dispose();
  resident.delete(id);
  evictedTotal += 1;
}

function updateTileTransitions() {
  resident.forEach((entry, id) => {
    const target = entry.evicting
      ? EVICTING_OPACITY
      : wantedIds.has(id)
        ? entry.mesh.userData.targetOpacity
        : CACHED_OPACITY;
    entry.mesh.material.opacity = THREE.MathUtils.lerp(entry.mesh.material.opacity, target, OPACITY_EASING);
    entry.buildings.material.opacity = THREE.MathUtils.lerp(entry.buildings.material.opacity, target, OPACITY_EASING);
  });
}

function updateMetrics() {
  const active = [...resident.values()].filter((entry) => !entry.evicting);
  const vertexCount = active.reduce(
    (sum, entry) => sum
      + entry.mesh.geometry.attributes.position.count
      + entry.buildings.geometry.attributes.position.count * entry.buildings.count,
    0,
  );
  const memoryMB = vertexCount * 36 / 1024 / 1024;
  const leafSize = ROOT_SIZE / (2 ** MAX_LEVEL);
  const fullDetailTiles = Math.max(1, Math.ceil(Math.PI * Number(dom.radius.value) ** 2 / leafSize ** 2));
  const fullDetailVertices = 81 + 24 * ((MAX_LEVEL + 1) ** 2);
  const fullDetailMemory = fullDetailTiles * fullDetailVertices * 36 / 1024 / 1024;
  const saving = Math.max(0, Math.round((1 - memoryMB / Math.max(fullDetailMemory, 0.1)) * 100));
  dom.footprint.textContent = evaluatedCount;
  dom.wanted.textContent = wantedIds.size;
  dom.resident.textContent = active.length;
  dom.evicted.textContent = evictedTotal;
  dom.memory.textContent = `${memoryMB.toFixed(2)} MB`;
  dom.memoryBar.style.width = `${Math.min(100, (memoryMB / 1.0) * 100)}%`;
  dom.saving.textContent = `${saving}% below full-detail footprint`;
}

function createTileOutline(node) {
  const points = [];
  const half = node.size * 0.965 / 2;
  const segmentsPerEdge = 12;
  const addPoint = (localX, localZ) => {
    points.push(new THREE.Vector3(
      localX,
      terrainHeight(node.x + localX, node.z + localZ) + 0.55,
      localZ,
    ));
  };

  for (let i = 0; i < segmentsPerEdge; i += 1) {
    const t = i / segmentsPerEdge;
    addPoint(-half + t * half * 2, -half);
  }
  for (let i = 0; i < segmentsPerEdge; i += 1) {
    const t = i / segmentsPerEdge;
    addPoint(half, -half + t * half * 2);
  }
  for (let i = 0; i < segmentsPerEdge; i += 1) {
    const t = i / segmentsPerEdge;
    addPoint(half - t * half * 2, half);
  }
  for (let i = 0; i < segmentsPerEdge; i += 1) {
    const t = i / segmentsPerEdge;
    addPoint(-half, half - t * half * 2);
  }

  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.98,
    depthTest: false,
    depthWrite: false,
  });
  const outline = new THREE.LineLoop(geometry, material);
  outline.renderOrder = 10;
  return outline;
}

function removeTileHighlight(mesh) {
  if (!mesh) return;
  mesh.material.emissive.setHex(0x000000);
  mesh.material.emissiveIntensity = 0;
  const entry = resident.get(mesh.userData.node.id);
  if (entry) {
    entry.buildings.material.emissive.setHex(0x000000);
    entry.buildings.material.emissiveIntensity = 0;
  }
  if (hoverOutline) {
    hoverOutline.parent?.remove(hoverOutline);
    hoverOutline.geometry.dispose();
    hoverOutline.material.dispose();
    hoverOutline = null;
  }
  mesh.renderOrder = 0;
}

function applyTileHighlight(mesh) {
  const entry = resident.get(mesh.userData.node.id);
  if (!entry) return;
  if (dom.wireframe.checked) {
    mesh.material.emissive.setHex(0xffffff);
    mesh.material.emissiveIntensity = 1.25;
    entry.buildings.material.emissive.setHex(0xffffff);
    entry.buildings.material.emissiveIntensity = 1.25;
  } else {
    hoverOutline = createTileOutline(entry.node);
    mesh.add(hoverOutline);
  }
  mesh.renderOrder = 2;
}

function clearTileHover() {
  removeTileHighlight(hoveredMesh);
  hoveredMesh = null;
  dom.tileInfo.hidden = true;
}

function tileLifecycle(entry) {
  if (entry.evicting) return 'Evicting';
  if (wantedIds.has(entry.node.id)) return 'Wanted';
  return 'Cached';
}

function showTileInfo(entry, x, y) {
  const { node, mesh } = entry;
  const houses = entry.buildings.count;
  const vertices = mesh.geometry.attributes.position.count
    + entry.buildings.geometry.attributes.position.count * houses;

  const radius = Number(dom.radius.value);
  const splitThreshold = Number(dom.threshold.value);
  
  // LOD 判定改用與攝影機的實際距離
  const spatialDistance = cameraDistance(node, camera.position);
  const splitDistance = splitDistanceAt(node.level, radius, splitThreshold);

  const geometricError = node.size * 0.1;
  const h = dom.canvas.clientHeight;
  const phi = (camera.fov * Math.PI) / 180;
  const sseCalc = (d) => (geometricError * h) / (2 * d * Math.tan(phi / 2));
  
  const currentSSE = sseCalc(spatialDistance);
  const thresholdSSE = sseCalc(splitDistance);
  const diffSSE = Math.max(0, thresholdSSE - currentSSE);
  dom.tileInfo.innerHTML = `
    <div class="tile-info-heading">
      <strong>${node.id}</strong>
      <span class="tile-state">${tileLifecycle(entry)}</span>
    </div>
    <dl>
      <dt>LOD level</dt><dd>${node.level}</dd>
      <dt>Tile size</dt><dd>${node.size.toFixed(0)} × ${node.size.toFixed(0)}</dd>
      <dt>Center</dt><dd>${node.x.toFixed(0)}, ${node.z.toFixed(0)}</dd>
      <dt>Houses</dt><dd>${houses}</dd>
      <dt>Vertices</dt><dd>${vertices}</dd>
      <dt>Current SSE</dt><dd>${currentSSE.toFixed(1)}</dd>
      <dt>Threshold</dt><dd>${thresholdSSE.toFixed(1)}</dd>
    </dl>
  `;
  dom.tileInfo.hidden = false;
  const left = Math.min(x + 16, dom.viewport.clientWidth - dom.tileInfo.offsetWidth - 9);
  const top = Math.min(y + 16, dom.viewport.clientHeight - dom.tileInfo.offsetHeight - 9);
  dom.tileInfo.style.left = `${Math.max(9, left)}px`;
  dom.tileInfo.style.top = `${Math.max(9, top)}px`;
}

let pointerClientX = null;
let pointerClientY = null;

function handleTileHover(event) {
  if (event && event.type === 'pointermove') {
    pointerClientX = event.clientX;
    pointerClientY = event.clientY;
  }
  if (pointerClientX === null) return;

  const rect = dom.canvas.getBoundingClientRect();
  pointer.x = ((pointerClientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((pointerClientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(tilesGroup.children, false)[0];

  if (!hit) {
    clearTileHover();
    return;
  }

  if (hoveredMesh !== hit.object) {
    clearTileHover();
    hoveredMesh = hit.object;
    applyTileHighlight(hoveredMesh);
  }

  const entry = resident.get(hit.object.userData.node.id);
  if (entry) showTileInfo(entry, pointerClientX - rect.left, pointerClientY - rect.top);
}

const lesson = createLesson({
  modal: dom.modal,
  background: $('#app'),
  opener: dom.openMath,
  readSimulation: () => ({
    centerX: controls.target.x,
    centerZ: controls.target.z,
    eye: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
    radius: Number(dom.radius.value),
    splitThreshold: Number(dom.threshold.value),
  }),
});

function resize() {
  const width = dom.viewport.clientWidth;
  const height = dom.viewport.clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(height, 1);
  camera.updateProjectionMatrix();
}

function resetCamera() {
  camera.position.set(90, Number(dom.altitude.value), 112);
  controls.target.set(0, 0, 0);
  controls.update();
}

function isTypingTarget(target) {
  return target instanceof HTMLInputElement
    || target instanceof HTMLSelectElement
    || target instanceof HTMLTextAreaElement
    || target.isContentEditable;
}

function updateKeyboardMovement(deltaSeconds) {
  if (pressedMovementKeys.size === 0 || !dom.modal.hidden) return;

  movementForward
    .set(controls.target.x - camera.position.x, 0, controls.target.z - camera.position.z)
    .normalize();
  movementRight.crossVectors(movementForward, camera.up).normalize();
  movementDelta.set(0, 0, 0);

  if (pressedMovementKeys.has('KeyW')) movementDelta.add(movementForward);
  if (pressedMovementKeys.has('KeyS')) movementDelta.sub(movementForward);
  if (pressedMovementKeys.has('KeyA')) movementDelta.sub(movementRight);
  if (pressedMovementKeys.has('KeyD')) movementDelta.add(movementRight);
  if (movementDelta.lengthSq() === 0) return;

  const speed = pressedMovementKeys.has('ShiftLeft') || pressedMovementKeys.has('ShiftRight') ? 72 : 38;
  movementDelta.normalize().multiplyScalar(speed * deltaSeconds);
  nextFocusTarget.copy(controls.target).add(movementDelta);
  nextFocusTarget.x = THREE.MathUtils.clamp(nextFocusTarget.x, -ROOT_SIZE + 16, ROOT_SIZE - 16);
  nextFocusTarget.z = THREE.MathUtils.clamp(nextFocusTarget.z, -ROOT_SIZE + 16, ROOT_SIZE - 16);
  movementDelta.subVectors(nextFocusTarget, controls.target);
  controls.target.add(movementDelta);
  camera.position.add(movementDelta);
}

dom.radius.addEventListener('input', () => {
  dom.radiusValue.value = dom.radius.value;
});
dom.threshold.addEventListener('input', () => {
  dom.thresholdValue.value = Number(dom.threshold.value).toFixed(2);
});
dom.altitude.addEventListener('input', () => {
  camera.position.y = Number(dom.altitude.value);
  dom.altitudeValue.value = dom.altitude.value;
  controls.update();
});
dom.wireframe.addEventListener('change', () => {
  resident.forEach((entry) => {
    entry.mesh.material.wireframe = dom.wireframe.checked;
    entry.mesh.castShadow = !dom.wireframe.checked && entry.node.level > 1;
    entry.mesh.receiveShadow = !dom.wireframe.checked;
    entry.mesh.material.needsUpdate = true;
    entry.buildings.material.wireframe = dom.wireframe.checked;
    entry.buildings.castShadow = !dom.wireframe.checked && entry.node.level > 1;
    entry.buildings.receiveShadow = !dom.wireframe.checked;
    entry.buildings.material.needsUpdate = true;
  });
  if (hoveredMesh) {
    removeTileHighlight(hoveredMesh);
    applyTileHighlight(hoveredMesh);
  }
});
dom.reset.addEventListener('click', resetCamera);
dom.canvas.addEventListener('pointermove', handleTileHover);
dom.canvas.addEventListener('pointerleave', () => {
  pointerClientX = null;
  pointerClientY = null;
  clearTileHover();
});
controls.addEventListener('change', () => handleTileHover());
dom.openMath.addEventListener('click', lesson.open);
window.addEventListener('keydown', (event) => {
  if (!dom.modal.hidden) return;
  if (isTypingTarget(event.target)) return;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(event.code)) {
    pressedMovementKeys.add(event.code);
    event.preventDefault();
  }
});
window.addEventListener('keyup', (event) => {
  pressedMovementKeys.delete(event.code);
});
window.addEventListener('blur', () => pressedMovementKeys.clear());
window.addEventListener('resize', resize);

let lastFrameTime = null;
let fpsAccumulator = 0;
let fpsFrames = 0;

function animate(time = 0) {
  requestAnimationFrame(animate);
  const frameDelta = lastFrameTime === null ? 0 : Math.max(0, time - lastFrameTime);
  updateKeyboardMovement(Math.min(frameDelta / 1000, 0.05));
  controls.update();

  footprintRing.position.x = controls.target.x;
  footprintRing.position.z = controls.target.z;
  footprintRing.scale.setScalar(Number(dom.radius.value));

  simulationFrame += 1;
  evaluateQuadtree();
  updateTileTransitions();
  updateMetrics();

  fpsAccumulator += frameDelta;
  fpsFrames += 1;
  lastFrameTime = time;
  if (fpsAccumulator > 700) {
    dom.fps.textContent = `${Math.round(1000 / (fpsAccumulator / fpsFrames))} FPS`;
    fpsAccumulator = 0;
    fpsFrames = 0;
  }
  renderer.render(scene, camera);
}

resize();
resetCamera();
evaluateQuadtree();
updateMetrics();
animate();
