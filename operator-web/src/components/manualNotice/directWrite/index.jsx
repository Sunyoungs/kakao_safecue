import { useEffect, useRef, useState } from 'react';
import ConfirmDialog from '../confirmDialog';
import { fetchIntents, requestEasyText, requestTranslate } from '../../../api/manualApi';
import { ApiError } from '../../../api/client';
import { sendNotice } from '../../../api/noticeApi';
import { getPictogram } from '../../../utils/pictogram';
import { INTENT_LABELS } from '../../../utils/notice';
import styles from './directWrite.module.css';

const INTENTS = [
  { type: 'INFO', label: '일반 안내', pictoLabel: '안내', pictogram: 'info' },
  { type: 'FIRE', label: '화재', pictoLabel: '화재', pictogram: 'fire' },
  { type: 'POWER_OUT', label: '정전', pictoLabel: '정전', pictogram: 'power_out' },
  { type: 'PAUSE', label: '일시 중단', pictoLabel: '일시정지', pictogram: 'pause' },
  { type: 'DELAY', label: '공연 지연', pictoLabel: '지연', pictogram: 'clock' },
  { type: 'INTERMISSION', label: '인터미션', pictoLabel: '휴식', pictogram: 'clock' },
  { type: 'ETIQUETTE', label: '관람 예절', pictoLabel: '예절', pictogram: 'etiquette' },
];

const EMERGENCY = ['FIRE', 'POWER_OUT'];

const LANG_TABS = [
  { key: 'easy', label: '한국어 쉬운 글', chip: '한국어' },
  { key: 'en', label: 'English', chip: 'English' },
  { key: 'ja', label: '日本語', chip: '日本語', lang: 'ja' },
  { key: 'zh', label: '中文', chip: '中文', lang: 'zh' },
];

const TRANS_ROWS = [
  { key: 'en', code: 'EN' },
  { key: 'ja', code: 'JA', lang: 'ja' },
  { key: 'zh', code: 'ZH', lang: 'zh' },
];

const SEND_ERROR = '송출에 실패했습니다. 다시 시도해주세요';

function AutoTextarea({ value, onChange, className, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} rows={1} value={value} onChange={onChange} className={className} {...rest} />;
}

// 수동 송출 > 공지 직접 작성 (OP-11). Figma 15 / 16.
function DirectWrite({ currentNotice = null, onSent }) {
  const [intent, setIntent] = useState('INFO');
  const [defaults, setDefaults] = useState({}); // type -> default_pictogram (서버)
  const [text, setText] = useState('');
  const [easy, setEasy] = useState('');
  const [trans, setTrans] = useState({ en: '', zh: '', ja: '' });
  const [lang, setLang] = useState('easy');
  const [converting, setConverting] = useState(false);
  const [convertError, setConvertError] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [confirm, setConfirm] = useState(null); // null | 'replace' | 'send'
  const [replaceActive, setReplaceActive] = useState(false); // [종료 후 송출] 확인을 받았는지
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    fetchIntents()
      .then((list) => {
        if (!mounted.current) return;
        setDefaults(Object.fromEntries(list.map((i) => [i.type, i.default_pictogram])));
      })
      .catch(() => {});
    return () => {
      mounted.current = false;
    };
  }, []);

  const meta = INTENTS.find((i) => i.type === intent) ?? INTENTS[0];
  const pictogram = defaults[intent] || meta.pictogram;
  const isEmergency = EMERGENCY.includes(intent);
  const trimmed = text.trim();
  const canSend = trimmed.length > 0 && !sending && !converting;

  const baseEasy = easy.trim();
  const activeTab = LANG_TABS.find((t) => t.key === lang) ?? LANG_TABS[0];
  const langText = lang === 'easy' ? baseEasy : trans[lang].trim();
  const previewText = langText || baseEasy || trimmed || '관객 화면에 표시될 문구';

  async function handleConvert() {
    if (!trimmed || converting) return;
    setConverting(true);
    setConvertError('');
    try {
      const res = await requestEasyText(trimmed);
      const easyText = res?.text_easy ?? '';
      if (!mounted.current) return;
      setEasy(easyText);
      if (easyText) {
        const tr = await requestTranslate(easyText, ['en', 'zh', 'ja']);
        if (!mounted.current) return;
        setTrans({ en: tr?.text_en ?? '', zh: tr?.text_zh ?? '', ja: tr?.text_ja ?? '' });
      }
    } catch (e) {
      if (mounted.current) setConvertError(e?.message || '변환에 실패했어요. 다시 시도해주세요.');
    } finally {
      if (mounted.current) setConverting(false);
    }
  }

  function handleSendClick() {
    if (!canSend) return;
    setSendError('');
    setReplaceActive(Boolean(currentNotice)); // 화재는 확인 없이 대체, 그 외는 아래 'replace' 확인
    setConfirm(currentNotice && intent !== 'FIRE' ? 'replace' : 'send');
  }

  async function handleSendConfirm() {
    if (sending) return;
    setSending(true);
    setSendError('');
    try {
      const notice = await sendNotice({
        intent_type: intent,
        text_ko: text.trim(),
        text_easy: easy.trim() || text.trim(), // 요약 전이면 원문을 그대로 쉬운 글로
        text_en: trans.en.trim(),
        text_zh: trans.zh.trim(),
        text_ja: trans.ja.trim(),
        pictogram,
        widget: 'none',
        trigger_haptic: isEmergency,
        ...(replaceActive && { replace_active: true }),
      });
      if (!mounted.current) return;
      setConfirm(null);
      onSent?.(notice);
    } catch (e) {
      if (!mounted.current) return;
      if (e instanceof ApiError && e.code === 'active_exists' && !replaceActive) {
        // 서버에 송출 중인 공지가 있음 → 종료 후 송출 확인
        setReplaceActive(true);
        setConfirm('replace');
        return;
      }
      setConfirm(null);
      setSendError(e?.message ? `${SEND_ERROR} (${e.message})` : SEND_ERROR);
    } finally {
      if (mounted.current) setSending(false);
    }
  }

  function closeConfirm() {
    if (sending) return;
    setConfirm(null);
    setReplaceActive(false);
  }

  const intentLabel = INTENTS.find((i) => i.type === intent)?.label ?? '';
  const replaceDescription = `송출 중: ${
    currentNotice ? `${INTENT_LABELS[currentNotice.intent_type] ?? ''} · “${currentNotice.text_easy}”` : '다른 공지'
  }\n새 공지: ${intentLabel} · “${baseEasy || trimmed}”`;

  let dialog = null;
  if (confirm === 'replace') {
    dialog = (
      <ConfirmDialog
        title="현재 송출 중인 공지를 종료하고 새 공지를 송출할까요?"
        description={replaceDescription}
        confirmLabel="종료 후 송출"
        onConfirm={() => setConfirm('send')}
        onCancel={closeConfirm}
      />
    );
  } else if (confirm === 'send') {
    dialog = isEmergency ? (
      <ConfirmDialog
        tone="danger"
        title="비상 공지로 송출하시겠습니까?"
        description="송출 즉시 모든 관객 기기에 강한 진동과 화면 점멸이 작동합니다."
        confirmLabel="비상 송출"
        loading={sending}
        onConfirm={handleSendConfirm}
        onCancel={closeConfirm}
      />
    ) : (
      <ConfirmDialog
        title="이 공지를 전체 관객에게 송출할까요?"
        description={`${intentLabel} · “${baseEasy}”
송출하면 모든 관객 기기에 공지 팝업이 즉시 표시돼요.`}
        confirmLabel="송출"
        loading={sending}
        onConfirm={handleSendConfirm}
        onCancel={closeConfirm}
      />
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.scroll}>
        <div className={styles.field}>
          <p className={styles.label}>상황 유형</p>
          <div className={styles.chips}>
            {INTENTS.map((i) => (
              <button
                key={i.type}
                type="button"
                className={`${styles.chip} ${i.type === intent ? styles.chipActive : ''}`}
                aria-pressed={i.type === intent}
                onClick={() => setIntent(i.type)}
              >
                {i.label}
              </button>
            ))}
          </div>
        </div>

        <label className={styles.field}>
          <span className={styles.label}>공지 문구 입력 *</span>
          <AutoTextarea
            className={styles.input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="행동 지침을 짧게 입력하거나 안내할 내용을 작성해주세요"
          />
        </label>

        <div className={styles.convert}>
          <button
            type="button"
            className={styles.convertBtn}
            onClick={handleConvert}
            disabled={!trimmed || converting}
          >
            {converting ? '변환 중…' : '쉬운 글 요약 변환'}
          </button>
          <span
            className={`${styles.hint} ${convertError ? styles.hintError : ''}`}
            role={convertError ? 'alert' : undefined}
          >
            {converting
              ? '요약과 번역을 만들고 있어요'
              : convertError || '한 문장 행동 지침 + EN · ZH · JA 자동 생성'}
          </span>
        </div>

        <label className={styles.field}>
          <span className={styles.label}>한국어 쉬운 글 요약 · 클릭하여 수정</span>
          <AutoTextarea
            className={styles.input}
            value={easy}
            onChange={(e) => setEasy(e.target.value)}
            placeholder="[쉬운 글 요약 변환]을 누르면 한 문장 행동 지침이 만들어져요"
            disabled={converting}
          />
        </label>

        <h3 className={styles.sectionTitle}>송출 미리보기</h3>

        <div className={styles.preview}>
          <div className={styles.audience}>
            <div className={styles.picto}>
              <img className={styles.pictoImg} src={getPictogram(pictogram, 'none')} alt="" />
            </div>
            <span className={styles.pictoLabel}>{meta.pictoLabel}</span>
            <div className={styles.subtitleBar}>
              <p className={styles.subtitleText} lang={langText ? activeTab.lang : undefined}>
                {previewText}
              </p>
              <span className={styles.langChip}>{activeTab.chip}</span>
            </div>
          </div>

          <div className={styles.detail}>
            <div className={styles.langTabs} role="tablist">
              {LANG_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={t.key === lang}
                  lang={t.lang}
                  className={`${styles.chip} ${t.key === lang ? styles.chipActive : ''}`}
                  onClick={() => setLang(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className={styles.translations}>
              <p className={styles.transTitle}>번역본 (자동 생성)</p>
              {TRANS_ROWS.map((r) => (
                <div key={r.key} className={styles.transRow}>
                  <span className={styles.transCode}>{r.code}</span>
                  <AutoTextarea
                    className={styles.transInput}
                    lang={r.lang}
                    value={trans[r.key]}
                    onChange={(e) => setTrans((p) => ({ ...p, [r.key]: e.target.value }))}
                    placeholder="변환하면 자동으로 채워져요"
                    aria-label={`${r.code} 번역`}
                    disabled={converting}
                  />
                </div>
              ))}
            </div>

            <p className={styles.note}>
              {isEmergency
                ? '비상 유형은 관객 기기에 강한 진동과 화면 점멸이 함께 작동해요.'
                : '일반 공지는 진동·점멸 없이 팝업만 표시돼요.'}
            </p>
          </div>
        </div>
      </div>

      <div className={styles.footer}>
        {sendError && (
          <p className={styles.error} role="alert">
            {sendError}
          </p>
        )}
        <button type="button" className={styles.sendBtn} onClick={handleSendClick} disabled={!canSend}>
          {sending ? '송출 중…' : '송출'}
        </button>
      </div>

      {dialog}
    </div>
  );
}

export default DirectWrite;
