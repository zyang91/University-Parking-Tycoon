import { CONCEPTS, FURTHER_READING, HISTORICAL_SOURCES } from '../content/concepts';
import { ERAS, getPolicy, l, type GameState, type L } from '../engine';
import { useI18n } from '../i18n/I18nContext';
import { LineChart } from './bits';
import Dialog from './Dialog';

export type Page = 'trends' | 'history' | 'concepts' | 'help';
const PAGES: [Page, L][] = [
  ['trends', l('Trends', '趋势')],
  ['history', l('History', '历史')],
  ['concepts', l('Planning concepts', '规划概念')],
  ['help', l('How to play', '玩法说明')],
];

export default function Library({ game, page, setPage, onClose }: { game: GameState | null; page: Page; setPage: (p: Page) => void; onClose: () => void }) {
  const { t, tx } = useI18n();
  const pages = PAGES.filter(([id]) => game || id === 'concepts' || id === 'help');
  return (
    <Dialog wide title={tx(PAGES.find(([id]) => id === page)![1])} onClose={onClose}
      nav={<nav className="tabs" aria-label={t('Records', '资料')}>{pages.map(([id, name]) => <button key={id} type="button" aria-current={id === page ? 'page' : undefined} onClick={() => setPage(id)}>{tx(name)}</button>)}</nav>}>
      {page === 'trends' && game && <Trends g={game} />}
      {page === 'history' && game && <History g={game} />}
      {page === 'concepts' && <Concepts />}
      {page === 'help' && <Help />}
    </Dialog>
  );
}

export function Trends({ g }: { g: GameState }) {
  const { t, money } = useI18n();
  const s = g.stats, years = s.map((x) => x.year);
  const col = (k: keyof (typeof s)[number]) => s.map((x) => x[k]);
  const INK = '#23272c', BLUE = '#2457d6', GOLD = '#c98a1b', RED = '#b8402f', GREEN = '#4f8a5b', GREY = '#8b8f92', PLUM = '#7a4a78';
  const pct = (n: number) => `${Math.round(n)}%`;
  return (
    <>
      {s.length < 3 && <p className="quiet">{t('These lines grow by one point every term.', '每个任期都会为这些曲线增加一个点。')}</p>}
      <div className="charts">
        <LineChart title={t('Parking supply and demand', '停车供给与需求')} years={years} series={[{ label: t('Spaces', '车位'), color: INK, values: col('capacity') }, { label: t('Cars', '车辆'), color: BLUE, values: col('demand') }]} />
        <LineChart title={t('Reserves and debt', '储备与债务')} years={years} fmt={money} series={[{ label: t('Reserves', '储备'), color: INK, values: col('cash') }, { label: t('Debt', '债务'), color: RED, values: col('debt') }]} />
        <LineChart title={t('Driving, congestion and dependence', '驾车、拥堵与依赖')} years={years} min={0} max={100} fmt={pct} series={[{ label: t('Drive', '驾车'), color: INK, values: col('driveShare') }, { label: t('Congestion', '拥堵'), color: RED, values: col('congestion') }, { label: t('Dependence', '依赖'), color: GOLD, values: col('autoDependence') }]} />
        <LineChart title={t('Annual result and permit price', '年度结果')} years={years} fmt={money} series={[{ label: t('Net', '净额'), color: INK, values: col('netRevenue') }]} />
        <LineChart title={t('On and around campus', '校园内外')} years={years} min={0} max={100} series={[{ label: t('Faculty', '教职工'), color: INK, values: col('faculty') }, { label: t('Students', '学生'), color: BLUE, values: col('students') }, { label: t('Residents', '居民'), color: RED, values: col('neighborhood') }]} />
        <LineChart title={t('Institutions', '机构')} years={years} min={0} max={100} series={[{ label: t('President', '校长'), color: INK, values: col('president') }, { label: t('CFO', '财务官'), color: GOLD, values: col('cfo') }, { label: t('Hospital', '医院'), color: PLUM, values: col('hospital') }, { label: t('City', '市政府'), color: BLUE, values: col('city') }]} />
        <LineChart title={t('Sustainability and inertia', '可持续性与制度惯性')} years={years} min={0} max={100} series={[{ label: t('Sustainability', '可持续性'), color: GREEN, values: col('sustainability') }, { label: t('Inertia', '惯性'), color: GREY, values: col('inertia') }]} />
        <LineChart title={t('Cars parked on Elm Street', '停在榆树街的车辆')} years={years} series={[{ label: t('Cars', '车辆'), color: RED, values: col('spillover') }]} />
      </div>
    </>
  );
}

export function History({ g }: { g: GameState }) {
  const { t, tx } = useI18n();
  if (g.history.length === 0) return <p>{t('Nothing on file yet. The first entry is written when this term ends.', '尚无记录。本任期结束时将写下第一条。')}</p>;
  return (
    <div className="history">
      {ERAS.map((era) => {
        const entries = g.history.filter((h) => h.era === era.id);
        return entries.length === 0 ? null : (
          <section key={era.id}>
            <h3>{tx(era.name)}</h3>
            <ol>
              {entries.map((h) => (
                <li key={h.year}>
                  <span className="num">{h.year}</span>
                  <div>
                    <p>{tx(h.text)}</p>
                    <p className="quiet">{[...h.actions.map((a) => { const p = getPolicy(a); return p ? tx(p.name) : a; }), ...(h.event ? [tx(h.event.title)] : [])].join(t(', ', '、'))}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

function Concepts() {
  const { t, tx } = useI18n();
  return (
    <div className="prose">
      <p>{t('University Parking Tycoon is a playful companion to research on the history of university parking planning. General planning ideas, real historical references and fiction are kept apart and labeled.', '《大学停车大亨》是一项大学停车规划史研究的趣味配套作品。一般规划概念、真实历史文献与虚构内容彼此分开，并逐一标注。')}</p>
      <h3>{t('Planning ideas in the simulation', '模拟中的规划概念')}</h3>
      {CONCEPTS.map((c) => (
        <article key={c.id}>
          <h4>{tx(c.title)}</h4>
          <p>{tx(c.body)}</p>
          <p className="quiet">{t('In the game:', '在游戏中：')} {tx(c.inGame)}</p>
        </article>
      ))}
      <h3>{t('Historical inspiration', '历史灵感')}</h3>
      {HISTORICAL_SOURCES.map((src) => (
        <article key={src.id}>
          <h4>{tx(src.title)}</h4>
          <p className="quiet">{tx(src.institution)}, {src.year}. {src.status === 'verified' ? t('Verified historical reference.', '已核实的历史文献。') : t('Historical reference, verification pending.', '历史文献，待核实。')}</p>
          <p>{tx(src.summary)}</p>
          {src.citation && <p>{t('Citation:', '引文：')} {src.citation}</p>}
          {src.archive && <p>{t('Archive:', '档案：')} {src.archive}</p>}
          {src.excerpts?.map((e, i) => <blockquote key={i}>{e.text}{e.page && ` (${e.page})`}</blockquote>)}
        </article>
      ))}
      <h3>{t('About Westbridge University', '关于西桥大学')}</h3>
      <p>{t(
        'Westbridge University, its presidents, buildings, donors, committees, events and outcomes are entirely fictional. The setting is loosely inspired by the general development of urban American research universities. Nothing in the game describes what happened at the University of Pennsylvania or any other real institution. Numerical values are illustrative gameplay parameters, not historical data.',
        '西桥大学及其校长、建筑、捐赠人、委员会、事件和结果均为完全虚构。背景设定大致取材于美国城市研究型大学的一般发展历程。游戏中的任何内容都不描述宾夕法尼亚大学或其他任何真实机构的实际经历。数值均为示意性的游戏参数，而非历史数据。',
      )}</p>
      <h3>{t('Further reading', '延伸阅读')}</h3>
      <ul>{FURTHER_READING.map((r) => <li key={r.citation}>{r.citation} <span className="quiet">{tx(r.note)}</span></li>)}</ul>
    </div>
  );
}

const HELP: [L, L][] = [
  [l('Your job', '你的工作'), l(
    'You are the Vice President for Parking, Transportation and Strategic Complaints. Each term lasts five years. You are judged on the institution you leave behind, not on the number of spaces you build.',
    '你是负责停车、交通与战略性投诉的副校长。每个任期五年。最终评判的是你留下了一所怎样的大学，而不是你建了多少车位。')],
  [l('Each term', '每个任期'), l(
    'Put up to three proposals on the agenda, then advance. Something unexpected happens and you answer it. Five years pass on the campus, and you read what changed.',
    '把最多三项提案放入议程，然后推进时间。会有意外发生，由你应对。校园里过去五年，然后查看发生了什么变化。')],
  [l('The campus', '校园'), l(
    'Select any building, lot, street or neighboring block to see what it costs, what it earns and what else could stand there. Queue length on the streets, parked cars and people walking all follow the simulation.',
    '选中任何建筑、停车场、街道或相邻街区，查看其成本、收入以及还能建什么。街上的车流、停放的车辆和行人都随模拟而变化。')],
  [l('Money', '资金'), l(
    'Projects are paid from reserves and 20-year bonds. Bond payments continue whether or not anyone parks. Reserves can fall to −$1M on credit; past that the CFO raises prices for you.',
    '项目由储备金和20年期债券支付。不论有没有人停车，债券都要照还。储备金最多可透支到−100万美元，超过后首席财务官会替你涨价。')],
  [l('Politics', '政治'), l(
    'Your office can act alone on small matters. Trustees, the University Senate and the City Council vote on the rest. If a vote falls short, spend political capital or attach a concession. A pledge gives capital now and is judged ten years later.',
    '小事你可以自行决定，其余由校董会、大学评议会和市议会表决。票数不足时，可以花费政治资本或附加让步条件。作出承诺可立即获得资本，十年后接受检验。')],
  [l('Demand', '需求'), l(
    'Driving rises with enrollment, the hospital and habit. It falls with price, good transit, nearby housing and time. Spare capacity slowly attracts new drivers, so building your way out works for about a decade.',
    '驾车需求随招生、医院规模和习惯上升，随价格、优质公交、就近住宿和时间下降。闲置车位会慢慢吸引新的司机，因此靠多建车位解决问题大约只能管用十年。')],
  [l('Land', '土地'), l(
    'The campus has twenty parcels. Growth takes open land first and green space next. Every lot is also a building you did not build.',
    '校园共有二十块地。增长先占空地，再占绿地。每一个停车场，也都是一栋没有建成的楼。')],
  [l('Controls', '操作'), l(
    'Drag to turn the campus, right-drag or two fingers to move, scroll or pinch to zoom, double-click to return. Keys: arrows move, Q and E turn, plus and minus zoom, H returns, 1 to 3 answer an event, Escape closes.',
    '拖动旋转校园，右键或双指拖动平移，滚轮或捏合缩放，双击复位。按键：方向键平移，Q和E旋转，加减号缩放，H复位，1至3回应事件，Esc关闭。')],
];

function Help() {
  const { tx } = useI18n();
  return <div className="prose">{HELP.map(([h, b]) => <article key={h.en}><h4>{tx(h)}</h4><p>{tx(b)}</p></article>)}</div>;
}
