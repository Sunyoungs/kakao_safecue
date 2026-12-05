import { useEffect, useRef, useState } from 'react';
import Button from '../button';
import EmptyBox from '../emptyBox';
import chevronRight from '../../assets/chevron_right.svg';
import { BAR_COUNT, MIC_ERROR_MESSAGES } from '../../hooks/useMicrophone';
import { formatKst } from '../../utils/notice';
import styles from './liveCapture.module.css';

const LEVEL_BARS = Array.from({ length: BAR_COUNT });
const PEAK_FROM = BAR_COUNT - 2; // 마지막 2칸이 켜지면 빨강 (입력 음량 과다, OP-06)

// 실시간 수음 (OP-01, OP-06, OP-07)
function LiveCapture({ status, errorType, level, logs, highlightIds = [], sttError = '', onToggle, onRetry }) {
  const isOn = status === 'connected' || status === 'requesting';
  const listRef = useRef(null);
  const [follow, setFollow] = useState(true); // 맨 아래를 보고 있으면 자동 스크롤

  useEffect(() => {
    const el = listRef.current;
    if (follow && el) el.scrollTop = el.scrollHeight;
  }, [logs, follow]);

  function handleScroll(e) {
    const el = e.currentTarget;
    setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 8);
  }

  function jumpToLatest() {
    setFollow(true);
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }

  const showLogs = logs.length > 0 && (status === 'connected' || status === 'idle');

  let body;
  if (status === 'error') {
    body = (
      <EmptyBox tone="error" title={MIC_ERROR_MESSAGES[errorType] || MIC_ERROR_MESSAGES.unknown}>
        <Button variant="outline" size="sm" onClick={onRetry}>
          다시 시도
        </Button>
      </EmptyBox>
    );
  } else if (showLogs) {
    body = (
      <div className={styles.logWrap}>
        <ul className={styles.logList} ref={listRef} onScroll={handleScroll}>
          {logs.map((log) => {
            if (log.kind === 'pause') {
              return (
                <li key={log.id} className={styles.logItem}>
                  <span className={styles.logTime}>{formatKst(log.ts, true)}</span>
                  <span className={styles.logPause}>수음 일시정지</span>
                </li>
              );
            }
            const highlighted = highlightIds.includes(log.id);
            return (
              <li key={log.id} className={`${styles.logItem} ${highlighted ? styles.logHighlight : ''}`}>
                <span className={styles.logTime}>{formatKst(log.ts, true)}</span>
                <span
                  className={`${styles.logText} ${log.unclear ? styles.logUnclear : ''} ${
                    log.final ? '' : styles.logPartial
                  }`}
                >
                  {log.text || '[음성 불분명]'}
                </span>
              </li>
            );
          })}
        </ul>
        {!follow && (
          <button type="button" className={styles.jumpBtn} onClick={jumpToLatest}>
            ↓ 최신 로그로 이동
          </button>
        )}
      </div>
    );
  } else if (status === 'requesting') {
    body = <EmptyBox title="마이크를 연결하고 있어요..." />;
  } else if (status === 'connected') {
    body = <EmptyBox title="마이크 수음이 시작되면 음성 인식 로그가 표시됩니다" />;
  } else {
    body = <EmptyBox title="수음 기능이 꺼져있어요" />;
  }

  return (
    <section className={styles.card}>
      <header className={styles.header}>
        <h2 className={styles.title}>
          실시간 수음
          <img src={chevronRight} alt="" className={styles.chevron} />
        </h2>

        <div className={styles.controls}>
          <span className={styles.levelLabel}>{status === 'connected' ? '수음' : '수음 전'}</span>
          <div className={styles.levels}>
            {LEVEL_BARS.map((_, i) => {
              const on = status === 'connected' && i < level;
              return (
                <span
                  key={i}
                  className={`${styles.bar} ${on ? styles.barOn : ''} ${
                    on && level > PEAK_FROM && i >= PEAK_FROM ? styles.barPeak : ''
                  }`}
                />
              );
            })}
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isOn}
            aria-label="수음"
            className={`${styles.switch} ${isOn ? styles.switchOn : ''}`}
            onClick={onToggle}
          >
            <span className={styles.knob} />
          </button>
          <span className={styles.switchLabel}>{isOn ? 'ON' : 'OFF'}</span>
        </div>
      </header>

      {sttError && status === 'connected' && <p className={styles.sttError}>{sttError}</p>}
      {body}
    </section>
  );
}

export default LiveCapture;
