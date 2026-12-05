import { useState } from 'react';
import { getPictogram } from '../../../utils/pictogram';
import { DEFAULT_PICTOGRAM, PICTOGRAM_CATALOG, pictogramLabel } from '../../../utils/pictogramCatalog';
import { toSlash } from '../../../utils/noticeView';
import warningIcon from '../../../assets/alert_warning.svg';
import { MAX_CHARS, RESULT_ROWS, countChars } from './useComposer';
import styles from './composer.module.css';

const TEMPLATE_INTENTS = [
  { type: 'FIRE', label: '화재', emergency: true },
  { type: 'POWER_OUT', label: '정전', emergency: true },
  { type: 'PAUSE', label: '일시 중단' },
  { type: 'DELAY', label: '공연 지연' },
  { type: 'INTERMISSION', label: '인터미션' },
  { type: 'ETIQUETTE', label: '관람 예절' },
  { type: 'INFO', label: '일반 안내' },
];

const DIRECT_KINDS = [
  { type: 'general', label: '일반 공지 (조용한 공지)' },
  { type: 'emergency', label: '비상 공지 (점멸·진동)', emergency: true },
];

const PREVIEW_LANGS = [
  { key: 'text_easy', label: '한국어 쉬운 글' },
  { key: 'text_en', label: 'English', lang: 'en' },
  { key: 'text_ja', label: '日本語', lang: 'ja' },
  { key: 'text_zh', label: '中文', lang: 'zh' },
];

function isComposerEmergency(variant, intent) {
  if (variant === 'direct') return intent === 'emergency';
  return intent === 'FIRE' || intent === 'POWER_OUT';
}

const pad = (n) => String(n).padStart(2, '0');

function Label({ children, required }) {
  return (
    <p className={styles.label}>
      {children}
      {required && <span className={styles.required}> *</span>}
    </p>
  );
}

// variant: 'template' (템플릿 추가/수정) | 'direct' (공지 직접 작성)
function ComposerFields({ c, variant = 'template', onToast }) {
  const [picking, setPicking] = useState(false);
  const [pickDraft, setPickDraft] = useState('');
  const [previewLang, setPreviewLang] = useState('text_easy');

  const isDirect = variant === 'direct';
  const intents = isDirect ? DIRECT_KINDS : TEMPLATE_INTENTS;
  const emergency = isComposerEmergency(variant, c.intent);
  const busy = c.converting || c.retranslating;

  function selectIntent(type) {
    if (type === c.intent) return;
    c.setIntent(type);
    if (!isDirect) c.setPictogram(DEFAULT_PICTOGRAM[type] ?? '');
    setPicking(false);
  }

  function togglePicking() {
    if (picking) {
      if (pickDraft) c.setPictogram(pickDraft);
      setPicking(false);
      return;
    }
    setPickDraft(c.pictogram);
    setPicking(true);
  }

  function handleSaveEdit() {
    if (c.saveEdit()) onToast?.('송출 안내글을 수정했어요', { tone: 'success' });
  }

  // ── 실제 송출 안내글 헤더 버튼 ──
  let resultAction;
  if (c.editing) {
    resultAction = (
      <div className={styles.editActions}>
        <span className={styles.editingChip}>● 정정 중</span>
        <button type="button" className={styles.smallBtn} disabled={c.retranslating} onClick={c.cancelEdit}>
          취소
        </button>
        <button
          type="button"
          className={`${styles.smallBtn} ${styles.smallBtnDark}`}
          disabled={!c.canSaveEdit}
          onClick={handleSaveEdit}
        >
          저장
        </button>
      </div>
    );
  } else {
    resultAction = (
      <div className={styles.editActions}>
        {c.manual && c.hasResult && <span className={styles.manualChip}>직접 수정됨</span>}
        <button
          type="button"
          className={styles.smallBtn}
          disabled={!c.hasResult || c.converting}
          onClick={c.startEdit}
        >
          {c.converting ? '생성 중...' : c.hasResult ? '내용 수정' : '수정'}
        </button>
      </div>
    );
  }

  // ── 실제 송출 안내글 본문 ──
  let resultBody;
  if (c.converting) {
    resultBody = (
      <div className={styles.resultBox}>
        {RESULT_ROWS.map((r) => (
          <div key={r.key} className={styles.resultRow}>
            <span className={styles.resultTag}>{r.tag}</span>
            <span className={styles.skeleton} />
          </div>
        ))}
        <p className={styles.resultHint}>번역본을 생성하고 있어요...</p>
      </div>
    );
  } else if (c.editing) {
    resultBody = (
      <div className={styles.resultBox}>
        {RESULT_ROWS.map((r) => {
          const err = c.editErrors[r.key];
          const n = countChars(c.edit[r.key]);
          return (
            <div key={r.key} className={styles.editRow}>
              <span className={styles.resultTag}>{r.tag}</span>
              <div className={styles.editField}>
                <div className={`${styles.editInputWrap} ${err ? styles.editInputError : ''}`}>
                  <input
                    className={styles.editInput}
                    lang={r.lang}
                    value={c.edit[r.key]}
                    aria-label={`${r.tag} 안내글`}
                    aria-invalid={Boolean(err)}
                    disabled={c.retranslating && r.key !== 'text_easy'}
                    onChange={(e) => c.setEditValue(r.key, e.target.value)}
                  />
                  <span className={`${styles.counter} ${n > MAX_CHARS ? styles.counterOver : ''}`}>
                    {n} / {MAX_CHARS}자
                  </span>
                </div>
                {err && <p className={styles.fieldError}>{err}</p>}
              </div>
            </div>
          );
        })}

        {c.koChanged && (
          <div className={styles.staleBox}>
            <div className={styles.staleText}>
              <p className={styles.staleTitle}>한글 안내글이 바뀌었어요</p>
              <p className={styles.staleDesc}>EN · ZH · JA는 아직 이전 문구 기준이에요. 바뀐 문구로 다시 번역할까요?</p>
            </div>
            <button
              type="button"
              className={styles.smallBtn}
              disabled={c.retranslating || !countChars(c.edit.text_easy)}
              onClick={c.retranslate}
            >
              {c.retranslating ? '번역 중...' : '번역 다시 하기'}
            </button>
          </div>
        )}

        <p className={styles.infoNote}>
          ⓘ 수정한 안내글은 이번 송출에만 반영돼요. 공지 문구를 다시 변환하면 수정한 내용은 사라져요.
        </p>
      </div>
    );
  } else if (c.hasResult) {
    resultBody = (
      <div className={styles.resultBox}>
        {RESULT_ROWS.map((r) => (
          <div key={r.key} className={styles.resultRow}>
            <span className={styles.resultTag}>{r.tag}</span>
            <p className={styles.resultText} lang={r.lang}>
              {toSlash(c.result[r.key]) || '-'}
            </p>
          </div>
        ))}
      </div>
    );
  } else {
    resultBody = (
      <div className={`${styles.resultBox} ${styles.resultEmpty}`}>
        <p className={styles.resultHint}>쉬운 글 요약 변환 버튼을 누르면 번역을 시작할게요</p>
      </div>
    );
  }

  // ── 송출 미리보기 ──
  const previewTab = PREVIEW_LANGS.find((l) => l.key === previewLang) ?? PREVIEW_LANGS[0];
  const showPreview = c.hasResult && !c.converting && c.pictogram;
  const pictoSrc = c.pictogram ? getPictogram(c.pictogram) : null;

  return (
    <div className={styles.fields}>
      {/* 상황 유형 */}
      <div className={styles.field}>
        <div className={styles.labelRow}>
          <Label required>상황 유형</Label>
          {!isDirect && <span className={styles.labelHint}>비상공지(화재·정전)은 점멸·진동이 동반됩니다</span>}
        </div>
        <div className={styles.chips}>
          {intents.map((i) => {
            const active = c.intent === i.type;
            const cls = [
              styles.chip,
              i.emergency ? styles.chipEmergency : '',
              active ? (i.emergency ? styles.chipEmergencyActive : styles.chipActive) : '',
            ].join(' ');
            return (
              <button
                key={i.type}
                type="button"
                className={cls}
                aria-pressed={active}
                onClick={() => selectIntent(i.type)}
              >
                {i.label}
              </button>
            );
          })}
        </div>
        {c.intent && (
          <div className={`${styles.note} ${emergency ? styles.noteEmergency : ''}`}>
            <img src={warningIcon} alt="" className={styles.noteIcon} />
            <strong className={styles.noteTitle}>{emergency ? '비상 공지' : '일반 공지'}</strong>
            <span className={styles.noteText}>
              {emergency
                ? '관객 기기에 강한 진동과 화면 점멸이 함께 작동해요'
                : '진동·화면 점멸 없이 관객 화면에 팝업 자막만 표시돼요'}
            </span>
          </div>
        )}
      </div>

      {/* 픽토그램 */}
      <div className={styles.field}>
        <Label required>픽토그램</Label>
        <div className={styles.pictoRow}>
          {c.pictogram ? (
            <>
              <div className={styles.pictoBox}>
                <img src={pictoSrc} alt="" className={styles.pictoImg} />
              </div>
              <p className={styles.pictoName}>{pictogramLabel(c.pictogram)}</p>
            </>
          ) : (
            <>
              <div className={`${styles.pictoBox} ${styles.pictoBoxEmpty}`} />
              <p className={styles.pictoEmpty}>
                {isDirect
                  ? '[변경]을 눌러 관객 화면에 보일 픽토그램을 골라주세요'
                  : '상황 유형을 고르면 기본 픽토그램이 자동 지정돼요'}
              </p>
            </>
          )}
          <button
            type="button"
            className={`${styles.smallBtn} ${picking ? styles.smallBtnDark : ''}`}
            disabled={!c.intent || (picking && !pickDraft)}
            onClick={togglePicking}
          >
            {picking ? '저장' : '변경'}
          </button>
        </div>
        {picking && (
          <div className={styles.pictoGrid} role="listbox" aria-label="픽토그램 선택">
            {PICTOGRAM_CATALOG.map((p) => {
              const active = p.name === pickDraft;
              return (
                <button
                  key={p.name}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`${styles.pictoTile} ${active ? styles.pictoTileActive : ''}`}
                  onClick={() => setPickDraft(p.name)}
                >
                  <img src={getPictogram(p.name)} alt="" className={styles.pictoTileImg} />
                  <span className={styles.pictoTileLabel}>{p.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 동적 위젯 */}
      <div className={styles.field}>
        <Label>동적 위젯 (선택)</Label>
        <div className={styles.radios}>
          <label className={styles.radio}>
            <input type="radio" checked={!c.timerOn} onChange={() => c.setTimerOn(false)} />
            없음
          </label>
          <label className={styles.radio}>
            <input type="radio" checked={c.timerOn} onChange={() => c.setTimerOn(true)} />
            카운트다운 타이머
          </label>
        </div>
        {c.timerOn && (
          <div className={styles.minutesRow}>
            <input
              className={`${styles.minutesInput} ${c.minutesValid ? '' : styles.inputError}`}
              type="number"
              min="1"
              max="180"
              value={c.minutes}
              aria-label="기본 시간(분)"
              onChange={(e) => c.setMinutes(e.target.value)}
            />
            <span className={styles.minutesText}>분 (기본 시간 · 송출 시 조정 가능)</span>
          </div>
        )}
      </div>

      {/* 공지 문구 입력 */}
      <div className={styles.field}>
        <div className={styles.labelRow}>
          <Label required>공지 문구 입력</Label>
          <span className={styles.labelHint}>&apos;/&apos;를 넣으면 관객 화면에서 줄이 바뀌어요</span>
        </div>
        <div className={styles.inputRow}>
          <input
            className={styles.textInput}
            value={c.text}
            placeholder="안내할 내용을 작성해주세요"
            disabled={c.converting}
            onChange={(e) => c.setText(e.target.value)}
          />
          <button
            type="button"
            className={styles.convertBtn}
            disabled={!c.trimmed || busy || c.editing}
            onClick={() => c.convert().catch(() => {})}
          >
            쉬운 글 요약 변환
          </button>
        </div>
        {c.convertError && (
          <p className={styles.fieldError} role="alert">
            {c.convertError}
          </p>
        )}
        {!c.convertError && c.stale && !c.converting && (
          <p className={styles.fieldHint}>공지 문구가 바뀌었어요. 다시 변환하면 안내글이 새로 만들어져요.</p>
        )}
      </div>

      {/* 실제 송출 안내글 */}
      <div className={styles.field}>
        <div className={styles.labelRow}>
          <Label>실제 송출 안내글 (쉬운 글 · EN · ZH · JA)</Label>
          <span className={styles.grow} />
          {resultAction}
        </div>
        {resultBody}
      </div>

      {/* 송출 미리보기 */}
      <div className={styles.field}>
        <p className={styles.sectionTitle}>송출 미리보기</p>
        {showPreview ? (
          <>
            <div className={styles.langTabs} role="tablist">
              {PREVIEW_LANGS.map((l) => (
                <button
                  key={l.key}
                  type="button"
                  role="tab"
                  lang={l.lang}
                  aria-selected={l.key === previewLang}
                  className={`${styles.chip} ${l.key === previewLang ? styles.chipActive : ''}`}
                  onClick={() => setPreviewLang(l.key)}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <div className={styles.preview}>
              <div className={`${styles.previewLeft} ${emergency ? styles.previewLeftEmergency : ''}`}>
                {pictoSrc && <img src={pictoSrc} alt="" className={styles.previewPicto} />}
                {c.timerOn && c.minutesValid && (
                  <p className={styles.previewTimer}>
                    {pad(c.mins)}:00 <span>남음</span>
                  </p>
                )}
              </div>
              <div className={styles.previewRight}>
                <p className={styles.previewText} lang={previewTab.lang}>
                  {c.result[previewLang] || c.result.text_easy}
                </p>
              </div>
            </div>
          </>
        ) : (
          <div className={styles.previewEmpty}>
            {c.intent ? (
              <p className={styles.previewEmptyTitle}>
                {isDirect ? '픽토그램을 고르고 쉬운 글 요약 변환하면' : '템플릿을 선택하고 쉬운 글 요약 변환하면'}
                <br />
                미리보기가 표시돼요
              </p>
            ) : (
              <>
                <p className={styles.previewEmptyTitle}>템플릿을 선택하면 미리보기가 표시돼요</p>
                <p className={styles.previewEmptyDesc}>관객 화면에 보일 픽토그램과 쉬운 글 자막을 확인할 수 있어요</p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default ComposerFields;
