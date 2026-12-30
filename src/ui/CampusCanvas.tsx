import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../engine';
import { useI18n } from '../i18n/I18nContext';
import type { Lens, Target, TimeMode } from '../world/targets';
import type { World } from '../world/World';

export interface Tag { key: string; target: Target; text: string; kind: 'hover' | 'plan' | 'event' }

interface Props {
  state: GameState;
  selected: Target | null;
  lens: Lens;
  time: TimeMode;
  reducedMotion: boolean;
  orbiting: boolean;
  insets: { left: number; right: number; top: number; bottom: number };
  sites: number[];
  tags: Tag[];
  onSelect: (t: Target | null) => void;
  onHover: (t: Target | null) => void;
  onReady: (w: World | null) => void;
}

/** Mounts the 3D campus and keeps it in step with React state. */
export default function CampusCanvas(p: Props) {
  const { t } = useI18n();
  const host = useRef<HTMLDivElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [failed, setFailed] = useState(false);
  const live = useRef(p);
  live.current = p;

  useEffect(() => {
    let w: World | null = null;
    let gone = false;
    import('../world/World')
      .then(({ World: Ctor }) => {
        if (gone || !host.current) return;
        w = new Ctor(host.current, {
          reducedMotion: live.current.reducedMotion,
          onSelect: (x) => live.current.onSelect(x),
          onHover: (x) => live.current.onHover(x),
        });
        w.update(live.current.state);
        setWorld(w);
        live.current.onReady(w);
      })
      .catch((e) => { console.error('3D campus unavailable', e); setFailed(true); });
    return () => {
      gone = true;
      live.current.onReady(null);
      w?.dispose();
      setWorld(null);
    };
  }, []);

  useEffect(() => { world?.update(p.state); }, [world, p.state]);
  useEffect(() => { world?.select(p.selected); }, [world, p.selected]);
  useEffect(() => { world?.setLens(p.lens); }, [world, p.lens]);
  useEffect(() => { world?.setTime(p.time); }, [world, p.time]);
  useEffect(() => { world?.setReducedMotion(p.reducedMotion); }, [world, p.reducedMotion]);
  useEffect(() => { world?.setOrbiting(p.orbiting); }, [world, p.orbiting]);
  const { left, right, top, bottom } = p.insets;
  useEffect(() => { world?.setInsets({ left, right, top, bottom }); }, [world, left, right, top, bottom]);
  const siteKey = p.sites.join();
  useEffect(() => { world?.setSites(siteKey ? siteKey.split(',').map(Number) : []); }, [world, siteKey]);

  // Labels live in the DOM so they stay crisp and use the interface type.
  const shown = useRef(new Set<string>());
  const tagKey = JSON.stringify(p.tags);
  useEffect(() => {
    if (!world) { shown.current.clear(); return; }
    const tags = JSON.parse(tagKey) as Tag[];
    for (const key of shown.current) world.setTag(key, null);
    shown.current = new Set(tags.map((x) => x.key));
    for (const x of tags) {
      const el = document.createElement('div');
      el.className = `tag tag-${x.kind}`;
      const s = document.createElement('span');
      s.textContent = x.text;
      el.appendChild(s);
      world.setTag(x.key, x.target, el);
    }
  }, [world, tagKey, p.state]);

  return (
    <div ref={host} className="campus" role="img" aria-label={t('Three-dimensional model of the campus. Every place is also listed under Places.', '校园三维模型。所有地点也可在“地点”列表中找到。')}>
      {failed && <p className="campus-failed">{t('This browser could not start 3D graphics. Use Places in the menu to manage the campus.', '浏览器无法启动三维图形。请使用菜单中的“地点”来管理校园。')}</p>}
    </div>
  );
}
