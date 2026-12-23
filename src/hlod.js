// Pure HLOD maths shared by the live simulation (main.js) and the lesson figures (lesson.js).

export const PALETTE = [0x5a8dee, 0x72c286, 0xffd166, 0xff6b5e];
export const EVICT_COLOR = 0xff3248;
export const ROOT_SIZE = 256;
export const MAX_LEVEL = 3;
export const EVICT_AFTER = 26;
export const EVICT_WARNING = 8;
export const BUILDING_CELL_SIZE = 8;
export const LOD_BUILDING_DENSITY = [0.05, 0.18, 0.5, 1];
export const SPLIT_SCALE = 2.65;
export const MAX_BUILDING_SLOPE = 0.28;

export const TILE_OPACITY = 0.88;
export const CACHED_OPACITY = 0.06;
export const EVICTING_OPACITY = 0.22;
export const OPACITY_EASING = 0.12;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function terrainHeight(x, z) {
  const broad = Math.sin(x * 0.055) * 2.2 + Math.cos(z * 0.047) * 1.7;
  const ridge = Math.sin((x + z) * 0.095) * 0.7;
  const basin = -2.5 * Math.exp(-(x * x + z * z) / 1250);
  return broad + ridge + basin;
}

function hash2D(x, z, salt = 0) {
  let value = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(salt, 1442695041);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function urbanDensityAt(x, z) {
  const districts = 0.58
    + Math.sin(x * 0.025) * 0.2
    + Math.cos(z * 0.032) * 0.14
    + Math.sin((x - z) * 0.018) * 0.12;
  return clamp(districts, 0.22, 1);
}

function terrainSlopeAt(x, z) {
  const sampleDistance = 2;
  const slopeX = terrainHeight(x + sampleDistance, z) - terrainHeight(x - sampleDistance, z);
  const slopeZ = terrainHeight(x, z + sampleDistance) - terrainHeight(x, z - sampleDistance);
  return Math.hypot(slopeX, slopeZ) / (sampleDistance * 2);
}

function nodeId(level, x, z) {
  return `L${level}-${x.toFixed(2)}-${z.toFixed(2)}`;
}

export function makeNode(level, x, z, size) {
  return { id: nodeId(level, x, z), level, x, z, size };
}

function childNodes(node) {
  const size = node.size / 2;
  const offset = size / 2;
  return [
    makeNode(node.level + 1, node.x - offset, node.z - offset, size),
    makeNode(node.level + 1, node.x + offset, node.z - offset, size),
    makeNode(node.level + 1, node.x - offset, node.z + offset, size),
    makeNode(node.level + 1, node.x + offset, node.z + offset, size),
  ];
}

export function closestPointOnTile(node, x, z) {
  const half = node.size / 2;
  return {
    x: clamp(x, node.x - half, node.x + half),
    z: clamp(z, node.z - half, node.z + half),
  };
}

export function footprintDistance(node, centerX, centerZ) {
  const closest = closestPointOnTile(node, centerX, centerZ);
  return Math.hypot(centerX - closest.x, centerZ - closest.z);
}

export function cameraDistance(node, eye) {
  return Math.hypot(node.x - eye.x, node.z - eye.z, eye.y);
}

export function splitDistanceAt(level, radius, splitThreshold) {
  return (radius * splitThreshold * SPLIT_SCALE) / (2 ** level);
}

// Walks the quadtree from its four roots and returns the tiles that should be on screen.
export function selectTiles({ centerX, centerZ, eye, radius, splitThreshold }) {
  const wanted = new Map();
  let evaluated = 0;

  function visit(node) {
    evaluated += 1;
    if (footprintDistance(node, centerX, centerZ) > radius) return;
    const splitDistance = splitDistanceAt(node.level, radius, splitThreshold);
    if (node.level < MAX_LEVEL && cameraDistance(node, eye) < splitDistance) {
      childNodes(node).forEach(visit);
    } else {
      wanted.set(node.id, node);
    }
  }

  const half = ROOT_SIZE / 2;
  [[-half, -half], [half, -half], [-half, half], [half, half]]
    .forEach(([x, z]) => visit(makeNode(0, x, z, ROOT_SIZE)));
  return { wanted, evaluated };
}

export function terrainSegments(level) {
  return Math.max(2, 8 - level);
}

export function placeBuildings(node) {
  const placements = [];
  const minX = node.x - node.size / 2;
  const maxX = node.x + node.size / 2;
  const minZ = node.z - node.size / 2;
  const maxZ = node.z + node.size / 2;
  const startCellX = Math.floor(minX / BUILDING_CELL_SIZE);
  const endCellX = Math.ceil(maxX / BUILDING_CELL_SIZE);
  const startCellZ = Math.floor(minZ / BUILDING_CELL_SIZE);
  const endCellZ = Math.ceil(maxZ / BUILDING_CELL_SIZE);
  const lodDensity = LOD_BUILDING_DENSITY[node.level];

  for (let cellZ = startCellZ; cellZ < endCellZ; cellZ += 1) {
    for (let cellX = startCellX; cellX < endCellX; cellX += 1) {
      const jitterX = (hash2D(cellX, cellZ, 11) - 0.5) * BUILDING_CELL_SIZE * 0.56;
      const jitterZ = (hash2D(cellX, cellZ, 23) - 0.5) * BUILDING_CELL_SIZE * 0.56;
      const worldX = (cellX + 0.5) * BUILDING_CELL_SIZE + jitterX;
      const worldZ = (cellZ + 0.5) * BUILDING_CELL_SIZE + jitterZ;
      if (worldX < minX || worldX >= maxX || worldZ < minZ || worldZ >= maxZ) continue;

      const priority = hash2D(cellX, cellZ, 37);
      const urbanDensity = urbanDensityAt(worldX, worldZ);
      if (priority >= lodDensity * urbanDensity) continue;
      if (terrainSlopeAt(worldX, worldZ) > MAX_BUILDING_SLOPE) continue;

      const width = 2.4 + hash2D(cellX, cellZ, 41) * 2.4;
      const depth = 2.4 + hash2D(cellX, cellZ, 43) * 2.4;
      const height = Math.min(18, width * (0.9 + hash2D(cellX, cellZ, 47) * 3.1));
      placements.push({
        cell: `${cellX},${cellZ}`,
        localX: worldX - node.x,
        localZ: worldZ - node.z,
        width,
        depth,
        height,
        rotation: (hash2D(cellX, cellZ, 53) - 0.5) * 0.32,
      });
    }
  }
  return placements;
}
