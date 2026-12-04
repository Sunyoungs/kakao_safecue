import { useState } from 'react';
import { getPictogram } from '../../../utils/pictogram';
import styles from './templateList.module.css';

const LANGS = [
  { key: 'text_easy', tab: '한국어 쉬운 글', chip: '한국어', cls: '' },
  { key: 'text_en', tab: 'English', chip: 'EN', cls: '' },
  { key: 'text_ja', tab: '日本語', chip: '日本語', cls: 'langJa' },
  { key: 'text_zh', tab: '中文', chip: '中文', cls: 'langZh' },
];

const pad = (n) => String(n).padStart(2, '0');

// texts: 시간 자리표시자가 채워진(또는 수정된) 각 언어 문구
function PreviewSection({ template, texts, edited, minutes, onMinutes, onEditText }) {
  const [lang, setLang] = useState('text_easy');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const timer = template.widget === 'timer';
  const current = LANGS.find((l) => l.key === lang);
  const mins = Number(minutes);

  const startEdit = () => {
    setDraft(texts[lang]);
    setEditing(true);
  };
  const commit = () => {
    setEditing(false);
    const v = draft.trim();
    if (v && v !== texts[lang]) onEditText(lang, v);
  };

  return (
    <>
      <div className={styles.sectionTitle}>
        <p>송출 미리보기</p>
      </div>
      <div className={styles.preview}>
        <div className={styles.audience}>
          <div className={styles.audiencePicto}>
            <img src={getPictogram(template.pictogram, template.widget)} alt="" width="36" height="36" />
          </div>
          <p className={styles.audienceLabel}>{template.title}</p>
          {timer && (
            <div className={styles.widget}>
              <p className={styles.widgetValue}>{mins > 0 ? `${pad(mins)}:00` : '--:--'}</p>
              <p className={styles.widgetCaption}>남은 시간</p>
            </div>
          )}
          <div className={styles.subtitleBar}>
            {editing ? (
              <textarea
                className={styles.subtitleInput}
                value={draft}
                autoFocus
                rows={2}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setEditing(false);
                }}
              />
            ) : (
              <p
                className={`${styles.subtitleText} ${edited[lang] ? styles.subtitleEdited : ''}`}
                role="button"
                tabIndex={0}
                title="클릭해서 문구 수정"
                onClick={startEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') startEdit();
                }}
              >
                {texts[lang]}
              </p>
            )}
            <span className={styles.langChip}>{current.chip}</span>
          </div>
        </div>

        <div className={styles.detail}>
          <div className={styles.langTabs}>
            {LANGS.map((l) => (
              <button
                key={l.key}
                type="button"
                className={`${styles.chip} ${l.cls ? styles[l.cls] : ''} ${lang === l.key ? styles.chipActive : ''}`}
                onClick={() => {
                  setEditing(false);
                  setLang(l.key);
                }}
              >
                {l.tab}
              </button>
            ))}
          </div>
          <div className={styles.translations}>
            <p className={styles.transTitle}>번역본 (자동 생성)</p>
            <p className={styles.transLine}>{`EN  ${texts.text_en}`}</p>
            <p className={`${styles.transLine} ${styles.langJa}`}>{`JA  ${texts.text_ja}`}</p>
            <p className={`${styles.transLine} ${styles.langZh}`}>{`ZH  ${texts.text_zh}`}</p>
          </div>
          {timer && (
            <>
              <p className={styles.hint}>인터미션 템플릿은 송출 전 남은 시간을 조절할 수 있어요.</p>
              <label className={styles.minutesRow}>
                <span>남은 시간</span>
                <input
                  className={styles.minutesInput}
                  type="number"
                  min="1"
                  max="999"
                  inputMode="numeric"
                  value={minutes}
                  onChange={(e) => onMinutes(e.target.value)}
                />
                <span>분</span>
              </label>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export default PreviewSection;
