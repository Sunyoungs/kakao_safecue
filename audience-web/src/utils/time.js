// 서버 시각 맞추기: SSE heartbeat 의 server_time 으로 기기 시계 오차를 보정한다
let offsetMs = 0;

// 'Z' 나 +09:00 이 없는 시각은 UTC 로 본다 (API 명세: 모든 시각은 UTC ISO)
export function parseTime(iso) {
  if (!iso) return NaN;
  // 서버 시각은 소수점 6자리(.949497Z)라, 일부 모바일 브라우저를 위해 3자리로 자른다
  const s = String(iso).replace(/(\.\d{3})\d+/, '$1');
  return Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : `${s}Z`);
}

export function setServerTime(iso) {
  const t = parseTime(iso);
  if (!Number.isNaN(t)) offsetMs = t - Date.now();
}

export const serverNow = () => Date.now() + offsetMs;

// 초 → 'mm:ss' (한 시간이 넘으면 '75:00' 처럼 분을 그대로)
export function formatMMSS(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

const KST_MS = 9 * 60 * 60 * 1000;
const DAY_S = 24 * 60 * 60;

// 한국 날짜 'YYYY-MM-DD' (지난 공지를 그날 것만 보여줄 때)
export function kstDayKey(ms) {
  if (Number.isNaN(ms)) return '';
  return new Date(ms + KST_MS).toISOString().slice(0, 10);
}

// 다음 한국 자정까지 남은 ms
export function msUntilKstMidnight(ms) {
  const dayMs = DAY_S * 1000;
  return dayMs - ((ms + KST_MS) % dayMs);
}

export function kstHHMM(ms) {
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms + KST_MS);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

// 한국 시각 'HH:MM' 까지 남은 초 (지났으면 0, 자정 넘김은 가까운 쪽으로)
export function secondsUntilKst(hhmm, nowMs) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '');
  if (!m) return null;
  const nowS = Math.floor((nowMs + KST_MS) / 1000) % DAY_S;
  let diff = Number(m[1]) * 3600 + Number(m[2]) * 60 - nowS;
  if (diff < -DAY_S / 2) diff += DAY_S;
  if (diff > DAY_S / 2) diff -= DAY_S;
  return Math.max(0, diff);
}
