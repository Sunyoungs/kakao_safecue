import { useState } from 'react';
import Button from '../button';
import alertIcon from '../../assets/alert_warning.svg';
import { formatDuration } from '../../utils/notice';
import { etiquettePictogram } from '../../utils/noticeDraft';
import { replacePage, splitPages } from '../../utils/noticeView';
import { getPictogram } from '../../utils/pictogram';
import styles from './noticePanel.module.css';

const LANG_TABS = [
  { key: 'text_easy', label: '한국어 쉬운 글' },
  { key: 'text_en', label: 'English', lang: 'en' },
  { key: 'text_ja', label: '日本語', lang: 'ja' },
  { key: 'text_zh', label: '中文', lang: 'zh' },
];

// 대피로 약도: assets/evacuation_map.(png|jpg|svg). 관객 화면(audience-web)과 같은 이미지를 둔다
const mapFiles = import.meta.glob('../../assets/evacuation_map.{png,jpg,jpeg,webp,svg}', {
  eager: true,
  import: 'default',
});
const MAP_IMAGE = Object.values(mapFiles)[0] ?? null;

// 상황별 시간 입력칸 라벨 (프로토타입: 인터미션 / 공연 일시 중단 / 공연 지연)
const FIELD_LABELS = {
  timer: ['시작 시간', '종료 시간', '총 시간'],
  delay: ['기존 시작', '변경 시작', '지연 시간'],
  pause: ['중단 시각', '재개 예정', null],
};

// 송출 미리보기 및 수정 (OP-03)
function SendPreview({ template, draft, resolved, translating, translateError, onField, onEditText }) {
  const [lang, setLang] = useState('text_easy');
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [page, setPage] = useState(0);

  const intent = template.intent_type;
  const isEtiquette = intent === 'ETIQUETTE';
  const isFire = intent === 'FIRE';
  const hasMap = template.widget === 'map';
  // 관람 예절은 5개 화면 순환 송출, 화재는 2번째 화면이 대피로 약도
  const pageCount = isEtiquette ? splitPages(resolved.texts.text_easy).length : hasMap ? 2 : 1;
  const pageIndex = Math.min(page, pageCount - 1);
  const showMap = hasMap && pageIndex === 1;

  const tab = LANG_TABS.find((t) => t.key === lang) ?? LANG_TABS[0];
  const fullText = resolved.texts[lang] ?? '';
  const value = isEtiquette ? splitPages(fullText)[pageIndex] ?? '' : fullText;
  const pictogram = isEtiquette ? etiquettePictogram(pageIndex) : resolved.pictogram;
  const waitingTranslation = translating && lang !== 'text_easy';
  const display = waitingTranslation ? '번역 중...' : value || '(번역이 없습니다)';

  function startEdit() {
    setText(value);
    setEditing(true);
  }

  function commit() {
    setEditing(false);
    const v = text.trim();
    if (!v || v === value) return;
    if (isEtiquette) onEditText(lang, replacePage(fullText, pageIndex, v), pageIndex);
    else onEditText(lang, v);
  }

  function goPage(i) {
    setEditing(false);
    setPage(i);
  }

  const labels = FIELD_LABELS[draft.mode];

  return (
    <>
      <h3 className={styles.sectionTitle}>송출 미리보기 및 수정</h3>

      <div className={styles.langTabs}>
        {LANG_TABS.map((t) => (
          <Button
            key={t.key}
            variant={lang === t.key ? 'dark' : 'outline'}
            size="sm"
            lang={t.lang}
            onClick={() => {
              setEditing(false);
              setLang(t.key);
            }}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {showMap ? (
        <div className={`${styles.mapPreview} ${MAP_IMAGE ? styles.mapPreviewImage : ''}`}>
          {MAP_IMAGE && <img src={MAP_IMAGE} alt="대피로 약도" className={styles.mapImg} />}
          <span className={styles.mapLabel}>대피로 약도</span>
          <Button variant="dark" size="sm" className={`${styles.mapBtn} ${MAP_IMAGE ? styles.mapBtnCorner : ''}`} disabled>
            대피 약도 변경
          </Button>
        </div>
      ) : (
        <div className={styles.preview}>
          <div className={`${styles.previewLeft} ${isFire ? styles.previewLeftFire : ''}`}>
            <img
              src={getPictogram(pictogram, template.widget, intent)}
              alt=""
              className={styles.previewIcon}
            />
            {draft.mode === 'timer' && (
              <div className={styles.timerBox}>
                <strong>{formatDuration(resolved.minutes)}</strong>
                <span>남음</span>
              </div>
            )}
          </div>
          <div className={styles.previewRight}>
            {editing ? (
              <div className={styles.editBox}>
                <textarea
                  className={styles.previewInput}
                  value={text}
                  lang={tab.lang}
                  rows={Math.max(1, text.split('\n').length)}
                  autoFocus
                  aria-label={`${tab.label} 문구 (Shift+Enter 줄바꿈)`}
                  onChange={(e) => setText(e.target.value)}
                  onBlur={commit}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setEditing(false);
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      commit();
                    }
                  }}
                />
              </div>
            ) : (
              <p className={styles.previewText} lang={tab.lang}>
                {display}
              </p>
            )}
            <Button
              variant="dark"
              size="sm"
              className={styles.editBtn}
              disabled={waitingTranslation}
              onMouseDown={(e) => editing && e.preventDefault()}
              onClick={editing ? commit : startEdit}
            >
              {editing ? '수정 완료' : '텍스트 수정'}
            </Button>
          </div>
        </div>
      )}

      {pageCount > 1 && (
        <div className={styles.dots}>
          {Array.from({ length: pageCount }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`${i + 1}번째 화면`}
              aria-pressed={i === pageIndex}
              className={`${styles.dot} ${i === pageIndex ? styles.dotActive : ''}`}
              onClick={() => goPage(i)}
            />
          ))}
        </div>
      )}

      {translateError && <p className={styles.error}>{translateError}</p>}

      {resolved.emergency && (
        <div className={styles.emergencyNote}>
          <img src={alertIcon} alt="" className={styles.emergencyIcon} />
          <strong>비상 공지</strong>
          <span>관객 기기에 강한 진동과 화면 점멸이 함께 작동해요</span>
        </div>
      )}

      {labels && (
        <>
          <div className={styles.timeGrid}>
            <label className={styles.field}>
              <span>{labels[0]}</span>
              <input
                value={draft.fields.start}
                inputMode="numeric"
                maxLength={5}
                placeholder="HH:MM"
                onChange={(e) => onField('start', e.target.value)}
              />
            </label>
            <label className={styles.field}>
              <span>{labels[1]}</span>
              <input
                value={draft.fields.end}
                inputMode="numeric"
                maxLength={5}
                placeholder={draft.mode === 'pause' ? '미정' : 'HH:MM'}
                className={draft.mode === 'pause' ? styles.placeholderDark : undefined}
                onChange={(e) => onField('end', e.target.value)}
              />
            </label>
            {labels[2] && (
              <label className={styles.field}>
                <span>{labels[2]}</span>
                <input value={formatDuration(resolved.minutes)} disabled readOnly />
              </label>
            )}
          </div>
          {draft.spoken && !draft.touched && (
            <p className={styles.spokenHint} title={draft.spoken.text || undefined}>
              음성에서 인식한 시간을 반영했어요 (
              {[draft.spoken.minutes && `${draft.spoken.minutes}분`, draft.spoken.time].filter(Boolean).join(' · ')})
              {draft.spoken.text && <> · “{draft.spoken.text}”</>}
            </p>
          )}
          {!resolved.valid && <p className={styles.error}>시간을 HH:MM 형식으로 입력해 주세요.</p>}
        </>
      )}
    </>
  );
}

export default SendPreview;
