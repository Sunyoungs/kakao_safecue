import { useEffect } from 'react';
import checkIcon from '../../assets/alert_check.svg';
import styles from './toast.module.css';

// 화면 상단 토스트 (프로토타입 '공지가 송출되었습니다'). 버튼(재시도 등)이 있으면 닫을 때까지 유지한다.
// tone: 'success'(체크 아이콘) | 'error' | 'default'
function Toast({ message, tone = 'default', actionLabel, onAction, onClose, duration = 3000 }) {
  useEffect(() => {
    if (actionLabel) return undefined;
    const id = setTimeout(() => onClose?.(), duration);
    return () => clearTimeout(id);
  }, [actionLabel, duration, onClose]);

  return (
    <div className={`${styles.toast} ${tone === 'error' ? styles.error : ''}`} role="status">
      {tone === 'success' && <img src={checkIcon} alt="" className={styles.icon} />}
      <span className={styles.message}>{message}</span>
      {actionLabel && (
        <button
          type="button"
          className={styles.action}
          onClick={() => {
            onClose?.();
            onAction?.();
          }}
        >
          {actionLabel}
        </button>
      )}
      {actionLabel && (
        <button type="button" className={styles.close} onClick={onClose}>
          닫기
        </button>
      )}
    </div>
  );
}

export default Toast;
