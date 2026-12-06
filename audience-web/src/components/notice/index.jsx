import { useEffect, useState } from 'react';
import closeIcon from '../../assets/close.svg';
import { fetchPastNotices } from '../../api/noticeApi';
import { oneLine, splitPages, textFor } from '../../utils/notice';
import { getPictogram } from '../../utils/pictogram';
import { kstHHMM, msUntilKstMidnight, parseTime, serverNow } from '../../utils/time';
import styles from './notice.module.css';

// 지난 공지 목록 (AU-06): GET /notices/past, 최신순, 선택한 언어로 표시
function NoticeHistory({ language, onClose }) {
  const [state, setState] = useState({ status: 'loading', notices: [] });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchPastNotices({ signal: controller.signal })
      .then((notices) => setState({ status: 'done', notices }))
      .catch((e) => {
        if (e?.name !== 'AbortError') setState({ status: 'error', notices: [] });
      });
    return () => controller.abort();
  }, [reloadKey]);

  // 목록을 연 채로 자정이 지나면 다시 불러와 비운다
  useEffect(() => {
    const id = setTimeout(() => setReloadKey((k) => k + 1), msUntilKstMidnight(serverNow()) + 1000);
    return () => clearTimeout(id);
  }, [reloadKey]);

  const { status, notices } = state;

  return (
    <section className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <h2 className={styles.title}>지난 공지</h2>
          <span className={styles.sortLabel}>최신순</span>
        </div>

        <button type="button" className={styles.closeBtn} onClick={onClose}>
          <img src={closeIcon} alt="" className={styles.closeIcon} />
          <span>닫기</span>
        </button>
      </header>

      <ul className={styles.list}>
        {status === 'loading' && <li className={styles.empty}>불러오는 중...</li>}
        {status === 'error' && (
          <li className={styles.empty}>
            지난 공지를 불러오지 못했어요.
            <button
              type="button"
              className={styles.retryBtn}
              onClick={() => {
                setState({ status: 'loading', notices: [] });
                setReloadKey((k) => k + 1);
              }}
            >
              다시 시도
            </button>
          </li>
        )}
        {status === 'done' && notices.length === 0 && (
          <li className={styles.empty}>아직 수신된 공지가 없습니다.</li>
        )}
        {status === 'done' &&
          notices.map((item) => {
            const icon = getPictogram(item.pictogram, item.intent_type);
            return (
              <li key={item.id} className={styles.row}>
                <span className={styles.time}>{kstHHMM(parseTime(item.created_at))}</span>
                <div className={styles.iconBox}>{icon && <img src={icon} alt="" className={styles.icon} />}</div>
                <div className={styles.content}>
                  {item.revision > 0 && <span className={styles.correctedBadge}>정정됨</span>}
                  <p className={styles.text} lang={language}>
                    {splitPages(textFor(item, language)).map(oneLine).join(' · ')}
                  </p>
                </div>
              </li>
            );
          })}
      </ul>
    </section>
  );
}

export default NoticeHistory;
