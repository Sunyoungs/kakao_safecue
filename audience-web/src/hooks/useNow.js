import { useEffect, useState } from 'react';
import { serverNow } from '../utils/time';

// 서버 기준 현재 시각 (ms). enabled 일 때만 intervalMs 마다 갱신
export default function useNow(intervalMs = 1000, enabled = true) {
  const [now, setNow] = useState(serverNow);

  useEffect(() => {
    if (!enabled) return undefined;
    const id = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, enabled]);

  return now;
}
