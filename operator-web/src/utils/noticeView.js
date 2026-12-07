// 송출 중인 공지를 보여주고 정정(OP-04)할 때 쓰는 문구 도우미
import { parseHHMM, normalizeHHMM } from './notice';

// 관객 화면에 나가는 언어 탭 (한국어 쉬운 글 + 번역 3종)
export const DISPLAY_LANGS = [
  { key: 'text_easy', label: '한국어 쉬운 글', lang: 'ko' },
  { key: 'text_en', label: 'English', lang: 'en' },
  { key: 'text_ja', label: '日本語', lang: 'ja' },
  { key: 'text_zh', label: '中文', lang: 'zh' },
];

// ── 관람 예절 순환 송출 ─────────────────────────────
// 한 공지의 text_* 안에 여러 화면을 빈 줄('\n\n')로 이어 붙여 보낸다.
// 관객 화면은 created_at 기준으로 ETIQUETTE_ROTATE_MS 마다 다음 화면으로 넘긴다 (audience-web 과 같은 값).
export const PAGE_SEPARATOR = '\n\n';
export const ETIQUETTE_ROTATE_MS = 5000;

export const splitPages = (text) => String(text ?? '').split(/\n[ \t]*\n/);

// 여러 화면을 순환하는 관람 예절 공지인지 (템플릿 목록에서 보낸 단일 관람 예절은 해당 없음)
export const isPagedNotice = (notice) =>
  notice?.intent_type === 'ETIQUETTE' && splitPages(notice.text_easy).length > 1;

export const joinPages = (pages) => pages.join(PAGE_SEPARATOR);

export function replacePage(text, index, pageText) {
  const pages = splitPages(text);
  pages[index] = pageText;
  return joinPages(pages);
}

export function rotatingPageIndex(createdAt, pageCount, now = Date.now()) {
  if (!pageCount || pageCount < 2) return 0;
  const start = new Date(createdAt).getTime();
  if (Number.isNaN(start)) return 0;
  return Math.floor(Math.max(0, now - start) / ETIQUETTE_ROTATE_MS) % pageCount;
}

// ── 오퍼레이터 화면 표기: 줄바꿈 ↔ '/' ─────────────────
export const toSlash = (text) => String(text ?? '').replace(/\n/g, '/');
export const fromSlash = (text) => String(text ?? '').replace(/\//g, '\n');

// 줄마다 앞뒤 공백·빈 줄 정리 (화면 구분용 빈 줄은 유지)
export function cleanText(text, paged = false) {
  const clean = (t) =>
    String(t ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .join('\n');
  return paged ? joinPages(splitPages(text).map(clean)) : clean(text);
}

// ── 문구 속 시각·분 바꾸기 ─────────────────────────
const TIME_RE = /(^|[^\d])(\d{1,2}):(\d{2})(?!\d)/;

export function findTime(text) {
  const m = TIME_RE.exec(String(text ?? ''));
  return m ? normalizeHHMM(`${m[2]}:${m[3]}`) : '';
}

export function replaceTime(text, from, to) {
  const target = parseHHMM(from);
  if (target == null || !to) return text;
  return String(text ?? '').replace(/(^|[^\d])(\d{1,2}):(\d{2})(?!\d)/g, (all, pre, h, m) =>
    parseHHMM(`${h}:${m}`) === target ? `${pre}${to}` : all,
  );
}

// "15분", "15-min", "15 min", "15分" 의 숫자
export function findMinutes(text) {
  const m = /(\d+)\s*분/.exec(String(text ?? ''));
  return m ? Number(m[1]) : null;
}

export function replaceMinutes(text, from, to) {
  if (from == null || to == null || from === to) return text;
  const re = new RegExp(`(^|[^\\d:])${from}(?=\\s*(분|-?\\s*min|分))`, 'g');
  return String(text ?? '').replace(re, `$1${to}`);
}

// 부호 있는 분 차이 (자정을 넘으면 가까운 쪽으로)
export function signedDiff(from, to) {
  const a = parseHHMM(from);
  const b = parseHHMM(to);
  if (a == null || b == null) return 0;
  let d = b - a;
  if (d > 720) d -= 1440;
  if (d < -720) d += 1440;
  return d;
}

// ── 공연 일시 중단: 재개 시각 문구 ───────────────────
// 서버 템플릿 SHOW_PAUSE(재개 시간 미정) / SHOW_PAUSE_RESUME({end_time} 재개 예정) 문구와 같은 표현.
// 자리표시자 그대로인 문구({end_time})도 잡아서, 시각이 비면 '미정' 문구로 바꾼다.
const TIME = String.raw`(?:\d{1,2}:\d{2}|\{end_time\})`;
const RESUME = {
  text_easy: {
    re: new RegExp(`재개 시간 미정|${TIME} 재개 예정`),
    tbd: '재개 시간 미정',
    at: (t) => `${t} 재개 예정`,
  },
  text_en: {
    re: new RegExp(`Resume time TBD|Resumes at ${TIME}`),
    tbd: 'Resume time TBD',
    at: (t) => `Resumes at ${t}`,
  },
  text_zh: {
    re: new RegExp(`恢复时间待定|预计 ${TIME} 恢复`),
    tbd: '恢复时间待定',
    at: (t) => `预计 ${t} 恢复`,
  },
  text_ja: {
    re: new RegExp(`再開時間未定|${TIME} 再開予定`),
    tbd: '再開時間未定',
    at: (t) => `${t} 再開予定`,
  },
};

// time 이 비어 있으면 '미정' 문구로 되돌린다. 해당 문구가 없으면 그대로 둔다
export function applyResumeTime(key, text, time) {
  const r = RESUME[key];
  if (!r) return text;
  return String(text ?? '').replace(r.re, time ? r.at(time) : r.tbd);
}
