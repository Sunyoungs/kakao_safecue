import { parseTime } from './time';

// 선택 언어 → 공지 문구 필드 (한국어는 쉬운 글)
const TEXT_KEYS = { ko: 'text_easy', en: 'text_en', zh: 'text_zh', ja: 'text_ja' };

export function textFor(notice, lang) {
  return notice?.[TEXT_KEYS[lang]] || notice?.text_easy || notice?.text_ko || '';
}

// 진동·점멸이 함께 나가는 비상 공지 (화재·정전, 또는 서버가 trigger_haptic 을 켠 공지)
const EMERGENCY_INTENTS = ['FIRE', 'POWER_OUT'];
export const isEmergency = (n) => EMERGENCY_INTENTS.includes(n?.intent_type) || Boolean(n?.trigger_haptic);

// ── 관람 예절 순환 송출 (operator-web utils/noticeView.js 와 같은 규칙) ──
// 여러 화면을 빈 줄로 이어 붙인 문구를 created_at 기준 5초마다 넘긴다
export const ETIQUETTE_ROTATE_MS = 5000;
const ETIQUETTE_PICTOGRAMS = ['etiquette', 'no_reentry', 'no_phone', 'no_food', 'no_talk'];

export const splitPages = (text) => String(text ?? '').split(/\n[ \t]*\n/);

export function pageIndex(notice, pageCount, nowMs) {
  if (pageCount < 2) return 0;
  const start = parseTime(notice?.created_at);
  if (Number.isNaN(start)) return 0;
  return Math.floor(Math.max(0, nowMs - start) / ETIQUETTE_ROTATE_MS) % pageCount;
}

export function pagePictogram(notice, index, pageCount) {
  if (notice?.intent_type === 'ETIQUETTE' && pageCount > 1) {
    return ETIQUETTE_PICTOGRAMS[index] ?? notice.pictogram;
  }
  return notice?.pictogram;
}

// 문구 속 첫 'HH:MM' (공연 지연의 변경 시작 시각)
export function findTime(text) {
  const m = /(^|[^\d])(\d{1,2}):(\d{2})(?!\d)/.exec(String(text ?? ''));
  return m ? `${m[2].padStart(2, '0')}:${m[3]}` : '';
}

// 지난 공지 목록용 한 줄 요약: 줄바꿈 → ' · '
export const oneLine = (text) =>
  String(text ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' · ');

// 화면 문구 (언어별)
export const UI_TEXT = {
  remain: { ko: '남음', en: 'left', zh: '剩余', ja: '残り' },
  elapsed: { ko: '경과', en: 'elapsed', zh: '已过', ja: '経過' },
  corrected: { ko: '정정된 공지', en: 'Updated notice', zh: '已更正的公告', ja: '訂正されたお知らせ' },
  reconnecting: {
    ko: '연결이 끊겨 다시 연결하는 중이에요',
    en: 'Reconnecting…',
    zh: '正在重新连接…',
    ja: '再接続しています…',
  },
};
