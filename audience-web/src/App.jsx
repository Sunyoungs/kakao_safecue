import { useCallback, useEffect, useRef, useState } from 'react';
import LanguageSelect from './components/language';
import NoticeButton from './components/noticeButton';
import NoticeHistory from './components/notice';
import NoticeOverlay from './components/noticeOverlay';
import useNoticeStream from './hooks/useNoticeStream';
import { USE_MOCK } from './api/client';
import { UI_TEXT, isEmergency } from './utils/notice';
import { parseTime, serverNow } from './utils/time';
import styles from './App.module.css';

const DEFAULT_SUBTITLE = {
  ko: '어디에서나, 당신의 언어로\n[오늘의 자막, 내일의 문화]\n-UNISTEP-',
  en: 'Anywhere, in your language\n[Today’s Subtitles, Tomorrow’s Culture]\n-UNISTEP-',
  zh: '随时随地，用您的语言\n[今日字幕，明日文化]\n-UNISTEP-',
  ja: 'どこでも、あなたの言葉で\n[今日の字幕、明日の文化]\n-UNISTEP-',
};

const LANG_STORAGE_KEY = 'safecue.language';
const ALERT_MS = 10000; // 비상 공지 진동·점멸 시간 (AU-01)
const FRESH_MS = 30000; // 재연결 때 다시 받은 오래된 송출 이벤트에는 진동하지 않음

// 1초 진동 · 0.5초 쉼 을 ms 동안 반복
function alertPattern(ms) {
  const pattern = [];
  for (let t = 0; t < ms; t += 1500) pattern.push(1000, 500);
  return pattern;
}

function vibrate(pattern) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // 진동을 지원하지 않는 기기 (iOS Safari 등)
  }
}

function loadLanguage() {
  try {
    return localStorage.getItem(LANG_STORAGE_KEY) || 'ko';
  } catch {
    return 'ko';
  }
}

function App() {
  useEffect(() => {
    async function enterFullscreen() {
      try {
        await document.documentElement.requestFullscreen();
        await screen.orientation?.lock?.('landscape').catch(() => {});
      } catch {
        // 전체 화면을 지원하지 않는 브라우저
      }
    }
    window.addEventListener('pointerup', enterFullscreen, { once: true });
    return () => window.removeEventListener('pointerup', enterFullscreen);
  }, []);

  // 선택한 언어는 이후 공지에도 유지 (AU-04)
  const [language, setLanguage] = useState(loadLanguage);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [alertUntil, setAlertUntil] = useState(0);
  const alertUntilRef = useRef(0);

  const startAlert = useCallback((ms) => {
    const until = ms > 0 ? serverNow() + ms : 0;
    alertUntilRef.current = until;
    setAlertUntil(until);
    vibrate(ms > 0 ? alertPattern(ms) : 0);
  }, []);

  // 송출·정정·종료에 따른 진동·점멸 (AU-01, AU-07)
  const handleEvent = useCallback(
    (kind, notice, prev) => {
      const active = kind !== 'ENDED' && notice && notice.status !== 'ENDED';
      if (!active) {
        startAlert(0);
        return;
      }

      const isNew = kind === 'CREATED' || prev?.id !== notice.id;
      if (isNew) {
        setIsHistoryOpen(false); // 팝업이 뜨면 지난 공지 화면은 닫는다
        if (!isEmergency(notice)) {
          startAlert(0);
          return;
        }
        const age = Math.max(0, serverNow() - parseTime(notice.created_at)) || 0;
        const remain = kind === 'CREATED' ? (age < FRESH_MS ? ALERT_MS : 0) : ALERT_MS - age;
        startAlert(remain);
        return;
      }

      // 정정: 1초 진동 (비상 진동 중이면 그대로 둔다)
      if (serverNow() >= alertUntilRef.current) vibrate(1000);
    },
    [startAlert],
  );

  const { notice, status, inject } = useNoticeStream({ onEvent: handleEvent });

  function changeLanguage(code) {
    setLanguage(code);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, code);
    } catch {
      // 저장소를 쓸 수 없는 브라우저
    }
  }

  // 개발용 목업 (VITE_API_BASE_URL 없이): 콘솔에서 window.__mock.show('FIRE') 등
  useEffect(() => {
    if (!import.meta.env.DEV || !USE_MOCK) return undefined;
    let current = null;
    let seq = 100;
    const MOCK = {
      FIRE: { pictogram: 'fire', widget: 'map', trigger_haptic: true, text_easy: '화재 발생\n비상구로 침착 대피', text_en: 'Fire alarm\nEvacuate calmly via the nearest exit' },
      POWER_OUT: { pictogram: 'powerout', trigger_haptic: true, text_easy: '정전 발생\n자리에서 대기해 주세요', text_en: 'Power outage\nPlease stay in your seat' },
      INTERMISSION: { pictogram: 'timer', widget: 'timer', minutes: 15, text_easy: '15분 쉬는 시간\n2부 20:05 시작', text_en: '15-minute intermission\nAct 2 starts at 20:05' },
      PAUSE: { pictogram: 'pause', text_easy: '공연 일시 중단\n재개 시간 미정', text_en: 'Show paused\nResume time TBD' },
      DELAY: { pictogram: 'delay', text_easy: '공연 10분 지연\n19:40 시작', text_en: 'Show delayed 10 min\nStarts at 19:40' },
      ETIQUETTE: {
        pictogram: 'etiquette',
        text_easy: '함께 만드는 공연 문화\n\n중간 퇴장 시,\n재입장 불가\n\n전자기기 사용 금지\n\n음식 섭취 금지\n\n대화 금지',
      },
    };
    window.__mock = {
      show: (intent = 'INTERMISSION') => {
        seq += 1;
        const now = serverNow();
        const base = MOCK[intent] ?? MOCK.INTERMISSION;
        current = {
          id: seq,
          intent_type: intent,
          widget: 'none',
          ...base,
          expires_at: base.widget === 'timer' ? new Date(now + base.minutes * 60000).toISOString() : null,
          status: 'ACTIVE',
          revision: 0,
          created_at: new Date(now).toISOString(),
        };
        inject('CREATED', current);
      },
      correct: (changes = {}) => {
        if (!current) return;
        current = { ...current, ...changes, revision: current.revision + 1 };
        inject('UPDATED', current);
      },
      end: () => {
        if (!current) return;
        inject('ENDED', { ...current, status: 'ENDED' });
        current = null;
      },
    };
    return () => {
      delete window.__mock;
    };
  }, [inject]);

  if (isHistoryOpen && !notice) {
    return <NoticeHistory language={language} onClose={() => setIsHistoryOpen(false)} />;
  }

  return (
    <main className={styles.screen}>
      <header className={styles.topBar}>
        <LanguageSelect language={language} onChangeLanguage={changeLanguage} />
        <NoticeButton disabled={Boolean(notice)} onClick={() => setIsHistoryOpen(true)} />
      </header>

      {status === 'reconnecting' && (
        <p className={styles.connection} role="status">
          {UI_TEXT.reconnecting[language] ?? UI_TEXT.reconnecting.ko}
        </p>
      )}

      {notice ? (
        <NoticeOverlay key={notice.id} notice={notice} language={language} alertUntil={alertUntil} />
      ) : (
        <section className={styles.subtitleArea}>
          <p className={styles.subtitleText} lang={language}>
            {DEFAULT_SUBTITLE[language] || DEFAULT_SUBTITLE.ko}
          </p>
        </section>
      )}
    </main>
  );
}

export default App;
