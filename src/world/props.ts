import type { Geo } from './geo';
import { P } from './palette';

const LEAVES = [P.leaf, P.leafDark, P.leafLight, P.leaf];

export function tree(g: Geo, x: number, z: number, s = 1, y = 0): void {
  const r = g.rand();
  const h = (0.7 + r * 0.4) * s;
  g.cyl(x, y, z, 0.11 * s, 0.08 * s, h, 5, P.trunk);
  if (r < 0.2) {
    g.cyl(x, y + h * 0.6, z, 0.75 * s, 0, 1.5 * s, 7, P.pine);
    g.cyl(x, y + h * 0.6 + 0.8 * s, z, 0.55 * s, 0, 1.3 * s, 7, P.pine);
    return;
  }
  const c = r > 0.965 ? P.blossom : r > 0.93 ? P.autumn : LEAVES[Math.floor(g.rand() * 4)];
  g.blob(x, y + h + 0.5 * s, z, 0.8 * s, c, 1.05);
  if (r > 0.5) g.blob(x + 0.35 * s, y + h + 0.95 * s, z - 0.2 * s, 0.5 * s, c);
}

export function shrub(g: Geo, x: number, z: number, s = 0.4): void {
  g.blob(x, s * 0.5, z, s, LEAVES[Math.floor(g.rand() * 4)], 0.8);
}

export function bench(g: Geo, x: number, z: number, ry = 0): void {
  g.at(x, z, ry, () => {
    g.box(0, 0.16, 0, 0.9, 0.06, 0.28, P.wood);
    g.box(0, 0.22, -0.13, 0.9, 0.22, 0.05, P.wood);
    g.box(-0.35, 0, 0, 0.06, 0.16, 0.24, P.asphaltDark);
    g.box(0.35, 0, 0, 0.06, 0.16, 0.24, P.asphaltDark);
  });
}

/** Lamp heads go in the glow layer; the world adds the pools of light on the ground. */
export function lamp(g: Geo, x: number, z: number, lamps?: { x: number; z: number }[], h = 1.9): void {
  g.cyl(x, 0, z, 0.06, 0.04, h, 5, P.asphaltDark);
  const s = 0.13;
  for (const side of ['n', 's', 'e', 'w']) {
    g.pane(side, side === 'e' ? x + s : side === 'w' ? x - s : x, h, side === 's' ? z + s : side === 'n' ? z - s : z, s * 2, 0.26, 0xf6e3b0, true);
  }
  g.hip(x, h + 0.26, z, 0.26, 0.14, 0.26, P.asphaltDark, 0, 0.05);
  lamps?.push({ x, z });
}

export function umbrella(g: Geo, x: number, z: number, color: number): void {
  g.cyl(x, 0, z, 0.03, 0.03, 0.85, 4, P.white);
  g.cyl(x, 0.75, z, 0.55, 0, 0.25, 8, color);
  g.cyl(x, 0.35, z, 0.26, 0.26, 0.04, 8, P.white);
}

export function hvac(g: Geo, x: number, y: number, z: number): void {
  g.box(x, y, z, 0.9, 0.45, 0.7, P.concreteDark, P.concrete);
  g.cyl(x, y + 0.45, z, 0.22, 0.22, 0.08, 8, P.steel);
}

export function solarRow(g: Geo, x: number, y: number, z: number, w: number, d = 1.3): void {
  g.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y + 0.4, z - d / 2], [x - w / 2, y + 0.4, z - d / 2], 0x2c4a6b);
  g.quad([x + w / 2, y - 0.02, z + d / 2], [x - w / 2, y - 0.02, z + d / 2], [x - w / 2, y + 0.38, z - d / 2], [x + w / 2, y + 0.38, z - d / 2], P.steel);
  for (let i = 1; i < w / 1.2; i++) {
    const q = x - w / 2 + i * 1.2;
    g.quad([q - 0.02, y + 0.012, z + d / 2], [q + 0.02, y + 0.012, z + d / 2], [q + 0.02, y + 0.412, z - d / 2], [q - 0.02, y + 0.412, z - d / 2], 0x9fb4c6);
  }
}

export function columns(g: Geo, x0: number, x1: number, n: number, y: number, z: number, h: number, color: number, r = 0.17): void {
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * i) / (n - 1);
    g.box(x, y, z, r * 2.6, 0.1, r * 2.6, color);
    g.cyl(x, y + 0.1, z, r, r * 0.85, h - 0.2, 8, color);
    g.box(x, y + h - 0.1, z, r * 2.6, 0.1, r * 2.6, color);
  }
}

export function steps(g: Geo, x: number, z: number, w: number, n: number, color: number): void {
  for (let i = 0; i < n; i++) g.box(x, 0, z + (n - i) * 0.24 - 0.12 * n, w - i * 0.02, 0.13 * (i + 1), 0.26 + 0.001 * i, color);
}
