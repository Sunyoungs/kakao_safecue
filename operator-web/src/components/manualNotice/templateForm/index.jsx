import { useState } from 'react';
import ConfirmDialog from '../confirmDialog';
import ComposerFields from '../composer/ComposerFields';
import useComposer from '../composer/useComposer';
import { cleanText, fromSlash, toSlash } from '../../../utils/noticeView';
import { DEFAULT_PICTOGRAM, fromServerPictogram, toServerPictogram } from '../../../utils/pictogramCatalog';
import backIcon from '../../../assets/templateform_back.svg';
import closeIcon from '../../../assets/notice_close.svg';
import styles from '../composer/composer.module.css';

function initialFrom(template) {
  if (!template) return {};
  const intent = template.intent_type ?? '';
  return {
    intent,
    pictogram: fromServerPictogram(template.pictogram, intent) || DEFAULT_PICTOGRAM[intent] || '',
    timerOn: template.widget === 'timer',
    minutes: template.default_minutes ?? 10,
    text: toSlash(template.text_ko || template.text_easy),
    result: template.text_easy
      ? {
          text_easy: template.text_easy ?? '',
          text_en: template.text_en ?? '',
          text_zh: template.text_zh ?? '',
          text_ja: template.text_ja ?? '',
        }
      : null,
  };
}

// 수동 송출 > 템플릿 추가/수정/삭제 (OP-10)
// onBack({ code, action }): 저장·삭제 후 목록으로. 그냥 돌아가면 인자 없음
function TemplateForm({ template, store, onBack, onClose, onToast }) {
  const isEdit = Boolean(template);
  const c = useComposer(initialFrom(template));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const busy = saving || deleting || c.converting || c.retranslating;
  const canSave = Boolean(c.intent && c.pictogram && c.trimmed) && c.minutesValid && !c.editing && !busy;
  const isDefault = Boolean(template?.is_default);

  async function handleSave() {
    if (!canSave) return;
    setSaving(true);
    try {
      const result = await c.ensureConverted(); // 변환 전이면 저장하면서 변환
      const widget = c.timerOn ? 'timer' : c.intent === 'FIRE' ? 'map' : 'none';
      const payload = {
        intent_type: c.intent,
        text_ko: cleanText(fromSlash(c.text)),
        text_easy: result.text_easy,
        text_en: result.text_en,
        text_zh: result.text_zh,
        text_ja: result.text_ja,
        pictogram: toServerPictogram(c.pictogram),
        widget,
        trigger_haptic: c.intent === 'FIRE' || c.intent === 'POWER_OUT',
      };
      if (c.timerOn) payload.default_minutes = c.mins;
      const saved = isEdit ? await store.update(template.code, payload) : await store.add(payload);
      onToast?.('템플릿이 저장되었습니다', { tone: 'success' });
      onBack({ code: saved?.code ?? template?.code, action: isEdit ? 'updated' : 'added' });
    } catch (e) {
      setSaving(false);
      onToast?.(`템플릿을 저장하지 못했어요${e?.message ? ` (${e.message})` : ''}`, { tone: 'error' });
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await store.remove(template.code);
      onToast?.('템플릿이 삭제되었습니다', { tone: 'success' });
      onBack();
    } catch (e) {
      setDeleting(false);
      setConfirmOpen(false);
      onToast?.(`템플릿을 삭제하지 못했어요${e?.message ? ` (${e.message})` : ''}`, { tone: 'error' });
    }
  }

  return (
    <div className={styles.root}>
      <header className={styles.formHeader}>
        <button type="button" className={styles.backBtn} disabled={busy} onClick={() => onBack()}>
          <img src={backIcon} alt="" className={styles.backIcon} />
          템플릿 추가/수정
        </button>
        <button type="button" className={styles.closeBtn} aria-label="닫기" onClick={onClose}>
          <img src={closeIcon} alt="" className={styles.closeIcon} />
        </button>
      </header>

      <div className={styles.scroll}>
        <ComposerFields c={c} variant="template" onToast={onToast} />
      </div>

      <footer className={styles.footer}>
        {isEdit && (
          <>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnGhost}`}
              disabled={isDefault || busy}
              onClick={() => setConfirmOpen(true)}
            >
              삭제
            </button>
            {isDefault && <span className={styles.footerHint}>기본 비상 템플릿은 삭제할 수 없어요</span>}
          </>
        )}
        <span className={styles.grow} />
        <button type="button" className={`${styles.btn} ${styles.btnOutline}`} disabled={busy} onClick={() => onBack()}>
          취소
        </button>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={!canSave} onClick={handleSave}>
          {saving ? (c.converting ? '변환 중...' : '저장 중...') : '저장'}
        </button>
      </footer>

      {confirmOpen && (
        <ConfirmDialog
          align="center"
          tone="danger"
          title={'이 템플릿을\n삭제하시겠습니까?'}
          description={'삭제하면 템플릿 목록과\nAI 추천 후보에서 제거돼요.'}
          confirmLabel="삭제"
          cancelLabel="취소"
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => !deleting && setConfirmOpen(false)}
        />
      )}
    </div>
  );
}

export default TemplateForm;
