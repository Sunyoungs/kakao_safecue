import { useState } from 'react';
import ConfirmDialog from '../confirmDialog';
import ComposerFields from '../composer/ComposerFields';
import useComposer from '../composer/useComposer';
import { ApiError } from '../../../api/client';
import { sendNotice } from '../../../api/noticeApi';
import { INTENT_LABELS } from '../../../utils/notice';
import { cleanText, fromSlash } from '../../../utils/noticeView';
import { toServerPictogram } from '../../../utils/pictogramCatalog';
import styles from '../composer/composer.module.css';

const SEND_ERROR = '송출에 실패했습니다. 다시 시도해주세요';

// 직접 작성한 공지의 intent_type: 고른 픽토그램으로 정한다 (서버 필수 값)
function intentFor(kind, pictogram) {
  if (kind === 'emergency') {
    if (pictogram === 'fire') return 'FIRE';
    if (pictogram === 'powerout') return 'POWER_OUT';
    return 'INFO'; // 그 밖의 비상 공지는 trigger_haptic 으로 진동·점멸
  }
  if (pictogram === 'pause') return 'PAUSE';
  if (pictogram === 'delay') return 'DELAY';
  if (pictogram === 'timer') return 'INTERMISSION';
  if (pictogram === 'etiquette' || pictogram?.startsWith('no_')) return 'ETIQUETTE';
  return 'INFO';
}

const firstLine = (t) => String(t ?? '').split('\n')[0];

// 수동 송출 > 공지 직접 작성 (OP-11)
function DirectWrite({ currentNotice = null, onSent, onToast }) {
  const c = useComposer({ intent: 'general' });
  const [confirm, setConfirm] = useState(null); // null | 'replace' | 'send'
  const [replaceActive, setReplaceActive] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  const emergency = c.intent === 'emergency';
  const intentType = intentFor(c.intent, c.pictogram);
  const busy = sending || c.converting || c.retranslating;
  const canSend = Boolean(c.trimmed && c.pictogram) && c.minutesValid && !c.editing && !busy;
  const sendLabel = emergency ? '비상 송출' : '송출';

  async function handleSendClick() {
    if (!canSend) return;
    try {
      await c.ensureConverted(); // 변환 전이면 먼저 쉬운 글·번역을 만든다
    } catch {
      return; // 변환 오류는 입력란 아래에 표시된다
    }
    const autoReplace = intentType === 'FIRE' && Boolean(currentNotice); // 화재는 확인 없이 대체
    setReplaceActive(Boolean(currentNotice));
    setConfirm(currentNotice && !autoReplace ? 'replace' : 'send');
  }

  async function doSend() {
    if (sending) return;
    setSending(true);
    try {
      const r = c.result;
      const widget = c.timerOn ? 'timer' : intentType === 'FIRE' ? 'map' : 'none';
      const payload = {
        intent_type: intentType,
        text_ko: cleanText(fromSlash(c.text)),
        text_easy: r.text_easy || cleanText(fromSlash(c.text)),
        text_en: r.text_en,
        text_zh: r.text_zh,
        text_ja: r.text_ja,
        pictogram: toServerPictogram(c.pictogram),
        widget,
        trigger_haptic: emergency,
      };
      if (c.timerOn) payload.minutes = c.mins;
      if (replaceActive) payload.replace_active = true;
      const notice = await sendNotice(payload);
      setSending(false);
      setConfirm(null);
      setFailed(false);
      onSent?.(notice);
    } catch (e) {
      setSending(false);
      if (e instanceof ApiError && e.code === 'active_exists' && !replaceActive) {
        // 화면은 몰랐지만 서버에 송출 중인 공지가 있음 → 종료 후 송출 확인
        setReplaceActive(true);
        setConfirm('replace');
        return;
      }
      setConfirm(null);
      setFailed(true);
      onToast?.(SEND_ERROR, { tone: 'error' });
    }
  }

  function closeConfirm() {
    if (sending) return;
    setConfirm(null);
    setReplaceActive(false);
  }

  let dialog = null;
  if (confirm === 'replace') {
    const line = (n) => `${INTENT_LABELS[n?.intent_type] ?? '공지'} · “${firstLine(n?.text_easy)}”`;
    dialog = (
      <ConfirmDialog
        align="center"
        tone={emergency ? 'danger' : 'default'}
        title={'현재 송출 중인 공지를 종료하고\n새 공지를 송출할까요?'}
        description={`송출 중: ${currentNotice ? line(currentNotice) : '다른 공지'}\n새 공지: ${line({
          intent_type: intentType,
          text_easy: c.result.text_easy,
        })}`}
        confirmLabel={emergency ? '종료 후 비상 송출' : '종료 후 송출'}
        loading={sending}
        onConfirm={doSend}
        onCancel={closeConfirm}
      />
    );
  } else if (confirm === 'send') {
    dialog = (
      <ConfirmDialog
        align="center"
        tone={emergency ? 'danger' : 'default'}
        title={emergency ? '비상 공지로\n송출하시겠습니까?' : '이 공지를 전체 관객에게\n송출할까요?'}
        description={
          emergency ? '관객 기기에 강한 진동과\n화면 점멸이 즉시 작동해요.' : '송출하면 관객 기기에\n공지 팝업이 즉시 표시돼요.'
        }
        confirmLabel={sendLabel}
        loading={sending}
        onConfirm={doSend}
        onCancel={closeConfirm}
      />
    );
  }

  let buttonText = failed ? `다시 ${sendLabel}` : sendLabel;
  if (sending) buttonText = '송출 중...';
  else if (c.converting) buttonText = '변환 중...';

  return (
    <div className={styles.root}>
      <div className={styles.scroll}>
        <ComposerFields c={c} variant="direct" onToast={onToast} />
      </div>

      <footer className={styles.footer}>
        <button
          type="button"
          className={`${styles.btn} ${styles.btnFull} ${emergency ? styles.btnDanger : styles.btnPrimary}`}
          disabled={!canSend}
          onClick={handleSendClick}
        >
          {buttonText}
        </button>
      </footer>

      {dialog}
    </div>
  );
}

export default DirectWrite;
