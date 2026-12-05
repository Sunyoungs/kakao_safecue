import { useEffect, useId, useRef } from 'react';
import styles from './confirmDialog.module.css';

// 공용 확인 팝업. 전체 화면 dim + 중앙 카드 (Figma 04/09/10/14/16 확인 팝업)
// props: { title, description, confirmLabel, cancelLabel, tone: 'default' | 'danger', align: 'left' | 'center', loading, onConfirm, onCancel }
// align='center': 대시보드 송출 확인 팝업 (가운데 정렬, 버튼 2개 같은 너비)
function ConfirmDialog({
  title,
  description,
  confirmLabel = '확인',
  cancelLabel = '취소',
  tone = 'default',
  align = 'left',
  loading = false,
  onConfirm,
  onCancel,
}) {
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef(null);
  const cardRef = useRef(null);

  useEffect(() => {
    const prev = document.activeElement;
    cancelRef.current?.focus();
    return () => {
      if (prev && typeof prev.focus === 'function') prev.focus();
    };
  }, []);

  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (!loading) onCancel?.();
      return;
    }
    if (e.key === 'Tab') {
      const items = cardRef.current?.querySelectorAll('button:not(:disabled)');
      if (!items || items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  return (
    <div
      className={styles.dim}
      onKeyDown={handleKeyDown}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel?.();
      }}
    >
      <div
        ref={cardRef}
        className={`${styles.card} ${align === 'center' ? styles.center : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
      >
        <p id={titleId} className={styles.title}>
          {title}
        </p>
        {description && (
          <p id={descId} className={styles.description}>
            {description}
          </p>
        )}
        <div className={styles.actions}>
          <button
            ref={cancelRef}
            type="button"
            className={`${styles.btn} ${styles.cancel}`}
            onClick={onCancel}
            disabled={loading}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`${styles.btn} ${tone === 'danger' ? styles.danger : styles.confirm}`}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? '처리 중…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialog;
