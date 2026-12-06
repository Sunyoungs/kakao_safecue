// 음성 인식 자막에서 '몇 분' · '몇 시 몇 분' 을 읽어 공지 시간 계산에 쓴다 (OP-03 자동 시간 계산)
// 예) "지연 시간은 5분으로서" → minutes 5 / "3시 46분부터 진행" → time '15:46' (기준 시각 15:41 일 때)
import { formatHHMM, parseHHMM } from './notice';

// '시' 뒤가 시각을 뜻할 때만 ("네 시작합니다", "다시" 같은 말 제외)
const HOUR_END = '\\s|$|[.,!?]|반|\\d|부터|에|까지|로|으로|쯤|정도|경|이후|이전|후|전|가|이|은|는|을|를';

const SINO = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
const NATIVE = [
  ['열두', 12],
  ['열한', 11],
  ['다섯', 5],
  ['여섯', 6],
  ['일곱', 7],
  ['여덟', 8],
  ['아홉', 9],
  ['한', 1],
  ['두', 2],
  ['세', 3],
  ['네', 4],
  ['열', 10],
];

// 이십오 → 25, 십 → 10, 오 → 5
function sinoValue(word) {
  const i = word.indexOf('십');
  if (i < 0) return SINO[word] ?? null;
  const tens = i === 0 ? 1 : SINO[word[0]];
  const ones = word.length > i + 1 ? SINO[word[i + 1]] : 0;
  return tens * 10 + ones;
}

// 한글 수사를 숫자로 ("십오 분" → "15 분", "세 시 반" → "3 시 반")
function normalizeNumbers(text) {
  let t = String(text ?? '');
  // 십이 들어간 한자어 수 (분·시간·시 앞)
  t = t.replace(/(^|[^가-힣])([일이삼사오육칠팔구]?십[일이삼사오육칠팔구]?)(?=\s*(분|시간|시))/g, (_, pre, w) => `${pre}${sinoValue(w)}`);
  // 한 글자 한자어 수는 '분' 앞에서만 ('이분', '일시 중단' 같은 말과 헷갈리지 않게)
  t = t.replace(/(^|\s)([일이삼사오육칠팔구])\s*분(?=\s|$|[.,!?]|간|동안|뒤|후|정도|가량|쯤|지연|늦|휴식|이|을|으로|에)/g, (_, pre, w) => `${pre}${SINO[w]}분`);
  // 고유어 수 (시·시간 앞): "세 시", "두 시간"
  NATIVE.forEach(([w, n]) => {
    t = t.replace(new RegExp(`(^|[^가-힣])${w}\\s*(?=시간|시(?:${HOUR_END}))`, 'g'), `$1${n}`);
  });
  return t;
}

// 12시간제 → 기준 시각 이후 가장 가까운 시각
function resolveClock(hour, minute, meridiem, baseMinutes) {
  let candidates;
  if (hour > 12) candidates = [hour];
  else if (meridiem === 'am') candidates = [hour % 12];
  else if (meridiem === 'pm') candidates = [(hour % 12) + 12];
  else candidates = [hour % 12, (hour % 12) + 12];

  let best = null;
  let bestDiff = Infinity;
  candidates.forEach((h) => {
    const t = h * 60 + minute;
    const diff = baseMinutes == null ? 0 : (t - baseMinutes + 1440) % 1440;
    if (diff < bestDiff) {
      bestDiff = diff;
      best = t;
    }
  });
  return best == null ? '' : formatHHMM(best);
}

const MERIDIEM = { 오전: 'am', 아침: 'am', 새벽: 'am', 오후: 'pm', 낮: 'pm', 저녁: 'pm', 밤: 'pm' };

// 한 문장에서 { minutes, time } (없으면 null / '')
export function parseSpokenTime(text, baseTime = '') {
  const base = parseHHMM(baseTime);
  let t = normalizeNumbers(text);
  let minutes = null;
  let time = '';

  // 1) 시각: "15:46", "오후 3시 46분", "3시 반", "세 시"
  t = t.replace(/(\d{1,2}):(\d{2})/g, (all, h, m) => {
    if (Number(h) < 24 && Number(m) < 60) time = resolveClock(Number(h), Number(m), null, base);
    return ' ';
  });
  t = t.replace(
    new RegExp(`(오전|오후|아침|새벽|낮|저녁|밤)?\\s*(\\d{1,2})\\s*시(?=${HOUR_END})\\s*(?:(\\d{1,2})\\s*분|(반))?`, 'g'),
    (all, mer, h, m, half) => {
      const hour = Number(h);
      const minute = half ? 30 : Number(m ?? 0);
      if (hour <= 24 && minute < 60) time = resolveClock(hour % 24, minute, MERIDIEM[mer] ?? null, base);
      return ' ';
    },
  );

  // 2) 길이: "1시간 30분", "2시간", "15분"
  t = t.replace(/(\d{1,2})\s*시간(?:\s*(반)|\s*(\d{1,2})\s*분)?/g, (all, h, half, m) => {
    minutes = Number(h) * 60 + (half ? 30 : Number(m ?? 0));
    return ' ';
  });
  const m = [...t.matchAll(/(\d{1,3})\s*분/g)].pop();
  if (m) minutes = Number(m[1]);

  if (minutes != null && (minutes <= 0 || minutes > 600)) minutes = null;
  return { minutes, time };
}

// 여러 자막 줄(시간순)에서 마지막으로 말한 분·시각을 모은다
export function parseSpokenTimes(texts, baseTime = '') {
  let minutes = null;
  let time = '';
  texts.forEach((text) => {
    const r = parseSpokenTime(text, baseTime);
    if (r.minutes != null) minutes = r.minutes;
    if (r.time) time = r.time;
  });
  return { minutes, time };
}
