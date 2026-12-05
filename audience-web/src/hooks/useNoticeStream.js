import { useCallback, useEffect, useRef, useState } from 'react';
import { USE_MOCK } from '../api/client';
import { STREAM_URL, fetchActiveNotice } from '../api/noticeApi';
import { setServerTime } from '../utils/time';

const RETRY_MS = 3000;

// 공지 실시간 구독 (GET /stream/notices, AU-01~07)
// - notice_update: CREATED → 팝업 / UPDATED → 내용 교체 / ENDED → 팝업 닫기
// - heartbeat: server_time 으로 시계 보정
// - 연결·재연결될 때마다 GET /notices/active 로 지금 떠 있어야 할 공지를 맞춘다 (AU-07)
// onEvent(kind, notice, prev): 'CREATED' | 'UPDATED' | 'ENDED' | 'SYNC' 때 진동 등 부수 효과용
export default function useNoticeStream({ onEvent } = {}) {
  const [notice, setNotice] = useState(null);
  const [status, setStatus] = useState(USE_MOCK ? 'mock' : 'connecting'); // connecting | connected | reconnecting | mock
  const noticeRef = useRef(null);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  });

  const handle = useCallback((kind, next) => {
    const prev = noticeRef.current;
    let value = prev;

    if (kind === 'CREATED') {
      value = next;
    } else if (kind === 'UPDATED') {
      // 지금 보고 있는 공지의 정정만 반영 (CREATED 를 놓쳤으면 송출 중인 공지로 받아들임)
      if (prev && prev.id !== next?.id) return;
      value = next?.status === 'ENDED' ? null : next;
    } else if (kind === 'ENDED') {
      if (!prev || prev.id !== next?.id) return;
      value = null;
    } else if (kind === 'SYNC') {
      const same = prev?.id === next?.id && prev?.revision === next?.revision;
      if (same) return;
      value = next ?? null;
    }

    noticeRef.current = value;
    setNotice(value);
    onEventRef.current?.(kind, value ?? next, prev);
  }, []);

  useEffect(() => {
    if (USE_MOCK) return undefined;

    let es = null;
    let retryTimer = 0;
    let closed = false;

    const sync = () => {
      fetchActiveNotice()
        .then((n) => {
          if (!closed) handle('SYNC', n);
        })
        .catch(() => {});
    };

    const connect = () => {
      if (closed) return;
      es = new EventSource(STREAM_URL);

      es.onopen = () => {
        setStatus('connected');
        sync();
      };

      es.addEventListener('notice_update', (e) => {
        try {
          const { kind, notice: n } = JSON.parse(e.data);
          if (n) handle(kind, n);
        } catch {
          // 형식이 깨진 이벤트는 건너뛴다
        }
      });

      es.addEventListener('heartbeat', (e) => {
        try {
          setServerTime(JSON.parse(e.data).server_time);
        } catch {
          // 무시
        }
      });

      es.onerror = () => {
        setStatus('reconnecting');
        // 브라우저가 스스로 다시 붙지 못하는 경우(CLOSED)만 직접 다시 연결
        if (es.readyState === EventSource.CLOSED) {
          es.close();
          retryTimer = setTimeout(connect, RETRY_MS);
        }
      };
    };

    connect();
    // 휴대폰 화면이 다시 켜지면 최신 상태로 맞춘다
    const onVisible = () => document.visibilityState === 'visible' && sync();
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      closed = true;
      clearTimeout(retryTimer);
      es?.close();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [handle]);

  return { notice, status, inject: handle };
}
