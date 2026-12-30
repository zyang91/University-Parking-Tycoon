import type { BufferGeometry } from 'three';
import { Geo } from './geo';
import { P } from './palette';

/** Body panels are white so per-instance color can paint them. */
const W = 0xffffff;
const DARK = 0x2f3a42;

function wheels(g: Geo, x: number, z: number, r = 0.13): void {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * x, 0, sz * z, r * 2, r * 2, 0.08, 0x2a2d30);
}

/** Car silhouettes follow the decades: tailfins, boxy sedans, then tall crossovers. */
export function carGeometry(year: number): BufferGeometry {
  const g = new Geo(3);
  if (year < 1966) {
    g.box(0, 0.13, 0, 1.72, 0.27, 0.68, W);
    g.box(-0.08, 0.4, 0, 0.74, 0.22, 0.58, DARK, W);
    for (const s of [-1, 1]) g.tri([-0.86, 0.4, s * 0.31], [-0.2, 0.4, s * 0.31], [-0.86, 0.56, s * 0.33], W), g.tri([-0.2, 0.4, s * 0.3], [-0.86, 0.4, s * 0.3], [-0.86, 0.56, s * 0.32], W);
    g.box(0.87, 0.15, 0, 0.05, 0.1, 0.64, P.steel); g.box(-0.87, 0.15, 0, 0.05, 0.1, 0.64, P.steel);
  } else if (year < 1996) {
    g.box(0, 0.13, 0, 1.6, 0.27, 0.66, W);
    g.box(-0.1, 0.4, 0, 0.86, 0.24, 0.58, DARK, W);
    g.box(0.8, 0.15, 0, 0.05, 0.12, 0.62, 0x55595c); g.box(-0.8, 0.15, 0, 0.05, 0.12, 0.62, 0x55595c);
  } else {
    g.box(0, 0.14, 0, 1.52, 0.32, 0.68, W);
    g.box(-0.16, 0.46, 0, 1.06, 0.27, 0.6, DARK, W);
    g.box(0.45, 0.46, 0, 0.18, 0.13, 0.58, DARK, DARK);
  }
  wheels(g, 0.5, 0.31);
  return g.build();
}
export function busGeometry(): BufferGeometry {
  const g = new Geo(4);
  g.box(0, 0.16, 0, 3.5, 0.95, 0.84, W, P.white);
  g.facade(0, 0.55, 0, 3.5, 0.42, 0.84, { floors: 1, bay: 0.5, win: [0.44, 0.36], glass: DARK, trim: null, lit: 0 });
  g.box(-0.6, 1.11, 0, 1.1, 0.12, 0.5, P.concrete);
  g.pane('s', 0, 0.24, 0.425, 3.4, 0.14, P.white); g.pane('n', 0, 0.24, -0.425, 3.4, 0.14, P.white);
  wheels(g, 1.1, 0.39, 0.17);
  return g.build();
}
export function tramGeometry(): BufferGeometry {
  const g = new Geo(5);
  g.box(0, 0.14, 0, 4.6, 0.5, 0.86, W); g.box(0, 0.64, 0, 4.4, 0.45, 0.82, 0xf0e3c2, P.concreteDark);
  g.facade(0, 0.64, 0, 4.4, 0.45, 0.82, { floors: 1, bay: 0.5, win: [0.4, 0.34], glass: DARK, trim: null, lit: 0 });
  g.box(0, 1.09, 0, 3, 0.16, 0.5, W);
  g.quad([-0.02, 1.2, 0.02], [0.02, 1.2, 0.02], [-0.7, 1.95, 0.02], [-0.74, 1.95, 0.02], DARK); g.quad([0.02, 1.2, 0], [-0.02, 1.2, 0], [-0.74, 1.95, 0], [-0.7, 1.95, 0], DARK);
  wheels(g, 1.4, 0.36, 0.15);
  return g.build();
}
export function lightsGeometry(): BufferGeometry {
  const g = new Geo(6);
  for (const s of [-0.22, 0.22]) { g.pane('e', 0.79, 0.24, s, 0.16, 0.1, 0xfff1c4); g.pane('w', -0.79, 0.24, s, 0.16, 0.08, 0xe0402c); }
  g.quad([0.9, 0.06, 0.28], [2.6, 0.06, 0.62], [2.6, 0.06, -0.62], [0.9, 0.06, -0.28], 0x6b5f3c);
  return g.build();
}
export function personGeometry(): BufferGeometry {
  const g = new Geo(7);
  g.cyl(0, 0, 0, 0.075, 0.09, 0.2, 5, 0x3b4450);
  g.cyl(0, 0.2, 0, 0.12, 0.085, 0.22, 6, W);
  g.blob(0, 0.5, 0, 0.085, 0xb98563);
  g.dome(0, 0.52, 0, 0.09, 6, 2, 0x4a382c);
  return g.build();
}
export function cyclistGeometry(): BufferGeometry {
  const g = new Geo(8);
  for (const x of [-0.26, 0.26]) { g.push(x, 0.17, 0); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2; for (const s of [1, -1]) { const p: [number, number, number] = [Math.cos(a) * 0.17, Math.sin(a) * 0.17, s * 0.02], q: [number, number, number] = [Math.cos(b) * 0.17, Math.sin(b) * 0.17, s * 0.02]; if (s > 0) g.tri([0, 0, 0.02], p, q, 0x2a2d30); else g.tri([0, 0, -0.02], q, p, 0x2a2d30); } } g.pop(); }
  g.box(0, 0.28, 0, 0.5, 0.05, 0.05, P.red);
  g.box(-0.05, 0.38, 0, 0.16, 0.28, 0.18, W); g.box(0.1, 0.5, 0, 0.24, 0.06, 0.2, W); g.blob(0, 0.74, 0, 0.09, 0xb98563); g.dome(0, 0.76, 0, 0.105, 6, 2, P.gold);
  return g.build();
}
export function boatGeometry(): BufferGeometry {
  const g = new Geo(9);
  g.quad([-1, 0, 0.35], [0.7, 0, 0.35], [0.8, 0.4, 0.5], [-1.1, 0.4, 0.5], P.white); g.quad([0.7, 0, -0.35], [-1, 0, -0.35], [-1.1, 0.4, -0.5], [0.8, 0.4, -0.5], P.white);
  g.tri([0.7, 0, 0.35], [1.4, 0.4, 0], [0.8, 0.4, 0.5], P.white); g.tri([0.7, 0, -0.35], [0.8, 0.4, -0.5], [1.4, 0.4, 0], P.white); g.tri([0.7, 0, 0.35], [0.7, 0, -0.35], [1.4, 0.4, 0], P.white);
  g.quad([-1, 0, -0.35], [-1, 0, 0.35], [-1.1, 0.4, 0.5], [-1.1, 0.4, -0.5], P.red);
  g.quad([-1.1, 0.36, 0.5], [0.8, 0.36, 0.5], [0.8, 0.36, -0.5], [-1.1, 0.36, -0.5], P.wood); g.tri([0.8, 0.36, 0.5], [1.4, 0.38, 0], [0.8, 0.36, -0.5], P.wood);
  g.cyl(0.1, 0.36, 0, 0.04, 0.03, 3, 5, P.woodDark);
  g.tri([0.02, 0.8, 0.02], [0.02, 3.2, 0.02], [-1.2, 0.8, 0.02], P.white); g.tri([0.02, 3.2, 0], [0.02, 0.8, 0], [-1.2, 0.8, 0], P.white);
  g.tri([0.18, 0.7, 0.02], [1.2, 0.6, 0.02], [0.18, 2.8, 0.02], 0xefe6d6); g.tri([1.2, 0.6, 0], [0.18, 0.7, 0], [0.18, 2.8, 0], 0xefe6d6);
  return g.build();
}
