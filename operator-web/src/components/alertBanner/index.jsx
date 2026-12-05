import Button from '../button';
import alertIcon from '../../assets/alert_warning.svg';
import closeIcon from '../../assets/alert_close.svg';
import styles from './alertBanner.module.css';

// tone: 'error'(빨강, 연결 끊김) | 'notice'(노랑, 일반 공지 감지) | 'emergency'(빨강, 비상 공지 감지)
// icon: 생략하면 error 만 경고 아이콘, null 이면 아이콘 없음
function AlertBanner({ message, actionLabel, onAction, onClose, tone = 'error', icon }) {
  const iconSrc = icon === undefined ? (tone === 'error' ? alertIcon : null) : icon;
  return (
    <div className={`${styles.banner} ${styles[tone] ?? ''}`} role={tone === 'error' ? 'alert' : 'status'}>
      {iconSrc && <img src={iconSrc} alt="" className={styles.icon} />}
      <span className={styles.message}>{message}</span>
      {actionLabel && (
        <Button variant="outline" size="sm" onClick={onAction}>{actionLabel}</Button>
      )}
      <button type="button" className={styles.close} onClick={onClose} aria-label="닫기">
        <img src={closeIcon} alt="" className={styles.closeIcon} />
      </button>
    </div>
  );
}

export default AlertBanner;