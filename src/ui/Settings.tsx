import { useRef, useState } from 'react';
import { deserialize, serialize, type GameState } from '../engine';
import { LANGUAGES, useI18n } from '../i18n/I18nContext';
import Dialog from './Dialog';

export default function Settings({ game, reducedMotion, setReducedMotion, onImport, onLeave, onClose }: {
  game: GameState | null; reducedMotion: boolean; setReducedMotion: (v: boolean) => void; onImport: (s: GameState) => void; onLeave: () => void; onClose: () => void;
}) {
  const { t, lang, setLang } = useI18n();
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false);
  const download = () => {
    const url = URL.createObjectURL(new Blob([serialize(game!)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `westbridge-${game!.year}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <Dialog title={t('Settings', '设置')} onClose={onClose}>
      <fieldset className="setting">
        <legend>{t('Language', '语言')}</legend>
        <div className="segments">{LANGUAGES.map((x) => <button key={x.id} type="button" aria-pressed={lang === x.id} onClick={() => setLang(x.id)}>{x.label}</button>)}</div>
      </fieldset>
      <fieldset className="setting">
        <legend>{t('Motion', '动态效果')}</legend>
        <label className="check"><input type="checkbox" checked={reducedMotion} onChange={(e) => setReducedMotion(e.target.checked)} />
          <span>{t('Reduce motion', '减少动态效果')}<small>{t('Stops traffic, the day cycle and camera flights.', '停止车流、昼夜循环和镜头移动。')}</small></span></label>
      </fieldset>
      <fieldset className="setting">
        <legend>{t('Saved game', '存档')}</legend>
        <p className="quiet">{t('Your game is saved in this browser after every step.', '每一步之后，游戏都会自动保存在本浏览器中。')}</p>
        <div className="buttons">
          {game && <button type="button" className="btn" onClick={download}>{t('Export to a file', '导出到文件')}</button>}
          <button type="button" className="btn" onClick={() => file.current?.click()}>{t('Import from a file', '从文件导入')}</button>
          {game && <button type="button" className="btn" onClick={onLeave}>{t('Leave to title screen', '返回标题画面')}</button>}
        </div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const r = deserialize(await f.text());
          if (r.ok) onImport(r.state); else setError(true);
        }} />
        {error && <p className="bad" role="alert">{t('That file is not a saved game this version can read. Your current game is unchanged.', '该文件不是本版本可读取的存档。当前游戏未受影响。')}</p>}
      </fieldset>
    </Dialog>
  );
}
