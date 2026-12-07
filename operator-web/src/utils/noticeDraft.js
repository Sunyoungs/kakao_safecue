// AI 추천 → 송출 미리보기 및 수정(OP-03)에서 쓰는 '송출 초안' 계산.
// 화면 입력값(시간·관람 예절 화면·텍스트 수정)을 받아 POST /notices 에 보낼 문구를 만든다.
import {
  addMinutes,
  diffMinutes,
  fillPlaceholders,
  isEmergency,
  kstHHMM,
  normalizeHHMM,
} from './notice';
import { applyResumeTime, joinPages } from './noticeView';

export const TEXT_KEYS = ['text_ko', 'text_easy', 'text_en', 'text_zh', 'text_ja'];

// 관람 예절 순환 송출 화면 5종 (프로토타입 '송출 미리보기 베리에이션').
// 5개 화면을 한 공지로 보내고 관객 화면이 순서대로 넘긴다 (utils/noticeView 의 PAGE_SEPARATOR)
export const ETIQUETTE_VARIANTS = [
  {
    pictogram: 'etiquette',
    text_ko: '함께 만드는 공연 문화',
    text_easy: '함께 만드는 공연 문화',
    text_en: "Let's create a great show together",
    text_zh: '共同营造良好观演文化',
    text_ja: 'みんなでつくる観劇マナー',
  },
  {
    pictogram: 'no_reentry',
    text_ko: '중간 퇴장 시, 재입장 불가',
    text_easy: '중간 퇴장 시,\n재입장 불가',
    text_en: 'No re-entry\nonce you leave',
    text_zh: '中途离场后\n不可再次入场',
    text_ja: '途中退場後の\n再入場はできません',
  },
  {
    pictogram: 'no_phone',
    text_ko: '전자기기 사용 금지',
    text_easy: '전자기기 사용 금지',
    text_en: 'No electronic devices',
    text_zh: '禁止使用电子设备',
    text_ja: '電子機器の使用禁止',
  },
  {
    pictogram: 'no_food',
    text_ko: '음식 섭취 금지',
    text_easy: '음식 섭취 금지',
    text_en: 'No food or drinks',
    text_zh: '禁止饮食',
    text_ja: '飲食禁止',
  },
  {
    pictogram: 'no_talk',
    text_ko: '대화 금지',
    text_easy: '대화 금지',
    text_en: 'No talking',
    text_zh: '请勿交谈',
    text_ja: '私語禁止',
  },
];

// 관람 예절 공지 문구: 언어별로 5개 화면을 이어 붙인 것
const ETIQUETTE_SOURCE = Object.fromEntries(
  TEXT_KEYS.map((key) => [key, joinPages(ETIQUETTE_VARIANTS.map((v) => v[key]))]),
);

// 순환 화면 번호 → 픽토그램
export const etiquettePictogram = (index) => ETIQUETTE_VARIANTS[index]?.pictogram ?? 'etiquette';

// 시간 입력 방식: timer(인터미션) / delay(공연 지연) / pause(일시 중단) / none
export function getTimeMode(template) {
  if (template.intent_type === 'DELAY') return 'delay';
  if (template.intent_type === 'PAUSE') return 'pause';
  if (template.widget === 'timer') return 'timer';
  return 'none';
}

// baseTime: 시간 계산의 기준 'HH:MM' (AI 추천이면 자막에서 상황을 감지한 시각). 없으면 지금
// spoken: 자막에서 읽은 { minutes, time } (utils/spokenTime). 말한 시각 > 말한 분 > 템플릿 기본 분 순서로 쓴다
export function createDraft(template, { baseTime = '', spoken = null, now = Date.now() } = {}) {
  const mode = getTimeMode(template);
  const base = normalizeHHMM(baseTime) || kstHHMM(new Date(now));
  const def = Number(template.default_minutes) || null;
  const heard = spoken && (spoken.time || spoken.minutes) ? spoken : null;
  let end = '';
  if (heard?.time) end = heard.time;
  else if (heard?.minutes) end = addMinutes(base, heard.minutes);
  else if (mode === 'timer') end = addMinutes(base, def ?? 15);
  else if (mode === 'delay') end = addMinutes(base, def ?? 10);

  const fields = mode === 'none' ? {} : { start: base, end };
  return { mode, fields, base, spoken: mode === 'none' ? null : heard, edits: {} };
}

export function resolveDraft(template, draft, now = Date.now()) {
  const { mode, fields } = draft;
  let minutes = null;
  let endTime = '';
  let valid = true;

  if (mode !== 'none') {
    const diff = diffMinutes(fields.start, fields.end);
    if (diff > 0) {
      minutes = diff;
      endTime = normalizeHHMM(fields.end);
    }
    // 일시 중단은 재개 시각을 비워 두면 '미정'
    valid = mode === 'pause' ? !String(fields.end ?? '').trim() || minutes != null : minutes != null;
  }

  const def = Number(template.default_minutes) || null;
  const textMinutes = minutes ?? def;
  const textEnd = endTime || (textMinutes ? addMinutes(draft.base || kstHHMM(new Date(now)), textMinutes) : '');

  const isEtiquette = template.intent_type === 'ETIQUETTE';
  const source = isEtiquette ? ETIQUETTE_SOURCE : template;

  const texts = {};
  TEXT_KEYS.forEach((key) => {
    if (draft.edits[key] != null) {
      texts[key] = draft.edits[key];
      return;
    }
    // 일시 중단: 재개 예정 시각을 넣으면 '재개 시간 미정' → 'HH:MM 재개 예정',
    // 비우면 '{end_time} 재개 예정'(SHOW_PAUSE_RESUME) → '재개 시간 미정'. 자리표시자를 채우기 전에 바꾼다
    const raw = mode === 'pause' ? applyResumeTime(key, source[key] ?? '', endTime) : source[key] ?? '';
    texts[key] = fillPlaceholders(raw, {
      minutes: textMinutes ?? '',
      endTime: textEnd,
    });
  });

  return {
    minutes,
    valid,
    texts,
    pictogram: isEtiquette ? 'etiquette' : template.pictogram,
    widget: template.widget ?? 'none',
    emergency: isEmergency(template.intent_type, template.trigger_haptic),
  };
}
