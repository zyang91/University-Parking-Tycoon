import { ChevronDown, Check, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  BODIES, formatAction, isEraAvailable, policyBlocker, quoteAction, STAKEHOLDER_INFO, type Approval, type GameState, type PolicyDef,
} from '../engine';
import { useI18n } from '../i18n/I18nContext';
import type { Target } from '../world/targets';

/** What every panel needs to read the game and act on it. */
export interface Desk {
  game: GameState;
  agenda: string[];
  add: (action: string) => void;
  remove: (action: string) => void;
  select: (t: Target | null) => void;
  /** Start picking a site on the campus for a project. */
  siting: string | null;
  pickSite: (policyId: string | null) => void;
  pledge: (who: import('../engine').StakeholderId) => void;
}

export const canPropose = (g: GameState) => g.phase === 'briefing';

export function Fact({ label, children, tone }: { label: string; children: ReactNode; tone?: 'bad' | 'good' }) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd className={tone}>{children}</dd>
    </div>
  );
}

export function Meter({ value, mark, tone, label }: { value: number; mark?: number; tone?: string; label: string }) {
  return (
    <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} aria-label={label}>
      <i style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: tone }} />
      {mark !== undefined && <b style={{ left: `${Math.max(0, Math.min(100, mark))}%` }} />}
    </div>
  );
}

export const moodTone = (v: number) => (v < 35 ? 'var(--bad)' : v < 50 ? 'var(--warn)' : 'var(--ink)');

export function Vote({ approval, concession, onConcession }: { approval: Approval; concession: boolean; onConcession: (v: boolean) => void }) {
  const { t, tx } = useI18n();
  const body = BODIES[approval.body];
  const supporters = approval.stances.filter((s) => s.value > 0);
  const critics = approval.stances.filter((s) => s.value < 0);
  const names = (xs: typeof supporters) => xs.map((x) => tx(STAKEHOLDER_INFO[x.who].name)).join(t(', ', '、'));
  return (
    <div className="vote">
      {approval.body !== 'office' ? (
        <>
          <div className="vote-line">
            <span>{tx(body.name)}</span>
            <strong className={approval.passes ? '' : 'bad'}>
              {approval.dead ? t('Will not hear it', '拒绝受理') : approval.passes ? t(`${approval.score}% in favor`, `${approval.score}%赞成`) : t(`${approval.score}% in favor, needs 50%`, `${approval.score}%赞成，需要50%`)}
            </strong>
          </div>
          <Meter value={approval.score} mark={50} tone={approval.passes ? 'var(--accent)' : 'var(--bad)'} label={tx(body.name)} />
        </>
      ) : (
        <p className="quiet">{t('Within your own authority. No vote needed.', '在你的职权范围内，无需表决。')}</p>
      )}
      {supporters.length > 0 && <p><span className="quiet">{t('For', '支持')}</span> {names(supporters)}</p>}
      {critics.length > 0 && <p><span className="quiet">{t('Against', '反对')}</span> {names(critics)}</p>}
      {approval.lobbying > 0 && !approval.dead && (
        <p>{t(`Winning the missing votes takes ${approval.lobbying} extra political capital.`, `争取不足的票数需额外花费${approval.lobbying}点政治资本。`)}</p>
      )}
      {approval.body !== 'office' && (
        <label className="check">
          <input type="checkbox" checked={concession} onChange={(e) => onConcession(e.target.checked)} />
          <span>{tx(body.concession)}<small>{tx(body.concessionNote)}</small></span>
        </label>
      )}
    </div>
  );
}

/** One policy the player can put on the agenda, with its price in money and politics. */
export function Proposal({ desk, policy, arg, label, startOpen = false }: { desk: Desk; policy: PolicyDef; arg?: string; label?: string; startOpen?: boolean }) {
  const { t, tx, money } = useI18n();
  const { game: g, agenda } = desk;
  const [open, setOpen] = useState(startOpen);
  const [concession, setConcession] = useState(false);
  const queued = agenda.find((a) => a.replace(/\+$/, '') === formatAction({ id: policy.id, arg, concession: false }));
  const needsSite = arg === undefined && (!!policy.sites || policy.id.startsWith('acquire_'));
  const action = queued ?? formatAction({ id: policy.id, arg, concession });
  const quote = quoteAction(g, action)!;
  const blocked = queued ? null : policyBlocker(g, policy, agenda, arg, concession);
  const locked = !isEraAvailable(policy, g.year);
  const placing = desk.siting === policy.id;
  const active = canPropose(g);
  const cost = [
    quote.cost > 0 ? money(quote.cost) : t('No upfront cost', '无前期费用'),
    quote.recurring > 0 ? t(`${money(quote.recurring)} a year`, `每年${money(quote.recurring)}`) : null,
    quote.approval.capital > 0 ? t(`${quote.approval.capital} political capital`, `${quote.approval.capital}点政治资本`) : null,
  ].filter(Boolean).join(' · ');

  const act = () => {
    if (queued) desk.remove(queued);
    else if (needsSite) desk.pickSite(placing ? null : policy.id);
    else desk.add(action);
  };

  return (
    <div className={`proposal${queued ? ' queued' : ''}${locked ? ' locked' : ''}`}>
      <div className="proposal-row">
        <button type="button" className="proposal-main" aria-expanded={open} onClick={() => setOpen(!open)}>
          <strong>{label ?? tx(policy.name)} <ChevronDown size={14} aria-hidden /></strong>
          <span className="num">{locked ? t(`From ${policy.minYear}`, `${policy.minYear}年起`) : cost}</span>
        </button>
        {active && !locked && (
          <button type="button" className={`round${queued ? ' on' : ''}`} disabled={!queued && !!blocked} onClick={act}
            aria-label={queued ? t(`Remove ${policy.name.en} from the agenda`, `从议程移除${policy.name.zh}`) : needsSite ? t(`Choose a site for ${policy.name.en}`, `为${policy.name.zh}选址`) : t(`Add ${policy.name.en} to the agenda`, `将${policy.name.zh}加入议程`)}>
            {queued ? <Check size={17} aria-hidden /> : needsSite ? <span className="round-text">{placing ? t('Cancel', '取消') : t('Site', '选址')}</span> : <Plus size={17} aria-hidden />}
          </button>
        )}
      </div>
      {active && blocked && !locked && <p className="blocked">{tx(blocked)}</p>}
      {open && (
        <div className="proposal-more">
          <p>{tx(policy.description)}</p>
          <p className="quiet">{tx(policy.flavor)}</p>
          {!locked && (
            <Vote approval={quote.approval} concession={queued ? queued.endsWith('+') : concession}
              onConcession={(v) => {
                setConcession(v);
                if (queued) { desk.remove(queued); desk.add(formatAction({ id: policy.id, arg, concession: v })); }
              }} />
          )}
        </div>
      )}
    </div>
  );
}

export interface Series { label: string; color: string; values: number[]; dashed?: boolean }

export function LineChart({ title, years, series, fmt = (n) => Math.round(n).toLocaleString(), min, max }: {
  title: string; years: number[]; series: Series[]; fmt?: (n: number) => string; min?: number; max?: number;
}) {
  const W = 460, H = 190, L = 50, R = 12, T = 10, B = 24;
  const [at, setAt] = useState<number | null>(null);
  const all = series.flatMap((s) => s.values).filter(Number.isFinite);
  const lo = min ?? Math.min(0, ...all);
  let hi = max ?? Math.max(1, ...all) * 1.06;
  if (hi <= lo) hi = lo + 1;
  const x = (i: number) => L + (years.length <= 1 ? 0 : (i / (years.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const step = Math.max(1, Math.ceil(years.length / 7));
  const i = at ?? years.length - 1;
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <div className="legend">
        {series.map((s) => <span key={s.label}><i style={{ background: s.color }} />{s.label} <b className="num">{fmt(s.values[i] ?? 0)}</b></span>)}
        <span className="quiet num">{years[i]}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${series.map((s) => `${s.label} ${fmt(s.values[0] ?? 0)} → ${fmt(s.values[s.values.length - 1] ?? 0)}`).join('; ')}`}
        onPointerLeave={() => setAt(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          setAt(Math.max(0, Math.min(years.length - 1, Math.round(((px - L) / (W - L - R)) * (years.length - 1)))));
        }}>
        {[lo, (lo + hi) / 2, hi].map((v, k) => (
          <g key={k}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 8} y={y(v) + 3.5} textAnchor="end">{fmt(v)}</text></g>
        ))}
        {lo < 0 && <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="zero" />}
        {years.map((yr, k) => (k % step === 0 ? <text key={yr} x={x(k)} y={H - 5} textAnchor="middle">{yr}</text> : null))}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} className="cursor" />}
        {series.map((s) => (
          <g key={s.label}>
            <polyline fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeDasharray={s.dashed ? '5 4' : undefined} points={s.values.map((v, k) => `${x(k)},${y(v)}`).join(' ')} />
            <circle cx={x(i)} cy={y(s.values[i] ?? 0)} r={3.4} fill={s.color} />
          </g>
        ))}
      </svg>
    </figure>
  );
}
