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
  closestPointOnTile,
  footprintDistance,
  makeNode,
  placeBuildings,
  selectTiles,
  splitDistanceAt,
  terrainHeight,
  terrainSegments,
} from './hlod.js';

const LEVELS = [0, 1, 2, 3];
const ACID = '#c6f34a';
const hex = (color) => `#${color.toString(16).padStart(6, '0')}`;
const COLORS = PALETTE.map(hex);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function shade(color, amount) {
  const channel = (shift) => Math.round(clamp(((color >> shift) & 255) * amount, 0, 255));
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
}

function slider({ label, min, max, step, value, digits = 0 }, onInput) {
  const row = document.createElement('label');
  row.className = 'lesson-slider';
  row.innerHTML = `<span>${label}</span><output></output>
    <input type="range" min="${min}" max="${max}" step="${step}" />`;
  const input = row.querySelector('input');
  const output = row.querySelector('output');
  input.value = value;
  output.value = Number(input.value).toFixed(digits);
  input.addEventListener('input', () => {
    output.value = Number(input.value).toFixed(digits);
    onInput(Number(input.value));
  });
  return row;
}

// A top-down map whose handle can be dragged, clicked into place, or moved with the arrow keys.
function dragMap(host, { view, label, point, limit, onMove }) {
  host.innerHTML = `
    <svg viewBox="${view.join(' ')}" tabindex="0" role="group" aria-label="${label}">
      <g></g>
      <g class="lesson-handle"><circle class="hit" /><circle class="halo" /><circle class="dot" /></g>
    </svg>`;
  const svg = host.querySelector('svg');
  const [layer, handle] = svg.querySelectorAll('g');
  const [hit, halo, dot] = handle.children;

  function place(x, z) {
    point.x = clamp(x, -limit.x, limit.x);
    point.z = clamp(z, -limit.z, limit.z);
    onMove();
  }

  function placeFromPointer(event) {
    const position = new DOMPoint(event.clientX, event.clientY)
      .matrixTransform(svg.getScreenCTM().inverse());
    place(position.x, position.y);
  }

  svg.addEventListener('pointerdown', (event) => {
    // Touches that start away from the handle keep scrolling the page.
    if (event.button !== 0 || (event.pointerType !== 'mouse' && !handle.contains(event.target))) return;
    svg.setPointerCapture(event.pointerId);
    svg.classList.add('dragging');
    placeFromPointer(event);
  });
  svg.addEventListener('pointermove', (event) => {
    if (svg.hasPointerCapture(event.pointerId)) placeFromPointer(event);
  });
  svg.addEventListener('lostpointercapture', () => svg.classList.remove('dragging'));
  svg.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 24 : 8;
    const move = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    }[event.key];
    if (!move) return;
    event.preventDefault();
    place(point.x + move[0], point.z + move[1]);
  });

  return {
    // `render` receives the size of one CSS pixel in map units, so labels stay legible at any width.
    paint(render) {
      const px = view[2] / (svg.clientWidth || view[2]);
      layer.innerHTML = render(px);
      handle.setAttribute('transform', `translate(${point.x} ${point.z})`);
      hit.setAttribute('r', 24 * px);
      halo.setAttribute('r', 13 * px);
      dot.setAttribute('r', 6 * px);
    },
  };
}

function tileRect(node, inset, attributes) {
  const size = node.size - inset * 2;
  return `<rect x="${node.x - size / 2}" y="${node.z - size / 2}" width="${size}" height="${size}" ${attributes} />`;
}

function terrain(host, { text }) {
  const RELIEF = 5;
  const project = (x, z, height) => [
    ((x - z) * 0.866).toFixed(1),
    ((x + z) * 0.43 - height * RELIEF).toFixed(1),
  ];

  host.className = 'lesson-fig lesson-quad';
  host.innerHTML = LEVELS.map((level) => {
    const count = 2 ** level;
    const size = ROOT_SIZE / count;
    const segments = terrainSegments(level);
    const drawn = size * 0.965;
    const cell = drawn / segments;
    const quads = [];

    for (let tileZ = 0; tileZ < count; tileZ += 1) {
      for (let tileX = 0; tileX < count; tileX += 1) {
        const startX = tileX * size + (size - drawn) / 2;
        const startZ = tileZ * size + (size - drawn) / 2;
        for (let j = 0; j < segments; j += 1) {
          for (let i = 0; i < segments; i += 1) {
            const x = startX + i * cell;
            const z = startZ + j * cell;
            const corners = [[x, z], [x + cell, z], [x + cell, z + cell], [x, z + cell]]
              .map(([cx, cz]) => [cx, cz, terrainHeight(cx, cz)]);
            const slope = (corners[0][2] + corners[3][2] - corners[1][2] - corners[2][2]) / (2 * cell);
            quads.push({
              depth: x + z,
              svg: `<path d="M${corners.map((corner) => project(...corner).join(' ')).join('L')}Z" fill="${shade(PALETTE[level], 0.42 + slope * 1.3)}" />`,
            });
          }
        }
      }
    }
    quads.sort((a, b) => a.depth - b.depth);

    return `<div>
      <svg viewBox="-226 -34 452 290" aria-hidden="true">
        <g stroke="${COLORS[level]}" stroke-width="${level === 3 ? 0.7 : 1}" stroke-linejoin="round">${quads.map((quad) => quad.svg).join('')}</g>
      </svg>
      <p><b><i style="background:${COLORS[level]}"></i>L${level}</b>
        <span>${text.tiles(count ** 2)}</span>
        <span>${text.size(size)}</span>
        <span>${text.vertices((count ** 2 * (segments + 1) ** 2).toLocaleString('en-US'))}</span></p>
    </div>`;
  }).join('');
  return null;
}

function footprint(host, { text, state }) {
  const SIZE = 64;
  const target = makeNode(2, 160, -32, SIZE);
  const tiles = [];
  for (let x = -224; x <= 224; x += SIZE) {
    for (let z = -160; z <= 160; z += SIZE) tiles.push(makeNode(2, x, z, SIZE));
  }

  host.className = 'lesson-fig';
  host.innerHTML = '<div class="lesson-map wide"></div><div class="lesson-controls"><p class="lesson-verdict" role="status"></p></div>';
  const [mapHost, side] = host.children;
  const verdict = side.firstElementChild;
  const map = dragMap(mapHost, {
    view: [-256, -144, 512, 288],
    label: text.footprintLabel,
    point: state.focus,
    limit: { x: 246, z: 134 },
    onMove: draw,
  });
  side.prepend(slider({
    label: text.radius, min: 60, max: 180, step: 1, value: state.footprintRadius,
  }, (value) => { state.footprintRadius = value; draw(); }));

  function draw() {
    const { x, z } = state.focus;
    const radius = state.footprintRadius;
    const nearest = closestPointOnTile(target, x, z);
    const distance = footprintDistance(target, x, z);
    const kept = distance <= radius;

    map.paint((px) => {
      const label = (tx, tz, value) => `<text class="lesson-var" x="${tx}" y="${tz}" font-size="${19 * px}" stroke-width="${4 * px}">${value}</text>`;
      return `
        ${tiles.map((tile) => tileRect(tile, 1.2, footprintDistance(tile, x, z) <= radius
          ? `fill="${COLORS[2]}" fill-opacity="0.3" stroke="${COLORS[2]}" stroke-opacity="0.75" stroke-width="${px}"`
          : `fill="#fff" fill-opacity="0.03" stroke="#fff" stroke-opacity="0.13" stroke-width="${px}"`)).join('')}
        ${tileRect(target, 1.2, `fill="${kept ? COLORS[2] : '#fff'}" fill-opacity="${kept ? 0.55 : 0.08}" stroke="#fff" stroke-width="${2 * px}"`)}
        <circle cx="${x}" cy="${z}" r="${radius}" fill="${ACID}" fill-opacity="0.06" stroke="${ACID}" stroke-width="${2 * px}" />
        <line x1="${x}" y1="${z}" x2="${nearest.x}" y2="${nearest.z}" stroke="#fff" stroke-width="${2 * px}" stroke-dasharray="${5 * px} ${4 * px}" />
        <circle cx="${nearest.x}" cy="${nearest.z}" r="${4.5 * px}" fill="#fff" />
        ${label(target.x, target.z + 6 * px, 'T')}
        ${distance > 40 * px ? label((x + nearest.x) / 2, (z + nearest.z) / 2 - 11 * px, 'd') : ''}
        ${label(x, z + 32 * px, 'c')}`;
    });
    verdict.innerHTML = `<span><var>d</var> = ${distance.toFixed(0)}</span>
      <span>${kept ? '≤' : '&gt;'}</span><span><var>r</var> = ${radius}</span>
      <strong class="${kept ? 'yes' : 'no'}">${kept ? text.keep : text.reject}</strong>`;
  }
  return draw;
}

function wanted(host, { text, state }) {
  host.className = 'lesson-fig lesson-split';
  host.innerHTML = `<div class="lesson-map"></div>
    <div class="lesson-controls">
      <table>
        <thead><tr><th scope="col">${text.level}</th><th scope="col">${text.splitsWithin}</th><th scope="col">${text.wantedTiles}</th></tr></thead>
        <tbody>${LEVELS.map((level) => `<tr><th scope="row"><i style="background:${COLORS[level]}"></i>L${level}</th><td></td><td></td></tr>`).join('')}</tbody>
      </table>
      <p class="lesson-total"></p>
    </div>`;
  const [mapHost, side] = host.children;
  const rows = [...side.querySelectorAll('tbody tr')];
  const total = side.querySelector('.lesson-total');
  const map = dragMap(mapHost, {
    view: [-260, -260, 520, 520],
    label: text.wantedLabel,
    point: state.eye,
    limit: { x: 250, z: 250 },
    onMove: draw,
  });
  side.prepend(
    slider({
      label: text.threshold, min: 0.65, max: 2, step: 0.05, value: state.splitThreshold, digits: 2,
    }, (value) => { state.splitThreshold = value; draw(); }),
    slider({
      label: text.altitude, min: 0, max: 200, step: 1, value: state.eye.y,
    }, (value) => { state.eye.y = value; draw(); }),
  );

  function draw() {
    const { centerX, centerZ, eye, radius, splitThreshold } = state;
    const query = { centerX, centerZ, eye, radius };
    const tiles = [...selectTiles({ ...query, splitThreshold }).wanted.values()];
    const uniform = selectTiles({ ...query, splitThreshold: Infinity }).wanted.size;

    map.paint((px) => {
      const rings = LEVELS.slice(0, MAX_LEVEL).map((level) => {
        const reach = splitDistanceAt(level, radius, splitThreshold) ** 2 - eye.y ** 2;
        if (reach <= 0) return '';
        const ring = Math.sqrt(reach);
        // Put the label on whichever side of the ring is still on the map.
        const labelZ = [eye.z - ring, eye.z + ring].find((z) => Math.abs(z) < 244);
        return `<circle cx="${eye.x}" cy="${eye.z}" r="${ring}" fill="none" stroke="#fff" stroke-opacity="0.85" stroke-width="${1.5 * px}" stroke-dasharray="${5 * px} ${5 * px}" />
          ${labelZ === undefined ? '' : `<text class="lesson-tag" x="${eye.x}" y="${labelZ + 4 * px}" font-size="${12 * px}" stroke-width="${5 * px}">L${level}</text>`}`;
      });
      return `
        <rect x="${-ROOT_SIZE}" y="${-ROOT_SIZE}" width="${ROOT_SIZE * 2}" height="${ROOT_SIZE * 2}" fill="#fff" fill-opacity="0.03" />
        ${tiles.map((tile) => tileRect(tile, 1.4, `fill="${COLORS[tile.level]}" fill-opacity="0.62" stroke="${COLORS[tile.level]}" stroke-width="${px}"`)).join('')}
        <circle cx="${centerX}" cy="${centerZ}" r="${radius}" fill="none" stroke="${ACID}" stroke-width="${2 * px}" />
        ${rings.join('')}
        <text class="lesson-tag" x="${eye.x}" y="${eye.z + 30 * px}" font-size="${12 * px}" stroke-width="${5 * px}">${text.camera}</text>`;
    });
    rows.forEach((row, level) => {
      row.children[1].textContent = level < MAX_LEVEL
        ? splitDistanceAt(level, radius, splitThreshold).toFixed(0)
        : text.never;
      row.children[2].textContent = tiles.filter((tile) => tile.level === level).length;
    });
    total.innerHTML = text.total(tiles.length, uniform);
  }
  return draw;
}

function decay(host, { text }) {
  const LAST = EVICT_AFTER + 4;
  const MARKED = EVICT_AFTER - EVICT_WARNING;
  const HEIGHT = 250;
  const box = { left: 44, right: 14, top: 44, bottom: 48 };
  const red = hex(EVICT_COLOR);

  // Replays the per-frame easing in updateTileTransitions().
  const opacity = [TILE_OPACITY];
  for (let frame = 1; frame <= EVICT_AFTER; frame += 1) {
    const goal = frame > MARKED ? EVICTING_OPACITY : CACHED_OPACITY;
    opacity.push(opacity[frame - 1] + (goal - opacity[frame - 1]) * OPACITY_EASING);
  }
  const phaseAt = (frame) => {
    if (frame > EVICT_AFTER) return 'gone';
    return frame > MARKED ? 'evicting' : 'cached';
  };

  host.className = 'lesson-fig';
  host.innerHTML = `<div class="lesson-plot"><svg role="img" aria-label="${text.decayLabel}"></svg></div>
    <p class="lesson-readout"></p>`;
  const svg = host.querySelector('svg');
  const readout = host.querySelector('.lesson-readout');
  let active = MARKED;
  let scaleX = () => 0;
  let plotWidth = 1;

  function draw() {
    const width = svg.parentElement.clientWidth || 800;
    plotWidth = width - box.left - box.right;
    scaleX = (frame) => box.left + (frame / LAST) * plotWidth;
    const base = HEIGHT - box.bottom;
    const scaleY = (value) => base - value * (base - box.top);
    const line = (from, to) => opacity.slice(from, to + 1)
      .map((value, i) => `${i ? 'L' : 'M'}${scaleX(from + i)} ${scaleY(value)}`).join('');
    const band = (from, to, key, color) => `
      <rect x="${scaleX(from)}" y="${box.top}" width="${scaleX(to) - scaleX(from)}" height="${base - box.top}" fill="${color}" fill-opacity="0.1" />
      <rect x="${scaleX(from)}" y="${box.top - 3}" width="${scaleX(to) - scaleX(from) - 2}" height="3" fill="${color}" />
      ${width > 560 || key !== 'gone' ? `<text x="${scaleX(from)}" y="${box.top - 13}" class="strong">${text.phases[key]}</text>` : ''}`;

    svg.setAttribute('viewBox', `0 0 ${width} ${HEIGHT}`);
    svg.setAttribute('height', HEIGHT);
    svg.innerHTML = `
      ${band(0, MARKED, 'cached', COLORS[2])}
      ${band(MARKED, EVICT_AFTER, 'evicting', red)}
      ${band(EVICT_AFTER, LAST, 'gone', '#8a958d')}
      ${[0, 0.5, 1].map((value) => `
        <line x1="${box.left}" x2="${width - box.right}" y1="${scaleY(value)}" y2="${scaleY(value)}" stroke="#fff" stroke-opacity="${value ? 0.1 : 0.4}" />
        <text x="${box.left - 9}" y="${scaleY(value) + 4}" text-anchor="end">${value}</text>`).join('')}
      ${[0, MARKED, EVICT_AFTER].map((frame) => `<text x="${scaleX(frame)}" y="${base + 18}" text-anchor="middle">${frame}</text>`).join('')}
      <text x="${box.left + plotWidth / 2}" y="${HEIGHT - 8}" text-anchor="middle">${text.frames}</text>
      <path d="${line(0, MARKED)}" fill="none" stroke="${COLORS[2]}" stroke-width="2.5" stroke-linejoin="round" />
      <path d="${line(MARKED, EVICT_AFTER)}" fill="none" stroke="${red}" stroke-width="2.5" stroke-linejoin="round" />
      <line x1="${scaleX(active)}" x2="${scaleX(active)}" y1="${box.top}" y2="${base}" stroke="#fff" stroke-opacity="0.5" />
      ${active <= EVICT_AFTER ? `<circle cx="${scaleX(active)}" cy="${scaleY(opacity[active])}" r="5" fill="#fff" stroke="#152019" stroke-width="2" />` : ''}`;
    readout.textContent = text.readout(active, text.phases[phaseAt(active)], opacity[active] ?? null);
  }

  svg.addEventListener('pointermove', (event) => {
    const x = event.clientX - svg.getBoundingClientRect().left;
    const frame = clamp(Math.round(((x - box.left) / plotWidth) * LAST), 0, LAST);
    if (frame === active) return;
    active = frame;
    draw();
  });
  return draw;
}

function buildings(host, { text }) {
  const SIZE = 128;
  const byLevel = LEVELS.map((level) => placeBuildings(makeNode(level, SIZE / 2, SIZE / 2, SIZE)));
  const firstLevel = new Map();
  byLevel.forEach((placements, level) => placements.forEach(({ cell }) => {
    if (!firstLevel.has(cell)) firstLevel.set(cell, level);
  }));

  host.className = 'lesson-fig lesson-quad';
  host.innerHTML = byLevel.map((placements, level) => {
    const added = placements.filter(({ cell }) => firstLevel.get(cell) === level).length;
    return `<div>
      <svg viewBox="-67 -67 134 134" aria-hidden="true">
        <rect x="-66" y="-66" width="132" height="132" fill="#fff" fill-opacity="0.04" stroke="#fff" stroke-opacity="0.16" stroke-width="0.6" />
        ${placements.map((item) => `<rect x="${-item.width / 2}" y="${-item.depth / 2}" width="${item.width}" height="${item.depth}" fill="${COLORS[firstLevel.get(item.cell)]}" transform="translate(${item.localX} ${item.localZ}) rotate(${-item.rotation * 180 / Math.PI})" />`).join('')}
      </svg>
      <p><b><i style="background:${COLORS[level]}"></i>L${level}</b>
        <span>${text.buildings(placements.length)}</span>
        <span>${text.added(added)}</span></p>
    </div>`;
  }).join('');
  return null;
}

export const FIGURES = { terrain, footprint, wanted, decay, buildings };
