import { BookOpen, Building2, Bus, CircleParking, Landmark, Layers, List, Minus, Moon, Plus, RotateCcw, RotateCw, Settings as Gear, Sun, SunMoon, Sunset, Users, House } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  browserStorage, capacity, congestion, createInitialState, eraFor, getEvent, getPolicy, loadGame, makePledge, nextTurn, parseAction, resolveEvent, saveGame,
  siteOptions, submitPolicies, type GameState, type LoadResult, type ScenarioId,
} from './engine';
import { useI18n } from './i18n/I18nContext';
import type { Desk } from './ui/bits';
import CampusCanvas, { type Tag } from './ui/CampusCanvas';
import Drawer, { SECTION_NAMES, type Section } from './ui/Drawer';
import Ending from './ui/Ending';
import Library, { type Page } from './ui/Library';
import { eventPlace, targetName, TYPE_NAMES } from './ui/places';
import Selection from './ui/Selection';
import Settings from './ui/Settings';
import Title from './ui/Title';
import { BriefingNote, EventPanel, Report, Timeline } from './ui/Turn';
import { hex, LAND_COLORS, parcelTarget, targetParcel, type Lens, type Target, type TimeMode } from './world/targets';
import type { World } from './world/World';

const MOTION_KEY = 'university-parking-tycoon:motion';
const randomSeed = () => String(Math.floor(Math.random() * 900000) + 100000);
const toSeed = (s: string) => (/^\d+$/.test(s) ? Number(s) : s || 'westbridge');
const readSave = (): LoadResult => {
  const st = browserStorage();
  return st ? loadGame(st) : { ok: false, reason: 'none', message: '' };
};

function useMedia(query: string): boolean {
  const [on, set] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const f = () => set(m.matches);
    m.addEventListener('change', f);
    f();
    return () => m.removeEventListener('change', f);
  }, [query]);
  return on;
}

const ICONS = { parking: CircleParking, mobility: Bus, development: Building2, finance: Landmark, people: Users, places: List };
const SECTIONS = Object.keys(ICONS) as Section[];

export default function App() {
  const { t, tx, money } = useI18n();
  const [game, setGame] = useState<GameState | null>(null);
  const [save, setSave] = useState<LoadResult>(readSave);
  const [scenario, setScenario] = useState<ScenarioId>('postwar');
  const [seed, setSeed] = useState(randomSeed);
  const [agenda, setAgenda] = useState<string[]>([]);
  const [selected, setSelected] = useState<Target | null>(null);
  const [hovered, setHovered] = useState<Target | null>(null);
  const [drawer, setDrawer] = useState<Section | null>(null);
  const [siting, setSiting] = useState<string | null>(null);
  /** Project the player was siting when they picked the current parcel. */
  const [intent, setIntent] = useState<string | null>(null);
  const [briefing, setBriefing] = useState(true);
  const [page, setPage] = useState<Page | null>(null);
  const [settings, setSettings] = useState(false);
  const [ending, setEnding] = useState(false);
  const [lens, setLens] = useState<Lens>('none');
  const [time, setTime] = useState<TimeMode>('auto');
  const [lapse, setLapse] = useState<{ from: number; to: number; year: number } | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const world = useRef<World | null>(null);

  const small = useMedia('(max-width: 820px)');
  const systemReduced = useMedia('(prefers-reduced-motion: reduce)');
  const [motionPref, setMotionPref] = useState<boolean | null>(() => {
    try { const v = localStorage.getItem(MOTION_KEY); return v === null ? null : v === 'reduce'; } catch { return null; }
  });
  const reduced = motionPref ?? systemReduced;
  useEffect(() => { document.documentElement.dataset.motion = reduced ? 'reduce' : 'full'; }, [reduced]);

  // The title screen shows the campus of whichever scenario is highlighted.
  const preview = useMemo(() => createInitialState(1, scenario), [scenario]);
  const shown = game ?? preview;

  useEffect(() => {
    if (!game) return;
    const st = browserStorage();
    setSaveFailed(!st || !saveGame(st, game));
  }, [game]);

  const open = (s: GameState) => {
    setGame(s);
    setAgenda([]); setSelected(null); setDrawer(null); setSiting(null); setLapse(null); setPage(null); setSettings(false);
    setBriefing(true);
    setEnding(s.phase === 'ended');
    world.current?.home();
  };
  const begin = (sd: string | number, sc: ScenarioId) => open(createInitialState(sd, sc));
  const leave = () => {
    setSave(readSave());
    setGame(null); setSettings(false); setEnding(false); setSelected(null); setDrawer(null); setSiting(null); setLapse(null); setLens('none');
    setSeed(randomSeed());
    world.current?.home();
  };

  const add = useCallback((a: string) => setAgenda((x) => (x.includes(a) ? x : [...x, a])), []);
  const remove = useCallback((a: string) => setAgenda((x) => x.filter((y) => y !== a)), []);

  const select = useCallback((target: Target | null) => {
    setHovered(null);
    setIntent(null);
    if (siting && target && game) {
      const id = targetParcel(target);
      const p = getPolicy(siting)!;
      if (id !== null && siteOptions(game, p).includes(id)) {
        // Open the parcel rather than queueing outright, so cost and vote are visible before committing.
        setIntent(siting);
        setSiting(null);
      }
    }
    setSelected(target);
    if (target && small) setDrawer(null);
  }, [siting, game, small]);

  const pickSite = useCallback((id: string | null) => {
    setSiting(id);
    if (id) { setSelected(null); setDrawer(null); world.current?.home(); }
  }, []);

  const choose = useCallback((i: number) => {
    if (!game || game.phase !== 'event') return;
    const ev = game.pendingEventId ? getEvent(game.pendingEventId) : undefined;
    if (ev ? i >= ev.choices.length || !!ev.choices[i].unavailable?.(game) : i > 0) return;
    const next = resolveEvent(game, i);
    setGame(next);
    setSelected(null);
    if (reduced) return;
    world.current?.home();
    world.current?.timelapse(3);
    setLapse({ from: game.year, to: next.year, year: game.year });
  }, [game, reduced]);

  // Let the years run on the campus before the report opens.
  const running = lapse !== null;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setLapse((l) => (!l || l.year >= l.to ? null : { ...l, year: l.year + 1 })), 560);
    return () => window.clearInterval(id);
  }, [running]);

  const advance = () => {
    if (!game || lapse) return;
    if (game.phase === 'briefing') {
      const next = submitPolicies(game, agenda);
      setGame(next); setAgenda([]); setSiting(null); setDrawer(null); setBriefing(false);
      setSelected(next.pendingEventId ? eventPlace(next, next.pendingEventId) : null);
    } else if (game.phase === 'report') {
      const next = nextTurn(game);
      setGame(next);
      setBriefing(true);
      if (next.phase === 'ended') { setEnding(true); world.current?.home(); }
    } else if (game.phase === 'ended') setEnding(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (!game || e.metaKey || e.ctrlKey || e.altKey || page || settings || ending || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const w = world.current;
      const k = e.key.toLowerCase();
      const n = Number(e.key);
      if (n >= 1 && n <= 3) return choose(n - 1);
      if (k === 'escape') { if (siting) setSiting(null); else if (selected && game.phase !== 'event') setSelected(null); else setDrawer(null); return; }
      const inPanel = !!el.closest('.panel');
      if (k === 'arrowleft' && !inPanel) w?.pan(-1, 0);
      else if (k === 'arrowright' && !inPanel) w?.pan(1, 0);
      else if (k === 'arrowup' && !inPanel) w?.pan(0, -1);
      else if (k === 'arrowdown' && !inPanel) w?.pan(0, 1);
      else if (k === 'q') w?.rotate(-0.5);
      else if (k === 'e') w?.rotate(0.5);
      else if (k === '+' || k === '=') w?.zoom(0.8);
      else if (k === '-') w?.zoom(1.25);
      else if (k === 'h') w?.home();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, choose, page, settings, ending, siting, selected]);

  const tags = useMemo<Tag[]>(() => {
    if (!game) return [];
    const out: Tag[] = [];
    for (const a of agenda) {
      const { id, arg } = parseAction(a);
      if (arg !== undefined && id !== 'set_permits') out.push({ key: `plan${arg}`, target: parcelTarget(Number(arg)), text: tx(getPolicy(a)!.name), kind: 'plan' });
    }
    if (game.phase === 'event' && game.pendingEventId) out.push({ key: 'event', target: eventPlace(game, game.pendingEventId), text: tx(getEvent(game.pendingEventId)!.title), kind: 'event' });
    const name = hovered ?? (game.phase === 'briefing' || game.phase === 'ended' ? selected : null);
    if (name && !out.some((x) => x.target === name)) out.push({ key: 'name', target: name, text: tx(targetName(game, name)), kind: 'hover' });
    return out;
  }, [game, agenda, hovered, selected, tx]);

  const busy = lapse !== null;
  const side = !game || busy ? null : game.phase === 'event' ? 'event' : game.phase === 'report' && !selected ? 'report' : selected ? 'selection' : null;
  const sheet = small && (side !== null || drawer !== null);
  const insets = !game
    ? small ? { left: 0, right: 0, top: 0, bottom: Math.round(window.innerHeight * 0.55) } : { left: 440, right: 0, top: 0, bottom: 0 }
    : small
      ? { left: 0, right: 0, top: 60, bottom: sheet ? Math.round(window.innerHeight * 0.56) : 150 }
      : { left: drawer ? 470 : 80, right: side ? 390 : 0, top: 64, bottom: 110 };

  const desk: Desk | null = game && { game, agenda, add, remove, select, siting, pickSite, pledge: (who) => setGame(makePledge(game, who)) };
  const occupancy = game ? Math.round((100 * game.demand) / Math.max(1, capacity(game))) : 0;
  const net = game?.lastFinancials?.net;
  const stats: [Section, string, string, boolean][] = game ? [
    ['finance', t('Reserves', '储备金'), money(game.cash), game.cash < 0],
    ['finance', t('Per year', '年度结果'), net === undefined ? t('n/a', '暂无') : money(net), (net ?? 0) < 0],
    ['parking', t('Demand', '停车需求'), small ? `${occupancy}%` : t(`${occupancy}% of spaces`, `车位的${occupancy}%`), occupancy > 100],
    ['mobility', t('Congestion', '拥堵'), String(congestion(game)), congestion(game) > 65],
    ['people', t('Political capital', '政治资本'), String(Math.round(game.politicalCapital)), game.politicalCapital < 15],
  ] : [];
  const TIMES: [TimeMode, typeof Sun, string][] = [['auto', SunMoon, t('Day cycle', '昼夜循环')], ['day', Sun, t('Day', '白天')], ['dusk', Sunset, t('Dusk', '黄昏')], ['night', Moon, t('Night', '夜晚')]];
  const timeNow = TIMES.findIndex(([k]) => k === time);
  const TimeIcon = TIMES[timeNow][1];
  const LENSES: [Lens, string][] = [['none', t('Campus', '校园')], ['land', t('Land use', '土地用途')], ['parking', t('Parking pressure', '停车压力')]];

  return (
    <div className={`app${game ? '' : ' at-title'}${small ? ' small' : ''}${sheet ? ' sheet-open' : ''}`}>
      <CampusCanvas state={shown} selected={selected} lens={lens} time={game ? time : 'auto'} reducedMotion={reduced} orbiting={!game} insets={insets}
        sites={game && siting ? siteOptions(game, getPolicy(siting)!) : []} tags={tags}
        onSelect={(x) => { if (game && game.phase !== 'event' && !busy) select(x); }}
        onHover={(x) => { if (game && !busy) setHovered(x); }}
        onReady={(w) => { world.current = w; if (import.meta.env.DEV) (window as unknown as { campus: unknown }).campus = w; }} />

      {!game && (
        <Title save={save} scenario={scenario} setScenario={setScenario} seed={seed} setSeed={setSeed}
          onStart={() => begin(toSeed(seed), scenario)} onContinue={() => { if (save.ok) open(save.state); }} onHelp={() => setPage('help')} onSettings={() => setSettings(true)} />
      )}

      {game && desk && (
        <>
          <header className="top">
            <div className="year" aria-live="polite">
              <strong className="num">{lapse ? lapse.year : game.year}</strong>
              <span>{tx(eraFor(lapse ? lapse.year : game.year).name)}</span>
            </div>
            <div className="stats">
              {stats.map(([to, label, value, warn]) => (
                <button key={label} type="button" onClick={() => { setDrawer(to); if (small) setSelected(null); }}><span>{label}</span><strong className={`num${warn ? ' bad' : ''}`}>{value}</strong></button>
              ))}
            </div>
            <div className="top-actions">
              <button type="button" className="icon" onClick={() => setPage('trends')} aria-label={t('Records and help', '资料与帮助')} title={t('Records and help', '资料与帮助')}><BookOpen size={19} aria-hidden /></button>
              <button type="button" className="icon" onClick={() => setSettings(true)} aria-label={t('Settings', '设置')} title={t('Settings', '设置')}><Gear size={19} aria-hidden /></button>
            </div>
          </header>

          <nav className="rail" aria-label={t('Management', '管理')}>
            {SECTIONS.map((s) => {
              const Icon = ICONS[s];
              return <button key={s} type="button" aria-pressed={drawer === s} onClick={() => { setDrawer(drawer === s ? null : s); setSiting(null); if (small && game.phase !== 'event') setSelected(null); }}><Icon size={20} strokeWidth={1.75} aria-hidden /><span>{tx(SECTION_NAMES[s])}</span></button>;
            })}
          </nav>

          {drawer && <Drawer section={drawer} desk={desk} onClose={() => setDrawer(null)} onRecords={() => setPage('trends')} />}

          {!(small && drawer) && side === 'event' && <EventPanel g={game} onChoose={choose} />}
          {!(small && drawer) && side === 'report' && <Report g={game} />}
          {!(small && drawer) && side === 'selection' && <Selection key={selected} desk={desk} target={selected!} first={intent} onClose={() => setSelected(null)} />}

          {siting ? (
            <div className="briefing siting" role="status">
              <p><strong>{tx(getPolicy(siting)!.name)}.</strong> {t('Choose one of the outlined sites.', '请选择一个描边的地块。')}</p>
              <ul>{siteOptions(game, getPolicy(siting)!).map((id) => (
                <li key={id}><button type="button" onMouseEnter={() => setHovered(parcelTarget(id))} onMouseLeave={() => setHovered(null)} onFocus={() => setHovered(parcelTarget(id))} onBlur={() => setHovered(null)}
                  onClick={() => select(parcelTarget(id))}>{tx(targetName(game, parcelTarget(id)))}</button></li>
              ))}</ul>
              <button type="button" className="btn" onClick={() => setSiting(null)}>{t('Cancel', '取消')}</button>
            </div>
          ) : briefing && game.phase === 'briefing' && !selected && !sheet && <BriefingNote g={game} onClose={() => setBriefing(false)} />}

          <div className="view" role="group" aria-label={t('View', '视图')}>
            <div className="lens">
              <button type="button" className="icon" aria-label={t(`Map view: ${LENSES.find(([k]) => k === lens)![1]}`, `地图视图：${LENSES.find(([k]) => k === lens)![1]}`)} title={t('Change map view', '切换地图视图')}
                onClick={() => setLens(LENSES[(LENSES.findIndex(([k]) => k === lens) + 1) % LENSES.length][0])}><Layers size={18} aria-hidden /></button>
              <button type="button" className="icon" aria-label={t(`Light: ${TIMES[timeNow][2]}`, `光照：${TIMES[timeNow][2]}`)} title={TIMES[timeNow][2]} onClick={() => setTime(TIMES[(timeNow + 1) % TIMES.length][0])}><TimeIcon size={18} aria-hidden /></button>
            </div>
            <div className="cam">
              <button type="button" className="icon" onClick={() => world.current?.zoom(0.75)} aria-label={t('Zoom in', '放大')}><Plus size={18} aria-hidden /></button>
              <button type="button" className="icon" onClick={() => world.current?.zoom(1.33)} aria-label={t('Zoom out', '缩小')}><Minus size={18} aria-hidden /></button>
              <button type="button" className="icon" onClick={() => world.current?.rotate(-0.6)} aria-label={t('Turn left', '向左旋转')}><RotateCcw size={17} aria-hidden /></button>
              <button type="button" className="icon" onClick={() => world.current?.rotate(0.6)} aria-label={t('Turn right', '向右旋转')}><RotateCw size={17} aria-hidden /></button>
              <button type="button" className="icon" onClick={() => world.current?.home()} aria-label={t('Whole campus', '全景')}><House size={18} aria-hidden /></button>
            </div>
          </div>

          {lens !== 'none' && (
            <div className="key" role="status">
              <strong>{LENSES.find(([k]) => k === lens)![1]}</strong>
              {lens === 'land'
                ? (['academic', 'housing', 'hospital', 'garage', 'lot', 'green', 'vacant'] as const).map((k) => <span key={k}><i style={{ background: hex(LAND_COLORS[k]) }} />{tx(TYPE_NAMES[k])}</span>)
                : <span><i className="ramp" />{t(`Room to spare to overfull. Demand is ${occupancy}% of spaces.`, `从宽松到爆满。目前需求为车位的${occupancy}%。`)}</span>}
            </div>
          )}

          <Timeline desk={desk} busy={busy} onAdvance={advance} onHistory={() => setPage('history')} />
          {saveFailed && <p className="toast" role="alert">{t('This browser is not saving your game. Export it from Settings to keep it.', '浏览器未能保存游戏。请在设置中导出存档。')}</p>}
        </>
      )}

      {page && <Library game={game} page={page} setPage={setPage} onClose={() => setPage(null)} />}
      {settings && <Settings game={game} reducedMotion={reduced} setReducedMotion={(v) => { setMotionPref(v); try { localStorage.setItem(MOTION_KEY, v ? 'reduce' : 'full'); } catch { /* not persisted */ } }} onImport={open} onLeave={leave} onClose={() => setSettings(false)} />}
      {ending && game?.phase === 'ended' && !busy && <Ending g={game} onReplay={() => begin(game.seed, game.scenario)} onNew={leave} onClose={() => setEnding(false)} />}
    </div>
  );
}
