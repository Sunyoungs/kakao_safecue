import { useCallback, useEffect, useRef, useState } from 'react';
import { USE_MOCK, WS_URL } from '../api/client';
import { pingServer } from '../api/serverApi';

const PING_MS = 20000;
const MAX_RETRY = 3; // 자동 재연결 횟수. 넘으면 '연결 끊김' + [다시 연결]
const MAX_LOGS = 100; // OP-07 로그 유지 줄 수
const MAX_SUGGESTIONS = 3; // OP-02 추천 카드 최대 수
const MOCK_POLL_MS = 5000;

const AI_ERRORS = ['AI_FAILED', 'LLM_UNAVAILABLE'];
const STT_ERRORS = ['STT_UNAVAILABLE', 'STT_ERROR'];
const AI_FAILED_MESSAGE = 'AI 추천을 불러오지 못했습니다';

const isExpired = (s) => s.expires_at && new Date(s.expires_at).getTime() <= Date.now();

// 오퍼레이터 실시간 연결 (WS /api/ws/operator).
// 상태(OP-06), STT 로그(OP-07), AI 추천(OP-02), 수신 기기 수(OP-05)를 관리한다.
// status: 'connecting' | 'connected' | 'reconnecting' | 'disconnected'
export default function useOperatorSocket({ onSuggestion } = {}) {
  const [status, setStatus] = useState(USE_MOCK ? 'connected' : 'connecting');
  const [disconnectCount, setDisconnectCount] = useState(0);
  const [transcripts, setTranscripts] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [audienceCount, setAudienceCount] = useState(null);
  const [aiError, setAiError] = useState('');
  const [sttError, setSttError] = useState('');

  const wsRef = useRef(null);
  const connectRef = useRef(null);
  const retryCountRef = useRef(0);
  const timersRef = useRef({ ping: 0, retry: 0 });
  const closedRef = useRef(false);
  const micOnRef = useRef(true);
  const sessionRef = useRef(0); // transcript id 는 연결마다 1부터 다시 시작하므로 세션 번호를 붙인다
  const onSuggestionRef = useRef(onSuggestion);
  const seenIdsRef = useRef(new Set()); // 이미 받은 suggestion_id (같은 id 재전송 = 갱신)

  useEffect(() => {
    onSuggestionRef.current = onSuggestion;
  });

  const handleMessage = useCallback((msg) => {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.type) {
      case 'connected':
        sessionRef.current += 1;
        setAiError('');
        setSttError('');
        break;
      case 'audience_count':
        setAudienceCount(msg.count);
        break;
      case 'transcript': {
        const item = {
          id: `${sessionRef.current}:${msg.id}`,
          ts: msg.ts,
          text: msg.text ?? '',
          unclear: Boolean(msg.unclear),
          final: msg.is_final !== false,
        };
        setSttError('');
        setTranscripts((prev) => {
          const last = prev[prev.length - 1];
          // is_final:false 는 직전 중간 결과를 덮어쓴다
          const base = last && last.kind !== 'pause' && !last.final ? prev.slice(0, -1) : prev;
          return [...base, item].slice(-MAX_LOGS);
        });
        break;
      }
      case 'suggestion': {
        const s = {
          suggestion_id: msg.suggestion_id,
          intent_type: msg.intent_type ?? msg.template?.intent_type,
          stt_text: msg.stt_text ?? '',
          source_transcript_id:
            msg.source_transcript_id != null ? `${sessionRef.current}:${msg.source_transcript_id}` : null,
          template: msg.template,
          ts: msg.ts,
          expires_at: msg.expires_at,
          // 멘트에서 읽은 시간 (서버). time_source: 'speech' | 'default'
          minutes: msg.minutes ?? null,
          target_time: msg.target_time ?? null,
          time_source: msg.time_source ?? null,
          time_text: msg.time_text ?? '',
          revision: Number(msg.revision) || 0,
        };
        if (!s.template) return;
        setAiError('');

        // 같은 id 로 다시 오면 감지 뒤 이어진 시간 멘트를 반영한 갱신이다.
        // 카드는 제자리에서 내용만 바꾸고, 알림음·감지 배너는 다시 띄우지 않는다.
        // 이미 송출·닫기로 사라진 카드는 되살리지 않는다.
        const seen = seenIdsRef.current;
        if (seen.has(s.suggestion_id)) {
          setSuggestions((prev) =>
            prev.map((x) =>
              x.suggestion_id === s.suggestion_id && s.revision >= (x.revision ?? 0)
                ? { ...s, ts: x.ts ?? s.ts, expires_at: x.expires_at ?? s.expires_at }
                : x,
            ),
          );
          break;
        }
        if (seen.size > 500) seen.clear();
        seen.add(s.suggestion_id);
        setSuggestions((prev) =>
          [s, ...prev.filter((x) => x.suggestion_id !== s.suggestion_id)].slice(0, MAX_SUGGESTIONS),
        );
        onSuggestionRef.current?.(s);
        break;
      }
      case 'error':
        if (AI_ERRORS.includes(msg.code)) setAiError(AI_FAILED_MESSAGE);
        else if (STT_ERRORS.includes(msg.code)) setSttError(msg.message || '음성 인식을 사용할 수 없어요');
        else console.warn('[ws] error', msg.code, msg.message);
        break;
      default:
        break;
    }
  }, []);

  const connect = useCallback(() => {
    if (USE_MOCK) return;
    clearTimeout(timersRef.current.retry);
    const ws = new WebSocket(WS_URL);
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    ws.onopen = () => {
      retryCountRef.current = 0;
      setStatus('connected');
      ws.send(JSON.stringify({ type: 'mic', on: micOnRef.current }));
      clearInterval(timersRef.current.ping);
      timersRef.current.ping = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }));
      }, PING_MS);
    };

    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') return;
      try {
        handleMessage(JSON.parse(e.data));
      } catch {
        // JSON 이 아니면 무시
      }
    };

    ws.onclose = () => {
      clearInterval(timersRef.current.ping);
      if (wsRef.current !== ws) return; // 이미 교체·정리된 연결
      wsRef.current = null;
      if (closedRef.current) return;
      if (retryCountRef.current < MAX_RETRY) {
        const wait = 1000 * 2 ** retryCountRef.current;
        retryCountRef.current += 1;
        setStatus('reconnecting');
        timersRef.current.retry = setTimeout(() => connectRef.current?.(), wait);
      } else {
        setStatus('disconnected');
        setDisconnectCount((c) => c + 1);
      }
    };
  }, [handleMessage]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  // 실제 서버 연결
  useEffect(() => {
    if (USE_MOCK) return undefined;
    closedRef.current = false;
    connect();
    const timers = timersRef.current;
    return () => {
      closedRef.current = true;
      clearTimeout(timers.retry);
      clearInterval(timers.ping);
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws?.readyState === WebSocket.CONNECTING) {
        // 연결 중에 닫으면 브라우저가 'closed before the connection is established' 를 띄워서, 열린 뒤 닫는다
        ws.onopen = () => ws.close();
        ws.onmessage = null;
      } else {
        ws?.close();
      }
    };
  }, [connect]);

  // 목업 모드: /health 목업으로 연결 상태만 흉내 낸다 (window.__mock.serverDown())
  const mockStatusRef = useRef('connected');
  const mockCheck = useCallback(async () => {
    const ok = await pingServer();
    const next = ok ? 'connected' : 'disconnected';
    if (next === 'disconnected' && mockStatusRef.current !== 'disconnected') {
      setDisconnectCount((c) => c + 1);
    }
    mockStatusRef.current = next;
    setStatus(next);
  }, []);

  useEffect(() => {
    if (!USE_MOCK) return undefined;
    const id = setInterval(mockCheck, MOCK_POLL_MS);
    return () => clearInterval(id);
  }, [mockCheck]);

  const retry = useCallback(() => {
    if (USE_MOCK) {
      mockCheck();
      return;
    }
    retryCountRef.current = 0;
    clearTimeout(timersRef.current.retry);
    const old = wsRef.current;
    wsRef.current = null;
    old?.close();
    setStatus('reconnecting');
    connect();
  }, [connect, mockCheck]);

  // 네트워크가 돌아오면 자동으로 다시 연결
  useEffect(() => {
    const handleOnline = () => {
      if (!wsRef.current) retry();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [retry]);

  // 추천 카드 자동 소멸 (expires_at)
  useEffect(() => {
    if (suggestions.length === 0) return undefined;
    const id = setInterval(() => {
      setSuggestions((prev) => {
        const next = prev.filter((s) => !isExpired(s));
        return next.length === prev.length ? prev : next;
      });
    }, 5000);
    return () => clearInterval(id);
  }, [suggestions.length]);

  const sendAudio = useCallback((buffer) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && micOnRef.current) ws.send(buffer);
  }, []);

  // 수음 토글 (OP-06-B). OFF 면 서버가 CLOVA 연결을 바로 닫는다
  const setMic = useCallback((on) => {
    micOnRef.current = on;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'mic', on }));
  }, []);

  // 로그 창 마지막 줄 '수음 일시정지' (OP-07)
  const markPaused = useCallback(() => {
    setTranscripts((prev) =>
      [...prev, { id: `pause-${Date.now()}`, kind: 'pause', ts: new Date().toISOString() }].slice(
        -MAX_LOGS,
      ),
    );
  }, []);

  const dismissSuggestion = useCallback((id) => {
    setSuggestions((prev) => prev.filter((s) => s.suggestion_id !== id));
  }, []);

  return {
    status,
    disconnectCount,
    transcripts,
    suggestions,
    audienceCount,
    aiError,
    sttError,
    retry,
    sendAudio,
    setMic,
    markPaused,
    dismissSuggestion,
    inject: handleMessage, // 개발용: 서버 메시지 흉내
  };
}
