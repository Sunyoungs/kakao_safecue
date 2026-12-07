import { useState } from 'react';
import Button from '../button';
import EmptyBox from '../emptyBox';
import useNow from '../../hooks/useNow';
import { requestTranslate } from '../../api/manualApi';
import {
  INTENT_LABELS,
  addMinutes,
  diffMinutes,
  formatCountdown,
  formatKst,
  isEmergency,
  normalizeHHMM,
} from '../../utils/notice';
import {
  DISPLAY_LANGS,
  applyResumeTime,
  cleanText,
  findMinutes,
  findTime,
  fromSlash,
  isPagedNotice,
  replaceMinutes,
  replacePage,
  replaceTime,
  rotatingPageIndex,
  signedDiff,
  splitPages,
  toSlash,
} from '../../utils/noticeView';
import styles from './currentNotice.module.css';

const TAG_LABELS = { ...INTENT_LABELS, PAUSE: '일시중단' };
// 정정할 때 시각·분을 함께 바꿔 줄 문구 (text_ko 는 화면에 안 보이지만 같이 맞춘다)
const EDIT_KEYS = ['text_ko', ...DISPLAY_LANGS.map((l) => l.key)];
const TRANSLATE_KEYS = ['text_en', 'text_zh', 'text_ja'];

// 상황별 상태 줄 종류
function infoKind(notice) {
  if (notice.intent_type === 'DELAY') return 'delay';
  if (notice.intent_type === 'PAUSE') return 'pause';
  if (isPagedNotice(notice)) return 'pages';
  if (notice.widget === 'timer') return 'timer';
  if (notice.widget === 'map' || notice.intent_type === 'FIRE') return 'map';
  return null;
}

function pickTexts(notice) {
  return Object.fromEntries(EDIT_KEYS.map((k) => [k, notice[k] ?? '']));
}

// 현재 송출 중인 공지 (OP-05) + 공지 정정 (OP-04)
// 공연 지연 공지의 원래 시작 시각 ('19:40 시작', '10분' → '19:30')
function delayBase(notice) {
  const easy = notice?.text_easy ?? '';
  const time = findTime(easy);
  const minutes = findMinutes(easy) ?? notice?.minutes;
  return time && minutes ? addMinutes(time, -Number(minutes)) : '';
}

function CurrentNotice({
  notice,
  audienceCount,
  serverOk = true,
  lastSyncedAt,
  isEnding,
  showStart = '19:30',
  onEnd,
  onCorrect,
}) {
  const [lang, setLang] = useState('text_easy');
  const [edit, setEdit] = useState(null); // 정정 중인 값
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isLive = Boolean(notice);
  const kind = isLive ? infoKind(notice) : null;
  const paged = isPagedNotice(notice);
  const hasTimer = isLive && notice.widget === 'timer' && Boolean(notice.expires_at);
  const now = useNow(1000, hasTimer || paged);
  const emergency = isLive && isEmergency(notice.intent_type, notice.trigger_haptic);
  const editing = Boolean(edit);
  const tab = DISPLAY_LANGS.find((t) => t.key === lang) ?? DISPLAY_LANGS[0];
  // 공연 지연: 원래 시작 시각 = 송출된 문구의 변경 시각 - 지연 분 (못 찾으면 공연 정보의 시작 시각)
  const baseStart = kind === 'delay' ? delayBase(notice) || showStart : showStart;

  const pageCount = paged ? splitPages(notice.text_easy).length : 1;
  const livePage = paged ? rotatingPageIndex(notice.created_at, pageCount, now) : 0;
  const page = editing ? edit.page : livePage;

  function startEdit() {
    setError('');
    setLang('text_easy');
    const time = kind === 'timer' || kind === 'delay' || kind === 'pause' ? findTime(notice.text_easy) : '';
    setEdit({
      texts: pickTexts(notice),
      time,
      initialTime: time,
      appliedTime: time,
      page: livePage,
      typed: {}, // 직접 고친 언어 (번역 다시 만들 때 건너뜀)
    });
  }

  function cancelEdit() {
    if (saving) return;
    setEdit(null);
    setError('');
  }

  // 시각 입력 → 모든 언어 문구의 시각·분을 함께 바꾼다
  function changeTime(value) {
    setEdit((prev) => {
      const next = { ...prev, time: value };
      const to = normalizeHHMM(value);
      const cleared = kind === 'pause' && !value.trim();
      if (!to && !cleared) return next;
      if (to === prev.appliedTime) return next;

      const from = prev.appliedTime;
      const texts = { ...prev.texts };
      const oldMin = findMinutes(texts.text_easy);
      let newMin = oldMin;
      if (kind === 'timer' && oldMin != null && from) newMin = oldMin + signedDiff(from, to);
      if (kind === 'delay') newMin = diffMinutes(baseStart, to) || oldMin;

      EDIT_KEYS.forEach((k) => {
        let t = texts[k];
        if (kind === 'pause') t = from ? (to ? replaceTime(t, from, to) : applyResumeTime(k, t, '')) : applyResumeTime(k, t, to);
        else t = replaceMinutes(replaceTime(t, from, to), oldMin, newMin);
        texts[k] = t;
      });
      return { ...next, texts, appliedTime: to };
    });
  }

  // '관객 화면 자막' 입력 ('/' = 줄바꿈)
  function changeText(value) {
    setEdit((prev) => {
      const raw = fromSlash(value);
      const full = paged ? replacePage(prev.texts[lang], prev.page, raw) : raw;
      return { ...prev, texts: { ...prev.texts, [lang]: full }, typed: { ...prev.typed, [lang]: true } };
    });
  }

  function movePage(step) {
    setEdit((prev) => ({ ...prev, page: Math.min(pageCount - 1, Math.max(0, prev.page + step)) }));
  }

  const timeValid =
    !editing ||
    !kind ||
    !['timer', 'delay', 'pause'].includes(kind) ||
    Boolean(normalizeHHMM(edit.time)) ||
    (kind === 'pause' && !edit.time.trim());

  async function submit() {
    if (!edit || saving || !timeValid) return;
    const payload = {};
    EDIT_KEYS.forEach((k) => {
      const v = cleanText(edit.texts[k], paged);
      if (v !== (notice[k] ?? '')) payload[k] = v;
    });
    if (payload.text_easy === '') {
      setError('관객 화면 자막을 입력해 주세요.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      // 쉬운 글을 직접 고쳤으면 번역을 다시 만든다 (직접 고친 언어는 그대로)
      if (edit.typed.text_easy && payload.text_easy != null) {
        const targets = TRANSLATE_KEYS.filter((k) => !edit.typed[k]);
        if (targets.length) {
          const before = splitPages(notice.text_easy);
          const after = splitPages(payload.text_easy);
          const jobs = paged ? after.map((p, i) => (p !== before[i] ? i : -1)).filter((i) => i >= 0) : [null];
          for (const i of jobs) {
            let tr;
            try {
              tr = await requestTranslate(i == null ? payload.text_easy : after[i], ['en', 'zh', 'ja']);
            } catch {
              throw Object.assign(new Error('translate'), { isTranslate: true });
            }
            targets.forEach((k) => {
              if (!tr?.[k]) return;
              const base = payload[k] ?? cleanText(edit.texts[k], paged);
              payload[k] = i == null ? tr[k] : replacePage(base, i, tr[k]);
            });
          }
        }
      }

      // 시간을 바꿨을 때만 서버에 알린다. 문구만 고친 정정은 서버가 expires_at 을 그대로 둔다.
      // - 카운트다운(timer): 바꾼 종료 시각을 end_time 으로 (서버가 그 시각에 맞춰 expires_at 계산)
      // - 공연 지연: 지연 분
      const timeChanged = edit.appliedTime && edit.appliedTime !== edit.initialTime;
      if (timeChanged && kind === 'timer') payload.end_time = edit.appliedTime;
      if (timeChanged && kind === 'delay') {
        const delay = diffMinutes(baseStart, edit.appliedTime);
        if (delay > 0) payload.minutes = delay;
      }

      if (Object.keys(payload).length > 0) await onCorrect?.(payload);
      setEdit(null);
    } catch (e) {
      setError(
        e?.isTranslate
          ? '번역을 만들지 못했어요. 다른 언어 탭에서 직접 고친 뒤 다시 정정 송출해 주세요.'
          : `정정에 실패했습니다. ${e?.message || '잠시 후 다시 시도해 주세요.'}`,
      );
    } finally {
      setSaving(false);
    }
  }

  // ── 상태 줄 (남은 시간 / 재개 시간 / 변경 시작 / 순환 송출 / 대피로 약도) ──
  function renderInfo() {
    if (!kind) return null;
    const easy = notice.text_easy ?? '';

    if (kind === 'timer') {
      const shift = editing && normalizeHHMM(edit.time) ? signedDiff(edit.initialTime, edit.time) : 0;
      const remain = notice.expires_at
        ? formatCountdown(new Date(notice.expires_at).getTime() + shift * 60000, now)
        : '-';
      return editing ? (
        <div className={styles.info}>
          <span className={styles.infoLabel}>{notice.intent_type === 'INTERMISSION' ? '2부 시작' : '종료 시간'}</span>
          <input
            className={styles.infoInput}
            value={edit.time}
            maxLength={5}
            inputMode="numeric"
            placeholder="HH:MM"
            onChange={(e) => changeTime(e.target.value)}
          />
          <span className={styles.infoHint}>남은 시간 {remain} · 자동 계산</span>
        </div>
      ) : (
        <div className={styles.info}>
          <span className={styles.infoLabel}>남은 시간</span>
          <strong className={styles.infoValue}>{remain}</strong>
        </div>
      );
    }

    if (kind === 'delay') {
      const time = editing ? normalizeHHMM(edit.time) : findTime(easy);
      const delay = time ? diffMinutes(baseStart, time) : findMinutes(easy) ?? notice.minutes;
      return editing ? (
        <div className={styles.info}>
          <span className={styles.infoLabel}>변경 시작</span>
          <input
            className={styles.infoInput}
            value={edit.time}
            maxLength={5}
            inputMode="numeric"
            placeholder="HH:MM"
            onChange={(e) => changeTime(e.target.value)}
          />
          <span className={styles.infoHint}>
            기존 {baseStart} · {delay ?? '-'}분 지연 · 자동 계산
          </span>
        </div>
      ) : (
        <div className={styles.info}>
          <span className={styles.infoLabel}>변경 시작</span>
          <strong className={styles.infoValue}>
            {time || '-'} {delay ? `(${delay}분 지연)` : ''}
          </strong>
        </div>
      );
    }

    if (kind === 'pause') {
      return editing ? (
        <div className={styles.info}>
          <span className={styles.infoLabel}>재개 시간</span>
          <input
            className={`${styles.infoInput} ${styles.infoInputWide}`}
            value={edit.time}
            maxLength={5}
            inputMode="numeric"
            placeholder="미정 · 정해지면 입력"
            onChange={(e) => changeTime(e.target.value)}
          />
          <span className={styles.infoHint}>입력하면 관객 화면에 바로 표시돼요</span>
        </div>
      ) : (
        <div className={styles.info}>
          <span className={styles.infoLabel}>재개 시간</span>
          <strong className={styles.infoValue}>{findTime(easy) || '미정'}</strong>
        </div>
      );
    }

    if (kind === 'pages') {
      return (
        <div className={styles.info}>
          <span className={styles.infoLabel}>순환 송출</span>
          <strong className={styles.infoValue}>
            {page + 1} / {pageCount} 페이지
          </strong>
          {editing && (
            <div className={styles.infoRight}>
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => movePage(-1)}>
                ‹ 이전
              </Button>
              <Button variant="outline" size="sm" disabled={page >= pageCount - 1} onClick={() => movePage(1)}>
                다음 ›
              </Button>
            </div>
          )}
        </div>
      );
    }

    // 화재: 대피로 약도 (약도 이미지·변경 기능은 에셋 준비 후)
    return (
      <div className={styles.info}>
        <span className={styles.infoLabel}>대피로 약도</span>
        <strong className={styles.infoValue}>표시 중</strong>
        {editing && (
          <div className={styles.infoRight}>
            <Button variant="outline" size="sm" disabled title="약도 이미지 준비 중">
              약도 변경
            </Button>
          </div>
        )}
      </div>
    );
  }

  // 지금 보여 줄 자막 (관람 예절은 현재 화면만)
  const sourceTexts = editing ? edit.texts : notice ?? {};
  const fullText = sourceTexts[lang] ?? '';
  const shownText = paged ? splitPages(fullText)[page] ?? '' : fullText;
  const nextPageText = paged && pageCount > 1 ? splitPages(sourceTexts[lang])[(page + 1) % pageCount] : '';

  let badge;
  if (!isLive) badge = <span className={`${styles.badge} ${styles.badgeIdle}`}><i />대기 중</span>;
  else if (editing) badge = <span className={`${styles.badge} ${styles.badgeEdit}`}><i />정정 중</span>;
  else if (emergency) badge = <span className={`${styles.badge} ${styles.badgeEmergency}`}><i />비상 송출 중</span>;
  else badge = <span className={`${styles.badge} ${styles.badgeLive}`}><i />송출 중</span>;

  return (
    <section className={styles.card}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <h2 className={styles.title}>현재 송출 중인 공지</h2>
          {badge}
        </div>
        <div className={styles.actions}>
          {editing ? (
            <>
              <Button variant="outline" size="sm" disabled={saving} onClick={cancelEdit}>
                취소
              </Button>
              <Button variant="primary" size="sm" disabled={saving || !timeValid} onClick={submit}>
                {saving ? '정정 중...' : '정정 송출'}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" disabled={!isLive || !serverOk} onClick={startEdit}>
                공지 수정
              </Button>
              <Button variant="outline" size="sm" disabled={!isLive || isEnding} onClick={onEnd}>
                {isEnding ? '종료 중...' : '공지 종료'}
              </Button>
            </>
          )}
        </div>
      </header>

      {!serverOk && (
        <p className={styles.stale} role="status">
          상태를 불러올 수 없습니다 · 마지막 확인 {formatKst(lastSyncedAt, true)}
        </p>
      )}

      {isLive ? (
        <>
          <div className={styles.metaRow}>
            <span className={`${styles.tag} ${emergency ? styles.tagDanger : ''}`}>
              {TAG_LABELS[notice.intent_type] ?? '공지'}
            </span>
            {editing ? (
              <span className={styles.meta}>정정 내용은 바로 반영돼요</span>
            ) : (
              <span className={styles.meta}>
                {formatKst(notice.created_at, true)} 송출 · 수신 기기 {audienceCount ?? '-'}대
                {notice.revision > 0 && ' · 정정됨'}
              </span>
            )}
          </div>

          {renderInfo()}

          <div className={styles.tabs}>
            {DISPLAY_LANGS.map((t) => (
              <Button
                key={t.key}
                variant={lang === t.key ? 'dark' : 'outline'}
                size="sm"
                lang={t.lang}
                onClick={() => setLang(t.key)}
              >
                {t.label}
              </Button>
            ))}
          </div>

          {editing ? (
            <label className={styles.editField}>
              <span className={styles.editLabel}>관객 화면 자막 ({tab.label})</span>
              <input
                className={styles.editInput}
                value={toSlash(shownText)}
                lang={tab.lang}
                placeholder={lang === 'text_easy' ? '' : '번역 없음 · 직접 입력하거나 쉬운 글을 고치면 자동 번역'}
                onChange={(e) => changeText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
              />
            </label>
          ) : (
            <div className={styles.subtitleBox}>
              <div className={styles.subtitleHead}>
                <span className={styles.subtitleLabel}>관객 화면 자막</span>
                {nextPageText && (
                  <span className={styles.subtitleLabel}>다음 화면 · {nextPageText.replace(/\n/g, ' ')}</span>
                )}
              </div>
              <p className={styles.subtitleText} lang={tab.lang}>
                {shownText ? toSlash(shownText) : lang === 'text_easy' ? '-' : '번역 중...'}
              </p>
            </div>
          )}

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </>
      ) : (
        <EmptyBox
          minHeight={130}
          title="현재 송출 중인 공지가 없어요"
          description="AI 추천 템플릿이나 수동 송출로 공지를 보낼 수 있어요"
        />
      )}
    </section>
  );
}

export default CurrentNotice;
