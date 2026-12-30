/**
 * The living campus. Owns the Three.js scene and mirrors GameState into it. It knows nothing about
 * React: the interface calls `update`, `select` and `focus`, and listens for selections.
 */
import {
  AmbientLight, Box3, BufferGeometry, CanvasTexture, Color, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh, MathUtils,
  Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Quaternion, Ray, Raycaster,
  Scene, ShapeGeometry, Shape, Path, SphereGeometry, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, DoubleSide, AdditiveBlending,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { capacity, congestion, EXPANSION_PARCELS, hasCommitment, modeSplit, NEIGHBORHOOD_PARCELS, spilloverCars, type GameState, type Parcel } from '../engine';
import { constructionSite, drawParcel, railyard, rowhouses, type DrawContext } from './architecture';
import { Geo, rng } from './geo';
import { AVENUE_W, PAD_D, PAD_W, parcelSpot, RIVER_Z1, SLAB, STREET_X, STREET_Z } from './layout';
import { boatGeometry, busGeometry, carGeometry, cyclistGeometry, lightsGeometry, personGeometry, tramGeometry } from './models';
import { P } from './palette';
import { LAND_COLORS, parcelTarget, targetParcel, type Lens, type Target, type TimeMode } from './targets';
import { BUS_STOPS, drawTerrain, type TerrainOptions } from './terrain';
import { Traffic, type VehicleKind } from './traffic';

export type { Lens, Target, TimeMode } from './targets';

export interface WorldOptions {
  reducedMotion: boolean;
  onSelect: (t: Target | null) => void;
  onHover: (t: Target | null) => void;
}

const CAR_COLORS = [0xb9402f, 0xe9e1d1, 0x4f7596, 0x2f4452, 0x9aa3a8, 0xd9a54a, 0x6f8f6b, 0xf3efe6, 0x7b8d99, 0x3d6b6a];
const CLOTHES = [0x2457d6, 0xc2483a, 0xe0a93f, 0x2f8f8a, 0xf3eee3, 0x59636d, 0x8a5a83, 0xd58a5b];

interface ParcelView {
  group: Group;
  sig: string;
  height: number;
  /** Grow or shrink animation. */
  from: number;
  to: number;
  t: number;
  dying?: boolean;
}

interface Walker {
  ax: number; az: number; bx: number; bz: number;
  t: number; speed: number; off: number; phase: number;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

const HOME = { x: 2, z: 3, dist: 172, az: 0.62, polar: 0.93 };

export class World {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(27, 1, 1, 900);
  private controls: OrbitControls;
  private sun = new DirectionalLight(0xffffff, 2.4);
  private hemi = new HemisphereLight(0xffffff, 0xb8a98a, 1.5);
  private fill = new AmbientLight(0xffffff, 0);

  private solid = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private glow = new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0xffc46b, emissiveIntensity: 0 });
  private agentMat = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private lightsMat = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
  private poolMat: MeshBasicMaterial;
  private lensMats = new Map<number, MeshLambertMaterial>();

  private terrain: Group | null = null;
  private terrainSig = '';
  private terrainLamps: { x: number; z: number }[] = [];
  private views = new Map<number, ParcelView>();
  private dying: ParcelView[] = [];
  private lamps = new Map<number, { x: number; z: number }[]>();
  private stalls = new Map<number, DrawContext['stalls']>();
  private pools: InstancedMesh | null = null;
  private puffs: { mesh: Mesh; v: Vector3; t: number }[] = [];
  private puffGeo = new SphereGeometry(1, 6, 5);

  private traffic = new Traffic();
  private vehicleMesh = new Map<VehicleKind, InstancedMesh>();
  private headlights: InstancedMesh;
  private parked: InstancedMesh | null = null;
  private people: InstancedMesh;
  private walkers: Walker[] = [];
  private bikes: InstancedMesh;
  private bikers = 0;
  private boats: InstancedMesh;
  private signals: { mesh: Mesh<BufferGeometry, MeshBasicMaterial>; node: number; way: 1 | 2 }[] = [];

  private ring: Mesh<BufferGeometry, MeshBasicMaterial>;
  private hoverRing: Mesh<BufferGeometry, MeshBasicMaterial>;
  private avenueRing: Mesh<BufferGeometry, MeshBasicMaterial>;
  private siteMarks: Mesh<BufferGeometry, MeshBasicMaterial>[] = [];

  private raycaster = new Raycaster();
  private hovered: Target | null = null;
  private selected: Target | null = null;
  private state: GameState | null = null;
  private lens: Lens = 'none';
  private timeMode: TimeMode = 'auto';
  private hour = 10;
  private shownHour = 10;
  private rush = 0;
  private clock = 0;
  private carEra = -1;

  private tween: null | { t: number; dur: number; p0: Vector3; p1: Vector3; dist0: number; dist1: number; az0: number; az1: number; po0: number; po1: number } = null;
  private insets = { left: 0, right: 0, top: 0, bottom: 0 };
  private shownInsets = { x: 0, y: 0 };
  private orbiting = false;
  private atHome = true;

  private raf = 0;
  private last = 0;
  private frames = 0;
  private tick = 0;
  private slow = 0;
  private maxRatio: number;
  private size = { w: 1, h: 1 };
  private observer: ResizeObserver;
  private disposed = false;
  private overlay: HTMLDivElement;
  private tags = new Map<string, { el: HTMLElement; pos: Vector3 }>();
  private cleanup: (() => void)[] = [];

  constructor(private container: HTMLElement, private opts: WorldOptions) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.maxRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.maxRatio);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.className = 'world-canvas';
    this.overlay = document.createElement('div');
    this.overlay.className = 'world-tags';
    container.appendChild(this.overlay);

    this.scene.fog = new Fog(0xf3eee4, 330, 620);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -98; sc.right = 98; sc.top = 78; sc.bottom = -78; sc.near = 20; sc.far = 330;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.fill);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 26, maxDistance: 290, minPolarAngle: 0.15, maxPolarAngle: 1.32, rotateSpeed: 0.55, zoomSpeed: 0.8, panSpeed: 0.8, screenSpacePanning: false });
    this.controls.addEventListener('start', () => { this.tween = null; this.orbiting = false; this.atHome = false; });
    this.pose(HOME.x, HOME.z, HOME.dist, HOME.az, HOME.polar);

    this.poolMat = new MeshBasicMaterial({ map: radial('255,214,140'), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
    const shadow = new Mesh(new PlaneGeometry(290, 220), new MeshBasicMaterial({ map: radial('60,45,25'), transparent: true, opacity: 0.4, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, -9, 8);
    this.scene.add(shadow);

    const agents = (geo: BufferGeometry, n: number) => {
      const m = new InstancedMesh(geo, this.agentMat, n);
      m.count = 0;
      m.castShadow = true;
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    };
    this.vehicleMesh.set('car', agents(carGeometry(1950), 160));
    this.vehicleMesh.set('bus', agents(busGeometry(), 10));
    this.vehicleMesh.set('shuttle', agents(busGeometry(), 8));
    this.vehicleMesh.set('tram', agents(tramGeometry(), 4));
    this.headlights = new InstancedMesh(lightsGeometry(), this.lightsMat, 180);
    this.headlights.count = 0; this.headlights.frustumCulled = false;
    this.scene.add(this.headlights);
    this.people = agents(personGeometry(), 240);
    this.bikes = agents(cyclistGeometry(), 40);
    this.boats = agents(boatGeometry(), 2);
    this.boats.count = 2;

    const frame = (w: number, d: number) => {
      const s = new Shape(), h = new Path();
      const rr = (p: Path, a: number, b: number, r: number) => {
        p.moveTo(-a + r, -b); p.lineTo(a - r, -b); p.absarc(a - r, -b + r, r, -Math.PI / 2, 0, false); p.lineTo(a, b - r); p.absarc(a - r, b - r, r, 0, Math.PI / 2, false);
        p.lineTo(-a + r, b); p.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI, false); p.lineTo(-a, -b + r); p.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5, false);
      };
      rr(s, w / 2 + 0.62, d / 2 + 0.62, 1); rr(h, w / 2 + 0.2, d / 2 + 0.2, 0.7); s.holes.push(h);
      return new ShapeGeometry(s, 5).rotateX(-Math.PI / 2);
    };
    const ringMesh = (g: BufferGeometry, color: number, opacity: number) => {
      const m = new Mesh(g, new MeshBasicMaterial({ color, transparent: true, opacity, side: DoubleSide, depthWrite: false }));
      m.visible = false; m.position.y = 0.2; m.renderOrder = 2;
      this.scene.add(m);
      return m;
    };
    this.ring = ringMesh(frame(PAD_W, PAD_D), P.blue, 1);
    this.hoverRing = ringMesh(frame(PAD_W, PAD_D), 0xffffff, 0.9);
    this.avenueRing = ringMesh(frame(88, AVENUE_W), P.blue, 1);

    const bulb = new SphereGeometry(0.15, 6, 5);
    STREET_X.forEach((x, k) => STREET_Z.forEach((z, j) => {
      const node = j * 2 + k;
      for (const [dx, dz, way] of [[-4.6, 4.4, 1], [4.6, -4.4, 1], [4.6, 4.4, 2], [-4.6, -4.4, 2]] as const) {
        const m = new Mesh(bulb, new MeshBasicMaterial({ color: P.red }));
        m.position.set(x + dx, 2.1, z + dz * (z === 0 ? 0.92 : 1));
        this.scene.add(m);
        this.signals.push({ mesh: m, node, way });
      }
    }));

    this.bindInput();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ---------------------------------------------------------------- Interface

  update(s: GameState): void {
    const prev = this.state;
    this.state = s;
    this.syncTerrain(s);
    this.syncParcels(s, prev === null || prev.seed !== s.seed || prev.scenario !== s.scenario);
    this.syncAgents(s);
    this.applyLens();
  }

  select(t: Target | null, focus = true): void {
    this.selected = t;
    this.placeRing();
    if (t && focus) this.focus(t);
  }

  focus(t: Target, dist?: number): void {
    const p = this.anchor(t);
    const portrait = this.size.w < 700;
    this.go(p.x, p.z, dist ?? (t === 'avenue' ? 120 : portrait ? 84 : 74), undefined, 0.98);
  }

  home(): void {
    this.go(HOME.x, HOME.z, this.homeDistance(), HOME.az, HOME.polar, 1.1);
    this.atHome = true;
  }

  /** Slow turntable used behind the title screen. */
  setOrbiting(on: boolean): void {
    this.orbiting = on && !this.opts.reducedMotion;
  }

  zoom(factor: number): void {
    const c = this.current();
    this.go(c.x, c.z, MathUtils.clamp(c.dist * factor, this.controls.minDistance, this.controls.maxDistance), c.az, c.polar, 0.35);
  }
  rotate(delta: number): void {
    const c = this.current();
    const base = this.tween ? this.tween.az1 : c.az;
    this.go(c.x, c.z, c.dist, base + delta, c.polar, 0.5);
  }
  pan(dx: number, dz: number): void {
    const c = this.current();
    const k = c.dist * 0.09;
    const x = c.x + (dx * Math.cos(c.az) + dz * Math.sin(c.az)) * k, z = c.z + (-dx * Math.sin(c.az) + dz * Math.cos(c.az)) * k;
    this.go(MathUtils.clamp(x, -75, 75), MathUtils.clamp(z, -50, 50), c.dist, c.az, c.polar, 0.3);
  }

  setTime(mode: TimeMode): void {
    this.timeMode = mode;
  }
  setLens(l: Lens): void {
    this.lens = l;
    this.applyLens();
  }
  setReducedMotion(on: boolean): void {
    this.opts.reducedMotion = on;
    if (on) this.orbiting = false;
  }
  /** Keep the subject centered in whatever part of the screen panels leave free. */
  setInsets(i: { left: number; right: number; top: number; bottom: number }): void {
    this.insets = i;
    // An untouched overview reframes itself when a panel opens or closes.
    if (this.atHome && !this.orbiting) this.home();
    else if (this.orbiting) { const c = this.current(); this.pose(c.x, c.z, this.homeDistance(), c.az, c.polar); }
  }

  /** Days race past while five years are simulated. */
  timelapse(seconds: number): void {
    if (!this.opts.reducedMotion) this.rush = seconds;
  }

  /** Outline every parcel a project could occupy while the player chooses a site. */
  setSites(ids: number[]): void {
    for (const m of this.siteMarks) { this.scene.remove(m); m.material.dispose(); }
    this.siteMarks = ids.map((id) => {
      const m = new Mesh(this.ring.geometry, new MeshBasicMaterial({ color: 0xffb43a, transparent: true, side: DoubleSide, depthWrite: false }));
      const p = parcelSpot(id);
      m.position.set(p.x, 0.19, p.z);
      m.renderOrder = 2;
      this.scene.add(m);
      return m;
    });
  }

  setTag(key: string, t: Target | null, el?: HTMLElement): void {
    const old = this.tags.get(key);
    if (old && (!t || old.el !== el)) { old.el.remove(); this.tags.delete(key); }
    if (!t || !el) return;
    const id = targetParcel(t);
    const a = this.anchor(t);
    const h = id !== null ? (this.views.get(id)?.height ?? 4) : 2.6;
    this.tags.set(key, { el, pos: new Vector3(a.x, h + 1.4, a.z) });
    if (el.parentElement !== this.overlay) this.overlay.appendChild(el);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.cleanup.forEach((f) => f());
    this.controls.dispose();
    this.scene.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.overlay.remove();
  }

  // ---------------------------------------------------------------- Scene sync

  private group(g: Geo): Group {
    const out = new Group();
    const body = new Mesh(g.build(), this.solid);
    body.castShadow = body.receiveShadow = true;
    out.add(body);
    const lit = g.buildGlow();
    if (lit) out.add(new Mesh(lit, this.glow));
    return out;
  }

  private syncTerrain(s: GameState): void {
    const o: TerrainOptions = {
      year: s.year,
      promenade: hasCommitment(s, 'pedestrianCore'),
      bikes: hasCommitment(s, 'bikeInfra'),
      shuttle: hasCommitment(s, 'shuttle'),
      rails: s.year < 1960,
      transitUpgrade: hasCommitment(s, 'transitPartnership') || s.year >= 2000,
    };
    const sig = JSON.stringify({ ...o, year: [1960, 1985, 2005].filter((y) => s.year >= y).length });
    if (sig === this.terrainSig) return;
    this.terrainSig = sig;
    if (this.terrain) this.discard(this.terrain);
    this.terrainLamps = [];
    this.terrain = this.group(drawTerrain(o, this.terrainLamps));
    this.scene.add(this.terrain);
    this.traffic.setPromenade(o.promenade);
    this.walkers = [];
    this.syncPools();
  }

  private discard(g: Group): void {
    this.scene.remove(g);
    g.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
  }

  private syncParcels(s: GameState, instant: boolean): void {
    let changed = false;
    const seen = new Set<number>();
    const place = (id: number, sig: string, draw: (g: Geo, c: DrawContext) => void) => {
      seen.add(id);
      const old = this.views.get(id);
      if (old?.sig === sig) return;
      changed = true;
      const g = new Geo(id * 31 + 5);
      const c: DrawContext = { year: s.year, solar: !!s.flags.solarCanopy, lamps: [], stalls: [] };
      draw(g, c);
      const group = this.group(g);
      const spot = parcelSpot(id);
      group.position.set(spot.x, 0, spot.z);
      const box = new Box3().setFromObject(group);
      this.scene.add(group);
      const still = instant || this.opts.reducedMotion || !old;
      const view: ParcelView = { group, sig, height: box.max.y, from: still ? 1 : 0.02, to: 1, t: still ? 1 : -0.35 };
      group.scale.y = still ? 1 : 0.02;
      group.visible = still;
      if (old) {
        if (still) this.discard(old.group);
        else { this.dying.push({ ...old, from: 1, to: 0.02, t: 0, dying: true }); this.puff(spot.x, spot.z); }
      }
      this.views.set(id, view);
      this.lamps.set(id, c.lamps.map((l) => ({ x: l.x + spot.x, z: l.z + spot.z })));
      this.stalls.set(id, c.stalls.map((q) => ({ ...q, x: q.x + spot.x, z: q.z + spot.z })));
    };
    for (const p of s.parcels) {
      const building = s.sites.includes(p.id) && ['academic', 'garage', 'housing', 'hospital'].includes(p.type);
      const solar = s.flags.solarCanopy && (p.type === 'lot' || p.type === 'garage');
      const helipad = p.variant === 'hospital' && s.year >= 1975;
      const sig = building ? `site${p.since}` : [p.type, p.since, p.variant, p.type === 'garage' && p.condition < 40, solar, helipad].join('|');
      place(p.id, sig, (g, c) => (building ? constructionSite(g, p, c) : drawParcel(g, p, c)));
    }
    for (const id of EXPANSION_PARCELS) {
      if (seen.has(id)) continue;
      place(id, 'before', (g, c) => (NEIGHBORHOOD_PARCELS.includes(id) ? rowhouses(g, id, c.lamps) : railyard(g, id)));
    }
    if (changed) this.syncPools();
  }

  private syncPools(): void {
    const all = [...this.terrainLamps, ...[...this.lamps.values()].flat()];
    if (this.pools) { this.scene.remove(this.pools); this.pools.geometry.dispose(); this.pools.dispose(); }
    const m = new InstancedMesh(new PlaneGeometry(7, 7).rotateX(-Math.PI / 2), this.poolMat, Math.max(1, all.length));
    const mat = new Matrix4();
    all.forEach((l, i) => m.setMatrixAt(i, mat.makeTranslation(l.x, 0.24, l.z)));
    m.renderOrder = 1;
    this.pools = m;
    this.scene.add(m);
  }

  private syncAgents(s: GameState): void {
    const era = s.year < 1966 ? 0 : s.year < 1996 ? 1 : 2;
    const cars = this.vehicleMesh.get('car')!;
    if (era !== this.carEra) {
      this.carEra = era;
      cars.geometry.dispose();
      cars.geometry = carGeometry(s.year);
    }
    const cong = congestion(s), mode = modeSplit(s);
    const has = (id: Parameters<typeof hasCommitment>[1]) => hasCommitment(s, id);
    this.traffic.speed = MathUtils.lerp(7.6, 3, cong / 100);
    this.traffic.setCount('car', Math.round(10 + cong * 1.15), CAR_COLORS);
    this.traffic.setCount('tram', s.year < 1960 ? 2 : 0, [0x2f6f62]);
    this.traffic.setCount('bus', s.year < 1960 ? 1 : Math.round(1 + s.transitQuality / 28) + (has('transitPartnership') ? 2 : 0), [0x3a66c9]);
    const matured = s.commitments.find((c) => c.id === 'shuttle')?.turnsActive ?? 0;
    this.traffic.setCount('shuttle', has('shuttle') ? Math.min(7, 3 + Math.floor(matured / 2)) : 0, [0x2f8f8a]);
    this.bikers = Math.min(40, Math.round((has('bikeInfra') ? 10 : 2) + mode.bike * 90));
    this.syncParked(s, cars.geometry);
    this.syncWalkers(s, Math.min(240, Math.round((60 + s.popIndex * 34) * (0.55 + mode.walk + mode.transit * 0.6))));
  }

  private syncParked(s: GameState, geo: BufferGeometry): void {
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1), at = new Vector3();
    const cap = capacity(s);
    const full = cap > 0 ? Math.min(1, s.demand / cap) : 0;
    const put: { x: number; y: number; z: number; ry: number }[] = [];
    const r = rng(s.year + 3);
    for (const p of s.parcels) if (!s.sites.includes(p.id) || p.type === 'lot') for (const st of this.stalls.get(p.id) ?? []) if (r() < full * (p.type === 'garage' ? 0.85 : 0.97)) put.push(st);
    // commuters who found no space line the residential streets
    const spill = Math.min(150, Math.round(spilloverCars(s) / 3.2));
    const curb: typeof put = [];
    for (let z = -31; z < 32; z += 1.75) { curb.push({ x: STREET_X[1] + 5.6, y: 0.09, z, ry: Math.PI / 2 }); }
    for (const z of [-18, 18]) for (let x = 54; x < 80; x += 1.8) curb.push({ x, y: 0.02, z: z + 1.2, ry: 0 }, { x, y: 0.02, z: z - 1.2, ry: Math.PI });
    for (let x = 54; x < 80; x += 1.8) curb.push({ x, y: 0.09, z: -3.9, ry: 0 }, { x, y: 0.09, z: 3.9, ry: Math.PI });
    const order = curb.map((c) => ({ c, k: r() })).sort((a, b) => a.k - b.k);
    put.push(...order.slice(0, 5 + spill).map((o) => o.c));
    if (this.parked) { this.scene.remove(this.parked); this.parked.dispose(); }
    const mesh = new InstancedMesh(geo, this.agentMat, Math.max(1, put.length));
    mesh.count = put.length;
    const color = new Color();
    put.forEach((st, i) => {
      q.setFromAxisAngle(up, st.ry);
      mesh.setMatrixAt(i, m.compose(at.set(st.x, st.y, st.z), q, one));
      mesh.setColorAt(i, color.set(CAR_COLORS[Math.floor(r() * CAR_COLORS.length)]));
    });
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.parked = mesh;
    this.scene.add(mesh);
  }

  private syncWalkers(s: GameState, n: number): void {
    const promenade = hasCommitment(s, 'pedestrianCore');
    const r = rng(5 + this.walkers.length);
    const lines: [number, number, number, number, number][] = [];
    for (const x of [-27, -9, 9, 27]) lines.push([x, -31, x, -4, 0.9], [x, 4, x, 31, 0.9]);
    for (const z of [-18, 18]) lines.push([-43, z, 43, z, 0.9]);
    const walk = promenade ? 1.6 : 0.4;
    lines.push([-43, -3.8, 43, -3.8, walk], [-43, 3.8, 43, 3.8, walk], [-43, -31.6, 43, -31.6, 0.4], [-43, 31.6, 43, 31.6, 0.4], [-80, -40.8, 80, -40.8, 0.4], [52.8, -31, 52.8, -5, 0.4], [52.8, 5, 52.8, 31, 0.4], [-70, 43.2, 70, 43.2, 0.5]);
    if (promenade) lines.push([-43, 0, 43, 0, 1.2], [-43, 0, 43, 0, 1.2], [-20, 0, 20, 0, 1.4]);
    for (const p of s.parcels) if (p.type === 'green') {
      const c = parcelSpot(p.id);
      lines.push([c.x - 7, c.z - 5.6, c.x + 7, c.z + 5.6, 0.3], [c.x - 7, c.z + 5.6, c.x + 7, c.z - 5.6, 0.3]);
    }
    for (const b of BUS_STOPS) lines.push([b.x - 1.4, b.z, b.x + 1.4, b.z, 0.2]);
    while (this.walkers.length > n) this.walkers.pop();
    const color = new Color();
    while (this.walkers.length < n) {
      const [ax, az, bx, bz, w] = lines[Math.floor(r() * lines.length)];
      const i = this.walkers.length;
      this.walkers.push({ ax, az, bx, bz, t: r(), speed: (0.55 + r() * 0.5) * (r() > 0.5 ? 1 : -1), off: (r() - 0.5) * 2 * w, phase: r() * 6 });
      this.people.setColorAt(i, color.set(CLOTHES[Math.floor(r() * CLOTHES.length)]));
    }
    if (this.people.instanceColor) this.people.instanceColor.needsUpdate = true;
    this.people.count = n;
    for (let i = 0; i < 40; i++) this.bikes.setColorAt(i, color.set(CLOTHES[i % CLOTHES.length]));
  }

  private puff(x: number, z: number): void {
    const r = rng(x * 13 + z);
    for (let i = 0; i < 9; i++) {
      const mesh = new Mesh(this.puffGeo, new MeshLambertMaterial({ color: 0xe6d8bd, transparent: true, opacity: 0.9, flatShading: true }));
      const a = (i / 9) * Math.PI * 2;
      mesh.position.set(x + Math.cos(a) * 5, 0.6, z + Math.sin(a) * 4);
      mesh.scale.setScalar(0.6 + r() * 0.6);
      this.scene.add(mesh);
      this.puffs.push({ mesh, v: new Vector3(Math.cos(a) * 3.4, 1.2 + r() * 1.6, Math.sin(a) * 3), t: 0 });
    }
  }

  private lensMat(color: number): MeshLambertMaterial {
    let m = this.lensMats.get(color);
    if (!m) { m = new MeshLambertMaterial({ color, flatShading: true }); this.lensMats.set(color, m); }
    return m;
  }

  private applyLens(): void {
    const s = this.state;
    if (!s) return;
    const byId = new Map(s.parcels.map((p) => [p.id, p]));
    for (const [id, v] of this.views) {
      const body = v.group.children[0] as Mesh;
      const p = byId.get(id);
      body.material = this.lens === 'none' ? this.solid : this.lensMat(this.lensColor(p, s));
      if (v.group.children[1]) v.group.children[1].visible = this.lens === 'none';
    }
  }

  private lensColor(p: Parcel | undefined, s: GameState): number {
    if (!p) return LAND_COLORS.other;
    if (this.lens === 'land') return LAND_COLORS[p.type];
    if (p.type !== 'lot' && p.type !== 'garage') return LAND_COLORS.other;
    return pressureColor(s.demand / Math.max(1, capacity(s)));
  }

  // ---------------------------------------------------------------- Picking

  private anchor(t: Target): { x: number; z: number } {
    const id = targetParcel(t);
    if (id !== null) return parcelSpot(id);
    return t === 'avenue' ? { x: 0, z: 0 } : { x: BUS_STOPS[1].x, z: BUS_STOPS[1].z };
  }

  private pick(cx: number, cy: number): Target | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1), this.camera);
    const ray: Ray = this.raycaster.ray, hit = new Vector3(), box = new Box3();
    let best: Target | null = null, near = Infinity;
    const test = (t: Target, x0: number, x1: number, y1: number, z0: number, z1: number) => {
      box.min.set(x0, 0, z0); box.max.set(x1, y1, z1);
      if (ray.intersectBox(box, hit)) { const d = hit.distanceTo(ray.origin); if (d < near) { near = d; best = t; } }
    };
    for (const [id, v] of this.views) {
      const { x, z } = parcelSpot(id);
      // the pad, then the building's core, so clicks beside a tower reach what is behind it
      test(parcelTarget(id), x - PAD_W / 2, x + PAD_W / 2, 0.4, z - PAD_D / 2, z + PAD_D / 2);
      if (v.height > 1.5) test(parcelTarget(id), x - PAD_W * 0.42, x + PAD_W * 0.42, Math.min(v.height, 6) * 0.8, z - PAD_D * 0.36, z + PAD_D * 0.36);
    }
    test('avenue', -44, 44, 0.3, -AVENUE_W / 2, AVENUE_W / 2);
    for (const b of BUS_STOPS) test('transit', b.x - 2.6, b.x + 2.6, 2, b.z - 1.2, b.z + 1.2);
    return best;
  }

  private bindInput(): void {
    const el = this.renderer.domElement;
    let down: { x: number; y: number } | null = null;
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => { el.addEventListener(k, f); this.cleanup.push(() => el.removeEventListener(k, f)); };
    on('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    on('pointerup', (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && e.button === 0) this.opts.onSelect(this.pick(e.clientX, e.clientY));
      down = null;
    });
    on('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) this.setHover(this.pick(e.clientX, e.clientY)); });
    on('pointerleave', () => this.setHover(null));
    on('dblclick', () => this.home());
  }

  private setHover(t: Target | null): void {
    if (t === this.hovered) return;
    this.hovered = t;
    this.renderer.domElement.style.cursor = t ? 'pointer' : '';
    this.placeRing();
    this.opts.onHover(t);
  }

  private placeRing(): void {
    const put = (m: Mesh, t: Target | null) => {
      const id = targetParcel(t);
      m.visible = id !== null;
      if (id !== null) { const p = parcelSpot(id); m.position.x = p.x; m.position.z = p.z; }
    };
    put(this.ring, this.selected);
    put(this.hoverRing, this.hovered === this.selected ? null : this.hovered);
    this.avenueRing.visible = this.selected === 'avenue' || this.hovered === 'avenue';
    this.avenueRing.material.color.set(this.selected === 'avenue' ? P.blue : 0xffffff);
  }

  // ---------------------------------------------------------------- Camera

  private homeDistance(): number {
    const { w, h } = this.size, i = this.insets;
    const free = { w: Math.max(200, w - i.left - i.right), h: Math.max(200, h - i.top - i.bottom) };
    return Math.min(270, HOME.dist * Math.max((0.92 * h) / free.h, (1.42 * h) / free.w));
  }
  private current() {
    const t = this.controls.target, d = this.camera.position.clone().sub(t);
    const dist = d.length();
    return { x: t.x, z: t.z, dist, az: Math.atan2(d.x, d.z), polar: Math.acos(MathUtils.clamp(d.y / dist, -1, 1)) };
  }
  private pose(x: number, z: number, dist: number, az: number, polar: number): void {
    this.controls.target.set(x, 0, z);
    this.camera.position.set(x + Math.sin(az) * Math.sin(polar) * dist, Math.cos(polar) * dist, z + Math.cos(az) * Math.sin(polar) * dist);
    this.camera.lookAt(this.controls.target);
  }
  private go(x: number, z: number, dist: number, az?: number, polar?: number, dur = 1.15): void {
    const c = this.current();
    this.orbiting = false;
    this.atHome = false;
    if (this.opts.reducedMotion) { this.tween = null; this.pose(x, z, dist, az ?? c.az, polar ?? c.polar); this.controls.update(); return; }
    let a1 = az ?? c.az;
    a1 = c.az + MathUtils.euclideanModulo(a1 - c.az + Math.PI, Math.PI * 2) - Math.PI;
    this.tween = { t: 0, dur, p0: new Vector3(c.x, 0, c.z), p1: new Vector3(x, 0, z), dist0: c.dist, dist1: dist, az0: c.az, az1: a1, po0: c.polar, po1: polar ?? c.polar };
  }

  private resize(): void {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    const first = this.size.w === 1;
    this.size = { w, h };
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (first || this.atHome) this.pose(HOME.x, HOME.z, this.homeDistance(), HOME.az, HOME.polar);
  }

  // ---------------------------------------------------------------- Frame

  private frame = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const raw = (now - this.last) / 1000;
    const dt = Math.min(0.05, raw || 0.016);
    this.last = now;
    this.clock += dt;
    this.adapt(raw);
    const still = this.opts.reducedMotion;

    this.moveCamera(dt);
    this.moveSun(dt);
    this.animateParcels(dt);
    if (!still) {
      const k = this.rush > 0 ? 2.6 : 1;
      this.rush = Math.max(0, this.rush - dt);
      for (let i = 0; i < Math.ceil(k); i++) this.traffic.step((dt * k) / Math.ceil(k));
    }
    this.drawAgents(still ? 0 : dt);
    this.moveTags();
    // Shadows are the costliest pass; refreshing them every other frame is not noticeable.
    this.tick++;
    this.renderer.shadowMap.needsUpdate = still || this.tick % 2 === 0;
    this.renderer.render(this.scene, this.camera);
  };

  /** Trade resolution, then shadow detail, for frame rate on slower machines. */
  private adapt(raw: number): void {
    if (raw > 0.25) return;
    this.frames++;
    if (raw > 0.036) this.slow++;
    if (this.frames < 90) return;
    const share = this.slow / this.frames;
    this.frames = this.slow = 0;
    const now = this.renderer.getPixelRatio();
    if (share > 0.5 && now > 0.85) this.renderer.setPixelRatio(Math.max(0.85, now * 0.8));
    else if (share > 0.5 && this.sun.shadow.mapSize.x > 1024) { this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    else return;
    this.renderer.setSize(this.size.w, this.size.h);
  }

  private moveCamera(dt: number): void {
    const tw = this.tween;
    if (tw) {
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const e = ease(tw.t), L = MathUtils.lerp;
      // rise slightly mid-flight on long moves
      const lift = Math.sin(Math.PI * e) * Math.min(26, tw.p0.distanceTo(tw.p1) * 0.22);
      this.pose(L(tw.p0.x, tw.p1.x, e), L(tw.p0.z, tw.p1.z, e), L(tw.dist0, tw.dist1, e) + lift, L(tw.az0, tw.az1, e), L(tw.po0, tw.po1, e));
      if (tw.t >= 1) this.tween = null;
    } else if (this.orbiting) {
      const c = this.current();
      this.pose(c.x, c.z, c.dist, c.az + dt * 0.035, c.polar);
    } else {
      this.controls.update();
      const t = this.controls.target;
      const x = MathUtils.clamp(t.x, -78, 78), z = MathUtils.clamp(t.z, -52, 52);
      if (x !== t.x || z !== t.z || t.y !== 0) { this.camera.position.x += x - t.x; this.camera.position.z += z - t.z; this.camera.position.y -= t.y; t.set(x, 0, z); }
    }
    const tx = (this.insets.right - this.insets.left) / 2, ty = (this.insets.bottom - this.insets.top) / 2;
    const k = this.opts.reducedMotion ? 1 : 1 - Math.exp(-dt * 7);
    this.shownInsets.x += (tx - this.shownInsets.x) * k;
    this.shownInsets.y += (ty - this.shownInsets.y) * k;
    this.camera.setViewOffset(this.size.w, this.size.h, this.shownInsets.x, this.shownInsets.y, this.size.w, this.size.h);
  }

  private moveSun(dt: number): void {
    const fixed = { day: 10.5, dusk: 18.6, night: 22.5 };
    if (this.timeMode === 'auto' && !this.opts.reducedMotion) {
      // nights pass three times faster than days
      const night = this.hour > 20 || this.hour < 5.5;
      this.hour = (this.hour + dt * (this.rush > 0 ? 16 : night ? 0.3 : 0.1)) % 24;
      this.shownHour = this.hour;
    } else {
      const goal = this.timeMode === 'auto' ? 10.5 : fixed[this.timeMode];
      const d = MathUtils.euclideanModulo(goal - this.shownHour + 12, 24) - 12;
      this.shownHour = MathUtils.euclideanModulo(this.shownHour + d * (this.opts.reducedMotion ? 1 : 1 - Math.exp(-dt * 2.4)), 24);
      this.hour = this.shownHour;
    }
    const l = lightAt(this.shownHour);
    const a = ((this.shownHour - 6) / 12) * Math.PI;
    const up = Math.max(0.32, Math.sin(a));
    this.sun.position.set(-Math.cos(a) * 105, up * 135, 74);
    if (l.night > 0.6) this.sun.position.set(-60, 120, 60);
    this.sun.color.copy(l.sun); this.sun.intensity = l.sunPower;
    this.hemi.color.copy(l.sky); this.hemi.groundColor.copy(l.ground); this.hemi.intensity = l.hemi;
    this.scene.background = l.back;
    (this.scene.fog as Fog).color.copy(l.back);
    this.glow.emissiveIntensity = l.night * 0.95;
    this.poolMat.opacity = l.night * 0.42;
    this.lightsMat.opacity = l.night * 0.9;
    this.container.dataset.night = l.night > 0.5 ? 'true' : 'false';
  }

  private animateParcels(dt: number): void {
    const step = (v: ParcelView, speed: number) => { v.t = Math.min(1, v.t + dt * speed); };
    for (const v of this.views.values()) {
      if (v.t >= 1) continue;
      step(v, 1.15);
      v.group.visible = v.t > 0;
      v.group.scale.y = v.t > 0 ? Math.max(0.02, easeOutBack(v.t)) : 0.02;
      if (v.t >= 1) v.group.scale.y = 1;
    }
    for (const v of this.dying) { step(v, 2.6); v.group.scale.y = Math.max(0.01, 1 - v.t * v.t); if (v.t >= 1) this.discard(v.group); }
    this.dying = this.dying.filter((v) => v.t < 1);
    for (const p of this.puffs) {
      p.t += dt;
      p.mesh.position.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - dt * 1.6);
      p.mesh.scale.multiplyScalar(1 + dt * 1.1);
      (p.mesh.material as MeshLambertMaterial).opacity = Math.max(0, 0.9 - p.t * 0.75);
      if (p.t > 1.2) { this.scene.remove(p.mesh); (p.mesh.material as MeshLambertMaterial).dispose(); }
    }
    this.puffs = this.puffs.filter((p) => p.t <= 1.2);
    for (const m of this.siteMarks) m.material.opacity = this.opts.reducedMotion ? 1 : 0.65 + Math.sin(this.clock * 4) * 0.35;
    if (this.ring.visible || this.avenueRing.visible) this.ring.material.opacity = this.opts.reducedMotion ? 1 : 0.8 + Math.sin(this.clock * 3.2) * 0.2;
  }

  private dummy = new Object3D();
  private tint = new Color();
  private drawAgents(dt: number): void {
    const o = this.dummy;
    const counts = new Map<VehicleKind, number>();
    let lights = 0;
    o.rotation.set(0, 0, 0);
    for (const v of this.traffic.vehicles) {
      const mesh = this.vehicleMesh.get(v.kind)!;
      const i = counts.get(v.kind) ?? 0;
      counts.set(v.kind, i + 1);
      o.position.set(v.x, 0.05, v.z);
      o.rotation.y = v.ry;
      o.scale.setScalar(v.scale);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, this.tint.set(v.color));
      if (lights < 180) { o.scale.set(v.scale * (v.length / 1.55), v.scale, v.scale); o.updateMatrix(); this.headlights.setMatrixAt(lights++, o.matrix); }
    }
    for (const [k, mesh] of this.vehicleMesh) {
      mesh.count = counts.get(k) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.headlights.count = lights;
    this.headlights.instanceMatrix.needsUpdate = true;

    this.walkers.forEach((w, i) => {
      const dx = w.bx - w.ax, dz = w.bz - w.az, len = Math.hypot(dx, dz) || 1;
      w.t += (w.speed * dt) / len;
      if (w.t > 1 || w.t < 0) { w.speed *= -1; w.t = MathUtils.clamp(w.t, 0, 1); }
      const side = w.off;
      o.position.set(w.ax + dx * w.t - (dz / len) * side, 0.1 + Math.abs(Math.sin(this.clock * 7 + w.phase)) * 0.035 * (dt ? 1 : 0), w.az + dz * w.t + (dx / len) * side);
      o.rotation.y = Math.atan2(-dz * Math.sign(w.speed), dx * Math.sign(w.speed));
      o.scale.setScalar(1.25);
      o.updateMatrix();
      this.people.setMatrixAt(i, o.matrix);
    });
    this.people.instanceMatrix.needsUpdate = true;

    // cyclists circle the campus edge
    const hx = STREET_X[1] - 5.35, hz = STREET_Z[2] - 5.35, per = 4 * (hx + hz);
    this.bikes.count = this.bikers;
    for (let i = 0; i < this.bikers; i++) {
      const way = i % 2 ? 1 : -1;
      let d = MathUtils.euclideanModulo((i / this.bikers) * per + way * this.clock * (dt || !this.opts.reducedMotion ? 3.1 + (i % 5) * 0.25 : 0), per);
      let x: number, z: number, ry: number;
      if (d < 2 * hx) { x = -hx + d; z = -hz; ry = 0; }
      else if ((d -= 2 * hx) < 2 * hz) { x = hx; z = -hz + d; ry = -Math.PI / 2; }
      else if ((d -= 2 * hz) < 2 * hx) { x = hx - d; z = hz; ry = Math.PI; }
      else { d -= 2 * hx; x = -hx; z = hz - d; ry = Math.PI / 2; }
      o.position.set(x, 0.06, z); o.rotation.y = way > 0 ? ry : ry + Math.PI; o.scale.setScalar(1.25); o.updateMatrix();
      this.bikes.setMatrixAt(i, o.matrix);
    }
    this.bikes.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 2; i++) {
      const t = this.opts.reducedMotion ? i * 40 : this.clock * (i ? 0.9 : 1.3) + i * 70;
      const span = SLAB.x1 - SLAB.x0 - 16, u = MathUtils.euclideanModulo(t, span * 2), fwd = u < span;
      const x = SLAB.x0 + 8 + (fwd ? u : span * 2 - u);
      o.position.set(x, -1.12 + Math.sin(this.clock * 1.4 + i) * 0.05, RIVER_Z1 - 4 - i * 3.4); o.rotation.y = fwd ? 0 : Math.PI; o.scale.setScalar(1.3); o.updateMatrix();
      this.boats.setMatrixAt(i, o.matrix);
    }
    this.boats.instanceMatrix.needsUpdate = true;

    for (const s of this.signals) s.mesh.material.color.set(this.traffic.phase(s.node) === s.way ? 0x4fae72 : P.red);
  }

  private proj = new Vector3();
  private moveTags(): void {
    for (const { el, pos } of this.tags.values()) {
      this.proj.copy(pos).project(this.camera);
      const x = (this.proj.x * 0.5 + 0.5) * this.size.w, y = (-this.proj.y * 0.5 + 0.5) * this.size.h;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      el.style.visibility = this.proj.z < 1 ? 'visible' : 'hidden';
    }
  }
}

/** Calm green through amber to red as occupancy passes a comfortable 85%. */
export function pressureColor(ratio: number): number {
  const c = new Color();
  if (ratio < 0.85) c.lerpColors(new Color(0x9cc3b0), new Color(0x5fa37f), ratio / 0.85);
  else c.lerpColors(new Color(0xe0b04f), new Color(0xb93f2e), MathUtils.clamp((ratio - 0.85) / 0.45, 0, 1));
  return c.getHex();
}

function radial(rgb: string): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, `rgba(${rgb},0.9)`); g.addColorStop(0.45, `rgba(${rgb},0.35)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

interface Light { h: number; sun: Color; sunPower: number; sky: Color; ground: Color; hemi: number; back: Color; night: number }
const key = (h: number, sun: number, sunPower: number, sky: number, ground: number, hemi: number, back: number, night: number): Light =>
  ({ h, sun: new Color(sun), sunPower, sky: new Color(sky), ground: new Color(ground), hemi, back: new Color(back), night });
const KEYS: Light[] = [
  key(0, 0x8fb0e6, 0.75, 0x5b78a6, 0x2a3140, 0.95, 0x1b2a38, 1),
  key(5, 0x8fb0e6, 0.75, 0x5b78a6, 0x2a3140, 0.95, 0x1b2a38, 1),
  key(6.4, 0xffb98a, 1.5, 0xd9c6d6, 0x8b7a6b, 1.25, 0xe6d3c6, 0.35),
  key(8, 0xffe6c4, 2.3, 0xffffff, 0xcbb894, 1.45, 0xf4eee3, 0),
  key(12, 0xfff6e6, 2.5, 0xffffff, 0xcbb894, 1.55, 0xf5f0e7, 0),
  key(16.5, 0xffe3b8, 2.4, 0xfff6ea, 0xc9b08a, 1.4, 0xf5ecdf, 0),
  key(18.6, 0xffc391, 1.55, 0xf0dcd8, 0xa89488, 1.45, 0xeed8c4, 0.45),
  key(20, 0x9fb0dd, 0.9, 0x7485ae, 0x3a3f4c, 1, 0x3a4a5e, 0.95),
  key(24, 0x8fb0e6, 0.75, 0x5b78a6, 0x2a3140, 0.95, 0x1b2a38, 1),
];
const mix: Light = key(0, 0, 0, 0, 0, 0, 0, 0);
function lightAt(h: number): Light {
  const i = Math.max(1, KEYS.findIndex((k) => k.h >= h));
  const a = KEYS[i - 1], b = KEYS[i], t = (h - a.h) / (b.h - a.h || 1);
  mix.sun.lerpColors(a.sun, b.sun, t); mix.sky.lerpColors(a.sky, b.sky, t); mix.ground.lerpColors(a.ground, b.ground, t); mix.back.lerpColors(a.back, b.back, t);
  mix.sunPower = MathUtils.lerp(a.sunPower, b.sunPower, t); mix.hemi = MathUtils.lerp(a.hemi, b.hemi, t); mix.night = MathUtils.lerp(a.night, b.night, t);
  return mix;
}
