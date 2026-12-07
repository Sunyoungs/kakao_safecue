import { useCallback, useEffect, useRef, useState } from 'react';
import Layout from '../components/layout';
import StatusBar from '../components/statusBar';
import AlertBanner from '../components/alertBanner';
import LiveCapture from '../components/liveCapture';
import StagePreview from '../components/stagePreview';
import CircleControlButton from '../components/circleButton';
import CurrentNotice from '../components/currentNotice';
import SubtitleList from '../components/subtitleList';
import NoticePanel from '../components/noticePanel';
import ConfirmDialog from '../components/manualNotice/confirmDialog';
import Toast from '../components/toast';
import useMicrophone from '../hooks/useMicrophone';
import useOperatorSocket from '../hooks/useOperatorSocket';
import useNow from '../hooks/useNow';
import { MOCK_TEMPLATES, endNotice, fetchActiveNotice, updateNotice } from '../api/noticeApi';
import { INTENT_LABELS, isEmergency } from '../utils/notice';
import { playAlertSound } from '../utils/alertSound';
import prevIcon from '../assets/prev.svg';
import nextIcon from '../assets/next.svg';
import blackoutIcon from '../assets/black.svg';
import playIcon from '../assets/start.svg';
import stopIcon from '../assets/stop.svg';
import noticeIcon from '../assets/notice.svg';
import styles from './Dashboard.module.css';

// 공연 정보는 v0.1 에서 프론트 고정값 (API 명세: 공연·회차 API 는 오롯 연동 때 검토)
// 공연 정보: 공연 선택 기능이 생기기 전까지 제목·시작 시각은 고정, 날짜는 오늘(한국 시각)
const SHOW = { title: '뮤지컬 <레베카>', startTime: '19:30' };
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function kstDateLabel(ms) {
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}.${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())} (${WEEKDAYS[d.getUTCDay()]})`;
}

// 화면만 있는 영역 (기능 없음): 우측 자막 목록, 무대 화면
const MOCK_SUBTITLES = [
  { id: 1, text: '함께 만드는 공연 문화\n중간 퇴장 시, 재입장 불가\n공연 중 전자기기 사용 금지\n대화와 음식 섭취는 삼가주세요' },
  { id: 2, text: '왼쪽 메뉴를 누르시면\n언어를 변경하실 수 있습니다.\n공연 중엔 조작을 삼가해주세요.' },
  { id: 3, text: '함께 만드는 공연 문화\n중간 퇴장 시, 재입장 불가\n공연 중 전자기기 사용 금지\n대화와 음식 섭취는 삼가주세요' },
  { id: 4, text: '왼쪽 메뉴를 누르시면\n언어를 변경하실 수 있습니다.\n공연 중엔 조작을 삼가해주세요.' },
  { id: 5, text: '함께 만드는 공연 문화\n중간 퇴장 시, 재입장 불가\n공연 중 전자기기 사용 금지\n대화와 음식 섭취는 삼가주세요' },
];
const IDLE_SUBTITLE = '어디에서나, 당신의 언어로\n[오늘의 자막, 내일의 문화]\n-UNISTEP-';

// 감지 배너 문구: "공지가 감지되었어요. <공연 일시중단 공지>"
const BANNER_LABELS = { ...INTENT_LABELS, PAUSE: '공연 일시중단' };

// 개발용 window.__mock.detect(유형) 에서 쓰는 STT 예시 문장
const MOCK_SPEECH = {
  INTERMISSION: '1부 공연이 모두 끝났습니다 잠시 휴식 후 2부가 시작됩니다',
  PAUSE: '관객 여러분 무대 점검으로 공연을 잠시 중단하겠습니다',
  DELAY: '관객 여러분 입장 관계로 공연을 10분 늦게 시작하겠습니다',
  ETIQUETTE: '공연 중 사진 촬영과 녹음은 금지되어 있습니다',
  POWER_OUT: '정전입니다 관객 여러분 자리에서 잠시 기다려 주세요',
  FIRE: '불이 났습니다 관객 여러분 비상구로 이동해 주세요',
};

function Dashboard() {
  const [isNoticeOpen, setIsNoticeOpen] = useState(false);
  const [focusId, setFocusId] = useState(null);
  const [detection, setDetection] = useState(null); // 감지 배너에 띄울 추천
  const [hasUnseen, setHasUnseen] = useState(false); // [공지] 버튼 초록 점
  const [currentNotice, setCurrentNotice] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [endConfirm, setEndConfirm] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [serverBannerClosedAt, setServerBannerClosedAt] = useState(-1);
  const [micBannerClosed, setMicBannerClosed] = useState(false);
  const today = useNow(60000); // 날짜 표시용 (자정이 지나면 1분 안에 바뀜)
  const [toast, setToast] = useState(null);
  const panelOpenRef = useRef(false);
  const toastSeqRef = useRef(0);

  // 새 AI 추천: 비상이면 알림음, 패널이 닫혀 있으면 감지 배너 + 초록 점
  const handleSuggestion = useCallback((s) => {
    if (isEmergency(s.intent_type, s.template?.trigger_haptic)) playAlertSound();
    if (!panelOpenRef.current) {
      setDetection(s);
      setHasUnseen(true);
    }
  }, []);

  const socket = useOperatorSocket({ onSuggestion: handleSuggestion });
  const mic = useMicrophone({ onAudio: socket.sendAudio });
  const { start: startMic } = mic;
  const { inject } = socket;

  const showToast = useCallback((message, options = {}) => {
    toastSeqRef.current += 1;
    setToast({ id: toastSeqRef.current, message, ...options });
  }, []);
  const closeToast = useCallback(() => setToast(null), []);

  // 첫 진입 시 마이크 권한 요청 → 허용하면 바로 수음 (OP-01)
  useEffect(() => {
    startMic();
  }, [startMic]);

  // 서버에 붙을 때마다 현재 송출 중인 공지를 맞춘다 (OP-05)
  useEffect(() => {
    if (socket.status !== 'connected') return undefined;
    let cancelled = false;
    fetchActiveNotice()
      .then((notice) => {
        if (cancelled) return;
        setCurrentNotice(notice);
        setLastSyncedAt(new Date().toISOString());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [socket.status]);

  // 개발용 (VITE_API_BASE_URL 없이): 콘솔에서 window.__mock.detect('FIRE') 등
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    let seq = 1000;
    const say = (text, unclear = false) => {
      seq += 1;
      inject({ type: 'transcript', id: seq, text, unclear, is_final: true, ts: new Date().toISOString() });
      return seq;
    };
    window.__mock = {
      say,
      detect: (intent = 'INTERMISSION') => {
        const template = MOCK_TEMPLATES.find((t) => t.intent_type === intent) ?? MOCK_TEMPLATES[0];
        const text = MOCK_SPEECH[intent] ?? template.text_ko;
        const id = say(text);
        const now = Date.now();
        inject({
          type: 'suggestion',
          suggestion_id: `s-${id}`,
          intent_type: template.intent_type,
          stt_text: text,
          source_transcript_id: id,
          template,
          ts: new Date(now).toISOString(),
          expires_at: new Date(now + 5 * 60 * 1000).toISOString(),
        });
      },
      audience: (count = 132) => inject({ type: 'audience_count', count }),
      aiFail: () => inject({ type: 'error', code: 'AI_FAILED', message: 'AI 추천을 불러오지 못했습니다.' }),
      serverDown: (down = true) => {
        window.__mockServerDown = down;
      },
    };
    return () => {
      delete window.__mock;
    };
  }, [inject]);

  const isCapturing = mic.status === 'connected' || mic.status === 'requesting';
  const serverOk = socket.status === 'connected';
  const showServerBanner =
    socket.status === 'disconnected' && serverBannerClosedAt !== socket.disconnectCount;
  const showMicBanner = mic.status === 'error' && mic.errorType === 'disconnected' && !micBannerClosed;
  const detectionLive =
    detection && socket.suggestions.some((s) => s.suggestion_id === detection.suggestion_id);

  function openPanel(suggestionId = null) {
    panelOpenRef.current = true;
    setFocusId(suggestionId);
    setIsNoticeOpen(true);
    setDetection(null);
    setHasUnseen(false);
  }

  function closePanel() {
    panelOpenRef.current = false;
    setIsNoticeOpen(false);
  }

  function startCapture() {
    setMicBannerClosed(false);
    socket.setMic(true);
    mic.start();
  }

  function handleToggleCapture() {
    if (isCapturing) {
      mic.stop();
      socket.setMic(false);
      socket.markPaused();
    } else {
      startCapture();
    }
  }

  // suggestionId 가 있으면 AI 추천에서 송출한 것. 송출하면 패널을 닫고 현재 송출 중인 공지로 알린다
  function handleSent(notice, suggestionId) {
    setCurrentNotice(notice);
    const emergency = isEmergency(notice?.intent_type, notice?.trigger_haptic);
    showToast(emergency ? '비상 공지가 송출되었습니다' : '공지가 송출되었습니다', { tone: 'success' });
    if (suggestionId) socket.dismissSuggestion(suggestionId);
    closePanel();
  }

  // 공지 정정 (OP-04): PATCH /notices/{id}. 실패하면 CurrentNotice 가 오류를 보여준다
  async function handleCorrect(payload) {
    const updated = await updateNotice(currentNotice.id, payload);
    setCurrentNotice(updated);
    showToast('공지가 정정되었습니다', { tone: 'success' });
  }

  async function handleEndConfirm() {
    if (!currentNotice || isEnding) return;
    setIsEnding(true);
    try {
      await endNotice(currentNotice.id);
      setCurrentNotice(null);
      setEndConfirm(false);
      showToast('공지가 종료되었습니다', { tone: 'success' });
    } catch {
      setEndConfirm(false);
      showToast('요청에 실패했습니다', {
        tone: 'error',
        actionLabel: '재시도',
        onAction: () => setEndConfirm(true),
      });
    } finally {
      setIsEnding(false);
    }
  }

  const banners = [];
  if (showServerBanner) {
    banners.push(
      <AlertBanner
        key="server"
        message="서버 연결이 끊어졌습니다. 네트워크 상태를 확인한 후 다시 연결해주세요."
        actionLabel="다시 연결"
        onAction={socket.retry}
        onClose={() => setServerBannerClosedAt(socket.disconnectCount)}
      />,
    );
  }
  if (showMicBanner) {
    banners.push(
      <AlertBanner
        key="mic"
        message="마이크 연결이 끊어졌습니다. 장치를 확인한 뒤 다시 시도해주세요."
        actionLabel="다시 시도"
        onAction={startCapture}
        onClose={() => setMicBannerClosed(true)}
      />,
    );
  }
  if (detectionLive && !isNoticeOpen) {
    const emergency = isEmergency(detection.intent_type, detection.template?.trigger_haptic);
    banners.push(
      <AlertBanner
        key="detect"
        tone={emergency ? 'emergency' : 'notice'}
        message={`공지가 감지되었어요. <${BANNER_LABELS[detection.intent_type] ?? '공지'} 공지>`}
        actionLabel="공지 작성 바로가기"
        onAction={() => openPanel(detection.suggestion_id)}
        onClose={() => setDetection(null)}
      />,
    );
  }

  return (
    <Layout
      title={SHOW.title}
      date={kstDateLabel(today)}
      activeMenu="play"
      headerRight={
        <StatusBar
          serverStatus={socket.status}
          micStatus={mic.status}
          devices={mic.devices}
          deviceId={mic.deviceId}
          onSelectDevice={mic.selectDevice}
        />
      }
      banner={banners.length > 0 && <div className={styles.banners}>{banners}</div>}
    >
      <div className={styles.grid}>
        <section className={styles.left}>
          <LiveCapture
            status={mic.status}
            errorType={mic.errorType}
            level={mic.level}
            logs={socket.transcripts}
            highlightIds={socket.suggestions.map((s) => s.source_transcript_id)}
            sttError={socket.sttError}
            onToggle={handleToggleCapture}
            onRetry={startCapture}
          />

          <StagePreview text={IDLE_SUBTITLE} notice={currentNotice} />

          <div className={styles.controls}>
            <CircleControlButton icon={prevIcon} label="이전" bare />
            <CircleControlButton icon={nextIcon} label="다음" bare />
            <CircleControlButton icon={blackoutIcon} label="암전" bare />
            <CircleControlButton icon={playIcon} label="송출 시작" bare />
            <CircleControlButton icon={stopIcon} label="송출 종료" bare />
            <CircleControlButton
              icon={noticeIcon}
              label="공지"
              bare
              isActive={isNoticeOpen}
              badge={hasUnseen && !isNoticeOpen}
              onClick={() => (isNoticeOpen ? closePanel() : openPanel())}
            />
          </div>

          <CurrentNotice
            key={currentNotice?.id ?? 'idle'}
            notice={currentNotice}
            showStart={SHOW.startTime}
            onCorrect={handleCorrect}
            audienceCount={socket.audienceCount}
            serverOk={serverOk}
            lastSyncedAt={lastSyncedAt}
            isEnding={isEnding}
            onEnd={() => setEndConfirm(true)}
          />
        </section>

        <aside className={styles.right}>
          {isNoticeOpen ? (
            <NoticePanel
              suggestions={socket.suggestions}
              transcripts={socket.transcripts}
              currentNotice={currentNotice}
              aiError={socket.aiError}
              focusId={focusId}
              onSent={handleSent}
              onClose={closePanel}
              onToast={showToast}
            />
          ) : (
            <SubtitleList items={MOCK_SUBTITLES} />
          )}
        </aside>
      </div>

      {endConfirm && (
        <ConfirmDialog
          align="center"
          title={'공지를 종료하고\n관객 화면에서 내릴까요?'}
          description={'관객 기기의 공지 팝업이 내려가요.\n종료된 공지는 지난 공지 목록에 저장돼요.'}
          confirmLabel="공지 종료"
          loading={isEnding}
          onConfirm={handleEndConfirm}
          onCancel={() => !isEnding && setEndConfirm(false)}
        />
      )}

      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          tone={toast.tone}
          actionLabel={toast.actionLabel}
          onAction={toast.onAction}
          onClose={closeToast}
        />
      )}
    </Layout>
  );
}

export default Dashboard;
