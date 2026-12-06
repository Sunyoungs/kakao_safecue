import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../../../api/client';
import { sendNotice } from '../../../api/noticeApi';
import { INTENT_LABELS, calcEndTime, fillPlaceholders } from '../../../utils/notice';
import ConfirmDialog from '../confirmDialog';
import TemplateCard from './TemplateCard';
import tagLabel from './tagLabel';
import PreviewSection from './PreviewSection';
import searchIcon from '../../../assets/templatelist_search.svg';
import styles from './templateList.module.css';

const CATEGORIES = [
  { key: 'ALL', label: '전체' },
  { key: 'FIRE', label: '화재' },
  { key: 'POWER_OUT', label: '정전' },
  { key: 'PAUSE', label: '일시 중단' },
  { key: 'DELAY', label: '공연 지연' },
  { key: 'INTERMISSION', label: '인터미션' },
  { key: 'ETIQUETTE', label: '관람 예절' },
  { key: 'INFO', label: '일반 안내' },
];
const TEXT_KEYS = ['text_easy', 'text_en', 'text_ja', 'text_zh'];
const EMERGENCY = ['FIRE', 'POWER_OUT'];

// 수동 송출 목록에서 숨기는 서버 템플릿
// - SHOW_PAUSE_RESUME: AI 가 멘트에서 재개 시각을 읽었을 때 쓰는 추천 전용. 수동은 SHOW_PAUSE 하나로 충분하다
// - INFO_CUSTOM 처럼 문구가 빈 템플릿: '공지 직접 작성' 탭이 같은 역할을 한다
const HIDDEN_CODES = ['SHOW_PAUSE_RESUME', 'INFO_CUSTOM'];
const isListed = (t) =>
  !HIDDEN_CODES.includes(t.code) && Boolean(String(t.text_easy || t.text_ko || '').trim());

function TemplateList({ store, currentNotice = null, highlight = null, onSent, onEdit, onGoWrite }) {
  const { templates, status, error, reload } = store;
  const [category, setCategory] = useState('ALL');
  const [query, setQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState(null);
  const [minutes, setMinutes] = useState('');
  const [edits, setEdits] = useState({});
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      templates.filter((t) => {
        if (!isListed(t)) return false;
        if (category !== 'ALL' && t.intent_type !== category) return false;
        if (!q) return true;
        const hay = [t.text_easy, tagLabel(t), INTENT_LABELS[t.intent_type]].join('\n').toLowerCase();
        return hay.includes(q);
      }),
    [templates, category, q],
  );
  // 방금 저장한 템플릿은 맨 위에 강조해서 보여준다
  const ordered = useMemo(() => {
    const code = highlight?.code;
    if (!code) return filtered;
    const hit = filtered.find((t) => t.code === code);
    return hit ? [hit, ...filtered.filter((t) => t !== hit)] : filtered;
  }, [filtered, highlight]);
  const badge = highlight?.action === 'updated' ? '방금 수정됨' : '방금 추가됨';

  const selected = templates.find((t) => t.code === selectedCode) ?? null;
  const timer = selected?.widget === 'timer';
  const mins = Number(minutes);
  const minutesValid = !timer || (Number.isInteger(mins) && mins > 0);

  const texts = useMemo(() => {
    if (!selected) return {};
    const fill =
      timer && mins > 0
        ? { minutes: String(mins), endTime: calcEndTime(mins, now) }
        : { minutes: '', endTime: '' };
    return Object.fromEntries(
      TEXT_KEYS.map((k) => [k, edits[k] ?? fillPlaceholders(selected[k] ?? '', fill)]),
    );
  }, [selected, timer, mins, now, edits]);

  const select = (code) => {
    if (code === selectedCode) return;
    const t = templates.find((x) => x.code === code);
    setSelectedCode(code);
    setMinutes(t?.widget === 'timer' ? String(t.default_minutes ?? 10) : '');
    setEdits({});
    setSendError('');
  };

  const isFire = selected?.intent_type === 'FIRE';
  const replacing = Boolean(currentNotice) && !isFire;
  const canSend = Boolean(selected) && minutesValid && !sending;

  const [forceReplace, setForceReplace] = useState(false); // 서버 기준으로 송출 중인 공지가 있을 때

  const doSend = async () => {
    if (!selected || sending) return;
    setSending(true);
    setSendError('');
    try {
      // POST /notices: intent_type 필수. 송출 중인 공지가 있으면 replace_active 로 대체 (API 명세)
      const payload = {
        intent_type: selected.intent_type,
        template_code: selected.code,
        trigger_haptic: EMERGENCY.includes(selected.intent_type) || Boolean(selected.trigger_haptic),
      };
      if (timer) payload.minutes = mins;
      if (replacing || forceReplace || (isFire && currentNotice)) payload.replace_active = true;
      Object.assign(payload, edits);
      const notice = await sendNotice(payload);
      setConfirming(false);
      setSending(false);
      setForceReplace(false);
      onSent?.(notice);
    } catch (e) {
      setSending(false);
      if (e instanceof ApiError && e.code === 'active_exists' && !payloadReplacing()) {
        // 화면은 몰랐지만 서버에 송출 중인 공지가 있음 → 종료 후 송출 확인을 다시 받는다
        setForceReplace(true);
        setConfirming(true);
        return;
      }
      setConfirming(false);
      setSendError(e?.message || '잠시 후 다시 시도해 주세요.');
    }
  };
  const payloadReplacing = () => replacing || forceReplace || (isFire && Boolean(currentNotice));

  let body;
  if (status === 'loading') {
    body = <p className={styles.stateText}>템플릿을 불러오는 중...</p>;
  } else if (status === 'error') {
    body = (
      <div className={styles.stateBox}>
        <p className={styles.stateText}>{error || '템플릿을 불러오지 못했습니다'}</p>
        <button type="button" className={styles.mdBtn} onClick={reload}>
          다시 불러오기
        </button>
      </div>
    );
  } else {
    body = (
      <>
        <label className={styles.search}>
          <img src={searchIcon} alt="" width="18" height="18" />
          <input
            className={styles.searchInput}
            type="text"
            placeholder="요약 문구 또는 태그로 검색"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className={styles.chips}>
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              className={`${styles.chip} ${category === c.key ? styles.chipActive : ''}`}
              onClick={() => setCategory(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className={styles.empty}>
            <img src={searchIcon} alt="" width="24" height="24" />
            {q ? (
              <>
                <p className={styles.emptyTitle}>일치하는 템플릿이 없습니다</p>
                <p className={styles.emptyDesc}>찾는 공지가 없다면 직접 작성해서 보낼 수 있어요</p>
                <button type="button" className={styles.mdBtn} onClick={onGoWrite}>
                  공지 직접 작성
                </button>
              </>
            ) : (
              <>
                <p className={styles.emptyTitle}>등록된 템플릿이 없습니다</p>
                <button type="button" className={styles.mdBtn} onClick={() => onEdit?.(null)}>
                  + 템플릿 추가
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            <div className={`${styles.list} ${selected ? styles.listCompact : ''}`}>
              {ordered.map((t) => (
                <TemplateCard
                  key={t.code}
                  template={t}
                  badge={t.code === highlight?.code ? badge : ''}
                  selected={t.code === selectedCode}
                  now={now}
                  onSelect={select}
                  onEdit={(tpl) => onEdit?.(tpl)}
                />
              ))}
            </div>
            {selected && (
              <PreviewSection
                key={selected.code}
                template={selected}
                texts={texts}
                edited={edits}
                minutes={minutes}
                onMinutes={(v) => {
                  setMinutes(v);
                  setEdits({});
                }}
                onEditText={(k, v) => setEdits((prev) => ({ ...prev, [k]: v }))}
              />
            )}
          </>
        )}
      </>
    );
  }

  const newLine = selected ? `${INTENT_LABELS[selected.intent_type] ?? ''} · “${texts.text_easy}”` : '';
  const showReplace = replacing || forceReplace;
  const confirmDescription = showReplace
    ? `송출 중: ${currentNotice ? `${INTENT_LABELS[currentNotice.intent_type] ?? ''} · “${currentNotice.text_easy}”` : '다른 공지'}
새 공지: ${newLine}`
    : `${newLine}
송출하면 모든 관객 기기에 공지 팝업이 즉시 표시돼요.`;

  return (
    <div className={styles.root}>
      <div className={styles.content}>{body}</div>
      <div className={styles.footer}>
        {sendError && (
          <div className={styles.sendError} role="alert">
            <span>송출에 실패했습니다. {sendError}</span>
            <button type="button" className={styles.smallBtn} onClick={doSend} disabled={sending}>
              재시도
            </button>
          </div>
        )}
        <button type="button" className={styles.sendBtn} disabled={!canSend} onClick={() => setConfirming(true)}>
          {sending ? '송출 중...' : '송출'}
        </button>
      </div>
      {confirming && (
        <ConfirmDialog
          title={
            showReplace
              ? '현재 송출 중인 공지를 종료하고 새 공지를 송출할까요?'
              : '이 공지를 전체 관객에게 송출할까요?'
          }
          description={confirmDescription}
          confirmLabel={showReplace ? '종료 후 송출' : '송출'}
          cancelLabel="취소"
          tone="default"
          loading={sending}
          onConfirm={doSend}
          onCancel={() => {
            if (sending) return;
            setConfirming(false);
            setForceReplace(false);
          }}
        />
      )}
    </div>
  );
}

export default TemplateList;
