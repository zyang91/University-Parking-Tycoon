import { useMemo } from 'react';
import { evaluate, scenarioById, type GameState } from '../engine';
import { useI18n } from '../i18n/I18nContext';
import Dialog from './Dialog';
import { History, Trends } from './Library';

export default function Ending({ g, onReplay, onNew, onClose }: { g: GameState; onReplay: () => void; onNew: () => void; onClose: () => void }) {
  const { t, tx } = useI18n();
  const ev = useMemo(() => evaluate(g), [g]);
  return (
    <Dialog wide title={t(`Evaluation, ${g.startYear} to ${g.endYear}`, `任期评估，${g.startYear}至${g.endYear}年`)} onClose={onClose}>
      <div className="ending">
        <h1>{tx(ev.ending.title)}</h1>
        <p className="lead">{tx(ev.ending.summary)}</p>
        <p>{tx(ev.ending.explanation)}</p>
        <div className="buttons">
          <button type="button" className="btn accent" onClick={onNew}>{t('Start another tenure', '开始新的任期')}</button>
          <button type="button" className="btn" onClick={onReplay}>{t('Replay the same history', '重玩同一段历史')}</button>
          <button type="button" className="btn" onClick={onClose}>{t('Walk the campus', '看看校园')}</button>
        </div>
      </div>
      <h2>{t(`Overall ${ev.overallGrade}`, `总评${ev.overallGrade}`)}</h2>
      <table className="grades">
        <tbody>{ev.grades.map((x) => <tr key={x.label.en}><th scope="row">{tx(x.label)}</th><td className="grade">{x.grade}</td><td className="quiet">{tx(x.note)}</td></tr>)}</tbody>
      </table>
      <h2>{t('How early decisions shaped the outcome', '早期决策如何影响了结局')}</h2>
      <ul className="prose">{ev.influences.map((x, i) => <li key={i}>{tx(x)}</li>)}</ul>
      <h2>{t('The record', '全程数据')}</h2>
      <Trends g={g} />
      <h2>{tx(scenarioById(g.scenario).name)}</h2>
      <History g={g} />
    </Dialog>
  );
}
