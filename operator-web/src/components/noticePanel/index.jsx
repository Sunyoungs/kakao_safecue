import { useState } from 'react';
import Button from '../button';
import ManualNotice from '../manualNotice';
import EmptyBox from '../emptyBox';
import ConfirmDialog from '../manualNotice/confirmDialog';
import SendPreview from './SendPreview';
import closeIcon from '../../assets/notice_close.svg';
import warningIcon from '../../assets/warning.svg';
import useNow from '../../hooks/useNow';
import { ApiError } from '../../api/client';
import { requestTranslate } from '../../api/manualApi';
import { sendNotice } from '../../api/noticeApi';
import { INTENT_LABELS, calcEndTime, fillPlaceholders, formatKst, isEmergency, kstHHMM, normalizeHHMM } from '../../utils/notice';
import { createDraft, resolveDraft } from '../../utils/noticeDraft';
import { parseSpokenTimes } from '../../utils/spokenTime';
import { replacePage, splitPages } from '../../utils/noticeView';
import styles from './noticePanel.module.css';

const CARD_LABELS = { ...INTENT_LABELS, PAUSE: '일시중단' };
const FIRE_ACTIVE_MESSAGE = '화재 대피 안내가 송출 중입니다. [종료] 후에 보낼 수 있습니다.';

function tagClass(s) {
  if (isEmergency(s.intent_type, s.template?.trigger_haptic)) return styles.tagDanger;
  if (s.intent_type === 'INFO') return styles.tagInfo;
  return styles.tagNormal;
}

// 시간 계산 기준: 자막에서 상황을 감지한 시각 (없으면 지금)
function baseDate(suggestion, now) {
  const t = suggestion?.ts ? new Date(suggestion.ts) : null;
  return t && !Number.isNaN(t.getTime()) ? t : new Date(now);
}

// 감지 전후 자막 (같은 상황을 이어서 말한 부분: "지연 시간은 5분", "3시 46분부터")
const SPOKEN_BEFORE_MS = 20000;
const SPOKEN_AFTER_MS = 90000;

function spokenTexts(suggestion, transcripts) {
  const at = new Date(suggestion.ts).getTime();
  const near = Number.isNaN(at)
    ? []
    : transcripts
        .filter((t) => t.text && !t.unclear)
        .map((t) => ({ text: t.text, at: new Date(t.ts).getTime() }))
        .filter((t) => t.at >= at - SPOKEN_BEFORE_MS && t.at <= at + SPOKEN_AFTER_MS)
        .sort((a, b) => a.at - b.at)
        .map((t) => t.text);
  return [suggestion.stt_text ?? '', ...near];
}

// 멘트 속 분·시각: 서버가 읽어 준 값(time_source 'speech')을 먼저 쓰고,
// 없으면 감지 전후 자막에서 프론트가 직접 읽는다 (백업)
function spokenTime(suggestion, transcripts, baseTime) {
  if (suggestion.time_source === 'speech' && (suggestion.minutes || suggestion.target_time)) {
    return {
      minutes: Number(suggestion.minutes) || null,
      time: suggestion.target_time || '',
      text: suggestion.time_text || '',
    };
  }
  return parseSpokenTimes(spokenTexts(suggestion, transcripts), baseTime);
}

// 자동 시간 계산이 들어간 송출 초안 (감지 시각 기준 + 멘트 속 분·시각)
function autoDraft(suggestion, transcripts, now) {
  const baseTime = kstHHMM(baseDate(suggestion, now));
  const spoken = spokenTime(suggestion, transcripts, baseTime);
  return createDraft(suggestion.template, { baseTime, spoken, now });
}

// 카드 본문: 안내 원문(text_ko). 시간이 있는 유형은 송출 초안과 같은 분·시각으로 채운다
function cardText(suggestion, transcripts, now) {
  const template = suggestion.template;
  const draft = autoDraft(suggestion, transcripts, now);
  if (draft.mode !== 'none' && template.intent_type !== 'ETIQUETTE') {
    const texts = resolveDraft(template, draft, now).texts;
    return texts.text_ko || texts.text_easy;
  }
  const m = template.default_minutes;
  return fillPlaceholders(template.text_ko || template.text_easy, {
    minutes: m ? String(m) : '',
    endTime: m ? calcEndTime(m, baseDate(suggestion, now)) : '',
  });
}

// 공지 송출 패널: AI 자동 송출(OP-02, OP-03) / 수동 송출(OP-08~11)
function NoticePanel({
  suggestions = [],
  transcripts = [],
  currentNotice = null,
  aiError = '',
  focusId = null,
  onSent,
  onClose,
  onToast,
}) {
  const [mode, setMode] = useState('ai'); // 'ai' | 'manual'
  const [formOpen, setFormOpen] = useState(false); // 템플릿 추가/수정 화면은 자체 헤더를 쓴다
  const [selectedId, setSelectedId] = useState(focusId);
  const [drafts, setDrafts] = useState({}); // suggestion_id → 송출 초안
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState('');
  const [confirm, setConfirm] = useState(null); // null | 'send' | 'replace'
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [retryReplace, setRetryReplace] = useState(false);
  const now = useNow(15000);

  const selected = suggestions.find((s) => s.suggestion_id === selectedId) ?? suggestions[0] ?? null;
  const template = selected?.template ?? null;
  const draft = selected
    ? drafts[selected.suggestion_id] ?? autoDraft(selected, transcripts, now)
    : null;
  const resolved = selected ? resolveDraft(template, draft, now) : null;
  const hasEmergency = suggestions.some((s) => isEmergency(s.intent_type, s.template?.trigger_haptic));
  const canSend = Boolean(selected) && resolved.valid && !sending && !translating;

  function updateDraft(fn) {
    if (!selected) return;
    const id = selected.suggestion_id;
    const base = draft;
    setDrafts((prev) => ({ ...prev, [id]: fn(prev[id] ?? base) }));
  }

  function selectCard(id) {
    setSelectedId(id);
    setSendError('');
    setTranslateError('');
  }

  // 텍스트 수정. 쉬운 글을 고치면 번역을 다시 만든다 (POST /ai/translate)
  // page 가 있으면(관람 예절 순환 화면) 그 화면 문구만 번역해 같은 자리에 넣는다
  async function handleEditText(key, value, page = null) {
    updateDraft((d) => ({ ...d, edits: { ...d.edits, [key]: value } }));
    if (key !== 'text_easy') return;
    const id = selected.suggestion_id;
    const base = draft;
    const baseTexts = resolved.texts;
    const source = page == null ? value : splitPages(value)[page] ?? '';
    setTranslating(true);
    setTranslateError('');
    try {
      const tr = await requestTranslate(source, ['en', 'zh', 'ja']);
      setDrafts((prev) => {
        const d = prev[id] ?? base;
        const next = { ...d.edits };
        ['text_en', 'text_zh', 'text_ja'].forEach((k) => {
          if (!tr?.[k]) return;
          next[k] = page == null ? tr[k] : replacePage(d.edits[k] ?? baseTexts[k], page, tr[k]);
        });
        return { ...prev, [id]: { ...d, edits: next } };
      });
    } catch {
      setTranslateError('번역 실패. 언어 탭에서 [텍스트 수정]으로 직접 입력해 주세요.');
    } finally {
      setTranslating(false);
    }
  }

  function handleSendClick() {
    if (!canSend) return;
    setSendError('');
    if (currentNotice?.intent_type === 'FIRE') {
      setSendError(FIRE_ACTIVE_MESSAGE);
      return;
    }
    // 화재는 기존 공지 종료 확인 없이 바로 대체 (OP-03 동시 송출 규칙). 비상 송출 확인만 받는다
    setConfirm(currentNotice && template.intent_type !== 'FIRE' ? 'replace' : 'send');
  }

  async function doSend(replace = false) {
    if (!selected || sending) return;
    setSending(true);
    setSendError('');
    const payload = {
      intent_type: template.intent_type,
      template_code: template.code,
      ...resolved.texts,
      pictogram: resolved.pictogram,
      widget: resolved.widget,
      trigger_haptic: resolved.emergency,
    };
    if (resolved.minutes) payload.minutes = resolved.minutes;
    // 카운트다운: 문구의 종료 시각(감지 시각 기준)을 end_time 으로 보내 서버 expires_at 을 그 시각에 맞춘다.
    // end_time 이 기준이 되도록 minutes 는 보내지 않는다 (서버가 남은 분을 올림해서 채움)
    const endTime = resolved.widget === 'timer' ? normalizeHHMM(draft.fields?.end) : '';
    if (endTime) {
      payload.end_time = endTime;
      delete payload.minutes;
    }
    if (replace || (template.intent_type === 'FIRE' && currentNotice)) payload.replace_active = true;

    try {
      const notice = await sendNotice(payload);
      setConfirm(null);
      onSent?.(notice, selected.suggestion_id);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'active_exists' && !replace) {
        setConfirm('replace'); // 서버 기준으로 송출 중인 공지가 있음 → 확인 후 대체
      } else {
        setConfirm(null);
        setRetryReplace(replace);
        setSendError(e?.message || '잠시 후 다시 시도해 주세요.');
      }
    } finally {
      setSending(false);
    }
  }

  let dialog = null;
  if (confirm && resolved) {
    const sendLabel = resolved.emergency ? '비상 송출' : '송출';
    const tone = resolved.emergency ? 'danger' : 'default';
    if (confirm === 'replace') {
      const line = (n) => `${INTENT_LABELS[n?.intent_type] ?? ''} · “${(n?.text_easy ?? '').split('\n')[0]}”`;
      dialog = (
        <ConfirmDialog
          align="center"
          title={'현재 송출 중인 공지를 종료하고\n새 공지를 송출할까요?'}
          description={`송출 중: ${line(currentNotice)}\n새 공지: ${line({ ...template, ...resolved.texts })}`}
          confirmLabel={resolved.emergency ? '종료 후 비상 송출' : '종료 후 송출'}
          tone={tone}
          loading={sending}
          onConfirm={() => doSend(true)}
          onCancel={() => !sending && setConfirm(null)}
        />
      );
    } else {
      dialog = (
        <ConfirmDialog
          align="center"
          title={resolved.emergency ? '비상 공지로\n송출하시겠습니까?' : '이 공지를 전체 관객에게\n송출할까요?'}
          description={
            resolved.emergency
              ? '관객 기기에 강한 진동과\n화면 점멸이 즉시 작동해요.'
              : '송출하면 관객 기기에\n공지 팝업이 즉시 표시돼요.'
          }
          confirmLabel={sendLabel}
          tone={tone}
          loading={sending}
          onConfirm={() => doSend(false)}
          onCancel={() => !sending && setConfirm(null)}
        />
      );
    }
  }

  return (
    <section className={styles.panel}>
      {!(mode === 'manual' && formOpen) && (
        <header className={styles.header}>
          <h2 className={styles.title}>공지 송출</h2>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="닫기">
            <img src={closeIcon} alt="" className={styles.closeIcon} />
          </button>
        </header>
      )}

      <div
        className={`${styles.body} ${mode === 'manual' ? styles.bodyManual : ''} ${
          mode === 'manual' && formOpen ? styles.bodyForm : ''
        }`}
      >
        <div className={styles.modeTabs} hidden={mode === 'manual' && formOpen}>
          <Button variant={mode === 'ai' ? 'dark' : 'outline'} size="sm" onClick={() => setMode('ai')}>
            AI 자동 송출
          </Button>
          <Button variant={mode === 'manual' ? 'dark' : 'outline'} size="sm" onClick={() => setMode('manual')}>
            수동 송출
          </Button>
        </div>

        {mode === 'manual' ? (
          <ManualNotice
            currentNotice={currentNotice}
            onSent={onSent}
            onClose={onClose}
            onFormChange={setFormOpen}
            onToast={onToast}
          />
        ) : (
          <>
            <div className={styles.sectionHead}>
              <h3 className={styles.sectionTitle}>AI 추천 템플릿</h3>
              {hasEmergency && (
                <span className={styles.alert}>
                  <img src={warningIcon} alt="" className={styles.alertIcon} />
                  비상 상황 감지
                </span>
              )}
            </div>

            {aiError && (
              <div className={styles.aiError} role="alert">
                <span>{aiError}</span>
                <Button variant="outline" size="sm" onClick={() => setMode('manual')}>
                  수동 송출
                </Button>
              </div>
            )}

            {suggestions.length === 0 ? (
              !aiError && (
                <EmptyBox
                  minHeight={176}
                  title="AI가 현장 음성을 듣고 있어요"
                  description="공지가 필요한 상황이 감지되면 여기에 추천 카드가 나타나요"
                />
              )
            ) : (
              <>
                <div className={styles.cards}>
                  {suggestions.map((s) => (
                    <button
                      key={s.suggestion_id}
                      type="button"
                      aria-pressed={s.suggestion_id === selected?.suggestion_id}
                      className={`${styles.card} ${
                        s.suggestion_id === selected?.suggestion_id ? styles.cardSelected : ''
                      }`}
                      onClick={() => selectCard(s.suggestion_id)}
                    >
                      <div className={styles.cardTop}>
                        <span className={`${styles.cardTag} ${tagClass(s)}`}>
                          {CARD_LABELS[s.intent_type] ?? s.template?.title ?? '공지'}
                        </span>
                        <span className={styles.cardTime}>{formatKst(s.ts, true)} 감지</span>
                      </div>
                      <p className={styles.cardBody}>{cardText(s, transcripts, now)}</p>
                      {s.stt_text && <p className={styles.cardSource}>“{s.stt_text}”</p>}
                    </button>
                  ))}
                </div>

                {/* 위 추천 카드 영역은 고정, 미리보기·수정 영역만 스크롤 */}
                <div className={styles.previewScroll}>
                  <SendPreview
                    key={selected.suggestion_id}
                    template={template}
                    draft={draft}
                    resolved={resolved}
                    translating={translating}
                    translateError={translateError}
                    onField={(name, value) =>
                      updateDraft((d) => ({ ...d, fields: { ...d.fields, [name]: value }, edits: {}, touched: true }))
                    }
                    onEditText={handleEditText}
                  />
                </div>
              </>
            )}
          </>
        )}
      </div>

      {mode !== 'manual' && (
        <footer className={styles.footer}>
          {sendError && (
            <div className={styles.sendError} role="alert">
              <span>송출에 실패했습니다. {sendError}</span>
              <Button variant="outline" size="sm" disabled={sending} onClick={() => doSend(retryReplace)}>
                재시도
              </Button>
            </div>
          )}
          <Button variant="primary" size="lg" fullWidth disabled={!canSend} onClick={handleSendClick}>
            {sending ? '송출 중...' : '송출'}
          </Button>
        </footer>
      )}

      {dialog}
    </section>
  );
}

export default NoticePanel;
