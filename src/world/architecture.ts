/**
 * Procedural architecture. Every function draws one parcel in local coordinates: 15 × 12 units,
 * centered on the origin, front facing +z. Styles follow the year a building went up, so the
 * campus reads as a record of its own history.
 */
import type { Parcel } from '../engine';
import type { Geo } from './geo';
import { PAD_D, PAD_W } from './layout';
import { P } from './palette';
import { bench, columns, hvac, lamp, shrub, solarRow, steps, tree, umbrella } from './props';

export interface DrawContext {
  year: number;
  solar: boolean;
  lamps: { x: number; z: number }[];
  /** World-space stall transforms for parked cars, filled by lots and garages. */
  stalls: { x: number; y: number; z: number; ry: number }[];
}

type Draw = (g: Geo, p: Parcel, c: DrawContext) => void;

const lawn = (g: Geo, color: number = P.grass) => g.box(0, 0, 0, PAD_W, 0.12, PAD_D, P.curb, color);
const paved = (g: Geo) => g.box(0, 0, 0, PAD_W, 0.12, PAD_D, P.curb, P.plaza);
const Y = 0.12;

const corners = (g: Geo, s = 1) => {
  for (const [x, z] of [[-6.6, 5], [6.6, 5], [-6.6, -5], [6.6, -5]]) tree(g, x, z, s, Y);
};

// ------------------------------------------------------------------ Historic landmarks

const oldMain: Draw = (g, _p, c) => {
  lawn(g);
  g.flat(0, Y + 0.01, 4.3, 2.4, 3.4, P.path);
  g.push(0, Y, -0.8);
  g.box(0, 0, 0, 12.6, 0.35, 5.6, P.stoneDark);
  g.block(0, 0.35, 0, 12, 3.7, 5, P.brick, { floors: 3, sides: 'nsew' });
  g.gable(0, 4.05, 0, 12, 2, 5, P.slate, P.brick);
  for (const x of [-4.9, 4.9]) {
    g.block(x, 0.35, 0.5, 2.6, 4, 6.2, P.brick, { floors: 3 });
    g.gable(x, 4.35, 0.5, 2.6, 1.5, 6.2, P.slate, P.brick, true);
  }
  for (const x of [-2.8, 2.8]) {
    g.box(x, 5, 1.2, 0.7, 0.8, 1, P.stone);
    g.gable(x, 5.8, 1.2, 0.7, 0.4, 1, P.slate, P.stone, true, 0.1);
    g.pane('s', x, 5.1, 1.72, 0.4, 0.55, P.glass, true);
  }
  // clock tower
  g.block(0, 0.35, 2.4, 2.7, 6.6, 2.7, P.brick, { floors: 5, bay: 1.1, sides: 'sew' });
  g.box(0, 6.95, 2.4, 3, 0.25, 3, P.stone);
  g.box(0, 7.2, 2.4, 2.3, 1.7, 2.3, P.stone);
  for (const side of ['s', 'n', 'e', 'w']) {
    const x = side === 'e' ? 1.17 : side === 'w' ? -1.17 : 0, z = side === 's' ? 3.57 : side === 'n' ? 1.23 : 2.4;
    g.pane(side, x, 7.5, z, 1.15, 1.15, 0xf8ecc8, true);
    const o = 0.02;
    const hx = side === 'e' ? x + o : side === 'w' ? x - o : x, hz = side === 's' ? z + o : side === 'n' ? z - o : z;
    g.pane(side, hx, 8.05, hz, 0.09, 0.45, P.asphaltDark);
    g.pane(side, side === 's' ? hx + 0.16 : side === 'n' ? hx - 0.16 : hx, 8.02, side === 'e' ? hz - 0.16 : side === 'w' ? hz + 0.16 : hz, 0.36, 0.08, P.asphaltDark);
  }
  g.box(0, 8.9, 2.4, 2.6, 0.2, 2.6, P.stone);
  for (const [x, z] of [[-0.85, 1.55], [0.85, 1.55], [-0.85, 3.25], [0.85, 3.25]]) g.box(x, 9.1, z, 0.28, 1.1, 0.28, P.white);
  g.cyl(0, 9.1, 2.4, 0.35, 0.25, 0.7, 8, P.gold);
  g.box(0, 10.2, 2.4, 2.3, 0.15, 2.3, P.white);
  g.hip(0, 10.35, 2.4, 2.3, 2.8, 2.3, P.copper, 0, 0.1);
  g.cyl(0, 13, 2.4, 0.05, 0.03, 0.9, 5, P.gold);
  steps(g, 0, 4.1, 2.2, 3, P.stone);
  g.pane('s', 0, 0.75, 3.78, 1, 1.5, P.woodDark);
  g.pop();
  corners(g, 1.15);
  for (const x of [-3.4, 3.4]) { shrub(g, x, 3.2); shrub(g, x * 1.3, 3.3, 0.3); bench(g, x, 4.7, Math.PI); }
  lamp(g, -1.7, 5.2, c.lamps); lamp(g, 1.7, 5.2, c.lamps);
};

const library: Draw = (g, _p, c) => {
  paved(g);
  g.box(0, Y, -1, 11.6, 0.4, 8.2, P.stoneDark);
  g.push(0, Y + 0.4, -1);
  g.block(0, 0, 0, 11, 3.4, 7.4, P.stone, { floors: 2, bay: 1.35, win: [0.55, 1.05], trim: P.white });
  g.box(0, 3.4, 0, 11.4, 0.3, 7.8, P.white);
  g.box(0, 3.7, 0, 10.6, 0.35, 7, P.stone, P.roofLight);
  g.cyl(0, 4.05, 0, 2.9, 2.9, 1.5, 16, P.stone);
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    g.push(Math.cos(a) * 2.88, 4.3, -Math.sin(a) * 2.88, a + Math.PI / 2);
    g.pane('s', 0, 0, 0.03, 0.42, 0.9, P.glass, i % 3 !== 0);
    g.pop();
  }
  g.cyl(0, 5.55, 0, 3.15, 3.15, 0.25, 16, P.white);
  g.dome(0, 5.8, 0, 2.85, 16, 5, P.copper, 0.85);
  g.cyl(0, 8.15, 0, 0.45, 0.4, 0.7, 8, P.white);
  g.dome(0, 8.85, 0, 0.42, 8, 2, P.gold);
  // portico
  g.box(0, 0, 4.4, 6.6, 0.12, 1.8, P.stone);
  columns(g, -2.8, 2.8, 6, 0.12, 4.9, 2.9, P.white);
  g.box(0, 3.02, 4.4, 6.6, 0.4, 1.9, P.white);
  g.gable(0, 3.42, 4.4, 6.6, 1.1, 1.9, P.roofLight, P.stone, true, 0.12);
  g.pop();
  g.push(0, Y, 0);
  steps(g, 0, 5.1, 6.6, 4, P.stone);
  g.pop();
  for (const x of [-6.3, 6.3]) { tree(g, x, 4.2, 1, Y); lamp(g, x * 0.75, 5.4, c.lamps); }
  bench(g, -5, 4.6, Math.PI); bench(g, 5, 4.6, Math.PI);
};

const science: Draw = (g, _p, c) => {
  lawn(g);
  g.flat(1, Y + 0.01, 4.4, 9, 2.6, P.path);
  g.push(0, Y, 0);
  g.block(-1.4, 0, -2.4, 11, 4.2, 4.2, P.brickPink, { floors: 3, trim: P.stone });
  g.gable(-1.4, 4.2, -2.4, 11, 1.7, 4.2, P.terracotta, P.brickPink);
  g.block(-4.8, 0, 1.2, 4.2, 4.2, 5, P.brickPink, { floors: 3, trim: P.stone });
  g.gable(-4.8, 4.2, 1.2, 4.2, 1.7, 5.4, P.terracotta, P.brickPink, true);
  for (const x of [-3, -0.6, 1.8]) {
    g.box(x, 5.1, -2.4, 0.5, 1.5, 0.5, P.brickDark);
    g.cyl(x, 6.6, -2.4, 0.16, 0.16, 0.35, 6, P.steel);
  }
  // glasshouse
  g.box(5.4, 0, 1.2, 2.8, 0.4, 4.6, P.stone);
  g.facade(5.4, 0.4, 1.2, 2.8, 1.3, 4.6, { floors: 1, bay: 0.55, win: [0.48, 1.25], glass: P.glassPale, trim: null, lit: 0.8 });
  g.gable(5.4, 1.7, 1.2, 2.8, 1.1, 4.6, P.glassPale, P.glassPale, true, 0.05);
  g.pane('s', 0.9, 0, -0.27, 1, 1.6, P.woodDark);
  g.box(0.9, 1.7, 0.1, 1.8, 0.15, 0.9, P.stone);
  g.pop();
  tree(g, 6.4, -4.8, 1.1, Y); tree(g, 1.8, 2.3, 0.9, Y); tree(g, -6.8, 5, 0.9, Y);
  bench(g, 0, 3.1); lamp(g, 3.2, 5.4, c.lamps); shrub(g, -2.2, 0.4); shrub(g, -1.6, 0.2, 0.3);
};

const union: Draw = (g, _p, c) => {
  paved(g);
  g.push(0, Y, -1.4);
  g.block(0, 0, 0, 12.8, 3, 6.4, P.stone, { floors: 2, bay: 1.3, win: [0.7, 0.85], trim: P.white });
  g.box(0, 3, 0, 13.2, 0.25, 6.8, P.white, P.roofLight);
  g.block(0, 3.25, -0.6, 7, 1.7, 4, P.brickTan, { floors: 1, bay: 0.8, win: [0.66, 1.2], trim: null, glass: P.glassBlue, lit: 0.85 });
  g.box(0, 4.95, -0.6, 7.6, 0.22, 4.6, P.white, P.roofLight);
  for (let i = 0; i < 7; i++) {
    const x = -5.4 + i * 1.8;
    g.box(x - 0.9, 0, 3.9, 0.3, 1.9, 0.3, P.stone);
    g.pane('s', x, 0.05, 3.26, 1.1, 1.55, P.glassBlue, true);
  }
  g.box(6.3, 0, 3.9, 0.3, 1.9, 0.3, P.stone);
  g.box(0, 1.9, 3.7, 13.2, 0.2, 1.1, P.white, 0xc9803f);
  hvac(g, -4.8, 3.25, -1.5); hvac(g, 4.8, 3.25, -1.5);
  g.cyl(-5.6, 3.25, 2, 0.05, 0.04, 2.6, 5, P.white);
  g.quad([-5.55, 5.1, 2], [-4.4, 5.1, 2], [-4.4, 5.75, 2], [-5.55, 5.75, 2], P.blue);
  g.quad([-4.4, 5.1, 1.99], [-5.55, 5.1, 1.99], [-5.55, 5.75, 1.99], [-4.4, 5.75, 1.99], P.blue);
  g.pop();
  [[-4.6, P.red], [-2.4, P.gold], [2.4, P.teal], [4.6, P.red]].forEach(([x, col]) => umbrella(g, x, 4.4, col));
  tree(g, -6.7, 5, 0.9, Y); tree(g, 6.7, 5, 0.9, Y); lamp(g, 0, 5.3, c.lamps);
};

const chapel: Draw = (g, _p, c) => {
  lawn(g, P.grassLight);
  g.flat(-4.2, Y + 0.01, 3.6, 1.8, 4.6, P.path);
  g.push(0, Y, -0.6);
  g.block(1.4, 0, 0, 9.4, 2.1, 6.2, P.stoneDark, { floors: 1, bay: 1.3, win: [0.5, 1.2], glass: 0x7a5a86, trim: P.stone, sides: 'nse', lit: 0.9 });
  g.gable(1.4, 2.1, 0, 9.4, 0.9, 6.2, P.slate, P.stoneDark);
  g.block(1.4, 0, 0, 9.4, 4.1, 3.4, P.stone, { floors: 1, bay: 1.3, win: [0.4, 0], trim: null, sides: '' });
  g.facade(1.4, 2.9, 0, 9.4, 1.1, 3.4, { floors: 1, bay: 1.3, win: [0.45, 0.75], glass: 0x9a6a4e, trim: P.white, sides: 'ns', lit: 0.9 });
  g.gable(1.4, 4.1, 0, 9.4, 2.7, 3.4, P.slate, P.stone);
  for (let i = 0; i < 6; i++) for (const z of [-3.3, 3.3]) g.box(-2.6 + i * 1.62, 0, z, 0.3, 2.3, 0.5, P.stone);
  // tower
  g.block(-4.6, 0, 0, 3, 7.2, 3, P.stone, { floors: 4, bay: 1.4, win: [0.42, 1], glass: 0x7a5a86, trim: P.white });
  for (const [x, z] of [[-6, -1.4], [-3.2, -1.4], [-6, 1.4], [-3.2, 1.4]]) {
    g.box(x, 0, z, 0.55, 7.8, 0.55, P.stoneDark);
    g.hip(x, 7.8, z, 0.55, 1, 0.55, P.slate, 0, 0.05);
  }
  g.cyl(-4.6, 7.2, 0, 1.75, 0, 5.6, 8, P.copper);
  g.cyl(-4.6, 12.7, 0, 0.04, 0.04, 0.8, 4, P.gold);
  g.box(-4.6, 13.1, 0, 0.4, 0.07, 0.07, P.gold);
  g.pane('s', -4.6, 0, 1.53, 1, 1.7, P.woodDark);
  g.pop();
  tree(g, 6.4, 4.7, 1.2, Y); tree(g, 2.2, 4.8, 0.9, Y); tree(g, 6.6, -5, 1, Y); tree(g, -1.5, -5, 0.8, Y);
  for (let i = 0; i < 6; i++) g.box(-0.6 + (i % 3) * 0.8, Y, 4 + Math.floor(i / 3) * 0.8, 0.26, 0.4, 0.1, P.concrete);
  lamp(g, -2.6, 5.2, c.lamps); bench(g, -6.4, 4.6, Math.PI / 2);
};

const classical: Draw = (g, _p, c) => {
  lawn(g);
  g.flat(0, Y + 0.01, 4.6, 4, 2.6, P.path);
  g.push(0, Y, -1);
  g.box(0, 0, 0, 13, 0.3, 6.2, P.stoneDark);
  for (const x of [-4.5, 4.5]) {
    g.block(x, 0.3, 0, 3.6, 3.2, 5.4, P.brickDark, { floors: 2, bay: 1.1, win: [0.52, 0.95], trim: P.white });
    g.hip(x, 3.5, 0, 3.6, 1.2, 5.4, P.slate, 0);
  }
  g.block(0, 0.3, 0, 5.6, 3.9, 5.6, P.stone, { floors: 2, sides: 'n', trim: P.white });
  g.box(0, 0.3, 3.4, 5.8, 0.2, 1.6, P.stone);
  columns(g, -2.4, 2.4, 6, 0.5, 3.9, 3.3, P.white, 0.2);
  g.pane('s', 0, 0.5, 2.83, 1.1, 2.1, P.woodDark);
  for (const x of [-1.7, 1.7]) g.pane('s', x, 1, 2.83, 0.7, 1.4, P.glass, true);
  g.box(0, 3.8, 1, 6, 0.5, 7.2, P.white);
  g.gable(0, 4.3, 1, 6, 1.5, 7.2, P.copper, P.stone, true, 0.15);
  g.pop();
  g.push(0, Y, 0);
  steps(g, 0, 4, 5.8, 3, P.stone);
  g.pop();
  corners(g); lamp(g, -3, 5.4, c.lamps); lamp(g, 3, 5.4, c.lamps);
  shrub(g, -5, 2.6); shrub(g, -4, 2.7, 0.3); shrub(g, 5, 2.6); shrub(g, 4, 2.7, 0.3);
};

const fieldhouse: Draw = (g, _p, c) => {
  lawn(g, P.grassLight);
  g.push(-1.4, Y, -1.6);
  g.block(0, 0, 0, 11.4, 2.4, 6.6, P.brick, { floors: 1, bay: 1.4, win: [0.8, 1.1], trim: P.stone });
  g.vault(0, 2.4, 0, 11.4, 3.3, 0.72, P.concrete, P.brick, 10);
  for (let i = 0; i < 5; i++) g.vault(-4.6 + i * 2.3, 2.42, 0, 0.22, 3.36, 0.73, P.concreteDark, P.concreteDark, 10);
  g.pane('e', 5.73, 2.7, 0, 2.8, 0.9, P.glassBlue, true);
  g.box(0, 0, 3.6, 3.2, 2, 0.9, P.stone, P.white);
  g.pane('s', 0, 0, 4.07, 1.8, 1.5, P.glassBlue, true);
  g.pop();
  // practice court
  g.flat(5.9, Y + 0.012, -1.2, 2.6, 7.6, 0xb5694f);
  g.flat(5.9, Y + 0.02, -1.2, 0.06, 7.2, P.line); g.flat(5.9, Y + 0.02, -1.2, 2.3, 0.06, P.line);
  for (const z of [-4.8, 2.4]) { g.box(5.9, Y, z, 0.07, 1.3, 0.07, P.asphaltDark); g.box(5.9, 1.3, z + (z < 0 ? 0.12 : -0.12), 0.6, 0.42, 0.05, P.white); }
  tree(g, -6.6, 4.8, 1.1, Y); tree(g, 2.8, 5, 0.9, Y); tree(g, -3.6, 5, 0.8, Y); lamp(g, 0.6, 5.3, c.lamps); bench(g, 4.2, 4.6, Math.PI);
};

const observatory: Draw = (g, _p, c) => {
  g.box(0, 0, 0, PAD_W, 0.12, PAD_D, P.curb, P.grassDark);
  g.cyl(-2, 0, 0, 5.2, 4.6, 0.7, 14, P.grass);
  g.push(-2, 0.7, 0);
  g.cyl(0, 0, 0, 2.7, 2.7, 3, 14, P.stone);
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * Math.PI * 2;
    if (i % 2) { g.push(Math.cos(a) * 2.63, 1, -Math.sin(a) * 2.63, a + Math.PI / 2); g.pane('s', 0, 0, 0.04, 0.5, 1.1, P.glass, true); g.pop(); }
  }
  g.cyl(0, 3, 0, 3, 3, 0.25, 14, P.white);
  g.dome(0, 3.25, 0, 2.75, 14, 5, P.white, 0.95);
  // slit and telescope
  g.push(0, 3.25, 0, 0.7);
  g.quad([-0.3, 0.6, 2.72], [0.3, 0.6, 2.72], [0.3, 2.7, 0.9], [-0.3, 2.7, 0.9], P.asphaltDark);
  g.box(0, 1.5, 2, 0.32, 0.32, 1.6, P.gold);
  g.pop();
  g.pop();
  g.block(3.7, Y, -0.4, 5, 2.4, 3.6, P.brickTan, { floors: 1, bay: 1.2, win: [0.6, 1.1], trim: P.white });
  g.gable(3.7, Y + 2.4, -0.4, 5, 1.3, 3.6, P.slate, P.brickTan);
  g.flat(3.7, Y + 0.012, 3.6, 1.3, 4.6, P.path);
  for (const [x, z] of [[-6.4, 4.6], [-6.8, -4.6], [6.6, 4.4], [6.6, -4.8], [2, -4.8], [0.6, 5]]) tree(g, x, z, 0.95, Y);
  lamp(g, 5, 4.6, c.lamps);
};

// ------------------------------------------------------------------ Academic buildings by era

const midcentury: Draw = (g, p, c) => {
  lawn(g);
  const flip = p.id % 2 ? 1 : -1;
  g.push(0, Y, 0, 0);
  g.block(1.2 * flip, 0, -2, 11, 3.6, 4, P.brickTan, { floors: 3, ribbon: true, bay: 0.95, win: [0.9, 0.62], sides: 'ns' });
  g.box(1.2 * flip, 3.6, -2, 11.4, 0.2, 4.4, P.white, P.roofLight);
  g.block(-5.2 * flip, 0, -1.6, 2.2, 5.2, 4.8, P.concrete, { floors: 4, bay: 0.8, win: [0.66, 1], glass: P.glassBlue, trim: null, sides: 's', lit: 0.8 });
  g.box(-5.2 * flip, 5.2, -1.6, 2.6, 0.18, 5.2, P.white, P.roofLight);
  g.box(-3.4 * flip, 1.9, 1.6, 3.8, 0.18, 2.6, P.white, 0xd9a14e);
  for (const x of [-4.8, -2]) g.box(x * flip, 0, 2.6, 0.12, 1.9, 0.12, P.asphaltDark);
  hvac(g, 2 * flip, 3.8, -2.4); hvac(g, 4.4 * flip, 3.8, -2.4);
  g.pop();
  g.flat(-3.4 * flip, Y + 0.012, 3.8, 3, 4.2, P.path);
  g.flat(2.4 * flip, Y + 0.012, 2.4, 6, 0.9, P.path);
  tree(g, 5.8 * flip, 4.4, 1.1, Y); tree(g, 1.4 * flip, 4.6, 1, Y); tree(g, -6.6 * flip, 4.8, 0.8, Y); bench(g, 3.6 * flip, 3.4, Math.PI); lamp(g, -1.2 * flip, 5.2, c.lamps);
};

const brutalist: Draw = (g, p, c) => {
  paved(g);
  const f = p.id % 2 ? 1 : -1;
  g.push(0, Y, 0);
  for (const x of [-5, -2.5, 0, 2.5, 5]) for (const z of [-3.6, 0]) g.box(x, 0, z - 0.4, 0.55, 1.5, 0.55, P.concreteDark);
  g.box(0, 0, -2.2, 6, 1.5, 3, P.concreteDark);
  g.facade(0, 0, -2.2, 6, 1.5, 3, { floors: 1, bay: 1, win: [0.8, 1.1], trim: null, lit: 0.9 });
  g.box(0, 1.5, -2.2, 12, 0.35, 5.4, P.concreteDark, P.concrete);
  g.block(0, 1.85, -2.2, 11.4, 4.8, 4.8, P.concrete, { floors: 4, bay: 0.95, win: [0.5, 0.85], trim: null });
  for (let i = 0; i <= 12; i++) for (const z of [-4.75, 0.35]) g.box(-5.7 + i * 0.95, 1.85, z, 0.16, 4.8, 0.34, P.concrete);
  g.box(0, 6.65, -2.2, 12, 0.5, 5.6, P.concreteDark, P.roofLight);
  g.box(-3 * f, 7.15, -2.2, 3, 1, 2.6, P.concreteDark, P.concrete);
  // lecture hall
  g.quad([2 * f - 2, 0.6, 5], [2 * f + 2, 0.6, 5], [2 * f + 2, 2.7, 5], [2 * f - 2, 2.7, 5], P.concrete);
  g.box(2 * f, 0, 3.2, 4, 2.4, 2.8, P.concrete, P.roofLight);
  g.box(2 * f, 1, 4.8, 4, 1.7, 0.5, P.concreteDark);
  g.pop();
  tree(g, -4.6 * f, 3.6, 1.1, Y); tree(g, -6.6 * f, 5, 0.9, Y); tree(g, 6.6 * f, 4.9, 0.9, Y);
  g.box(-4.6 * f, Y, 3.6, 1.8, 0.28, 1.8, P.concrete, P.grass);
  bench(g, -2.4 * f, 4.4, Math.PI / 2); lamp(g, -0.8 * f, 5.2, c.lamps);
};

const postmodern: Draw = (g, p, c) => {
  lawn(g);
  const f = p.id % 2 ? 1 : -1;
  g.push(0, Y, -1);
  g.box(0, 0, 0, 12.6, 0.9, 6.4, P.stone);
  g.block(0, 0.9, 0, 12.2, 3.6, 6, P.brickPink, { floors: 3, bay: 1.15, win: [0.62, 0.72], trim: P.stone, sides: 'nse' });
  g.block(0, 0.9, 0, 12.2, 3.6, 6, P.brickPink, { floors: 3, bay: 1.15, win: [0.62, 0.72], trim: P.stone, sides: 'w' });
  for (const y of [2.05, 3.25]) g.box(0, y, 0, 12.3, 0.1, 6.1, P.stone);
  g.box(0, 4.5, 0, 12.7, 0.3, 6.5, P.stone, P.roofLight);
  // glazed gabled entry
  g.box(0, 0, 3, 4, 4.7, 1.2, P.stone);
  g.facade(0, 0.1, 3, 4, 4.4, 1.2, { floors: 4, bay: 0.8, win: [0.7, 0.95], glass: P.glassBlue, trim: null, sides: 's', lit: 0.85 });
  g.gable(0, 4.7, 1.2, 4, 1.6, 4.8, P.copper, P.stone, true, 0.2);
  g.pane('s', 0, 5.1, 3.63, 0.8, 0.8, P.glassBlue, true);
  g.cyl(-6 * f, 0, 2.6, 1.5, 1.5, 5.4, 12, P.stone);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    g.push(-6 * f + Math.cos(a) * 1.45, 1.2 + j * 1.2, 2.6 - Math.sin(a) * 1.45, a + Math.PI / 2);
    g.pane('s', 0, 0, 0.04, 0.5, 0.75, P.glass, (i + j) % 2 === 0);
    g.pop();
  }
  g.cyl(-6 * f, 5.4, 2.6, 1.8, 0, 1.8, 12, P.copper);
  g.pop();
  g.flat(0, Y + 0.012, 4.6, 2.8, 2.8, P.path);
  tree(g, 6.4 * f, 4.8, 1.1, Y); tree(g, 3.4 * f, 4.6, 0.9, Y); tree(g, -3.2 * f, 5, 0.9, Y); lamp(g, 1.8, 5.3, c.lamps); bench(g, -1.8, 4.9, Math.PI / 2);
};

const contemporary: Draw = (g, p, c) => {
  paved(g);
  const f = p.id % 2 ? 1 : -1;
  g.push(0, Y, -1);
  g.block(-3.2 * f, 0, 0, 5.8, 5.2, 7, 0xe9e2d4, { floors: 4, bay: 0.72, win: [0.42, 1], glass: P.glassBlue, trim: null });
  for (let i = 0; i < 14; i++) if (i % 3) g.box(-6 * f + (i * 5.6 * f) / 13, 0.2, 3.62, 0.1, 4.9, 0.26, P.wood);
  g.box(-3.2 * f, 5.2, 0, 6.2, 0.25, 7.4, P.white, P.grassDark);
  // glass atrium
  g.box(1.2 * f, 0, 0.2, 3, 4.4, 6, 0xdfe8e6);
  g.facade(1.2 * f, 0, 0.2, 3, 4.4, 6, { floors: 4, bay: 0.62, win: [0.56, 1], glass: P.glassPale, trim: null, lit: 0.95 });
  g.box(1.2 * f, 4.4, 0.2, 3.2, 0.16, 6.2, P.white, P.glassPale);
  g.block(4.8 * f, 0, -0.4, 4.4, 3.8, 6.4, 0xb8a48a, { floors: 3, ribbon: true, bay: 0.8, win: [0.7, 0.72], glass: P.glassBlue });
  // green roof slope
  const x0 = 4.8 * f - 2.3, x1 = 4.8 * f + 2.3;
  g.quad([x0, 3.85, 2.9], [x1, 3.85, 2.9], [x1, 4.7, -3.7], [x0, 4.7, -3.7], P.grass);
  g.box(4.8 * f, 3.6, -0.4, 4.7, 0.25, 6.7, P.white);
  if (c.solar || p.since >= 2008) for (const z of [-2, 0, 2]) solarRow(g, -3.2 * f, 5.5, z, 4.6);
  g.pop();
  g.box(1.2 * f, Y, 4.7, 3.4, 0.02, 1.8, P.path);
  for (const x of [-5.6, -3.6]) tree(g, x * f, 4.7, 0.9, Y);
  tree(g, 6.4 * f, 5, 1, Y); bench(g, 4 * f, 4.4, Math.PI); lamp(g, -1.2 * f, 5.3, c.lamps);
};

const massTimber: Draw = (g, p, c) => {
  lawn(g, P.meadow);
  const f = p.id % 2 ? 1 : -1;
  g.push(0, Y, -0.8);
  const tiers: [number, number, number, number][] = [[0, 12.6, 7.4, 1.7], [-1 * f, 10, 6, 1.6], [-2 * f, 7.2, 4.8, 1.6]];
  let y = 0;
  for (const [x, w, d, h] of tiers) {
    g.block(x, y, 0, w, h, d, P.wood, { floors: 1, bay: 0.92, win: [0.8, 1.15], glass: P.glassPale, trim: P.woodDark, lit: 0.7 });
    y += h;
    g.box(x, y, 0, w + 0.7, 0.16, d + 0.7, P.woodDark, P.grass);
    y += 0.16;
    for (let i = 0; i < 6; i++) shrubAt(g, x + (g.rand() - 0.5) * (w - 0.4), y, (g.rand() > 0.5 ? 1 : -1) * (d / 2 - 0.1));
  }
  for (const z of [-1.2, 0.5]) solarRow(g, -2 * f, y + 0.1, z, 5.6);
  g.pop();
  g.flat(3 * f, Y + 0.012, 4.6, 2, 2.6, P.path);
  for (const [x, z, s] of [[-6.4, 4.8, 1], [-3.6, 4.9, 0.8], [6.6, 4.9, 0.9], [6.7, -5, 0.9]] as const) tree(g, x * f, z, s, Y);
  lamp(g, 1.4 * f, 5.3, c.lamps); bench(g, -0.6 * f, 4.5, Math.PI);
};
function shrubAt(g: Geo, x: number, y: number, z: number): void {
  g.blob(x, y + 0.1, z, 0.28, P.leafLight, 0.7);
}

const commons: Draw = (g, _p, c) => {
  paved(g);
  g.push(0, Y, -1.6);
  g.block(0, 0, -0.6, 10.6, 1.9, 5, 0xe9e2d4, { floors: 1, bay: 0.9, win: [0.84, 1.6], glass: P.glassPale, trim: null, lit: 0.95 });
  g.block(-1.4, 1.9, -0.9, 7.4, 1.7, 4, P.white, { floors: 1, bay: 0.8, win: [0.72, 1.35], glass: P.glassBlue, trim: null, lit: 0.85 });
  // sweeping roof
  g.quad([-6.4, 3.8, 3], [3.4, 3.8, 3], [3.4, 5, -3.6], [-6.4, 5, -3.6], 0xc9803f);
  g.quad([3.4, 3.62, 3], [-6.4, 3.62, 3], [-6.4, 4.82, -3.6], [3.4, 4.82, -3.6], P.wood);
  g.quad([-6.4, 3.62, 3], [3.4, 3.62, 3], [3.4, 3.8, 3], [-6.4, 3.8, 3], P.wood);
  g.quad([3.4, 3.62, 3], [3.4, 4.82, -3.6], [3.4, 5, -3.6], [3.4, 3.8, 3], P.wood);
  for (const x of [-6, -3, 0, 3]) g.cyl(x, 0, 2.7, 0.09, 0.09, 3.7, 6, P.white);
  g.box(4.2, 1.9, -0.6, 2.6, 0.12, 4.8, P.white, P.grass);
  g.box(-1.4, 3.6, -0.9, 7.4, 0.15, 4, P.white);
  g.pop();
  [[-5.6, P.gold], [-3.4, P.teal], [-1.2, P.red], [1, P.gold], [3.2, P.teal]].forEach(([x, col], i) => umbrella(g, x, 3.4 + (i % 2) * 1.2, col));
  tree(g, 6.4, 4.4, 1, Y); tree(g, 6.6, -5, 0.9, Y); tree(g, 5, 2.8, 0.8, Y); lamp(g, -6.6, 5.2, c.lamps); lamp(g, 4.6, 5.3, c.lamps);
};

// ------------------------------------------------------------------ Housing

const quadHouse: Draw = (g, p, c) => {
  lawn(g, P.grassLight);
  const b = p.id % 2 ? P.brick : P.brickDark;
  g.push(0, Y, -0.6);
  const o = { floors: 3, bay: 1, win: [0.42, 0.62] as [number, number], trim: P.white, lit: 0.6 };
  g.block(0, 0, -3, 12.6, 3.7, 3.2, b, o);
  g.gable(0, 3.7, -3, 12.6, 1.4, 3.2, P.slate, b);
  for (const x of [-4.8, 4.8]) {
    g.block(x, 0, 1.6, 3, 3.7, 6, b, o);
    g.gable(x, 3.7, 1.4, 3, 1.4, 6.4, P.slate, b, true);
    g.box(x, 4.6, 0.2, 0.5, 1.4, 0.7, P.brickDark);
  }
  for (const x of [-2.2, 0, 2.2]) {
    g.box(x, 4, -1.7, 0.8, 0.75, 0.9, P.white);
    g.gable(x, 4.75, -1.7, 0.8, 0.4, 0.9, P.slate, P.white, true, 0.08);
    g.pane('s', x, 4.1, -1.23, 0.45, 0.55, P.glass, true);
  }
  g.box(0, 0, -1.2, 1.6, 2.1, 0.5, P.stone); g.pane('s', 0, 0, -0.93, 0.8, 1.5, P.woodDark);
  g.pop();
  g.flat(0, Y + 0.012, 2.4, 1, 7, P.path); g.flat(0, Y + 0.013, 1.4, 5.6, 0.9, P.path);
  tree(g, -1.9, 2.9, 0.95, Y); tree(g, 1.9, 0, 0.8, Y); tree(g, 1.9, 4.2, 0.85, Y); bench(g, -1.2, 0.6); lamp(g, 0.9, 5.3, c.lamps);
};

const towers: Draw = (g, _p, c) => {
  paved(g);
  const o = { floors: 8, bay: 0.82, win: [0.5, 0.6] as [number, number], trim: null, lit: 0.6 };
  for (const [x, z, col] of [[-3.8, -1.8, P.concrete], [3.6, 0.2, P.brickTan]] as const) {
    g.block(x, Y, z, 4.4, 9.4, 4.2, col, o);
    for (const s of [-1, 1]) g.box(x + s * 2.25, Y, z, 0.3, 9.9, 1.3, P.concreteDark);
    for (let f = 1; f < 8; f++) g.box(x, Y + f * 1.175 - 0.05, z + 2.35, 3, 0.08, 0.55, P.white);
    g.box(x, 9.52, z, 4.7, 0.3, 4.5, P.white, P.roofLight); g.box(x, 9.8, z, 1.6, 0.9, 1.6, P.concreteDark);
  }
  g.block(0, Y, -1.6, 4, 1.6, 3, P.concrete, { floors: 1, bay: 0.8, win: [0.7, 1.1], trim: null, lit: 0.9 });
  g.box(0, 1.72, -1.6, 4.2, 0.14, 3.2, P.white, P.roofLight);
  g.box(-3.2, Y, 3.6, 5, 0.1, 2.6, P.curb, P.grass);
  tree(g, -4.6, 3.6, 1.1, Y); tree(g, -2, 3.8, 0.9, Y); tree(g, 6.6, 4.8, 0.9, Y); tree(g, 0.6, -5, 0.9, Y); bench(g, 0.8, 4.2, Math.PI); lamp(g, 1.6, 5.3, c.lamps);
};

const courtHousing: Draw = (g, p, c) => {
  lawn(g);
  const bright = [0xd58a5b, 0x4f8f8b, 0xd9b04f][p.id % 3];
  g.push(0, Y, -0.6);
  const o = { floors: 5, bay: 0.95, win: [0.6, 0.72] as [number, number], glass: P.glassBlue, trim: null, lit: 0.65 };
  g.block(-0.6, 0, -3.2, 11.4, 5.8, 3, 0xe6ddcc, o);
  g.block(-5, 0, 1.4, 3, 5.8, 6.2, P.brickPink, o);
  g.block(5, 0, 0.6, 3, 4.65, 7.6, 0xe6ddcc, { ...o, floors: 4 });
  for (const [x, z, y] of [[-2, -1.5, 1.3], [0.8, -1.5, 2.5], [2.6, -1.5, 1.3], [-0.6, -1.5, 3.7]]) {
    g.box(x, y, z, 1.1, 1, 0.55, bright); g.pane('s', x, y + 0.15, z + 0.29, 0.7, 0.7, P.glass, true);
  }
  g.box(-0.6, 5.8, -3.2, 11.8, 0.22, 3.4, P.white, P.roofLight); g.box(-5, 5.8, 1.4, 3.3, 0.22, 6.5, P.white, P.grassDark); g.box(5, 4.65, 0.6, 3.3, 0.22, 7.9, P.white, P.grassDark);
  if (p.since >= 2005) for (const x of [-3.6, 0, 3]) solarRow(g, x, 6.1, -3.2, 2.8);
  g.pop();
  g.flat(0, Y + 0.012, 2, 5.4, 1, P.path); g.flat(0.4, Y + 0.013, 3.6, 1, 4.6, P.path);
  tree(g, -1.8, 3.8, 0.9, Y); tree(g, 2, 0.4, 0.8, Y); tree(g, 2.2, 4.4, 0.8, Y); bench(g, -1, 1.1); lamp(g, 1.4, 5.3, c.lamps);
  for (let i = 0; i < 5; i++) { g.box(-2.8 + i * 0.3, Y, 5.2, 0.04, 0.35, 0.5, P.steel); }
};

// ------------------------------------------------------------------ Hospital

function crossSign(g: Geo, x: number, y: number, z: number, s: number): void {
  g.pane('s', x, y, z, s * 1.5, s * 1.5, P.white);
  g.pane('s', x, y + s * 0.25, z + 0.02, s * 0.32, s, P.red, true);
  g.pane('s', x, y + s * 0.59, z + 0.025, s, s * 0.32, P.red, true);
}
function helipad(g: Geo, x: number, y: number, z: number): void {
  g.cyl(x, y, z, 1.75, 1.75, 0.25, 12, P.asphaltDark);
  g.cyl(x, y + 0.25, z, 1.45, 1.45, 0.01, 16, P.asphaltDark, P.white);
  g.cyl(x, y + 0.26, z, 1.3, 1.3, 0.01, 16, P.asphaltDark, P.asphalt);
  for (const s of [-1, 1]) g.flat(x + s * 0.4, y + 0.29, z, 0.2, 1.4, P.white);
  g.flat(x, y + 0.29, z, 0.7, 0.2, P.white);
}

const hospitalDeco: Draw = (g, _p, c) => {
  paved(g);
  g.push(0, Y, -1.2);
  const cream = 0xe9dcc0;
  const o = { floors: 4, bay: 0.95, win: [0.46, 0.72] as [number, number], trim: null, lit: 0.75 };
  g.block(-4.4, 0, 0, 4, 4.8, 6.4, cream, o); g.block(4.4, 0, 0, 4, 4.8, 6.4, cream, o);
  g.box(-4.4, 4.8, 0, 4.3, 0.25, 6.7, P.white, P.roofLight); g.box(4.4, 4.8, 0, 4.3, 0.25, 6.7, P.white, P.roofLight);
  g.block(0, 0, -0.4, 5, 7.6, 5.6, cream, { ...o, floors: 6 });
  g.box(0, 7.6, -0.4, 4.2, 1.3, 4.8, cream, P.roofLight); g.box(0, 8.9, -0.4, 3.2, 0.9, 3.6, cream, P.roofLight);
  for (const x of [-2.1, -0.7, 0.7, 2.1]) g.box(x, 0, 2.5, 0.3, 8.4, 0.3, P.white);
  crossSign(g, 0, 7.7, 2.05, 0.75);
  if (c.year >= 1975) helipad(g, 0, 9.8, -0.4);
  g.box(0, 1.6, 4, 4.6, 0.2, 2.4, P.white, P.red);
  for (const x of [-2, 2]) g.box(x, 0, 5, 0.18, 1.6, 0.18, P.steel);
  g.pane('s', 0, 0, 2.43, 2.2, 1.5, P.glassBlue, true);
  g.pop();
  ambulance(g, 3.6, 4.7); tree(g, -6.6, 4.9, 1, Y); tree(g, 6.8, 5, 0.8, Y); lamp(g, -3.4, 5.2, c.lamps); shrub(g, -5, 3.4); shrub(g, -4, 3.4, 0.35);
};
function ambulance(g: Geo, x: number, z: number): void {
  g.box(x, Y + 0.12, z, 1.5, 0.62, 0.72, P.white); g.box(x + 0.85, Y + 0.12, z, 0.4, 0.42, 0.7, P.white);
  g.pane('s', x, Y + 0.32, z + 0.37, 1.5, 0.14, P.red); g.pane('n', x, Y + 0.32, z - 0.37, 1.5, 0.14, P.red); g.box(x + 0.5, Y + 0.74, z, 0.2, 0.1, 0.5, P.red);
}

const hospitalModern: Draw = (g, p, c) => {
  paved(g);
  const late = p.since >= 1990;
  const skin = late ? P.white : P.concrete, glass = late ? P.glassBlue : P.glass;
  g.push(0, Y, -1);
  g.block(0, 0, 0, 13, 2.7, 7.4, skin, { floors: 2, ribbon: true, bay: 1, win: [0.9, 0.85], glass, lit: 0.85 });
  g.box(0, 2.7, 0, 13.3, 0.2, 7.7, P.white, P.grassDark);
  g.block(-2, 2.9, -0.8, 7.6, 6.9, 4.6, skin, { floors: 6, ribbon: true, bay: 0.95, win: [0.9, 0.72], glass, lit: 0.7 });
  g.block(3.4, 2.9, -0.8, 3.2, 8.4, 4, late ? 0xcfdadb : P.concreteDark, { floors: 7, bay: 0.75, win: [0.62, 0.9], glass: P.glassPale, trim: null, lit: 0.85 });
  g.box(-2, 9.8, -0.8, 7.9, 0.2, 4.9, P.white, P.roofLight); helipad(g, -3, 10, -0.8);
  crossSign(g, 3.4, 9.7, 1.24, 0.8);
  hvac(g, 1, 10, -1.4);
  g.box(-3.4, 1.7, 4.6, 4.4, 0.2, 2.2, P.white, P.teal);
  for (const x of [-5.3, -1.5]) g.box(x, 0, 5.4, 0.18, 1.7, 0.18, P.steel);
  for (let i = 0; i < 4; i++) g.blob(3 + i * 0.9, 3.1, 2.8, 0.4, P.leafLight, 0.7);
  g.pop();
  ambulance(g, -3.8, 4.4); tree(g, 6.4, 4.9, 1, Y); tree(g, 3.4, 5, 0.9, Y); tree(g, -6.9, 5.1, 0.8, Y); lamp(g, 1.2, 5.2, c.lamps);
};

// ------------------------------------------------------------------ Parking

const lot: Draw = (g, p, c) => {
  g.box(0, 0, 0, PAD_W, 0.1, PAD_D, P.curb, p.since > 1985 ? P.asphalt : P.asphaltDark);
  const y = 0.11;
  // two double-loaded aisles
  for (const z of [-4.9, -1.15, 1.15, 4.9]) {
    for (let i = 0; i <= 11; i++) g.flat(-6.05 + i * 1.1, y, z, 0.06, 1.7, P.line);
    for (let i = 0; i < 11; i++) c.stalls.push({ x: -5.5 + i * 1.1, y: 0.1, z, ry: Math.PI / 2 + (z > 0 ? Math.PI : 0) });
  }
  g.box(0, 0.1, 0, 12.4, 0.12, 0.34, P.curb, P.grassDark);
  for (const z of [-3, 3]) for (const x of [-4, 4]) {
    const d = z > 0 ? 1 : -1;
    g.flat(x, y, z, 1, 0.12, P.line);
    g.tri([x + d * 0.8, y, z], [x + d * 0.4, y, z - d * 0.28], [x + d * 0.4, y, z + d * 0.28], P.line);
  }
  // attendant booth, sign, planting
  g.box(6.75, 0.1, 5.2, 0.9, 1.1, 0.9, P.white); g.facade(6.75, 0.5, 5.2, 0.9, 0.6, 0.9, { floors: 1, bay: 1, win: [0.65, 0.45], trim: null, lit: 1 });
  g.hip(6.75, 1.2, 5.2, 0.9, 0.4, 0.9, P.red, 0, 0.2);
  parkingSign(g, 6.9, 3.6, 2);
  for (const x of [-6.9, 6.9]) { tree(g, x, -5.4, 0.7, 0.1); if (x < 0) tree(g, x, 5.4, 0.7, 0.1); }
  lamp(g, -2.2, 0, c.lamps, 2.4); lamp(g, 3.3, 0, c.lamps, 2.4);
  if (c.solar) for (const z of [-4.6, 4.6]) {
    for (const x of [-5, 0, 5]) g.box(x, 0.1, z, 0.14, 1.5, 0.14, P.white);
    solarRow(g, 0, 1.6, z, 12, 2.5);
  }
};

function parkingSign(g: Geo, x: number, z: number, h: number): void {
  g.cyl(x, 0, z, 0.05, 0.05, h, 5, P.steel);
  g.box(x, h - 0.1, z, 0.8, 0.9, 0.1, P.blue);
  for (const [side, o] of [['s', 0.06], ['n', -0.06]] as const) {
    const m = side === 's' ? 1 : -1;
    g.pane(side, x - 0.13 * m, h + 0.05, z + o, 0.13, 0.6, P.white, true);
    g.pane(side, x + 0.05 * m, h + 0.52, z + o, 0.36, 0.13, P.white, true);
    g.pane(side, x + 0.05 * m, h + 0.29, z + o, 0.36, 0.13, P.white, true);
    g.pane(side, x + 0.18 * m, h + 0.29, z + o, 0.12, 0.36, P.white, true);
  }
}

const garage: Draw = (g, p, c) => {
  paved(g);
  const era = p.since < 1978 ? 0 : p.since < 1998 ? 1 : 2;
  const worn = p.condition < 40;
  const skin = worn ? 0xa79c8b : era === 0 ? P.concrete : era === 1 ? P.brickTan : P.white;
  const deck = worn ? 0x9b9384 : P.concrete;
  const W = 12, D = 9, L = 4, H = 1.25;
  g.push(-0.6, Y, -0.6);
  g.box(0, 0, 0, W - 0.8, H * L, D - 0.8, 0x4d5358); // dark interior
  for (let f = 0; f <= L; f++) {
    const y = f * H;
    g.box(0, y, 0, W, 0.18, D, deck, f === L ? P.asphalt : deck);
    if (f < L) {
      // spandrels leave an open band you can see parked cars through
      for (const z of [-D / 2 + 0.07, D / 2 - 0.07]) {
        if (era === 2) for (let i = 0; i < 24; i++) g.box(-W / 2 + 0.25 + i * 0.5, y + 0.18, z, 0.1, H - 0.18, 0.14, i % 5 === 2 ? P.teal : skin);
        else g.box(0, y + 0.18, z, W, 0.42, 0.14, skin);
      }
      for (const x of [-W / 2 + 0.07, W / 2 - 0.07]) g.box(x, y + 0.18, 0, 0.14, 0.42, D, skin);
      for (let i = 0; i < 9; i++) {
        const col = [0xc2483a, 0xe4dccb, 0x4d6f8f, 0x8a949b, 0xd9a54a][(i * 7 + f * 3 + p.id) % 5];
        if ((i + f) % 4) g.box(-W / 2 + 1 + i * 1.25, y + 0.2, D / 2 - 0.75, 0.62, 0.62, 0.9, col);
      }
      g.pane('s', 0, y + H - 0.2, D / 2 - 0.38, W - 1.2, 0.12, 0xf2dfae, true);
    }
  }
  for (let i = 0; i <= 5; i++) for (const z of [-D / 2 + 0.1, D / 2 - 0.1]) g.box(-W / 2 + 0.2 + (i * (W - 0.4)) / 5, 0, z, 0.32, H * L + 0.6, 0.34, era === 1 ? P.brick : skin);
  const top = H * L + 0.18;
  for (const z of [-D / 2 + 0.07, D / 2 - 0.07]) g.box(0, top, z, W, 0.45, 0.14, skin);
  for (const x of [-W / 2 + 0.07, W / 2 - 0.07]) g.box(x, top, 0, 0.14, 0.45, D, skin);
  for (const z of [-3.1, 0, 3.1]) {
    for (let i = 0; i <= 8; i++) g.flat(-4.9 + i * 1.15, top + 0.012, z, 0.05, 1.6, P.line);
    for (let i = 0; i < 8; i++) c.stalls.push({ x: -0.6 - 4.33 + i * 1.15, y: Y + top, z: -0.6 + z, ry: Math.PI / 2 });
  }
  // stair and lift tower
  g.block(W / 2 - 0.9, 0, -D / 2 + 1.2, 2, H * L + 2.1, 2.2, era === 1 ? P.brick : P.concreteDark, { floors: 5, bay: 1.2, win: [0.7, 0.8], glass: P.glassPale, trim: null, sides: 'ens', lit: 1 });
  g.box(W / 2 - 0.9, H * L + 2.1, -D / 2 + 1.2, 2.3, 0.18, 2.5, P.white, P.roofLight);
  g.pop();
  // spiral ramp
  g.push(6.1, Y, 2.2);
  const seg = 14;
  g.cyl(0, 0, 0, 0.5, 0.5, H * L + 0.3, 8, P.concreteDark);
  for (let k = 0; k < seg * L; k++) {
    const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2, y0 = (k / seg) * H, y1 = ((k + 1) / seg) * H;
    const q = (r: number, a: number, y: number): [number, number, number] => [Math.cos(a) * r, y, -Math.sin(a) * r];
    g.quad(q(0.6, a0, y0 + 0.15), q(1.75, a0, y0 + 0.15), q(1.75, a1, y1 + 0.15), q(0.6, a1, y1 + 0.15), P.asphalt);
    g.quad(q(1.75, a0, y0 - 0.05), q(0.6, a0, y0 - 0.05), q(0.6, a1, y1 - 0.05), q(1.75, a1, y1 - 0.05), deck);
    g.quad(q(1.75, a0, y0 - 0.05), q(1.75, a1, y1 - 0.05), q(1.75, a1, y1 + 0.5), q(1.75, a0, y0 + 0.5), skin);
    g.quad(q(1.69, a1, y1 - 0.05), q(1.69, a0, y0 - 0.05), q(1.69, a0, y0 + 0.5), q(1.69, a1, y1 + 0.5), skin);
  }
  g.pop();
  g.flat(-0.6, Y + 0.012, 5, 2.6, 2, P.asphalt);
  parkingSign(g, 2.6, 5.2, 2.4);
  if (era === 2) for (let i = 0; i < 9; i++) g.blob(-6.5, 0.6 + (i % 3) * 1.4, -3.6 + i * 0.75, 0.5, i % 2 ? P.leaf : P.leafLight, 1.1);
  if (c.solar) for (const z of [-3.6, -0.6, 2.4]) {
    for (const x of [-4.5, 3.5]) g.box(x, Y + top, z, 0.12, 1.5, 0.12, P.white);
    solarRow(g, -0.9, Y + top + 1.5, z, 10, 2.3);
  }
  if (worn) for (let i = 0; i < 9; i++) g.pane('s', -6 + g.rand() * 10, 0.4 + g.rand() * 4.2, 3.93, 0.12 + g.rand() * 0.3, 0.7, 0x857a68);
  tree(g, -6.6, 5, 0.9, Y); tree(g, -4.4, 5.1, 0.7, Y); lamp(g, 4.4, 5.3, c.lamps);
};

// ------------------------------------------------------------------ Open space

const greens: Draw[] = [
  (g, _p, c) => {
    // the quad: crossing paths and a founder
    lawn(g, P.grassLight);
    const a = Math.atan2(PAD_D, PAD_W);
    for (const s of [1, -1]) g.flat(0, Y + 0.012 + s * 0.001, 0, 18.2, 1, P.path, a * s);
    g.flat(0, Y + 0.012, 0, 1, PAD_D, P.path);
    g.cyl(0, Y, 0, 2.2, 2.2, 0.04, 16, P.path); g.cyl(0, Y + 0.04, 0, 1.3, 1.2, 0.2, 12, P.stone); g.box(0, 0.3, 0, 0.9, 1, 0.9, P.stoneDark);
    g.cyl(0, 1.3, 0, 0.26, 0.18, 0.8, 7, P.copper); g.blob(0, 2.25, 0, 0.17, P.copper); g.box(0.24, 1.75, 0.1, 0.12, 0.4, 0.12, P.copper);
    for (const [x, z, s] of [[-5.8, 0, 1.3], [5.8, 0, 1.3], [-4.8, 1.4, 0.9], [4.6, -1.4, 1], [-1.9, 4.6, 1], [2, 4.7, 1.1], [-1.9, -4.6, 1.1], [2.1, -4.6, 0.9]]) tree(g, x, z, s, Y);
    for (const r of [0.8, 2.3, 3.9, 5.5]) bench(g, Math.cos(r) * 2.7, Math.sin(r) * 2.7, -r + Math.PI / 2);
    lamp(g, -3.6, 3.7, c.lamps); lamp(g, 3.6, -3.7, c.lamps);
  },
  (g, _p, c) => {
    // the pond
    lawn(g);
    const pts = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, r = 1 + Math.sin(a * 3) * 0.13 + Math.cos(a * 2) * 0.1; return [Math.cos(a) * 4.3 * r - 0.6, -Math.sin(a) * 2.7 * r] as const; });
    pts.forEach(([x, z], i) => {
      const [nx, nz] = pts[(i + 1) % 16];
      const out = (vx: number, vz: number): [number, number, number] => [(vx + 0.6) * 1.1 - 0.6, Y + 0.012, vz * 1.13];
      g.tri(out(x, z), out(nx, nz), [-0.6, Y + 0.012, 0], P.stone);
      g.tri([x, Y + 0.03, z], [nx, Y + 0.03, nz], [-0.6, Y + 0.03, 0], P.water);
    });
    g.box(0.8, 0.45, 0, 0.9, 0.12, 6.8, P.wood); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) g.box(0.8 + s * 0.4, 0.5, -3 + i, 0.06, 0.45, 0.06, P.woodDark);
    for (const s of [-1, 1]) g.box(0.8 + s * 0.4, 0.92, 0, 0.07, 0.06, 6.6, P.wood);
    for (const [x, z] of [[-3.4, 0.8], [-2.6, -0.9], [2.6, 0.7]]) g.cyl(x, Y + 0.035, z, 0.24, 0.24, 0.02, 7, P.leafLight);
    for (const [x, z, s] of [[-6.6, 3.8, 1.2], [-6.4, -4, 1], [6.2, 3.9, 1.1], [6.4, -3.6, 1.2], [-2.6, 4.8, 0.9], [3.6, -4.9, 0.8], [5.4, 0.6, 0.9]]) tree(g, x, z, s, Y);
    bench(g, -2, 3.9); bench(g, 3, 3.8); lamp(g, 4.6, 5.2, c.lamps); lamp(g, -5.4, -5.2, c.lamps);
  },
  (g, _p, c) => {
    // amphitheater
    lawn(g);
    for (let k = 0; k < 4; k++) {
      const r0 = 2.6 + k * 0.85;
      for (let i = 0; i < 12; i++) {
        const a = Math.PI + (i / 12) * Math.PI, b = Math.PI + ((i + 1) / 12) * Math.PI, y = 0.2 + k * 0.28;
        const q = (r: number, t: number, yy: number): [number, number, number] => [Math.cos(t) * r, yy, -2 - Math.sin(t) * r * 0.9 + 0];
        g.quad(q(r0, a, y), q(r0 + 0.85, a, y), q(r0 + 0.85, b, y), q(r0, b, y), k % 2 ? P.grassLight : P.grass);
        g.quad(q(r0, b, 0), q(r0, a, 0), q(r0, a, y), q(r0, b, y), P.stone);
        if (k === 3) g.quad(q(r0 + 0.85, a, 0), q(r0 + 0.85, b, 0), q(r0 + 0.85, b, y), q(r0 + 0.85, a, y), P.stoneDark);
      }
    }
    g.box(0, Y, -3.2, 6, 0.3, 2.6, P.stone, P.wood); for (const x of [-2.7, 2.7]) g.box(x, 0.4, -4.1, 0.22, 2.4, 0.22, P.white);
    g.quad([-3.2, 2.6, -2.4], [3.2, 2.6, -2.4], [2.8, 3, -4.4], [-2.8, 3, -4.4], 0xeee3cc); g.quad([3.2, 2.58, -2.4], [-3.2, 2.58, -2.4], [-2.8, 2.98, -4.4], [2.8, 2.98, -4.4], 0xdccfb4);
    for (const [x, z, s] of [[-6.4, -4.4, 1.2], [6.4, -4.4, 1.1], [-6.8, 0.2, 0.9], [6.8, 0.6, 1], [-6.4, 4.6, 1], [6.3, 4.6, 0.9]]) tree(g, x, z, s, Y);
    lamp(g, -4.6, -3, c.lamps); lamp(g, 4.6, -3, c.lamps);
  },
  (g, _p, c) => {
    // planted garden
    lawn(g, P.grassLight);
    g.flat(0, Y + 0.012, 0, 13.6, 1.1, P.path); g.flat(0, Y + 0.013, 0, 1.1, 10.8, P.path);
    g.cyl(0, Y, 0, 1.7, 1.7, 0.04, 14, P.path); g.cyl(0, Y, 0, 1.1, 1.1, 0.4, 12, P.stone, P.water); g.cyl(0, 0.5, 0, 0.2, 0.14, 0.7, 7, P.stone); g.cyl(0, 1.15, 0, 0.55, 0.55, 0.1, 10, P.stone, P.water);
    const bloom = [P.blossom, 0xe8c15a, 0xc98bb0, P.white, 0xd7705a];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x = sx * (2.4 + i * 1.7), z = sz * 2.3;
      g.box(x, Y, z, 1.3, 0.2, 2.2, P.stone, P.leafDark);
      for (let k = 0; k < 7; k++) g.blob(x + (g.rand() - 0.5), 0.42, z + (g.rand() - 0.5) * 1.8, 0.17, bloom[(i + k + (sx > 0 ? 1 : 0)) % 5], 0.8);
    }
    for (const [x, z] of [[-6.6, 4.9], [-2.2, 4.9], [2.2, 4.9], [6.6, 4.9], [-6.6, -4.9], [-2.2, -4.9], [2.2, -4.9], [6.6, -4.9]]) tree(g, x, z, 0.95, Y);
    bench(g, -1.6, 1.3, Math.PI / 4); bench(g, 1.6, -1.3, -Math.PI * 0.75); lamp(g, 1, 4, c.lamps); lamp(g, -1, -4, c.lamps);
  },
];

const vacant: Draw = (g, p) => {
  g.box(0, 0, 0, PAD_W, 0.08, PAD_D, P.dirtDark, P.meadow);
  for (let i = 0; i < 5; i++) {
    const x = (g.rand() - 0.5) * 11, z = (g.rand() - 0.5) * 8;
    g.cyl(x, 0.08, z, 0.7 + g.rand() * 1.4, 0.7 + g.rand(), 0.015, 7, P.dirt);
  }
  for (let i = 0; i < 16; i++) g.blob((g.rand() - 0.5) * 13.5, 0.16, (g.rand() - 0.5) * 10.5, 0.12 + g.rand() * 0.2, [P.grassDark, P.leafLight, 0xd8c26e][i % 3], 0.8);
  const post = (x: number, z: number) => g.box(x, 0, z, 0.08, 0.55, 0.08, P.wood);
  for (let i = 0; i <= 10; i++) { post(-7.3 + i * 1.46, -5.8); if (i < 4 || i > 6) post(-7.3 + i * 1.46, 5.8); }
  for (let i = 0; i <= 8; i++) { post(-7.3, -5.8 + i * 1.45); post(7.3, -5.8 + i * 1.45); }
  g.box(0, 0.38, -5.8, 14.6, 0.06, 0.05, P.wood); g.box(-7.3, 0.38, 0, 0.05, 0.06, 11.6, P.wood); g.box(7.3, 0.38, 0, 0.05, 0.06, 11.6, P.wood);
  g.box(-5.2, 0.38, 5.8, 4.2, 0.06, 0.05, P.wood); g.box(5.2, 0.38, 5.8, 4.2, 0.06, 0.05, P.wood);
  g.box(4.5, 0, 4.9, 0.1, 1.1, 0.1, P.woodDark); g.box(6, 0, 4.9, 0.1, 1.1, 0.1, P.woodDark); g.box(5.25, 0.6, 4.9, 1.9, 0.8, 0.08, P.white); g.pane('s', 5.25, 1.02, 4.95, 1.3, 0.12, P.blue); g.pane('s', 5.25, 0.8, 4.95, 1, 0.08, P.concreteDark);
  if (p.id % 2) tree(g, -4.6, -2.6, 1.3, 0.05); else tree(g, 3.8, -3, 1.1, 0.05);
};

/** Shown while a project is being built: frame, crane, fence and dirt. */
export const constructionSite: Draw = (g, p) => {
  g.box(0, 0, 0, PAD_W, 0.08, PAD_D, P.dirtDark, P.dirt);
  g.box(-0.5, 0.08, -1, 10.6, 0.25, 7, P.concreteDark, P.concrete);
  for (let f = 0; f < 3; f++) {
    for (let i = 0; i < 5; i++) for (const z of [-4, -1, 2]) if (f < 2 || i < 3) g.box(-5 + i * 2.25, 0.33 + f * 1.4, z, 0.16, 1.4, 0.16, P.red);
    const w = f < 2 ? 9.6 : 5;
    g.box(-5 + w / 2 - 0.3, 1.6 + f * 1.4, -1, w, 0.13, 6.6, P.concrete);
  }
  // tower crane
  g.push(5.4, 0, -3.8, 0.55 + p.id);
  for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) g.box(x, 0, z, 0.1, 9.6, 0.1, P.gold);
  for (let i = 0; i < 12; i++) { g.box(0, 0.4 + i * 0.78, 0.3, 0.6, 0.06, 0.06, P.gold); g.box(0.3, 0.4 + i * 0.78, 0, 0.06, 0.06, 0.6, P.gold); }
  g.box(0, 9.6, 0, 0.9, 0.7, 0.9, P.white); g.box(3, 10.3, 0, 9, 0.16, 0.3, P.gold); g.box(-2.6, 10.1, 0, 1.2, 0.8, 0.6, P.concreteDark);
  g.box(0, 10.3, 0, 0.14, 1.5, 0.14, P.gold); g.box(5.6, 5.4, 0, 0.03, 4.9, 0.03, P.asphaltDark); g.box(5.6, 5, 0, 1.2, 0.3, 0.3, P.wood);
  g.pop();
  for (let i = 0; i < 12; i++) g.box(-6.9 + i * 1.25, 0.08, 5.7, 1.18, 0.8, 0.06, i % 2 ? 0x3f6f5e : 0x4a7d6b);
  for (let i = 0; i < 9; i++) g.box(-7.3, 0.08, -5 + i * 1.25, 0.06, 0.8, 1.18, i % 2 ? 0x3f6f5e : 0x4a7d6b);
  g.cyl(4.6, 0.08, 3.6, 1.2, 0, 0.9, 7, P.dirtDark);
  g.box(-3.6, 0.3, 4.2, 1.7, 0.7, 0.85, P.gold); g.box(-2.4, 0.3, 4.2, 0.6, 0.85, 0.8, P.white);
  for (const x of [-4.1, -2.4]) for (const z of [3.8, 4.6]) g.cyl(x, 0.08, z, 0.22, 0.22, 0.24, 7, P.asphaltDark);
};

/** Rowhouses that stand on Elm Street until the university buys them. */
export function rowhouses(g: Geo, id: number, lamps: { x: number; z: number }[]): void {
  g.box(0, 0, 0, PAD_W, 0.1, PAD_D, P.curb, P.grassDark);
  const walls = [P.brick, 0xd9b38c, P.brickPink, 0x8f9f8a, 0xc9a15f, P.brickDark, 0xb9c0bd, 0xa86f5b];
  const roofs = [P.slate, P.terracotta, 0x6f5d54, P.slate];
  for (const [z, face] of [[-3.3, -1], [3.3, 1]] as const) {
    for (let i = 0; i < 6; i++) {
      const x = -6 + i * 2.4, w = walls[(i * 3 + id * 5 + (face > 0 ? 2 : 0)) % walls.length], roof = roofs[(i + id) % 4];
      const h = 2.5 + g.rand() * 0.45;
      g.block(x, 0.1, z, 2.3, h, 3.3, w, { floors: 2, bay: 1, win: [0.42, 0.62], sides: 'ns', lit: 0.65 });
      g.gable(x, 0.1 + h, z, 2.3, 1.1, 3.3, roof, w, false, 0.14);
      g.box(x + 0.8, h + 0.4, z - face * 0.6, 0.34, 1.3, 0.34, P.brickDark);
      g.box(x - 0.55, 0.1, z + face * 1.85, 0.7, 0.2, 0.5, P.stone);
      g.pane(face > 0 ? 's' : 'n', x - 0.55, 0.3, z + face * 1.7, 0.45, 0.95, [P.red, P.teal, P.gold, P.woodDark][(i + id) % 4]);
    }
  }
  for (let i = 0; i < 6; i++) { g.box(-6 + i * 2.4 + 1.2, 0.1, 0, 0.06, 0.45, 2.8, P.wood); if (i % 2) tree(g, -6 + i * 2.4, g.rand() - 0.5, 0.7, 0.1); }
  tree(g, -7, 5.6, 0.7, 0.1); tree(g, 0.1, 5.7, 0.65, 0.1); tree(g, 7, -5.6, 0.7, 0.1); lamp(g, 3.6, 5.7, lamps);
}

/** Disused rail yard before cleanup. */
export function railyard(g: Geo, id: number): void {
  g.box(0, 0, 0, PAD_W, 0.08, PAD_D, P.dirtDark, 0xb0a48c);
  for (const x of [-4.6, -1.2, 2.2]) {
    for (let i = 0; i < 17; i++) g.box(x, 0.08, -5.6 + i * 0.7, 1.3, 0.06, 0.24, P.woodDark);
    for (const s of [-0.4, 0.4]) g.box(x + s, 0.14, 0, 0.07, 0.08, PAD_D, 0x8c6a56);
  }
  const cars: [number, number, number][] = id === 24 ? [[-4.6, -2.6, 0x9a5140], [-1.2, 2.2, 0x5b6975]] : [[-1.2, -3, 0x7a6a4c], [2.2, 1.8, 0x9a5140]];
  for (const [x, z, col] of cars) {
    g.box(x, 0.45, z, 1.3, 1.35, 4.2, col, P.concreteDark); g.box(x + 0.67, 0.6, z, 0.05, 1, 1.1, P.woodDark);
    for (const dz of [-1.4, 1.4]) g.box(x, 0.2, z + dz, 1, 0.26, 0.7, P.asphaltDark);
  }
  g.block(5.4, 0.08, -2.4, 3.2, 1.8, 5, 0xa27a5e, { floors: 1, bay: 1.5, win: [0.8, 0.7], trim: null, sides: 'se', lit: 0.05 });
  g.gable(5.4, 1.88, -2.4, 3.2, 0.9, 5, 0x8c5a48, 0xa27a5e, true);
  for (let i = 0; i < 22; i++) g.blob((g.rand() - 0.5) * 14, 0.14, (g.rand() - 0.5) * 11, 0.12 + g.rand() * 0.25, [P.grassDark, 0xb7a65c, P.leafDark][i % 3], 0.8);
  tree(g, 6.6, 4, 0.9, 0.08);
}

const LANDMARK: Record<string, Draw> = { oldmain: oldMain, library, science, union, chapel, classical, fieldhouse, observatory, commons, quad: quadHouse, hospital: hospitalDeco };

function academicStyle(year: number): Draw {
  if (year < 1960) return midcentury;
  if (year < 1980) return brutalist;
  if (year < 2000) return postmodern;
  if (year < 2020) return contemporary;
  return massTimber;
}

/** Draw whatever currently stands on a parcel. */
export function drawParcel(g: Geo, p: Parcel, c: DrawContext): void {
  const mark = p.variant ? LANDMARK[p.variant] : undefined;
  if (mark) return mark(g, p, c);
  switch (p.type) {
    case 'academic': return academicStyle(p.since)(g, p, c);
    case 'housing': return (p.since < 1960 ? quadHouse : p.since < 1980 ? towers : courtHousing)(g, p, c);
    case 'hospital': return (p.since < 1960 ? hospitalDeco : hospitalModern)(g, p, c);
    case 'lot': return lot(g, p, c);
    case 'garage': return garage(g, p, c);
    case 'green': return greens[{ 7: 0, 12: 3, 3: 1, 16: 2 }[p.id] ?? p.id % 4](g, p, c);
    case 'vacant': return vacant(g, p, c);
  }
}
