import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { SCENARIOS, scenarioById, type LoadResult, type ScenarioId } from '../engine';
import { useI18n } from '../i18n/I18nContext';

export default function Title({ save, scenario, setScenario, seed, setSeed, onStart, onContinue, onHelp, onSettings }: {
  save: LoadResult; scenario: ScenarioId; setScenario: (s: ScenarioId) => void; seed: string; setSeed: (s: string) => void;
  onStart: () => void; onContinue: () => void; onHelp: () => void; onSettings: () => void;
}) {
  const { t, tx, lang, setLang } = useI18n();
  const [more, setMore] = useState(false);
  const def = scenarioById(scenario);
  return (
    <main className="title">
      <h1>{t('University Parking Tycoon', '大学停车大亨')}</h1>
      <p className="lede">{t(`Every parking solution creates another parking problem. You have until ${def.end} to find out which ones.`, `每一个停车解决方案，都会制造出另一个停车问题。到${def.end}年之前，你有足够的时间弄清是哪些问题。`)}</p>
      {save.ok && (
        <button type="button" className="btn dark big" onClick={onContinue}>
          {save.state.phase === 'ended' ? t('Reopen your evaluation', '重新查看评估') : t(`Continue in ${save.state.year}`, `继续${save.state.year}年的游戏`)} <ArrowRight size={18} aria-hidden />
        </button>
      )}
      {!save.ok && save.reason !== 'none' && <p className="note">{t('An earlier save could not be read. Starting a new tenure will replace it.', '之前的存档无法读取，开始新任期将覆盖它。')}</p>}
      <fieldset className="scenarios">
        <legend>{t('Take office in', '选择上任年份')}</legend>
        {SCENARIOS.map((s) => (
          <label key={s.id} className={s.id === scenario ? 'on' : ''}>
            <input type="radio" name="scenario" value={s.id} checked={s.id === scenario} onChange={() => setScenario(s.id)} />
            <span className="num">{s.start}</span><span>{tx(s.name)}</span>
          </label>
        ))}
      </fieldset>
      <div className="scenario-about" aria-live="polite">
        <p>{tx(def.summary)}</p>
        <p className="quiet">{tx(def.constraint)}</p>
      </div>
      <button type="button" className={`btn big ${save.ok ? '' : 'accent'}`} onClick={onStart}>{t(`Begin in ${def.start}`, `从${def.start}年开始`)} <ArrowRight size={18} aria-hidden /></button>
      {save.ok && <p className="quiet small">{t('Beginning a new tenure replaces your saved game.', '开始新任期会覆盖已有存档。')}</p>}
      {more && (
        <label className="seed">{t('Seed', '种子')}<input value={seed} onChange={(e) => setSeed(e.target.value)} maxLength={24} />
          <small className="quiet">{t('The same seed and decisions always produce the same history.', '相同的种子和决策总会产生相同的历史。')}</small></label>
      )}
      <nav className="title-links">
        <button type="button" onClick={onHelp}>{t('How to play', '玩法说明')}</button>
        <button type="button" onClick={() => setMore(!more)} aria-expanded={more}>{t('Seed', '种子')}</button>
        <button type="button" onClick={onSettings}>{t('Settings', '设置')}</button>
        <button type="button" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')} lang={lang === 'zh' ? 'en' : 'zh-CN'}>{lang === 'zh' ? 'English' : '中文'}</button>
      </nav>
    </main>
  );
}
