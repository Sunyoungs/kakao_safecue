import noticeIcon from '../../assets/notice.svg';
import styles from './noticeButton.module.css';

// 공지 팝업이 떠 있는 동안에는 지난 공지에 들어갈 수 없다 (AU-06)
function NoticeButton({ onClick, disabled = false }) {
  return (
    <button type="button" className={styles.button} onClick={onClick} disabled={disabled}>
      <img src={noticeIcon} alt="" className={styles.icon} />
      <span>지난 공지</span>
    </button>
  );
}

export default NoticeButton;