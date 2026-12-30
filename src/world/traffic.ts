/**
 * Street life. Cars follow lanes, keep their distance and stop at signals, so congestion in the
 * simulation shows up as real queues rather than as a number.
 */
import { AVENUE_W, RIVER_Z1, ROAD_W, SLAB, STREET_X, STREET_Z } from './layout';
import { rng } from './geo';

export type VehicleKind = 'car' | 'bus' | 'shuttle' | 'tram';

export interface Vehicle {
  kind: VehicleKind;
  lane: number;
  s: number;
  v: number;
  color: number;
  length: number;
  dwell: number;
  nextStop: number;
  /** Turn in progress: from pose, corner and progress. */
  turn: null | { x0: number; z0: number; cx: number; cz: number; x1: number; z1: number; t: number; len: number; lane: number; s: number };
  wantsTurn: number;
  x: number;
  z: number;
  ry: number;
  scale: number;
}

interface Lane {
  axis: 'x' | 'z';
  dir: 1 | -1;
  fixed: number;
  start: number;
  length: number;
  stops: { s: number; node: number; right: number; exitS: number }[];
  avenue: boolean;
  list: Vehicle[];
}

const LENGTH: Record<VehicleKind, number> = { car: 1.55, bus: 3.6, shuttle: 2.6, tram: 4.8 };
const CYCLE = 15;

export class Traffic {
  readonly lanes: Lane[] = [];
  readonly vehicles: Vehicle[] = [];
  private time = 0;
  private rand = rng(99);
  private promenade = false;
  speed = 6;

  constructor() {
    const lane = (axis: 'x' | 'z', dir: 1 | -1, fixed: number, a: number, b: number, avenue: boolean) =>
      this.lanes.push({ axis, dir, fixed, start: dir > 0 ? a : b, length: b - a, stops: [], avenue, list: [] });
    for (const z of STREET_Z) { lane('x', 1, z + 1.6, SLAB.x0, SLAB.x1, z === 0); lane('x', -1, z - 1.6, SLAB.x0, SLAB.x1, z === 0); }
    for (const x of STREET_X) { lane('z', 1, x - 1.6, SLAB.z0, RIVER_Z1, false); lane('z', -1, x + 1.6, SLAB.z0, RIVER_Z1, false); }
    this.lanes.forEach((l) => {
      const cross = l.axis === 'x' ? STREET_X : STREET_Z;
      const along = l.axis === 'x' ? STREET_Z : STREET_X;
      const mine = along.findIndex((c) => Math.abs(c - l.fixed) < 2);
      cross.forEach((c, k) => {
        const half = l.axis === 'z' && c === 0 ? AVENUE_W / 2 : ROAD_W / 2;
        const node = l.axis === 'x' ? mine * 2 + k : k * 2 + mine;
        // right turn leads into the lane that crosses here heading to our right
        const dir = l.axis === 'x' ? l.dir : (-l.dir as 1 | -1);
        const right = this.lanes.findIndex((q) => q.axis !== l.axis && q.dir === dir && Math.abs(q.fixed - c) < 2);
        const target = this.lanes[right];
        const exitPos = (l.axis === 'x' ? l.fixed : l.fixed) + target.dir * 2.6;
        l.stops.push({ s: (c - l.start) * l.dir - half - 1.5, node, right, exitS: (exitPos - target.start) * target.dir });
      });
      l.stops.sort((a, b) => a.s - b.s);
    });
  }

  /** 1 = east–west green, 2 = north–south green, 0 = all red. */
  phase(node: number): 0 | 1 | 2 {
    const t = (this.time + node * 2.1) % CYCLE;
    return t < 6 ? 1 : t < 7.5 ? 0 : t < 13.5 ? 2 : 0;
  }

  private open(l: Lane): boolean {
    return !(l.avenue && this.promenade);
  }

  setPromenade(on: boolean): void {
    if (on === this.promenade) return;
    this.promenade = on;
    for (const l of this.lanes) if (!this.open(l)) for (const v of [...l.list]) this.remove(v);
  }

  private remove(v: Vehicle): void {
    const l = this.lanes[v.lane];
    l.list = l.list.filter((x) => x !== v);
    this.vehicles.splice(this.vehicles.indexOf(v), 1);
  }

  /** Match the population of a vehicle type to the simulation. */
  setCount(kind: VehicleKind, n: number, colors: number[]): void {
    let have = this.vehicles.filter((v) => v.kind === kind);
    while (have.length > n) { this.remove(have.pop()!); }
    for (let tries = 0; have.length < n && tries < n * 30; tries++) {
      const options = kind === 'car' ? this.lanes.map((_, i) => i).filter((i) => this.open(this.lanes[i])) : kind === 'shuttle' ? SHUTTLE_LOOP : [0, 1];
      const lane = options[Math.floor(this.rand() * options.length)];
      const l = this.lanes[lane];
      let s = this.rand() * l.length;
      if (kind === 'shuttle') s = (l.stops[0].s + l.stops[l.stops.length - 1].s) / 2 + (this.rand() - 0.5) * 30;
      const len = LENGTH[kind];
      if (l.list.some((v) => Math.abs(v.s - s) < (v.length + len) / 2 + 0.8)) continue;
      const v: Vehicle = {
        kind, lane, s, v: 0, color: colors[Math.floor(this.rand() * colors.length)], length: len, dwell: 0, nextStop: 0,
        turn: null, wantsTurn: this.rand(), x: 0, z: 0, ry: 0, scale: 1,
      };
      l.list.push(v);
      this.vehicles.push(v);
      have = [...have, v];
    }
    this.place();
  }

  step(dt: number): void {
    this.time += dt;
    this.lanes.forEach((l, li) => {
      if (!l.list.length) return;
      l.list.sort((a, b) => b.s - a.s);
      let ahead: Vehicle | null = null;
      for (const v of [...l.list]) {
        if (v.turn) { ahead = v; continue; }
        let want = v.kind === 'car' ? this.speed * (0.85 + (v.color % 7) * 0.04) : this.speed * 0.8;
        if (ahead && !ahead.turn) want = Math.min(want, Math.max(0, (ahead.s - v.s - (ahead.length + v.length) / 2 - 0.55) * 1.8));
        for (const st of l.stops) {
          const d = st.s - (v.s + v.length / 2);
          if (d < -0.25 || d > 9) continue;
          const green = this.phase(st.node) === (l.axis === 'x' ? 1 : 2);
          if (!green) want = Math.min(want, Math.max(0, d * 1.8));
          else if (d < 0.35) this.maybeTurn(v, l, li, st);
        }
        // transit vehicles pull up at their stops
        if (v.kind !== 'car') {
          if (v.dwell > 0) { v.dwell -= dt; want = 0; }
          else for (const [k, sx] of (v.kind === 'shuttle' ? [0.5] : [0.34, 0.56]).entries()) {
            const at = v.kind === 'shuttle' ? (l.stops[0].s + l.stops[l.stops.length - 1].s) * 0.5 + 8 : sx * l.length;
            if (v.nextStop <= k && Math.abs(v.s - at) < 0.3) { v.dwell = 2.6; v.nextStop = k + 1; }
          }
        }
        v.v += Math.max(-9 * dt, Math.min(3.2 * dt, want - v.v));
        if (v.v < 0.01) v.v = 0;
        v.s += v.v * dt;
        if (v.s > l.length + 1) {
          const back = l.list[l.list.length - 1];
          if (back.s > 4 || back === v) { v.s = 0; v.nextStop = 0; v.wantsTurn = this.rand(); } else v.s = l.length + 1;
        }
        ahead = v;
      }
    });
    for (const v of this.vehicles) {
      const t = v.turn;
      if (!t) continue;
      t.t = Math.min(1, t.t + (Math.max(1.6, this.speed * 0.5) * dt) / t.len);
      if (t.t >= 1) {
        const from = this.lanes[v.lane], to = this.lanes[t.lane];
        if (to.list.some((o) => !o.turn && Math.abs(o.s - t.s) < (o.length + v.length) / 2 + 0.3)) continue;
        from.list = from.list.filter((x) => x !== v);
        to.list.push(v);
        v.lane = t.lane; v.s = t.s; v.v = this.speed * 0.5; v.turn = null; v.nextStop = 0; v.wantsTurn = this.rand();
      }
    }
    this.place();
  }

  private maybeTurn(v: Vehicle, l: Lane, li: number, st: Lane['stops'][number]): void {
    const target = this.lanes[st.right];
    const go = v.kind === 'shuttle' ? SHUTTLE_LOOP.includes(st.right) && SHUTTLE_LOOP.includes(li) : v.kind === 'car' && v.wantsTurn < 0.25 && this.open(target);
    if (!go) { if (v.kind === 'car' && v.wantsTurn < 0.25) v.wantsTurn = 1; return; }
    const a = this.pose(l, v.s);
    const b = this.pose(target, st.exitS);
    const c = l.axis === 'x' ? { x: target.fixed, z: l.fixed } : { x: l.fixed, z: target.fixed };
    v.turn = { x0: a.x, z0: a.z, cx: c.x, cz: c.z, x1: b.x, z1: b.z, t: 0, len: Math.hypot(b.x - a.x, b.z - a.z) * 1.15, lane: st.right, s: st.exitS };
  }

  private pose(l: Lane, s: number): { x: number; z: number; ry: number } {
    const q = l.start + l.dir * s;
    return l.axis === 'x' ? { x: q, z: l.fixed, ry: l.dir > 0 ? 0 : Math.PI } : { x: l.fixed, z: q, ry: l.dir > 0 ? -Math.PI / 2 : Math.PI / 2 };
  }

  private place(): void {
    for (const v of this.vehicles) {
      const l = this.lanes[v.lane];
      if (v.turn) {
        const { x0, z0, cx, cz, x1, z1, t } = v.turn;
        const u = 1 - t;
        v.x = u * u * x0 + 2 * u * t * cx + t * t * x1;
        v.z = u * u * z0 + 2 * u * t * cz + t * t * z1;
        const dx = 2 * u * (cx - x0) + 2 * t * (x1 - cx), dz = 2 * u * (cz - z0) + 2 * t * (z1 - cz);
        v.ry = Math.atan2(-dz, dx);
        v.scale = 1;
        continue;
      }
      const p = this.pose(l, v.s);
      v.x = p.x; v.z = p.z; v.ry = p.ry;
      // ease in and out at the edge of the model
      const edge = v.length * 0.5;
      v.scale = Math.max(0.001, Math.min(1, (v.s - edge) / 2.5, (l.length - edge - v.s) / 2.5));
    }
  }
}

/** Clockwise around campus: north street east, Elm south, south street west, west street north. */
const SHUTTLE_LOOP = [0, 8, 5, 7];
