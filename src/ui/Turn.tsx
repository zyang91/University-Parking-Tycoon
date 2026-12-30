/** The turn loop: agenda and timeline, the briefing, events and the five-year report. */
import { ArrowRight, X } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import {
  capacity, congestion, ERAS, eraFor, forecast, getBriefing, getEvent, getPolicy, MAX_ACTIONS_PER_TURN, parseAction, quoteAction, STAKEHOLDER_INFO, STAKEHOLDERS, standing, turnLength,
  type GameState, type Snapshot,
} from '../engine';
import { useI18n } from '../i18n/I18nContext';
import { parcelTarget } from '../world/targets';
import type { Desk } from './bits';
import { Bridge } from './Drawer';
import { eventPlace, targetName } from './places';

export function Timeline({ desk, busy, onAdvance, onHistory }: { desk: Desk; busy: boolean; onAdvance: () => void; onHistory: () => void }) {
  const { t, tx, money } = useI18n();
  const { game: g, agenda } = desk;
  const span = g.endYear - g.startYear;
  const at = (y: number) => `${((y - g.startYear) / span) * 100}%`;
  const next = g.year + turnLength(g.year, g.endYear);
  const ahead = useMemo(() => (g.phase === 'briefing' ? forecast(g, agenda) : null), [g, agenda]);
  const eras = ERAS.map((e) => ({ e, a: Math.max(g.startYear, e.start), b: Math.min(g.endYear, e.id === 'modern' ? g.endYear : e.end + 1) })).filter((x) => x.b > x.a);
  const spend = agenda.reduce((sum, a) => sum + (quoteAction(g, a)?.cost ?? 0), 0);
  const pc = agenda.reduce((sum, a) => sum + (quoteAction(g, a)?.approval.capital ?? 0), 0);

  return (
    <section className="timeline" aria-label={t('Timeline and agenda', '时间线与议程')}>
      <button type="button" className="track" onClick={onHistory} aria-label={t(`Year ${g.year}. Open the history of your decisions.`, `${g.year}年。打开决策历史。`)}>
        <span className="line">
          <i className="done" style={{ width: at(g.year) }} />
          {eras.map(({ e, a }) => a > g.startYear && <i key={e.id} className="era" style={{ left: at(a) }} />)}
          {g.history.map((h) => <i key={h.year} className={`turn${h.actions.length ? ' acted' : ''}`} style={{ left: at(h.year) }} />)}
          <i className="now" style={{ left: at(g.year) }} />
        </span>
        <span className="ends num"><span>{g.startYear}</span><span>{tx(eraFor(g.year).name)}</span><span>{g.endYear}</span></span>
      </button>

      <div className="agenda">
        {g.phase === 'briefing' ? (
          <>
            <ul>
              {agenda.map((a) => {
                const { id, arg } = parseAction(a);
                const place = arg !== undefined && id !== 'set_permits' ? targetName(g, parcelTarget(Number(arg))) : null;
                return (
                  <li key={a}>
                    <span><strong>{tx(getPolicy(a)!.name)}</strong>{place && <small>{tx(place)}</small>}</span>
                    <button type="button" onClick={() => desk.remove(a)} aria-label={t(`Remove ${getPolicy(a)!.name.en}`, `移除${getPolicy(a)!.name.zh}`)}><X size={14} aria-hidden /></button>
                  </li>
                );
              })}
              {Array.from({ length: MAX_ACTIONS_PER_TURN - agenda.length }, (_, i) => <li key={i} className="empty">{i === 0 && agenda.length === 0 ? t('Your agenda is empty', '议程为空') : ''}</li>)}
            </ul>
            <p className="forecast num">
              {agenda.length > 0 && <span>{t(`Spends ${money(spend)} and ${pc} political capital.`, `将花费${money(spend)}和${pc}点政治资本。`)} </span>}
              {ahead && t(
                `By ${next}: ${money(ahead.cash)} in reserve, demand at ${Math.round((100 * ahead.demand) / Math.max(1, capacity(ahead)))}% of spaces, congestion ${congestion(ahead)}, barring surprises.`,
                `到${next}年：储备${money(ahead.cash)}，需求为车位的${Math.round((100 * ahead.demand) / Math.max(1, capacity(ahead)))}%，拥堵${congestion(ahead)}（不计突发事件）。`,
              )}
            </p>
          </>
        ) : (
          <p className="status">{busy ? t('Five years go by.', '五年过去了。') : g.phase === 'event' ? t('Something needs your answer before time moves on.', '在时间继续之前，有件事需要你答复。') : g.phase === 'report' ? t('The term is over. Read what changed.', '本任期已结束。看看发生了什么变化。') : t('Your tenure is complete.', '你的任期已圆满结束。')}</p>
        )}
      </div>
      {g.phase !== 'event' && (
        <button type="button" className="advance" disabled={busy} onClick={onAdvance}>
          {g.phase === 'ended' ? t('See evaluation', '查看评估') : g.phase === 'report' ? (g.year >= g.endYear ? t('Finish', '完成') : t('Next term', '下一任期')) : t(`Advance to ${next}`, `推进到${next}年`)}
          <ArrowRight size={18} aria-hidden />
        </button>
      )}
    </section>
  );
}

export function BriefingNote({ g, onClose }: { g: GameState; onClose: () => void }) {
  const { t, tx } = useI18n();
  const b = getBriefing(g);
  return (
    <aside className="briefing" aria-label={t('Briefing', '简报')}>
      <div>
        <p><strong>{tx(b.crisis.title)}.</strong> {tx(b.crisis.text)}</p>
        <p className="quiet">“{tx(b.message)}” <span>{tx(b.president)}</span></p>
      </div>
      <button type="button" className="icon" onClick={onClose} aria-label={t('Dismiss', '关闭')}><X size={18} aria-hidden /></button>
    </aside>
  );
}

export function EventPanel({ g, onChoose }: { g: GameState; onChoose: (i: number) => void }) {
  const { t, tx } = useI18n();
  const ev = g.pendingEventId ? getEvent(g.pendingEventId) : undefined;
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), [g.pendingEventId]);
  return (
    <section className="panel side event" aria-labelledby="event-title">
      <div className="panel-body">
        <p className="quiet">{ev ? tx(targetName(g, eventPlace(g, ev.id))) : tx(eraFor(g.year).name)}, <span className="num">{g.year}</span></p>
        <h2 id="event-title" ref={ref} tabIndex={-1}>{ev ? tx(ev.title) : t('A quiet stretch', '平静的几年')}</h2>
        <p>{ev ? tx(ev.description(g)) : t('No emergencies. The Board assumes someone is hiding something.', '没有突发事件。校董会认为一定有人在隐瞒什么。')}</p>
        {g.turnNotes.map((n, i) => <p key={i} className="note">{tx(n)}</p>)}
        <div className="choices">
          {ev ? ev.choices.map((c, i) => {
            const reason = c.unavailable?.(g);
            return (
              <button key={i} type="button" disabled={!!reason} onClick={() => onChoose(i)}>
                <strong>{tx(c.label)}</strong>
                <span>{reason ? tx(reason) : tx(typeof c.detail === 'function' ? c.detail(g) : c.detail)}</span>
              </button>
            );
          }) : <button type="button" onClick={() => onChoose(0)}><strong>{t('Carry on', '继续')}</strong></button>}
        </div>
      </div>
    </section>
  );
}

type Row = { key: keyof Snapshot; en: string; zh: string; kind?: 'money' | 'price' | 'pct'; good?: 1 | -1 };
const ROWS: Row[] = [
  { key: 'capacity', en: 'Parking spaces', zh: '车位' },
  { key: 'demand', en: 'Cars arriving', zh: '到校车辆' },
  { key: 'price', en: 'Permit price', zh: '停车证价格', kind: 'price' },
  { key: 'driveShare', en: 'Drive to campus', zh: '驾车比例', kind: 'pct', good: -1 },
  { key: 'congestion', en: 'Congestion', zh: '拥堵指数', good: -1 },
  { key: 'spillover', en: 'Cars on Elm Street', zh: '榆树街上的车', good: -1 },
  { key: 'netRevenue', en: 'Annual result', zh: '年度结果', kind: 'money', good: 1 },
  { key: 'debt', en: 'Debt', zh: '债务', kind: 'money', good: -1 },
  { key: 'sustainability', en: 'Sustainability', zh: '可持续性', good: 1 },
  { key: 'politicalCapital', en: 'Political capital', zh: '政治资本', good: 1 },
];

export function Report({ g }: { g: GameState }) {
  const { t, tx, money } = useI18n();
  const r = g.lastReport;
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), [r?.year]);
  if (!r) return null;
  const fmt = (row: Row, n: number) => (row.kind === 'money' ? money(n) : row.kind === 'price' ? `$${n}` : row.kind === 'pct' ? `${n}%` : n.toLocaleString());
  const rows = ROWS.filter((x) => r.before[x.key] !== r.after[x.key]);
  const moved = r.reactions.filter((x) => Math.abs(x.to - x.from) >= 1);
  return (
    <section className="panel side report" aria-labelledby="report-title">
      <div className="panel-body">
        <p className="quiet num">{t(`${r.year} to ${r.endYear}`, `${r.year}至${r.endYear}年`)}</p>
        <h2 id="report-title" ref={ref} tabIndex={-1}>{t('What changed', '发生了什么')}</h2>
        <p className="story">{tx(r.historyText).replace(/^\d{4}\D{1,3}\d{4}\s*年?\s*[—:：-]*\s*/, '')}</p>
        {r.notes.length > 0 && <ul className="plain">{r.notes.map((n, i) => <li key={i}>{tx(n)}</li>)}</ul>}
        <h3>{t('Campus', '校园')}</h3>
        <table className="changes num">
          <tbody>
            {rows.map((row) => {
              const a = r.before[row.key], b = r.after[row.key];
              const tone = row.good ? ((b - a) * row.good > 0 ? 'good' : 'bad') : '';
              return <tr key={row.key}><th scope="row">{t(row.en, row.zh)}</th><td>{fmt(row, a)}</td><td aria-hidden><ArrowRight size={13} /></td><td className={tone}>{fmt(row, b)}</td></tr>;
            })}
          </tbody>
        </table>
        <h3>{t('Reactions', '各方反应')}</h3>
        <ul className="reactions">
          {(moved.length ? moved : STAKEHOLDERS.map((who) => ({ who, from: standing(g, who), to: standing(g, who), reason: null }))).map((x) => (
            <li key={x.who}>
              <span>{tx(STAKEHOLDER_INFO[x.who].name)}{x.reason && <small>{tx(x.reason)}</small>}</span>
              <span className={`num ${x.to > x.from ? 'good' : x.to < x.from ? 'bad' : ''}`}>{Math.round(x.from)} <ArrowRight size={13} aria-label={t('to', '至')} /> {Math.round(x.to)}</span>
            </li>
          ))}
        </ul>
        <h3>{t('Reserves', '储备金')}</h3>
        <Bridge g={g} />
      </div>
    </section>
  );
}
