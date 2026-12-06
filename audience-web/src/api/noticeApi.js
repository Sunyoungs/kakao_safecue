import { API_BASE, USE_MOCK, request } from './client';
import { kstDayKey, parseTime, serverNow } from '../utils/time';

// GET /stream/notices (SSE) 주소
export const STREAM_URL = `${API_BASE}/stream/notices`;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 목업 모드용 지난 공지
const MOCK_PAST = [
  {
    id: 3,
    intent_type: 'ETIQUETTE',
    pictogram: 'no_phone',
    text_easy: '전자기기 사용 금지',
    text_en: 'No electronic devices',
    text_zh: '禁止使用电子设备',
    text_ja: '電子機器の使用禁止',
    status: 'ENDED',
    revision: 0,
    created_at: '',
  },
  {
    id: 2,
    intent_type: 'INTERMISSION',
    pictogram: 'clock',
    widget: 'timer',
    text_easy: '20분 쉬는 시간\n2부 20:10 시작',
    text_en: '20-minute intermission\nAct 2 starts at 20:10',
    text_zh: '休息20分钟\n第二幕 20:10 开始',
    text_ja: '20分休憩\n第2部 20:10 開始',
    status: 'ENDED',
    revision: 1,
    created_at: '',
  },
  {
    id: 1,
    intent_type: 'DELAY',
    pictogram: 'clock',
    text_easy: '공연 10분 지연\n19:40 시작',
    text_en: 'Show delayed 10 min\nStarts at 19:40',
    text_zh: '演出延迟10分钟\n19:40 开始',
    text_ja: '公演10分遅延\n19:40 開始',
    status: 'ENDED',
    revision: 0,
    created_at: '',
  },
];

// GET /notices/active → { notice } (AU-07: 처음 접속·재연결 때 현재 공지 맞추기)
export async function fetchActiveNotice() {
  if (USE_MOCK) return null;
  const data = await request('/notices/active');
  if (data && 'notice' in data) return data.notice ?? null;
  return data?.id ? data : null;
}

// 오늘(한국 날짜) 송출된 공지만. 자정이 지나면 목록이 비워진다
// (원래는 공연이 바뀔 때 비워야 하지만, 공연 전환 기능이 생기기 전까지 하루 단위로 나눈다)
const isToday = (n) => kstDayKey(parseTime(n.created_at)) === kstDayKey(serverNow());

// GET /notices/past (AU-06). 서버가 송출 중(ACTIVE) 공지도 줄 수 있어 끝난 것만 남긴다 (팀 확인 2번)
export async function fetchPastNotices({ limit = 50, offset = 0, signal } = {}) {
  if (USE_MOCK) {
    await delay(200);
    // 목업은 지금부터 20분 간격으로 앞선 시각
    return MOCK_PAST.map((n, i) => ({ ...n, created_at: new Date(serverNow() - (i + 1) * 20 * 60000).toISOString() }));
  }
  const data = await request(`/notices/past?limit=${limit}&offset=${offset}`, { signal });
  const list = Array.isArray(data) ? data : data?.notices ?? [];
  return list.filter((n) => n.status !== 'ACTIVE' && isToday(n));
}
