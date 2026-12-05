export const INTENT_LABELS = {
  FIRE: '화재',
  POWER_OUT: '정전',
  PAUSE: '일시 중단',
  DELAY: '공연 지연',
  INTERMISSION: '인터미션',
  ETIQUETTE: '관람 예절',
  INFO: '일반 안내',
};

// 진동·점멸이 함께 나가는 비상 상황 (프로토타입 기준: 화재·정전)
export const EMERGENCY_INTENTS = ['FIRE', 'POWER_OUT'];

export const isEmergency = (intentType, triggerHaptic = false) =>
  EMERGENCY_INTENTS.includes(intentType) || Boolean(triggerHaptic);

export function fillPlaceholders(text = '', { minutes = '', endTime = '' } = {}) {
  return String(text ?? '')
    .replaceAll('{minutes}', String(minutes ?? ''))
    .replaceAll('{end_time}', String(endTime ?? ''));
}

function kstClock(date, withSeconds) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type).value;
  return withSeconds
    ? `${get('hour')}:${get('minute')}:${get('second')}`
    : `${get('hour')}:${get('minute')}`;
}

export const formatKst = (iso, withSeconds = false) =>
  iso ? kstClock(new Date(iso), withSeconds) : '-';

export const calcEndTime = (minutes, from = new Date()) =>
  kstClock(new Date(from.getTime() + minutes * 60000), false);

export function formatCountdown(expiresAt, now = Date.now()) {
  const total = Math.max(0, Math.round((new Date(expiresAt).getTime() - now) / 1000));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const minutesLeft = (expiresAt, now = Date.now()) =>
  Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 60000));

export const kstHHMM = (date = new Date()) => kstClock(date, false);

const pad2 = (n) => String(n).padStart(2, '0');

// 'HH:MM' → 0~1439 분. 형식이 틀리면 null
export function parseHHMM(value) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h > 23 || mm > 59) return null;
  return h * 60 + mm;
}

export function formatHHMM(totalMinutes) {
  const t = ((totalMinutes % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`;
}

export function normalizeHHMM(value) {
  const t = parseHHMM(value);
  return t == null ? '' : formatHHMM(t);
}

export function addMinutes(hhmm, minutes) {
  const t = parseHHMM(hhmm);
  return t == null ? '' : formatHHMM(t + minutes);
}

// from → to 까지 분 (자정을 넘기면 다음 날로 계산). 형식이 틀리면 null
export function diffMinutes(from, to) {
  const a = parseHHMM(from);
  const b = parseHHMM(to);
  if (a == null || b == null) return null;
  return (b - a + 1440) % 1440;
}

// 15 → '15:00'
export const formatDuration = (minutes) => (minutes > 0 ? `${pad2(minutes)}:00` : '--:--');
