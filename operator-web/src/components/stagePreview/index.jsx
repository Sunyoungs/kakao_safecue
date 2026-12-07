import useNow from '../../hooks/useNow';
import { formatCountdown } from '../../utils/notice';
import { etiquettePictogram } from '../../utils/noticeDraft';
import { isPagedNotice, rotatingPageIndex, splitPages } from '../../utils/noticeView';
import { getPictogram } from '../../utils/pictogram';
import styles from './stagePreview.module.css';

// 무대 화면 미리보기. 송출 중인 공지가 있으면 관객 화면처럼 픽토그램 + 쉬운 글을 보여준다
function StagePreview({ languageLabel = '한국어', text, notice = null }) {
  const paged = isPagedNotice(notice);
  const hasTimer = notice?.widget === 'timer' && Boolean(notice?.expires_at);
  const now = useNow(1000, Boolean(notice) && (paged || hasTimer));

  if (!notice) {
    return (
      <div className={styles.screen}>
        <span className={styles.chip}>{languageLabel}</span>
        <p className={styles.text}>{text}</p>
      </div>
    );
  }

  const pages = splitPages(notice.text_easy);
  const page = paged ? rotatingPageIndex(notice.created_at, pages.length, now) : 0;
  const body = paged ? pages[page] : notice.text_easy;
  const pictogram = paged ? etiquettePictogram(page) : notice.pictogram;
  const isFire = notice.intent_type === 'FIRE';

  return (
    <div className={`${styles.screen} ${styles.split}`}>
      <span className={styles.chip}>{languageLabel}</span>
      <div className={`${styles.left} ${isFire ? styles.leftFire : ''}`}>
        <img
          src={getPictogram(pictogram, notice.widget, notice.intent_type)}
          alt=""
          className={styles.picto}
        />
        {hasTimer && (
          <div className={styles.timerBox}>
            <strong>{formatCountdown(notice.expires_at, now)}</strong>
            <span>남음</span>
          </div>
        )}
      </div>
      <div className={styles.right}>
        <p className={styles.noticeText}>{body}</p>
      </div>
    </div>
  );
}

export default StagePreview;
