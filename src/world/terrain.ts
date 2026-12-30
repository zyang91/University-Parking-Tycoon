/** Everything that is not a campus parcel: the slab, streets, river, town and transit stops. */
import { Geo } from './geo';
import { AVENUE_W, RIVER_Z1, ROAD_W, SLAB, STREET_X, STREET_Z } from './layout';
import { P } from './palette';
import { bench, lamp, tree } from './props';

export interface TerrainOptions {
  year: number;
  /** College Avenue closed to cars. */
  promenade: boolean;
  bikes: boolean;
  shuttle: boolean;
  rails: boolean;
  /** Bus shelters are upgraded by the transit partnership. */
  transitUpgrade: boolean;
}

const [XW, XE] = STREET_X;
const [ZN, , ZS] = STREET_Z;
const R = ROAD_W / 2;

/** Is this point on (or beside) a street, where trees must not stand? */
const nearStreet = (x: number, z: number, m: number) =>
  STREET_X.some((s) => Math.abs(x - s) < R + m) || STREET_Z.some((s) => Math.abs(z - s) < R + m);

export const BUS_STOPS = [{ x: -27, z: ZN + R + 0.9 }, { x: 9, z: ZN + R + 0.9 }, { x: -9, z: ZN - R - 0.9 }];
export const SHUTTLE_STOPS = [{ x: 26, z: ZN + R + 0.9, ry: Math.PI }, { x: XE - R - 0.9, z: 7.4, ry: Math.PI / 2 }, { x: -9, z: ZS - R - 0.9, ry: 0 }, { x: XW + R + 0.9, z: -7.4, ry: -Math.PI / 2 }];

export function drawTerrain(o: TerrainOptions, lamps: { x: number; z: number }[]): Geo {
  const g = new Geo(77);
  const { x0, x1, z0, z1 } = SLAB;
  const w = x1 - x0, cx = (x0 + x1) / 2;

  // strata of the slab
  g.box(cx, -0.5, (z0 + z1) / 2, w, 0.5, z1 - z0, 0x9db076, P.grass);
  g.box(cx, -1.5, (z0 + z1) / 2, w - 0.6, 1, z1 - z0 - 0.3, 0xb4926a);
  g.box(cx, -3.4, (z0 + z1) / 2, w - 1.4, 1.9, z1 - z0 - 0.7, 0x8f7355);
  // river
  g.box(cx, -3.4, (z1 + RIVER_Z1) / 2, w - 1.4, 2.3, RIVER_Z1 - z1, P.waterDark, P.water);
  g.box(cx, -1.4, z1 - 0.25, w, 1.45, 0.5, P.stoneDark, P.stone);
  for (let i = 0; i < 46; i++) {
    const x = x0 + 4 + g.rand() * (w - 8), z = z1 + 1.5 + g.rand() * (RIVER_Z1 - z1 - 3);
    g.flat(x, -1.085, z, 1 + g.rand() * 3, 0.09, 0xa9d2d6);
  }

  // campus ground: warm paving between parcels, with planted strips
  // (split along College Avenue so the roadway shows until it is pedestrianized)
  const half = (ZS - ZN - ROAD_W) / 2;
  if (o.promenade) g.box(0, 0, 0, XE - XW - ROAD_W, 0.05, half * 2, P.curb, P.path);
  else for (const s of [-1, 1]) g.box(0, 0, s * (half + AVENUE_W / 2) / 2, XE - XW - ROAD_W, 0.05, half - AVENUE_W / 2, P.curb, P.path);
  for (const x of [-27, -9, 9, 27]) for (const [za, zb] of [[-31.5, -4.8], [4.8, 31.5]]) {
    for (let z = za + 1.6; z < zb - 1; z += 4.4) {
      g.box(x + 1.02, 0.05, z, 0.8, 0.06, 1.7, P.curb, P.grassDark);
      tree(g, x + 1.02, z, 0.72, 0.1);
    }
    lamp(g, x - 1.1, za + 6, lamps); lamp(g, x - 1.1, zb - 6, lamps);
  }

  // streets
  const road = (x: number, z: number, rw: number, rd: number) => g.box(x, 0, z, rw, 0.045, rd, P.asphaltDark, P.asphalt);
  for (const x of STREET_X) {
    road(x, (z0 + z1) / 2, ROAD_W, z1 - z0);
    // bridge
    g.box(x, -0.9, (z1 + RIVER_Z1) / 2, ROAD_W + 1.4, 0.945, RIVER_Z1 - z1, P.stoneDark, P.asphalt);
    for (const s of [-1, 1]) {
      g.box(x + s * (R + 0.45), 0.045, (z1 + RIVER_Z1) / 2, 0.35, 0.65, RIVER_Z1 - z1, P.stone);
      for (const z of [z1 + 3.4, z1 + 9.6]) { g.box(x + s * (R + 0.1), -3.4, z, 1.1, 2.6, 1.5, P.stoneDark); lamp(g, x + s * (R + 0.45), z, lamps, 2.1); }
    }
  }
  for (const z of [ZN, ZS]) road(cx, z, w, ROAD_W);
  if (o.promenade) {
    road((x0 + XW) / 2, 0, XW - x0, AVENUE_W); road((x1 + XE) / 2, 0, x1 - XE, AVENUE_W);
    promenade(g, lamps, o.bikes);
  } else road(cx, 0, w, AVENUE_W);

  // sidewalks outside campus
  const walk = (x: number, z: number, ww: number, d: number) => g.box(x, 0, z, ww, 0.09, d, P.curb, P.path);
  const inner = XE - XW - ROAD_W;
  walk(0, ZN - R - 0.75, inner, 1.5); walk(0, ZS + R + 0.75, inner, 1.5);
  for (const [xa, xb] of [[x0, XW - R], [XE + R, x1]]) {
    const mx = (xa + xb) / 2, ww = xb - xa;
    walk(mx, ZN - R - 0.75, ww, 1.5); walk(mx, ZN + R + 0.75, ww, 1.5); walk(mx, ZS - R - 0.75, ww, 1.5); walk(mx, ZS + R + 0.75, ww, 1.5);
    walk(mx, -AVENUE_W / 2 - 0.75, ww, 1.5); walk(mx, AVENUE_W / 2 + 0.75, ww, 1.5);
  }
  for (const [sx, s] of [[XW, -1], [XE, 1]]) for (const [za, zb] of [[z0, ZN - R], [ZN + R, -AVENUE_W / 2], [AVENUE_W / 2, ZS - R], [ZS + R, z1]]) {
    walk(sx + s * (R + 0.75), (za + zb) / 2, 1.5, zb - za);
    if (za === z0 || zb === z1) walk(sx - s * (R + 0.75), (za + zb) / 2, 1.5, zb - za);
  }

  markings(g, o);

  // street trees and lamps
  for (let x = x0 + 5; x < x1 - 3; x += 6.2) for (const z of [ZN + R + 0.75, ZS - R - 0.75, ZS + R + 0.75]) {
    if (nearStreet(x, z, 1.2) && STREET_X.some((s) => Math.abs(x - s) < R + 2)) continue;
    if (BUS_STOPS.concat(SHUTTLE_STOPS).some((b) => Math.abs(b.x - x) < 2.4 && Math.abs(b.z - z) < 1.5)) continue;
    if (Math.round(x) % 3 === 0) lamp(g, x, z, lamps, 2.2); else tree(g, x, z, 0.75, 0.08);
  }
  for (let z = z0 + 4; z < z1 - 2; z += 6.2) for (const x of [XW + R + 0.75, XE - R - 0.75, XW - R - 0.75, XE + R + 0.75]) {
    if (STREET_Z.some((s) => Math.abs(z - s) < R + 2)) continue;
    if (SHUTTLE_STOPS.some((b) => Math.abs(b.x - x) < 1.5 && Math.abs(b.z - z) < 2.4)) continue;
    if (Math.round(z) % 3 === 0) lamp(g, x, z, lamps, 2.2); else tree(g, x, z, 0.75, 0.08);
  }

  for (const s of BUS_STOPS) shelter(g, s.x, s.z, s.z < ZN ? 0 : Math.PI, P.blue, o.transitUpgrade);
  if (o.shuttle) for (const s of SHUTTLE_STOPS) shelter(g, s.x, s.z, s.ry, P.teal, true);
  if (o.bikes) for (const [x, z] of [[-10, 5], [10, -5], [-28, -5], [28, 5]]) bikeRack(g, x, z);

  town(g, o.year, lamps);
  riverside(g, lamps);
  outskirts(g, lamps);
  return g;
}

function markings(g: Geo, o: TerrainOptions): void {
  const y = 0.05;
  const { x0, x1, z0 } = SLAB;
  const clearX = (x: number) => STREET_X.every((s) => Math.abs(x - s) > R + 1.6);
  const clearZ = (z: number) => STREET_Z.every((s) => Math.abs(z - s) > R + 1.6);
  for (let x = x0 + 1; x < x1; x += 2.4) if (clearX(x)) {
    for (const z of [ZN, ZS]) g.flat(x, y, z, 1.2, 0.1, P.line);
    if (!o.promenade || Math.abs(x) > XE) g.flat(x, y, 0, 1.2, 0.1, P.line);
  }
  for (let z = z0 + 1; z < RIVER_Z1; z += 2.4) if (clearZ(z)) for (const x of STREET_X) g.flat(x, y, z, 0.1, 1.2, P.line);
  // crosswalks
  for (const sx of STREET_X) for (const sz of STREET_Z) {
    const hz = sz === 0 ? AVENUE_W / 2 : R;
    for (let i = 0; i < 7; i++) {
      const t = -2.7 + i * 0.9;
      g.flat(sx + t, y, sz - hz - 0.8, 0.45, 1.1, P.line); g.flat(sx + t, y, sz + hz + 0.8, 0.45, 1.1, P.line);
      if (sz !== 0 || Math.abs(t) < 2.6) { g.flat(sx - R - 0.8, y, sz + t, 1.1, 0.45, P.line); g.flat(sx + R + 0.8, y, sz + t, 1.1, 0.45, P.line); }
    }
  }
  if (!o.promenade) for (const x of [-27, -9, 9, 27]) for (let i = 0; i < 6; i++) g.flat(x, y, -2.25 + i * 0.9, 1.4, 0.45, P.line);
  if (o.rails) for (const z of [ZN - 2.15, ZN - 1.05, ZN + 1.05, ZN + 2.15]) g.flat(0, y + 0.004, z, x1 - x0, 0.09, 0xb9bec0);
  if (o.bikes) {
    const green = 0x7fb08a;
    const inX = XE - R - 0.75, inZ = ZS - R - 0.75;
    for (const s of [-1, 1]) {
      g.flat(0, 0.058, s * (inZ - 1.1), inX * 2 - 1, 0.6, green);
      g.flat(s * (inX - 1.1), 0.058, 0, 0.6, inZ * 2 - 2, green);
      if (!o.promenade) g.flat(0, y + 0.003, s * 2.72, XE * 2 - ROAD_W - 3, 0.5, green);
    }
  }
}

function promenade(g: Geo, lamps: { x: number; z: number }[], bikes: boolean): void {
  const half = XE - R;
  g.box(0, 0, 0, half * 2, 0.055, AVENUE_W + 0.4, P.curb, P.plaza);
  g.flat(0, 0.06, 0, half * 2, 1.5, P.path);
  if (bikes) g.flat(0, 0.064, 0, half * 2, 0.6, 0x7fb08a);
  for (let x = -half + 3; x < half - 1; x += 5.6) {
    for (const s of [-1, 1]) {
      g.box(x, 0.055, s * 1.9, 2.6, 0.25, 1, P.stone, P.grassDark);
      tree(g, x - 0.6, s * 1.9, 0.85, 0.25);
      g.blob(x + 0.6, 0.4, s * 1.9, 0.28, [P.blossom, 0xe8c15a, P.leafLight][Math.abs(Math.round(x)) % 3], 0.8);
      bench(g, x + 2.7, s * 2, s > 0 ? Math.PI : 0);
    }
    lamp(g, x + 2.8, 1.15, lamps);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) g.cyl(s * (half - 0.5), 0.05, -2.2 + i * 1.1, 0.11, 0.11, 0.55, 6, P.asphaltDark);
}

function shelter(g: Geo, x: number, z: number, ry: number, color: number, upgraded: boolean): void {
  g.at(x, z, ry, () => {
    g.box(0, 0.05, 0, 3, 0.08, 1.2, P.curb, P.path);
    for (const s of [-1.3, 1.3]) g.box(s, 0.1, -0.35, 0.08, 1.25, 0.08, P.asphaltDark);
    g.box(0, 1.35, -0.05, 3, 0.1, 1.05, P.white, color);
    g.pane('s', 0, 0.25, -0.38, 2.5, 0.95, P.glassPale, true); g.pane('n', 0, 0.25, -0.4, 2.5, 0.95, P.glassPale);
    g.box(0, 0.4, -0.18, 1.6, 0.07, 0.3, P.wood);
    g.box(1.75, 0.05, 0.2, 0.07, 1.9, 0.07, P.steel); g.box(1.75, 1.75, 0.2, 0.6, 0.5, 0.08, color);
    if (upgraded) { g.box(-1.75, 0.05, 0, 0.5, 1.25, 0.16, P.asphaltDark); g.pane('s', -1.75, 0.45, 0.09, 0.38, 0.7, 0xf6e3b0, true); }
  });
}

function bikeRack(g: Geo, x: number, z: number): void {
  for (let i = 0; i < 7; i++) {
    const q = x - 1.5 + i * 0.5;
    g.box(q, 0.05, z, 0.04, 0.4, 0.55, P.steel);
    if (i % 3 !== 1) {
      const c = [P.red, P.blue, P.gold, P.teal][i % 4];
      for (const s of [-0.32, 0.32]) g.push(q + 0.14, 0.27, z + s).cyl(0, -0.02, 0, 0.02, 0.02, 0.02, 4, P.asphaltDark).pop().box(q + 0.14, 0.08, z + s, 0.05, 0.36, 0.36, P.asphaltDark);
      g.box(q + 0.14, 0.4, z, 0.05, 0.06, 0.6, c);
    }
  }
}

/** Westbridge Avenue: shops and apartments that grow taller as the decades pass. */
function town(g: Geo, year: number, lamps: { x: number; z: number }[]): void {
  const cols = [P.brick, 0xd9b38c, 0xe6d9c2, P.brickPink, 0x9aa8a0, 0xc9a15f, 0xb9c0bd, P.brickDark, 0x7f94a0];
  const awn = [P.red, P.teal, P.gold, P.blue, 0x6f8f5c];
  let i = 0;
  for (let x = SLAB.x0 + 4; x < SLAB.x1 - 3; i++) {
    const w = 4.2 + g.rand() * 2.8;
    const mid = x + w / 2;
    if (STREET_X.some((s) => mid + w / 2 > s - R - 1.7 && mid - w / 2 < s + R + 1.7)) { x += 1.2; continue; }
    const base = 2 + Math.floor(g.rand() * 2);
    const grown = year >= 1960 && i % 5 === 1 ? 4 : year >= 1985 && i % 5 === 3 ? 5 : year >= 2005 && i % 4 === 2 ? 6 : 0;
    const floors = base + grown;
    const h = floors * 1.15 + 0.3;
    const c = grown > 4 ? [0xb7c6c9, 0xdad2c2][i % 2] : cols[(i * 4) % cols.length];
    const d = 6 + g.rand() * 1.5, z = -45.2 - d / 2 + 2.3;
    g.block(mid, 0.05, z, w - 0.15, h, d, c, { floors, bay: 0.95, win: [0.5, 0.68], ribbon: grown > 4, sides: 'nsew', lit: 0.55, glass: grown > 4 ? P.glassBlue : P.glass });
    g.box(mid, h + 0.05, z, w, 0.25, d + 0.2, P.stone, P.roofLight);
    if (g.rand() > 0.5) g.box(mid + 0.6, h + 0.3, z - 1, 1.2, 0.7, 1.2, P.concreteDark);
    else if (!grown) { g.cyl(mid - 0.6, h + 0.3, z, 0.5, 0.5, 0.9, 8, P.woodDark); g.cyl(mid - 0.6, h + 1.2, z, 0.58, 0, 0.4, 8, P.slate); }
    // shopfront
    const f = z + d / 2;
    g.pane('s', mid, 0.15, f + 0.055, w * 0.72, 0.85, P.glassPale, true);
    g.quad([mid - w * 0.4, 1.05, f + 0.75], [mid + w * 0.4, 1.05, f + 0.75], [mid + w * 0.4, 1.4, f + 0.03], [mid - w * 0.4, 1.4, f + 0.03], awn[i % 5]);
    x += w + (g.rand() > 0.8 ? 1.6 : 0.05);
  }
  for (let x = SLAB.x0 + 7; x < SLAB.x1; x += 9) if (!nearStreet(x, 0, 2) && !STREET_X.some((s) => Math.abs(x - s) < R + 2)) lamp(g, x, ZN - R - 0.5, lamps, 2.2);
}

function riverside(g: Geo, lamps: { x: number; z: number }[]): void {
  g.flat(0, 0.03, 43.2, SLAB.x1 - SLAB.x0 - 1, 1.5, P.path);
  for (let x = SLAB.x0 + 4; x < SLAB.x1 - 2; x += 5.4) {
    if (STREET_X.some((s) => Math.abs(x - s) < R + 2.2)) continue;
    const k = Math.round((x - SLAB.x0) / 5.4) % 4;
    if (k === 0) lamp(g, x, 44.6, lamps, 2); else if (k === 2) bench(g, x, 44.4, Math.PI);
    tree(g, x + 1.6, 45.6, 0.95); if (k % 2) tree(g, x + 0.4, 41.7, 0.7);
  }
  // boathouse and landing
  g.block(24, 0.03, 44, 6, 1.7, 3, P.woodDark, { floors: 1, bay: 1.2, win: [0.7, 0.9], sides: 'nsew', trim: P.white, lit: 0.8 });
  g.gable(24, 1.73, 44, 6, 1.3, 3, P.terracotta, P.woodDark);
  g.box(24, -0.95, 50, 1.4, 0.14, 6.4, P.wood); g.box(24, -0.95, 53.5, 5, 0.14, 1.2, P.wood);
  for (const [x, z, c] of [[21.4, 52, P.red], [27, 51.6, P.white]] as const) { g.box(x, -1.1, z, 0.55, 0.25, 3, c, P.wood); }
}

function outskirts(g: Geo, lamps: { x: number; z: number }[]): void {
  // far side of Elm Street: a second row of houses
  const walls = [0xd9b38c, P.brickPink, 0x9fae9a, P.brick, 0xb9c0bd, 0xc9a15f];
  for (let i = 0; i < 13; i++) {
    const z = -31 + i * 5.3;
    if (Math.abs(z) < 6 || Math.abs(z + 36.5) < 6 || Math.abs(z - 36.5) < 6) continue;
    const h = 2.3 + g.rand() * 0.6, x = 75.4;
    g.block(x, 0.02, z, 4.2, h, 3.4, walls[i % 6], { floors: 2, bay: 1.1, win: [0.42, 0.6], lit: 0.6 });
    g.gable(x, h + 0.02, z, 4.2, 1.3, 3.4, [P.slate, P.terracotta][i % 2], walls[i % 6]);
    g.box(x + 1, h + 0.5, z, 0.4, 1.2, 0.4, P.brickDark);
    tree(g, 71.3, z + 1.9, 0.8); tree(g, 79.8, z - 1.6, 1);
  }
  lamp(g, 70.4, -18, lamps); lamp(g, 70.4, 18, lamps);
  // west: warehouses, spur line, woodland
  for (const s of [-0.45, 0.45]) g.box(-71.5 + s, 0.05, -4, 0.08, 0.1, 62, 0x8c6a56);
  for (let z = -34; z < 26; z += 0.95) if (Math.abs(z + 36.5) > 4 && Math.abs(z) > 3.4) g.box(-71.5, 0.02, z, 1.5, 0.05, 0.3, P.woodDark);
  for (const [x, z, c] of [[-60, -26, 0xa27a5e], [-61, 26, 0x9a6a55]] as const) {
    g.block(x, 0.05, z, 13, 2.8, 8, c, { floors: 1, bay: 1.6, win: [1, 1.2], trim: P.stone, lit: 0.2 });
    for (let i = 0; i < 4; i++) {
      const q = x - 4.9 + i * 3.25;
      g.quad([q - 1.6, 2.85, z + 4], [q + 1.6, 4, z + 4], [q + 1.6, 4, z - 4], [q - 1.6, 2.85, z - 4], P.slate);
      g.quad([q + 1.6, 2.85, z + 4], [q + 1.6, 2.85, z - 4], [q + 1.6, 4, z - 4], [q + 1.6, 4, z + 4], P.glassPale);
      g.tri([q - 1.6, 2.85, z + 4], [q + 1.6, 2.85, z + 4], [q + 1.6, 4, z + 4], c); g.tri([q + 1.6, 2.85, z - 4], [q - 1.6, 2.85, z - 4], [q + 1.6, 4, z - 4], c);
    }
    g.cyl(x + 5, 2.85, z - 2.4, 0.55, 0.4, 5.6, 8, P.brickDark);
  }
  for (let i = 0; i < 46; i++) {
    const x = -80 + g.rand() * 6.6, z = -31 + g.rand() * 62;
    if (nearStreet(x, z, 1.6)) continue;
    tree(g, x, z, 0.8 + g.rand() * 0.6);
  }
  for (let i = 0; i < 14; i++) { const x = -68 + g.rand() * 14, z = (g.rand() > 0.5 ? 1 : -1) * (18.4 + g.rand() * 2.2); tree(g, x, z, 0.8 + g.rand() * 0.4); }
}
