import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  academicShortfall, academicTarget, annualDepreciation, averagePayment, BODIES, capacity, clamp, COMMITMENT_LABELS, commitmentAnnualCost, commuters, computeDemand, congestion, countParcels,
  demandByGroup, encodePermits, EXPANSION_PARCELS, getPolicy, GROUP_LABELS, GROUPS, groupPrice, housingNeed, medicalNeed, modeSplit, outstanding, parsePermits, PERMIT_MAX, PERMIT_MIN,
  pledgeBlocker, PLEDGES, policyBlocker, quoteAction, shortageCars, spilloverCars, STAKEHOLDER_INFO, stakeholderFactors, STAKEHOLDERS, stakeholderTarget, standing, totalDebt, capitalIncome,
  type GameState, type GroupId, type ParcelType, type StakeholderId,
} from '../engine';
import { useI18n } from '../i18n/I18nContext';
import { hex, LAND_COLORS, parcelTarget, type Target } from '../world/targets';
import { canPropose, Fact, Meter, moodTone, Proposal, type Desk } from './bits';
import { targetName, TYPE_NAMES } from './places';
import { facilityEconomics } from './Selection';

export type Section = 'parking' | 'mobility' | 'development' | 'finance' | 'people' | 'places';

export const SECTION_NAMES: Record<Section, { en: string; zh: string }> = {
  parking: { en: 'Parking', zh: '停车' },
  mobility: { en: 'Transport', zh: '交通' },
  development: { en: 'Development', zh: '建设' },
  finance: { en: 'Finances', zh: '财务' },
  people: { en: 'People', zh: '各方' },
  places: { en: 'Places', zh: '地点' },
};

export default function Drawer({ section, desk, onClose, onRecords }: { section: Section; desk: Desk; onClose: () => void; onRecords: () => void }) {
  const { t, tx } = useI18n();
  const Body = { parking: Parking, mobility: Mobility, development: Development, finance: Finance, people: People, places: Places }[section];
  return (
    <section className="panel drawer" aria-labelledby="drawer-title">
      <header className="panel-head">
        <h2 id="drawer-title">{tx(SECTION_NAMES[section])}</h2>
        <button type="button" className="icon" onClick={onClose} aria-label={t('Close', '关闭')}><X size={19} aria-hidden /></button>
      </header>
      <div className="panel-body" key={section}>
        {!canPropose(desk.game) && desk.game.phase !== 'ended' && <p className="note">{t('The agenda is closed until the next term begins.', '下一任期开始前，议程已关闭。')}</p>}
        <Body desk={desk} onRecords={onRecords} />
      </div>
    </section>
  );
}

/** Proposals that currently make sense, hiding reversals of things that do not exist. */
function List({ desk, ids }: { desk: Desk; ids: string[] }) {
  const g = desk.game;
  return (
    <>
      {ids.map((id) => {
        const p = getPolicy(id)!;
        const ending = id.startsWith('end_');
        if (ending ? !!p.unavailable?.(g) : !p.sites && !!p.unavailable?.(g) && !desk.agenda.includes(id)) return null;
        return <Proposal key={id} desk={desk} policy={p} />;
      })}
    </>
  );
}

function Programs({ desk, ids }: { desk: Desk; ids: string[] }) {
  const { t, tx, money } = useI18n();
  const g = desk.game;
  const running = g.commitments.filter((c) => ids.includes(c.id));
  if (running.length === 0) return null;
  return (
    <>
      <h3>{t('In operation', '正在运行')}</h3>
      {running.map((c) => {
        const p = getPolicy(`end_${c.id}`);
        const cost = commitmentAnnualCost(g, c.id);
        const meta = [t(`since ${c.since}`, `始于${c.since}年`), cost > 0 ? t(`${money(cost)} a year`, `每年${money(cost)}`) : null].filter(Boolean).join(', ');
        return p ? (
          <div key={c.id} className="running">
            <p><strong>{tx(COMMITMENT_LABELS[c.id])}</strong><span className="quiet num">{meta}</span></p>
            <Proposal desk={desk} policy={p} label={t('End this', '终止')} />
          </div>
        ) : null;
      })}
    </>
  );
}

const PRICE_STEPS: [string | null, string][] = [['price_down', '−20%'], [null, '0'], ['price_up_10', '+10%'], ['price_up_25', '+25%'], ['price_up_50', '+50%']];

function Parking({ desk }: { desk: Desk }) {
  const { t, tx, money } = useI18n();
  const g = desk.game;
  const cap = capacity(g);
  const gap = Math.round(cap - g.demand);
  const chosen = PRICE_STEPS.find(([id]) => id && desk.agenda.some((a) => a.replace('+', '') === id))?.[0] ?? null;
  const [step, setStep] = useState<string | null>(chosen);
  useEffect(() => setStep(chosen), [chosen]);
  const facilities = g.parcels.filter((p) => p.type === 'lot' || p.type === 'garage');
  const live = canPropose(g);
  const preview = step ? computeDemand({ ...g, price: Math.round(g.price * (1 + { price_down: -0.2, price_up_10: 0.1, price_up_25: 0.25, price_up_50: 0.5 }[step]!)) }) : g.demand;

  return (
    <>
      <p className="lead">
        {gap < 0
          ? t(`${Math.round(g.demand).toLocaleString()} cars want ${cap.toLocaleString()} spaces. ${(-gap).toLocaleString()} drivers circle, wait, or park on Elm Street.`, `${Math.round(g.demand).toLocaleString()}辆车争${cap.toLocaleString()}个车位。${(-gap).toLocaleString()}位司机在兜圈、等待，或停到榆树街上。`)
          : t(`${Math.round(g.demand).toLocaleString()} cars use ${cap.toLocaleString()} spaces. ${gap.toLocaleString()} stand empty at peak.`, `${Math.round(g.demand).toLocaleString()}辆车使用${cap.toLocaleString()}个车位。高峰时仍有${gap.toLocaleString()}个空置。`)}
      </p>

      <h3>{t('Annual permit', '年度停车证')} <span className="num">${g.price}</span></h3>
      {live && (
        <>
          <div className="segments" role="group" aria-label={t('Change the permit price', '调整停车证价格')}>
            {PRICE_STEPS.map(([id, label]) => (
              <button key={label} type="button" aria-pressed={step === id} onClick={() => {
                setStep(id);
                if (chosen && chosen !== id) desk.remove(desk.agenda.find((a) => a.replace('+', '') === chosen)!);
              }}>{id ? label : t('Hold', '不变')}</button>
            ))}
          </div>
          {step && (
            <>
              <p className="note">{t(`Demand would settle near ${Math.round(preview).toLocaleString()} cars, from ${Math.round(g.demand).toLocaleString()}.`, `需求将从${Math.round(g.demand).toLocaleString()}辆趋向约${Math.round(preview).toLocaleString()}辆。`)}</p>
              <Proposal key={step} desk={desk} policy={getPolicy(step)!} />
            </>
          )}
        </>
      )}

      <PermitEditor desk={desk} />

      <h3>{t('Permit policy', '停车证政策')}</h3>
      <List desk={desk} ids={['differentiated', 'enforcement', 'shared_parking', 'faculty_privileges', 'admin_reserved']} />
      <Programs desk={desk} ids={['facultyPrivileges', 'adminReserved', 'enforcement', 'sharedParking', 'differentiatedPricing']} />

      <h3>{t('Facilities', '停车设施')}</h3>
      <List desk={desk} ids={['renovate']} />
      <ul className="rows">
        {facilities.map((p) => {
          const e = facilityEconomics(g, p);
          return (
            <li key={p.id}>
              <button type="button" onClick={() => desk.select(parcelTarget(p.id))}>
                <span>{tx(targetName(g, parcelTarget(p.id)))}<small>{t(`${e.spaces} spaces`, `${e.spaces}个车位`)}{p.type === 'garage' ? t(`, condition ${Math.round(p.condition)}`, `，状况${Math.round(p.condition)}`) : ''}</small></span>
                <span className={`num${e.net < 0 ? ' bad' : ''}`}>{money(e.net)}<small>{t('a year', '每年')}</small></span>
              </button>
            </li>
          );
        })}
        {facilities.length === 0 && <li className="quiet">{t('No parking facilities remain.', '已没有任何停车设施。')}</li>}
      </ul>
    </>
  );
}

function PermitEditor({ desk }: { desk: Desk }) {
  const { t, tx } = useI18n();
  const g = desk.game;
  const queued = desk.agenda.find((a) => a.startsWith('set_permits@'));
  const [draft, setDraft] = useState<Record<GroupId, number>>(() => (queued ? parsePermits(queued.slice(12), g.permits) : g.permits));
  useEffect(() => { if (!queued) setDraft(g.permits); }, [g.turn, queued, g.permits]);
  const demand = demandByGroup(g);
  const after = demandByGroup({ ...g, permits: draft });
  const arg = encodePermits(draft);
  const changed = GROUPS.some((x) => draft[x] !== g.permits[x]);
  const policy = getPolicy('set_permits')!;
  const blocked = changed && !queued ? policyBlocker(g, policy, desk.agenda, arg) : null;
  const live = canPropose(g);
  const q = quoteAction(g, `set_permits@${arg}`)!;
  return (
    <>
      <h3>{t('Who pays what', '各类停车证价格')}</h3>
      <div className="permits">
        {GROUPS.map((x) => (
          <label key={x}>
            <span>{tx(GROUP_LABELS[x])}<small className="num">{t(`${Math.round((changed ? after : demand)[x]).toLocaleString()} cars`, `${Math.round((changed ? after : demand)[x]).toLocaleString()}辆`)}</small></span>
            <input type="range" min={PERMIT_MIN} max={PERMIT_MAX} step={0.05} value={draft[x]} disabled={!live || !!queued}
              aria-valuetext={`$${Math.round(g.price * draft[x])}`}
              onChange={(e) => setDraft({ ...draft, [x]: Number(e.target.value) })} />
            <output className="num">${Math.round(changed ? g.price * draft[x] : groupPrice(g, x))}</output>
          </label>
        ))}
      </div>
      {live && (changed || queued) && (
        <div className="permit-actions">
          {queued
            ? <button type="button" className="btn" onClick={() => desk.remove(queued)}>{t('Take off the agenda', '移出议程')}</button>
            : <>
                <button type="button" className="btn dark" disabled={!!blocked} onClick={() => desk.add(`set_permits@${arg}`)}>{t('Propose this schedule', '提议此价目')}</button>
                <button type="button" className="btn" onClick={() => setDraft(g.permits)}>{t('Reset', '重置')}</button>
              </>}
          <span className="quiet">{blocked ? tx(blocked) : t(`$10k to reprint, ${q.approval.capital} political capital`, `重印费1万美元，${q.approval.capital}点政治资本`)}</span>
        </div>
      )}
    </>
  );
}

const MODES = [
  ['drive', 'Drive', '驾车', 'var(--ink)'], ['transit', 'Transit', '公交', 'var(--accent)'], ['walk', 'Walk', '步行', '#7fae62'], ['bike', 'Cycle', '骑行', '#e0a93f'], ['remote', 'Stay home', '居家', '#cfc6b6'],
] as const;

function Mobility({ desk }: { desk: Desk }) {
  const { t, tx } = useI18n();
  const g = desk.game;
  const m = modeSplit(g);
  const c = congestion(g);
  const spill = spilloverCars(g);
  return (
    <>
      <p className="lead">{t(`${Math.round(commuters(g)).toLocaleString()} people head for campus on a normal weekday. ${Math.round(m.drive * 100)}% of them bring a car.`, `平常工作日有${Math.round(commuters(g)).toLocaleString()}人前往校园，其中${Math.round(m.drive * 100)}%开车。`)}</p>
      <div className="split" role="img" aria-label={MODES.map(([k, en, zh]) => `${t(en, zh)} ${Math.round(m[k] * 100)}%`).join(', ')}>
        {MODES.map(([k, , , color]) => <i key={k} style={{ flexGrow: m[k], background: color }} />)}
      </div>
      <ul className="split-key">
        {MODES.map(([k, en, zh, color]) => <li key={k}><i style={{ background: color }} />{t(en, zh)} <b className="num">{Math.round(m[k] * 100)}%</b></li>)}
      </ul>
      <dl className="facts">
        <Fact label={t('Street congestion', '道路拥堵')} tone={c > 65 ? 'bad' : undefined}>{c} / 100</Fact>
        <Fact label={t('Cars overflowing into Elm Street', '溢出到榆树街的车辆')} tone={spill > 40 ? 'bad' : undefined}>{spill.toLocaleString()}</Fact>
        <Fact label={t('Regional transit quality', '区域公交质量')}>{Math.round(g.transitQuality)} / 100</Fact>
        <Fact label={t('Automobile dependence', '汽车依赖度')}>{Math.round(g.ind.autoDependence)} / 100</Fact>
      </dl>
      <h3>{t('Alternatives to driving', '替代驾车的方案')}</h3>
      <List desk={desk} ids={['transit_subsidy', 'shuttle', 'bike_infra', 'transit_partnership', 'pedestrian_core', 'carpool', 'cash_out', 'telework']} />
      <Programs desk={desk} ids={['transitSubsidy', 'bikeInfra', 'shuttle', 'carpool', 'cashOut', 'transitPartnership', 'pedestrianCore', 'telework']} />
      <p className="note">{tx({ en: 'Programs strengthen for years after launch, and ending one costs more the longer it has run.', zh: '项目启动后效果会逐年增强，运行越久，终止的代价越高。' })}</p>
    </>
  );
}

const LAND_ORDER: ParcelType[] = ['academic', 'housing', 'hospital', 'garage', 'lot', 'green', 'vacant'];

function Development({ desk }: { desk: Desk }) {
  const { t, tx } = useI18n();
  const g = desk.game;
  const short = academicShortfall(g);
  const need = (have: number, want: number) => t(`${have} of ${want} needed`, `${have}栋，需要${want}栋`);
  return (
    <>
      <p className="lead">
        {short > 0
          ? t(`The university needs ${short} more academic building${short > 1 ? 's' : ''} than its land now holds.`, `学校的教学楼比需要的少${short}栋。`)
          : t(`${countParcels(g, 'vacant')} of ${g.parcels.length} parcels are open. Everything else is spoken for.`, `${g.parcels.length}块地中还有${countParcels(g, 'vacant')}块空地，其余都已占用。`)}
      </p>
      <div className="land" aria-hidden>
        {LAND_ORDER.flatMap((type) => g.parcels.filter((p) => p.type === type).map((p) => <i key={p.id} style={{ background: hex(LAND_COLORS[type]) }} />))}
      </div>
      <ul className="split-key">
        {LAND_ORDER.map((type) => <li key={type}><i style={{ background: hex(LAND_COLORS[type]) }} />{tx(TYPE_NAMES[type])} <b className="num">{countParcels(g, type)}</b></li>)}
      </ul>
      <dl className="facts">
        <Fact label={t('Academic buildings', '教学楼')} tone={short > 0 ? 'bad' : undefined}>{need(countParcels(g, 'academic'), academicTarget(g))}</Fact>
        <Fact label={t('Student residences', '学生宿舍')} tone={countParcels(g, 'housing') < housingNeed(g) ? 'bad' : undefined}>{need(countParcels(g, 'housing'), housingNeed(g))}</Fact>
        <Fact label={t('Medical buildings', '医疗楼')} tone={countParcels(g, 'hospital') < medicalNeed(g) ? 'bad' : undefined}>{need(countParcels(g, 'hospital'), medicalNeed(g))}</Fact>
      </dl>
      {g.rules.capitalPerTurn !== undefined && <p className="note">{t('Capital freeze: one construction project per term.', '资本冻结：每个任期只能开展一个建设项目。')}</p>}
      <h3>{t('Build', '新建')}</h3>
      <List desk={desk} ids={['build_academic', 'build_commons', 'build_housing', 'expand_hospital', 'create_green', 'build_garage', 'build_lot', 'solar_canopy']} />
      <h3>{t('Reclaim parking', '收回停车用地')}</h3>
      <List desk={desk} ids={['convert_academic', 'convert_green', 'clear_parking']} />
      <h3>{t('Acquire land', '取得土地')}</h3>
      <List desk={desk} ids={['acquire_railyard', 'acquire_land']} />
    </>
  );
}

function Finance({ desk, onRecords }: { desk: Desk; onRecords: () => void }) {
  const { t, tx, money } = useI18n();
  const g = desk.game;
  const f = g.lastFinancials;
  const b = g.lastReport?.bridge;
  const dep = annualDepreciation(g);
  const line = (label: string, v: number) => (v === 0 ? null : <Fact key={label} label={label}>{money(v)}</Fact>);
  return (
    <>
      <p className="lead">
        {g.cash < 0
          ? t(`Reserves are overdrawn by ${money(-g.cash)}, at 4% interest. The credit line ends at $1M.`, `储备金透支${money(-g.cash)}，年息4%。信贷额度上限为100万美元。`)
          : t(`${money(g.cash)} in reserve and ${money(totalDebt(g))} owed to bondholders.`, `储备金${money(g.cash)}，尚欠债券持有人${money(totalDebt(g))}。`)}
      </p>
      <h3>{t('Operating statement, per year', '年度运营报表')}</h3>
      {f ? (
        <dl className="facts ledger">
          {line(t('Permit revenue', '停车证收入'), f.permitRevenue)}
          {line(t('Housing rent and medical transfers', '宿舍租金与医院拨款'), f.otherIncome)}
          {line(t('Operations', '运营'), -f.operatingCost)}
          {line(t('Maintenance', '维护'), -f.maintenanceCost)}
          {line(t('Programs', '项目支出'), -f.programCost)}
          {line(t('Bond payments', '债券还款'), -f.debtService)}
          {line(t('Interest on overdraft', '透支利息'), -f.interest)}
          {line(t('City parking tax', '市停车税'), -f.parkingTax)}
          <div className="fact total"><dt>{t('Net', '净额')}</dt><dd className={f.net < 0 ? 'bad' : ''}>{money(f.net)}</dd></div>
        </dl>
      ) : <p className="quiet">{t('The first statement arrives after the first term.', '第一份报表将在首个任期结束后送达。')}</p>}
      <p className="note">{t(`Garages and lots also lose about ${money(dep)} of value a year. It is not a cash cost until something needs rebuilding.`, `停车楼和停车场每年还会折旧约${money(dep)}。这不是现金支出，直到需要重建的那一天。`)}</p>
      {b && g.lastReport && (
        <>
          <h3>{t(`Reserves, ${g.lastReport.year} to ${g.lastReport.endYear}`, `储备金变动，${g.lastReport.year}至${g.lastReport.endYear}年`)}</h3>
          <Bridge g={g} />
        </>
      )}
      <h3>{t('Debt', '债务')}</h3>
      {g.debts.length === 0 ? <p className="quiet">{t('No bonds outstanding.', '没有未偿债券。')}</p> : (
        <ul className="rows">
          {g.debts.map((d, i) => (
            <li key={i}><div><span>{tx(d.label)}<small>{t(`${money(d.annualPayment)} a year for ${d.turnsRemaining * 5} more years at ${((d.rate ?? 0.05) * 100).toFixed(1)}%`, `每年${money(d.annualPayment)}，还需${d.turnsRemaining * 5}年，利率${((d.rate ?? 0.05) * 100).toFixed(1)}%`)}</small></span><span className="num">{money(outstanding(d))}</span></div></li>
          ))}
        </ul>
      )}
      <p className="note">{t(`The average occupied space pays $${Math.round(averagePayment(g))} a year.`, `每个被占用的车位平均每年缴纳$${Math.round(averagePayment(g))}。`)}</p>
      <button type="button" className="btn" onClick={onRecords}>{t('See trends over time', '查看长期趋势')}</button>
    </>
  );
}

/** Opening reserves, every movement, closing reserves. */
export function Bridge({ g }: { g: GameState }) {
  const { t, money } = useI18n();
  const b = g.lastReport!.bridge;
  const signed = (n: number) => `${n > 0 ? '+' : ''}${money(n)}`;
  const rows: [string, number][] = [[t('Construction and program launches', '建设与项目启动'), -b.capital], [t('Grants and gifts', '拨款与捐赠'), b.grants], [t('Event', '事件'), b.event], [t(`Operating result over ${g.lastReport!.annual.years} years`, `${g.lastReport!.annual.years}年运营结果`), b.operating]];
  return (
    <dl className="facts ledger">
      <Fact label={t('Opening reserves', '期初储备')}>{money(b.opening)}</Fact>
      {rows.filter(([, v]) => v !== 0).map(([k, v]) => <Fact key={k} label={k}>{signed(v)}</Fact>)}
      <div className="fact total"><dt>{t('Closing reserves', '期末储备')}</dt><dd className={b.closing < 0 ? 'bad' : ''}>{money(b.closing)}</dd></div>
    </dl>
  );
}

function People({ desk }: { desk: Desk }) {
  const { t, tx } = useI18n();
  const g = desk.game;
  const [open, setOpen] = useState<StakeholderId | null>(null);
  const factors = stakeholderFactors(g);
  return (
    <>
      <p className="lead">{t(`You hold ${Math.round(g.politicalCapital)} political capital and earn about ${capitalIncome(g)} a term. Trust earns it; contested votes spend it.`, `你拥有${Math.round(g.politicalCapital)}点政治资本，每个任期约可获得${capitalIncome(g)}点。信任带来资本，有争议的表决消耗资本。`)}</p>
      <ul className="people">
        {STAKEHOLDERS.map((who) => {
          const now = standing(g, who), goal = clamp(stakeholderTarget(factors[who]));
          const pledge = g.pledges.find((p) => p.who === who);
          const blocked = pledgeBlocker(g, who);
          const info = STAKEHOLDER_INFO[who];
          const why = factors[who].factors.filter((f) => Math.abs(f.value) >= 0.5).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 5);
          const drift = goal - now;
          return (
            <li key={who}>
              <button type="button" aria-expanded={open === who} onClick={() => setOpen(open === who ? null : who)}>
                <span className="who">{tx(info.name)}{pledge && <em>{t('pledge in force', '承诺生效中')}</em>}</span>
                <span className="num">{Math.round(now)}</span>
                <span className="quiet drift">{Math.abs(drift) < 3 ? t('steady', '平稳') : drift > 0 ? t('rising', '上升') : t('falling', '下降')}</span>
                <Meter value={now} mark={goal} tone={moodTone(now)} label={tx(info.name)} />
              </button>
              {open === who && (
                <div className="who-more">
                  <p>{tx(info.interest)}</p>
                  <dl className="facts">
                    {why.map((f) => <Fact key={f.label.en} label={tx(f.label)} tone={f.value < 0 ? 'bad' : 'good'}>{f.value > 0 ? '+' : '−'}{Math.abs(Math.round(f.value))}</Fact>)}
                  </dl>
                  <p className="quiet">{t(`Conditions today point toward ${Math.round(goal)}.`, `按目前的条件，将趋向${Math.round(goal)}。`)}</p>
                  {pledge ? (
                    <p className="note">{t(`You promised: ${PLEDGES[who].promise.en}. Judged in ${pledge.madeYear + 10}. ${PLEDGES[who].kept(g) ? 'On track today.' : 'Not met today.'}`, `你承诺过：${PLEDGES[who].promise.zh}。${pledge.madeYear + 10}年接受检验。${PLEDGES[who].kept(g) ? '目前已达成。' : '目前尚未达成。'}`)}</p>
                  ) : (
                    <div className="pledge">
                      <p>{t('Pledge:', '承诺：')} {tx(PLEDGES[who].promise)}<small>{t('+12 political capital now. Judged in ten years, and breaking it costs more.', '立即获得12点政治资本。十年后检验，失信代价更高。')}</small></p>
                      <button type="button" className="btn" disabled={!!blocked} title={blocked ? tx(blocked) : undefined} onClick={() => desk.pledge(who)}>{t('Promise', '承诺')}</button>
                      {blocked && <small className="quiet">{tx(blocked)}</small>}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <h3>{t('Gestures and agreements', '姿态与协议')}</h3>
      <List desk={desk} ids={['committee', 'community_fund', 'end_communityFund']} />
      <p className="note">{t(`Large projects go to the ${BODIES.board.name.en}, broad permit changes to the ${BODIES.senate.name.en}, and anything crossing the campus edge to the ${BODIES.council.name.en}.`, `大型项目须经${BODIES.board.name.zh}，全面调价须经${BODIES.senate.name.zh}，涉及校园边界的事项须经${BODIES.council.name.zh}。`)}</p>
      {shortageCars(g) > 0 && <p className="note">{t('Open a name to see what is driving their opinion.', '点开名称可查看影响其看法的因素。')}</p>}
    </>
  );
}

function Places({ desk }: { desk: Desk }) {
  const { t, tx } = useI18n();
  const g = desk.game;
  const row = (target: Target, sub: string, color: string) => (
    <li key={target}><button type="button" onClick={() => desk.select(target)}><span className="swatch" style={{ background: color }} /><span>{tx(targetName(g, target))}<small>{sub}</small></span></button></li>
  );
  const owned = new Set(g.parcels.map((p) => p.id));
  return (
    <>
      <h3>{t('Streets', '街道')}</h3>
      <ul className="rows places">
        {row('avenue', t(`Congestion ${congestion(g)}`, `拥堵指数${congestion(g)}`), 'var(--ink)')}
        {row('transit', t(`Service quality ${Math.round(g.transitQuality)}`, `服务质量${Math.round(g.transitQuality)}`), 'var(--accent)')}
      </ul>
      {LAND_ORDER.filter((type) => countParcels(g, type) > 0).map((type) => (
        <div key={type}>
          <h3>{tx(TYPE_NAMES[type])}</h3>
          <ul className="rows places">{g.parcels.filter((p) => p.type === type).map((p) => row(parcelTarget(p.id), t(`Since ${p.since}`, `始于${p.since}年`), hex(LAND_COLORS[type])))}</ul>
        </div>
      ))}
      <h3>{t('Beyond the campus', '校园之外')}</h3>
      <ul className="rows places">{EXPANSION_PARCELS.filter((id) => !owned.has(id)).map((id) => row(parcelTarget(id), t('Not university land', '非校产'), hex(LAND_COLORS.other)))}</ul>
    </>
  );
}

