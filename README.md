# GIS HLOD Lab

An interactive Three.js visualization for exploring Hierarchical Level of Detail
(HLOD) in a GIS-style terrain environment.

The simulation evaluates a quadtree around a movable camera focus, selects the
appropriate terrain resolution, tracks resident GPU resources, and evicts tiles
that leave the active footprint. Procedurally generated buildings remain fixed
in world space while their displayed density increases at higher LOD levels.

## Features

- Interactive quadtree terrain with four color-coded LOD levels
- Visible-radius and split-threshold controls
- Orbit, zoom, pan, and WASD focus-point navigation
- Deterministic world-space building generation
- Nested building density across LOD levels
- Resident, wanted, footprint, eviction, and memory statistics
- Tile hover inspection with solid-mode outline highlighting
- Wireframe mode without terrain or building shadows
- Illustrated lesson in English and Traditional Chinese, with interactive figures
  that run the same selection code as the simulation (`src/hlod.js`)
- KaTeX formula rendering and Prism.js syntax highlighting
- Responsive desktop and mobile layout
- GitHub Pages deployment workflow
- NixOS `noexec` workaround for Vite and esbuild

## Controls

| Input | Action |
| --- | --- |
| `W` / `S` | Move the camera focus forward or backward |
| `A` / `D` | Move the camera focus left or right |
| `Shift` + `WASD` | Move faster |
| Left drag | Orbit around the focus point |
| Right drag | Pan |
| Scroll | Zoom |
| Tile hover | Highlight and inspect a terrain tile |
| `💡` | Open the mathematical explanation |

## HLOD Model

Each visible quadtree node passes through four conceptual stages:

1. **Footprint** — reject tiles outside the visible radius.
2. **Wanted** — evaluate the level-dependent split threshold.
3. **Resident** — instantiate terrain and building resources.
4. **Evict** — fade and dispose resources after a short cache lifetime.

Buildings are generated from a deterministic hash of global spatial cell
coordinates. LOD changes only the density threshold:

| LOD | Building density | Color |
| --- | ---: | --- |
| 0 | 5% | Blue |
| 1 | 18% | Green |
| 2 | 50% | Yellow |
| 3 | 100% | Coral |

Because each density level is a subset of the next, buildings already visible
at a coarse LOD retain their position, dimensions, and rotation when the tile
refines.

## Development

### NixOS with direnv

```sh
direnv allow
just install
just dev
```

Alternatively, enter the development shell manually:

```sh
nix develop
just install
just dev
```

Open <http://localhost:8080>.

### Without Nix

Node.js 22 is recommended.

```sh
npm install
npm run dev
```

## Production Build

```sh
just build
```

The optimized static site is written to `dist/`. Preview it locally with:

```sh
just preview
```

## GitHub Pages

Pushes to the `main` branch trigger
`.github/workflows/deploy.yml`, which builds and deploys `dist/` to GitHub
Pages.

The production base path in `vite.config.js` defaults to `/gfx-lab/`. Change it
to match the repository name before deploying under a project Pages URL. For
this repository, the expected value is:

```js
base: process.env.NODE_ENV === 'production' ? '/GIS-HLOD/' : '/',
```

## Technology

- Three.js
- Vite
- KaTeX
- Prism.js
- Nix flakes
- GitHub Actions

All browser dependencies are installed through npm and bundled locally. The
project does not use CDNs or import maps.

## License

Released under the [MIT License](LICENSE).
