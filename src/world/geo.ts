import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

/** Small deterministic RNG so every campus is drawn the same way each time. */
export function rng(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type V3 = [number, number, number];

const cache = new Map<number, V3>();
const scratch = new Color();
function rgb(hex: number): V3 {
  let c = cache.get(hex);
  if (!c) {
    scratch.set(hex);
    c = [scratch.r, scratch.g, scratch.b];
    cache.set(hex, c);
  }
  return c;
}

export interface FacadeOptions {
  floors: number;
  /** Target distance between window centers. */
  bay?: number;
  win?: [w: number, h: number];
  glass?: number;
  trim?: number | null;
  /** Which sides get windows: s = +z, n = −z, e = +x, w = −x. */
  sides?: string;
  /** Continuous strip windows instead of punched openings. */
  ribbon?: boolean;
  /** Share of windows lit after dark. */
  lit?: number;
}

/**
 * Accumulates flat-shaded triangles with vertex colors. A whole building becomes one geometry, plus
 * a second one for windows that glow at night, so each parcel costs two draw calls.
 */
export class Geo {
  private pos: number[] = [];
  private col: number[] = [];
  private gpos: number[] = [];
  private gcol: number[] = [];
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private cos = 1;
  private sin = 0;
  private stack: number[][] = [];
  readonly rand: () => number;

  constructor(seed = 1) {
    this.rand = rng(seed + 7);
  }

  push(x: number, y: number, z: number, ry = 0): this {
    this.stack.push([this.ox, this.oy, this.oz, this.cos, this.sin]);
    const [wx, wy, wz] = this.tx([x, y, z]);
    this.ox = wx; this.oy = wy; this.oz = wz;
    const c = Math.cos(ry), s = Math.sin(ry);
    const c0 = this.cos, s0 = this.sin;
    this.cos = c0 * c - s0 * s;
    this.sin = s0 * c + c0 * s;
    return this;
  }
  pop(): this {
    [this.ox, this.oy, this.oz, this.cos, this.sin] = this.stack.pop()!;
    return this;
  }
  at(x: number, z: number, ry: number, draw: () => void, y = 0): this {
    this.push(x, y, z, ry);
    draw();
    return this.pop();
  }
  private tx(p: V3): V3 {
    return [this.ox + p[0] * this.cos + p[2] * this.sin, this.oy + p[1], this.oz - p[0] * this.sin + p[2] * this.cos];
  }

  tri(a: V3, b: V3, c: V3, color: number, glow = false): void {
    const [r, g, bl] = rgb(color);
    const P = glow ? this.gpos : this.pos;
    const C = glow ? this.gcol : this.col;
    const A = this.tx(a), B = this.tx(b), D = this.tx(c);
    // Walls darken slightly toward the ground: cheap ambient occlusion that seats buildings on the site.
    const ny = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]);
    const len = Math.hypot(
      (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), ny,
      (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]),
    ) || 1;
    const wall = Math.abs(ny / len) < 0.3 && !glow;
    for (const p of [A, B, D]) {
      P.push(p[0], p[1], p[2]);
      const k = wall ? 0.84 + 0.16 * Math.min(1, Math.max(0, p[1]) / 2.6) : 1;
      C.push(r * k, g * k, bl * k);
    }
  }
  quad(a: V3, b: V3, c: V3, d: V3, color: number, glow = false): void {
    this.tri(a, b, c, color, glow);
    this.tri(a, c, d, color, glow);
  }

  /** Box centered on (x, z), standing on y. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, top = color): this {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], color);
    this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], color);
    this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], color);
    this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], color);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top);
    return this;
  }

  /** Flat rectangle on the ground. */
  flat(x: number, y: number, z: number, w: number, d: number, color: number, ry = 0): this {
    return this.at(x, z, ry, () => {
      this.quad([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], color);
    }, y);
  }

  /** Pitched roof. The ridge runs along x, or along z with `alongZ`. */
  gable(x: number, y: number, z: number, w: number, h: number, d: number, roof: number, end: number, alongZ = false, over = 0.25): this {
    if (alongZ) return this.at(x, z, Math.PI / 2, () => this.gable(0, 0, 0, d, h, w, roof, end, false, over), y);
    const X = w / 2 + over, Z = d / 2 + over, t = 0.16;
    const drop = (h * over) / (d / 2);
    // slopes with visible thickness
    for (const s of [1, -1]) {
      const a: V3 = [-X, y - drop, Z * s], b: V3 = [X, y - drop, Z * s], c: V3 = [X, y + h, 0], e: V3 = [-X, y + h, 0];
      const up = (p: V3): V3 => [p[0], p[1] + t, p[2]];
      if (s > 0) this.quad(up(a), up(b), up(c), up(e), roof);
      else this.quad(up(b), up(a), up(e), up(c), roof);
      if (s > 0) this.quad(a, b, up(b), up(a), roof);
      else this.quad(b, a, up(a), up(b), roof);
    }
    for (const s of [1, -1]) {
      const px = (w / 2) * s, ex = X * s;
      const l: V3 = [px, y, d / 2], r: V3 = [px, y, -d / 2], m: V3 = [px, y + h, 0];
      if (s > 0) this.tri(l, r, m, end); else this.tri(r, l, m, end);
      for (const q of [1, -1]) {
        const a: V3 = [ex, y - drop, Z * q], b: V3 = [ex, y + h, 0];
        const up = (p: V3): V3 => [p[0], p[1] + t, p[2]];
        if (s * q > 0) this.quad(a, b, up(b), up(a), roof); else this.quad(b, a, up(a), up(b), roof);
      }
    }
    return this;
  }

  /** Hipped roof or pyramid (ridge = 0). */
  hip(x: number, y: number, z: number, w: number, h: number, d: number, color: number, ridge = 0, over = 0.25): this {
    const X = w / 2 + over, Z = d / 2 + over, r = ridge / 2;
    const a: V3 = [x - X, y, z + Z], b: V3 = [x + X, y, z + Z], c: V3 = [x + X, y, z - Z], e: V3 = [x - X, y, z - Z];
    const p: V3 = [x - r, y + h, z], q: V3 = [x + r, y + h, z];
    if (ridge > 0) {
      this.quad(a, b, q, p, color);
      this.quad(c, e, p, q, color);
    } else {
      this.tri(a, b, p, color);
      this.tri(c, e, p, color);
    }
    this.tri(b, c, q, color);
    this.tri(e, a, p, color);
    return this;
  }

  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, seg: number, color: number, top = color): this {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const p = (r: number, a: number, yy: number): V3 => [x + Math.cos(a) * r, yy, z - Math.sin(a) * r];
      if (r1 > 0) this.quad(p(r0, a0, y), p(r0, a1, y), p(r1, a1, y + h), p(r1, a0, y + h), color);
      else this.tri(p(r0, a0, y), p(r0, a1, y), [x, y + h, z], color);
      if (r1 > 0) this.tri(p(r1, a0, y + h), p(r1, a1, y + h), [x, y + h, z], top);
    }
    return this;
  }

  dome(x: number, y: number, z: number, r: number, seg: number, rings: number, color: number, squash = 1): this {
    const p = (i: number, j: number): V3 => {
      const a = (i / seg) * Math.PI * 2, b = (j / rings) * (Math.PI / 2);
      return [x + Math.cos(a) * Math.cos(b) * r, y + Math.sin(b) * r * squash, z - Math.sin(a) * Math.cos(b) * r];
    };
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      if (j === rings - 1) this.tri(p(i, j), p(i + 1, j), p(i, j + 1), color);
      else this.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), color);
    }
    return this;
  }

  /** Half-cylinder roof with the ridge along x. */
  vault(x: number, y: number, z: number, w: number, r: number, squash: number, color: number, end: number, seg = 10): this {
    const pt = (i: number, xx: number): V3 => {
      const a = (i / seg) * Math.PI;
      return [xx, y + Math.sin(a) * r * squash, z + Math.cos(a) * r];
    };
    for (let i = 0; i < seg; i++) {
      this.quad(pt(i, x - w / 2), pt(i, x + w / 2), pt(i + 1, x + w / 2), pt(i + 1, x - w / 2), color);
      this.tri(pt(i, x + w / 2), [x + w / 2, y, z], pt(i + 1, x + w / 2), end);
      this.tri([x - w / 2, y, z], pt(i, x - w / 2), pt(i + 1, x - w / 2), end);
    }
    return this;
  }

  /** Lumpy low-poly sphere for foliage. */
  blob(x: number, y: number, z: number, r: number, color: number, squash = 1): this {
    const seg = 6;
    const ring = (rr: number, yy: number, off: number): V3[] =>
      Array.from({ length: seg }, (_, i) => {
        const a = ((i + off) / seg) * Math.PI * 2;
        const j = 0.88 + this.rand() * 0.24;
        return [x + Math.cos(a) * rr * j, y + yy * squash, z - Math.sin(a) * rr * j];
      });
    const lo = ring(r * 0.78, -r * 0.55, 0), mid = ring(r, r * 0.08, 0.5), hi = ring(r * 0.62, r * 0.7, 0);
    const top: V3 = [x, y + r * squash, z];
    for (let i = 0; i < seg; i++) {
      const n = (i + 1) % seg;
      this.tri(lo[i], lo[n], mid[i], color);
      this.tri(lo[n], mid[n], mid[i], color);
      this.tri(mid[i], mid[n], hi[n], color);
      this.tri(mid[i], hi[n], hi[i], color);
      this.tri(hi[i], hi[n], top, color);
    }
    return this;
  }

  /** Vertical rectangle facing outward from a wall; `side` is the direction it faces. */
  pane(side: string, x: number, y: number, z: number, w: number, h: number, color: number, glow = false): void {
    const k = w / 2;
    if (side === 's') this.quad([x - k, y, z], [x + k, y, z], [x + k, y + h, z], [x - k, y + h, z], color, glow);
    else if (side === 'n') this.quad([x + k, y, z], [x - k, y, z], [x - k, y + h, z], [x + k, y + h, z], color, glow);
    else if (side === 'e') this.quad([x, y, z + k], [x, y, z - k], [x, y + h, z - k], [x, y + h, z + k], color, glow);
    else this.quad([x, y, z - k], [x, y, z + k], [x, y + h, z + k], [x, y + h, z - k], color, glow);
  }

  /** Windows on the faces of a box previously drawn with `box`. */
  facade(x: number, y: number, z: number, w: number, h: number, d: number, o: FacadeOptions): this {
    const { floors, bay = 1.05, win = [0.5, 0.72], glass = 0x4a6a78, trim = 0xefe6d6, sides = 'nsew', ribbon = false, lit = 0.42 } = o;
    const fh = h / floors;
    for (const side of sides) {
      const len = side === 'n' || side === 's' ? w : d;
      const n = Math.max(1, Math.floor((len - 0.5) / bay));
      const step = len / n;
      const out = (off: number) => (side === 's' ? z + d / 2 + off : side === 'n' ? z - d / 2 - off : side === 'e' ? x + w / 2 + off : x - w / 2 - off);
      const put = (t: number, yy: number, ww: number, hh: number, color: number, off: number, glow: boolean) =>
        side === 'n' || side === 's' ? this.pane(side, x + t, yy, out(off), ww, hh, color, glow) : this.pane(side, out(off), yy, z + t, ww, hh, color, glow);
      for (let f = 0; f < floors; f++) {
        const wy = y + f * fh + (fh - win[1]) * 0.52;
        if (ribbon) {
          for (let i = 0; i < n; i++) put(-len / 2 + step * (i + 0.5), wy, step * 0.92, win[1], glass, 0.03, this.rand() < lit);
          continue;
        }
        for (let i = 0; i < n; i++) {
          const t = -len / 2 + step * (i + 0.5);
          if (trim !== null) put(t, wy - 0.07, win[0] + 0.14, win[1] + 0.14, trim, 0.025, false);
          put(t, wy, win[0], win[1], glass, 0.045, this.rand() < lit);
        }
      }
    }
    return this;
  }

  /** Box plus windows: the workhorse of the campus. */
  block(x: number, y: number, z: number, w: number, h: number, d: number, color: number, o: FacadeOptions, top = color): this {
    this.box(x, y, z, w, h, d, color, top);
    return this.facade(x, y, z, w, h, d, o);
  }

  build(): BufferGeometry {
    return Geo.make(this.pos, this.col);
  }
  buildGlow(): BufferGeometry | null {
    return this.gpos.length ? Geo.make(this.gpos, this.gcol) : null;
  }
  private static make(pos: number[], col: number[]): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}
