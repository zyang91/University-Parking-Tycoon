import { X } from 'lucide-react';
import {
  academicShortfall, academicTarget, averagePayment, C, capacity, congestion, countParcels, getPolicy, hasCommitment, housingNeed, landCost, medicalNeed,
  modeSplit, NEIGHBORHOOD_PARCELS, outstanding, parcelById, POLICIES, siteOptions, spilloverCars, type GameState, type L, type Parcel,
} from '../engine';
import { useI18n } from '../i18n/I18nContext';
import { targetParcel, type Target } from '../world/targets';
import { Fact, Meter, moodTone, Proposal, type Desk } from './bits';
import { TYPE_NAMES, targetName } from './places';

/** Yearly result of one parking facility at the current occupancy. */
export function facilityEconomics(s: GameState, p: Parcel) {
  const spaces = Math.round(p.type === 'garage' ? C.GARAGE_SPACES * (p.condition < 40 ? 0.8 : 1) : C.LOT_SPACES);
  const occupancy = Math.min(1, s.demand / Math.max(1, capacity(s)));
  const revenue = spaces * occupancy * averagePayment(s) * (hasCommitment(s, 'enforcement') ? 1 : 0.88) * (hasCommitment(s, 'differentiatedPricing') ? 1.08 : 1);
  const upkeep = spaces * C.OPEX_PER_SPACE + (p.type === 'garage' ? C.GARAGE_MAINTENANCE * (p.condition < 40 ? 2 : 1) : C.LOT_MAINTENANCE);
  const bond = p.name ? s.debts.find((d) => d.label.en.startsWith(p.name!.en)) : undefined;
  const debt = bond?.annualPayment ?? 0;
  return { spaces, occupancy, revenue, upkeep, debt, bond, net: revenue - upkeep - debt };
}

export default function Selection({ desk, target, first, onClose }: { desk: Desk; target: Target; first: string | null; onClose: () => void }) {
  const { t, tx, money } = useI18n();
  const g = desk.game;
  const id = targetParcel(target);
  const p = id !== null ? parcelById(g, id) : undefined;
  const title = targetName(g, target);
  const get = (...ids: string[]) => ids.map((x) => getPolicy(x)!).filter((x) => !x.unavailable?.(g) || desk.agenda.includes(x.id));
  const pct = (n: number) => `${Math.round(n * 100)}%`;

  let kind: L | null = null;
  let facts: JSX.Element | null = null;
  let note: string | null = null;
  let actions: JSX.Element[] = [];

  if (id !== null) {
    const sited = POLICIES.filter((x) => siteOptions(g, x).includes(id)).sort((a, b) => Number(b.id === first) - Number(a.id === first));
    actions = sited.map((x) => <Proposal key={x.id} desk={desk} policy={x} arg={String(id)} startOpen={x.id === first} />);
    if (!p) {
      const homes = NEIGHBORHOOD_PARCELS.includes(id);
      kind = homes ? l2('Residential block, not university land', '居民街区，非校产') : l2('Disused rail yard, not university land', '废弃铁路场，非校产');
      facts = homes ? (
        <>
          <Fact label={t('Residents’ mood', '居民情绪')}>{Math.round(g.ind.neighborhood)}</Fact>
          <Fact label={t('Commuter cars parked here', '停在此处的通勤车')} tone={spilloverCars(g) > 40 ? 'bad' : undefined}>{spilloverCars(g).toLocaleString()}</Fact>
        </>
      ) : null;
      note = homes ? t('Buying this block adds five units of land and displaces the people who live on it.', '收购此街区可增加五个土地单位，但会让住户流离失所。') : t('Adds five units of land without displacing anyone. The soil needs cleaning first.', '无需搬迁任何人即可增加五个土地单位，但要先清理土壤。');
    } else {
      kind = TYPE_NAMES[p.type];
      const since = <Fact label={t('In use since', '启用年份')}>{p.since}</Fact>;
      if (p.type === 'lot' || p.type === 'garage') {
        const e = facilityEconomics(g, p);
        const short = academicShortfall(g);
        facts = (
          <>
            <Fact label={t('Spaces', '车位')}>{e.spaces}</Fact>
            <Fact label={t('Occupied at peak', '高峰占用率')} tone={g.demand > capacity(g) ? 'bad' : undefined}>{pct(e.occupancy)}</Fact>
            <Fact label={t('Permit revenue', '停车证收入')}>{t(`${money(e.revenue)} a year`, `每年${money(e.revenue)}`)}</Fact>
            <Fact label={t('Operation and upkeep', '运营与维护')}>{t(`${money(e.upkeep)} a year`, `每年${money(e.upkeep)}`)}</Fact>
            {e.bond && <Fact label={t('Bond payments', '债券还款')}>{t(`${money(e.debt)} a year`, `每年${money(e.debt)}`)}</Fact>}
            {e.bond && <Fact label={t('Still owed', '尚欠本金')}>{money(outstanding(e.bond))}</Fact>}
            <Fact label={t('Result', '净结果')} tone={e.net < 0 ? 'bad' : undefined}>{t(`${money(e.net)} a year`, `每年${money(e.net)}`)}</Fact>
            {since}
          </>
        );
        note = short > 0
          ? t(`Opportunity cost: the university is ${short} academic building${short > 1 ? 's' : ''} short, and this parcel could hold one.`, `机会成本：学校还缺${short}栋教学楼，而这块地可以容纳一栋。`)
          : t(`Opportunity cost: the land alone is worth about ${money(220_000 * landCost(g))} to the Provost.`, `机会成本：仅土地本身，教务长就愿出约${money(220_000 * landCost(g))}。`);
      } else if (p.type === 'academic') {
        facts = <><Fact label={t('Academic buildings', '教学楼总数')} tone={academicShortfall(g) > 0 ? 'bad' : undefined}>{t(`${countParcels(g, 'academic')} of ${academicTarget(g)} needed`, `${countParcels(g, 'academic')}栋，需要${academicTarget(g)}栋`)}</Fact>{since}</>;
        note = academicShortfall(g) > 0 ? t('Teaching space is short. Growth will claim open land, then green space.', '教学空间不足。增长会先占用空地，再占用绿地。') : null;
      } else if (p.type === 'housing') {
        facts = <><Fact label={t('Residence halls', '宿舍总数')} tone={countParcels(g, 'housing') < housingNeed(g) ? 'bad' : undefined}>{t(`${countParcels(g, 'housing')} of ${housingNeed(g)} needed`, `${countParcels(g, 'housing')}栋，需要${housingNeed(g)}栋`)}</Fact>{since}</>;
        note = t('Students who live here walk to class, so each hall lowers commuter demand.', '住在这里的学生步行上课，因此每栋宿舍都会降低通勤需求。');
      } else if (p.type === 'hospital') {
        facts = <><Fact label={t('Medical buildings', '医疗楼总数')} tone={countParcels(g, 'hospital') < medicalNeed(g) ? 'bad' : undefined}>{t(`${countParcels(g, 'hospital')} of ${medicalNeed(g)} needed`, `${countParcels(g, 'hospital')}栋，需要${medicalNeed(g)}栋`)}</Fact>{since}</>;
        note = t('Shift workers arrive before the buses do. The hospital feels shortages first.', '轮班员工到岗时公交还没开。车位一短缺，最先受影响的就是医院。');
      } else if (p.type === 'green') {
        facts = <>{since}</>;
        note = t('Raises student and neighborhood support. When open land runs out, growth builds here next.', '提升学生和居民的支持。空地用完后，下一个被占用的就是这里。');
      } else {
        facts = <><Fact label={t('Open parcels left', '剩余空地')}>{countParcels(g, 'vacant')}</Fact>{since}</>;
        note = t('If you leave it open, the next academic building may take it.', '如果一直空着，下一栋教学楼可能会占用它。');
      }
      if (p.type === 'garage') actions.unshift(...get('renovate').map((x) => <Proposal key={x.id} desk={desk} policy={x} />));
    }
  } else if (target === 'avenue') {
    kind = l2('Main street through campus', '贯穿校园的主街');
    const c = congestion(g);
    facts = <><Fact label={t('Congestion', '拥堵指数')} tone={c > 65 ? 'bad' : undefined}>{c}</Fact><Fact label={t('Walk to campus', '步行到校')}>{pct(modeSplit(g).walk)}</Fact></>;
    actions = get('pedestrian_core', 'end_pedestrianCore', 'bike_infra').map((x) => <Proposal key={x.id} desk={desk} policy={x} />);
  } else {
    kind = l2('Regional transit', '区域公交');
    facts = <><Fact label={t('Service quality', '服务质量')}>{Math.round(g.transitQuality)}</Fact><Fact label={t('Ride transit to campus', '乘公交到校')}>{pct(modeSplit(g).transit)}</Fact></>;
    actions = get('transit_subsidy', 'transit_partnership', 'shuttle').map((x) => <Proposal key={x.id} desk={desk} policy={x} />);
  }

  return (
    <section className="panel side" aria-labelledby="sel-title">
      <header className="panel-head">
        <div><p className="quiet">{kind && tx(kind)}</p><h2 id="sel-title">{tx(title)}</h2></div>
        <button type="button" className="icon" onClick={onClose} aria-label={t('Close', '关闭')}><X size={19} aria-hidden /></button>
      </header>
      <div className="panel-body">
        <dl className="facts">{facts}</dl>
        {p?.type === 'garage' && (
          <div className="condition">
            <span>{t('Structural condition', '结构状况')}</span><span className="num">{Math.round(p.condition)}</span>
            <Meter value={p.condition} mark={40} tone={moodTone(p.condition)} label={t('Structural condition', '结构状况')} />
          </div>
        )}
        {note && <p className="note">{note}</p>}
        {actions.length > 0 && <h3>{t('What could happen here', '这里可以做什么')}</h3>}
        {actions}
      </div>
    </section>
  );
}
const l2 = (en: string, zh: string): L => ({ en, zh });
