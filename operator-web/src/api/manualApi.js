import { ApiError, USE_MOCK, request } from './client';
import { MOCK_TEMPLATES } from './noticeApi';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const INTENT_ORDER = [
  'FIRE',
  'POWER_OUT',
  'PAUSE',
  'DELAY',
  'INTERMISSION',
  'ETIQUETTE',
  'INFO',
];

const MOCK_INTENTS = INTENT_ORDER.map((type) => ({
  type,
  default_pictogram: MOCK_TEMPLATES.find((t) => t.intent_type === type)?.pictogram ?? null,
}));

export async function fetchIntents() {
  if (USE_MOCK) {
    await delay(100);
    return MOCK_INTENTS;
  }
  // 응답: { template_intents: [...], default_pictograms: { FIRE: 'fire_exit', ... }, ... }
  // 화면에서는 [{ type, default_pictogram }] 형태로 쓴다.
  const data = await request('/intents');
  if (Array.isArray(data)) return data;
  const types = data.template_intents ?? INTENT_ORDER;
  const defaults = data.default_pictograms ?? {};
  return types.map((type) => ({ type, default_pictogram: defaults[type] ?? null }));
}

export async function fetchPictograms() {
  if (USE_MOCK) {
    await delay(100);
    return [];
  }
  const data = await request('/pictograms');
  return Array.isArray(data) ? data : data.pictograms ?? [];
}

export async function createTemplate(payload) {
  if (USE_MOCK) {
    await delay(200);
    const code = payload.code || `CUSTOM_${Date.now()}`;
    const created = {
      title: null,
      text_ko: payload.text_ko || payload.text_easy,
      default_minutes: null,
      trigger_haptic: false,
      is_default: false,
      is_active: true,
      sort_order: 100 + MOCK_TEMPLATES.length,
      ...payload,
      code,
    };
    MOCK_TEMPLATES.push(created);
    return created;
  }
  return request('/templates', { method: 'POST', body: payload });
}

export async function updateTemplate(code, payload) {
  if (USE_MOCK) {
    await delay(200);
    const idx = MOCK_TEMPLATES.findIndex((t) => t.code === code);
    if (idx < 0) throw new ApiError(404, 'not_found', '템플릿을 찾을 수 없습니다.');
    MOCK_TEMPLATES[idx] = { ...MOCK_TEMPLATES[idx], ...payload, code };
    return MOCK_TEMPLATES[idx];
  }
  return request(`/templates/${encodeURIComponent(code)}`, { method: 'PATCH', body: payload });
}

export async function deleteTemplate(code) {
  if (USE_MOCK) {
    await delay(200);
    const idx = MOCK_TEMPLATES.findIndex((t) => t.code === code);
    if (idx < 0) throw new ApiError(404, 'not_found', '템플릿을 찾을 수 없습니다.');
    if (MOCK_TEMPLATES[idx].is_default) {
      throw new ApiError(409, 'default_protected', '기본 템플릿은 삭제할 수 없습니다.');
    }
    MOCK_TEMPLATES.splice(idx, 1);
    return null;
  }
  return request(`/templates/${encodeURIComponent(code)}`, { method: 'DELETE' });
}

// 쉬운 글 요약. 응답: { text_easy }
export async function requestEasyText(text) {
  if (USE_MOCK) {
    await delay(500);
    const trimmed = text.trim();
    const first = trimmed.split(/[.!?。\n]/)[0].trim();
    return { text_easy: first.length > 24 ? `${first.slice(0, 24)}…` : first };
  }
  return request('/ai/easy-text', { method: 'POST', body: { text } });
}

// 번역. targets 로 언어별 호출 가능. 응답: { text_en, text_zh, text_ja } (요청한 언어만)
export async function requestTranslate(textEasy, targets = ['en', 'zh', 'ja']) {
  if (USE_MOCK) {
    await delay(700);
    const out = {};
    if (targets.includes('en')) out.text_en = `[EN] ${textEasy}`;
    if (targets.includes('zh')) out.text_zh = `[ZH] ${textEasy}`;
    if (targets.includes('ja')) out.text_ja = `[JA] ${textEasy}`;
    return out;
  }
  return request('/ai/translate', { method: 'POST', body: { text_easy: textEasy, targets } });
}
