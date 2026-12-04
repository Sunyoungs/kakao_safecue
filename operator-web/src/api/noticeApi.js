import { ApiError, USE_MOCK, request } from './client';
import { calcEndTime, fillPlaceholders } from '../utils/notice';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const MOCK_TEMPLATES = [
  {
    code: 'FIRE',
    intent_type: 'FIRE',
    title: '화재 대피 안내',
    text_ko: '화재가 발생했습니다. 직원 안내에 따라 가까운 비상구로 침착하게 대피해 주세요.',
    text_easy: '불이 났어요\n비상구로 대피하세요',
    text_en: 'A fire has broken out.\nPlease evacuate through the nearest exit.',
    text_zh: '发生火灾。\n请从最近的紧急出口撤离。',
    text_ja: '火災が発生しました。\n最寄りの非常口へ避難してください。',
    pictogram: 'fire',
    widget: 'map',
    default_minutes: null,
    trigger_haptic: true,
    is_default: true,
    is_active: true,
    sort_order: 10,
  },
  {
    code: 'INTERMISSION',
    intent_type: 'INTERMISSION',
    title: '인터미션 안내',
    text_ko: '지금부터 {minutes}분간 휴식입니다. 2부는 {end_time}에 시작합니다.',
    text_easy: '{minutes}분 휴식 · 2부 {end_time} 시작',
    text_en: '{minutes}-min break · Act 2 starts {end_time}',
    text_zh: '休息{minutes}分钟 · 第二幕 {end_time} 开始',
    text_ja: '{minutes}分休憩 · 第2部 {end_time} 開始',
    pictogram: 'clock',
    widget: 'timer',
    default_minutes: 15,
    trigger_haptic: false,
    is_default: false,
    is_active: true,
    sort_order: 50,
  },
  {
    code: 'POWER_OUT',
    intent_type: 'POWER_OUT',
    title: '정전 안내',
    text_ko: '일시 정전이 발생했습니다. 이동하지 말고 좌석에서 대기해 주세요.',
    text_easy: '정전이 발생했어요. 자리에서 잠시 기다려 주세요.',
    text_en: 'A power outage has occurred. Please stay in your seat.',
    text_zh: '发生停电。请留在座位上等候。',
    text_ja: '停電が発生しました。席でお待ちください。',
    pictogram: 'power_out',
    widget: 'none',
    default_minutes: null,
    trigger_haptic: false,
    is_default: true,
    is_active: true,
    sort_order: 20,
  },
  {
    code: 'PAUSE',
    intent_type: 'PAUSE',
    title: '일시 중단 안내',
    text_ko: '무대 장비 점검으로 공연이 잠시 중단되었습니다.',
    text_easy: '10분 대기 (무대 점검)',
    text_en: 'Please wait 10 min (stage check)',
    text_zh: '请等待10分钟（舞台检查）',
    text_ja: '10分お待ちください（舞台点検）',
    pictogram: 'pause',
    widget: 'timer',
    default_minutes: 10,
    trigger_haptic: false,
    is_default: false,
    is_active: true,
    sort_order: 30,
  },
  {
    code: 'DELAY',
    intent_type: 'DELAY',
    title: '공연 지연 안내',
    text_ko: '공연 시작이 지연되고 있습니다. 잠시만 기다려 주세요.',
    text_easy: '공연이 조금 늦어져요',
    text_en: 'The show is slightly delayed',
    text_zh: '演出略有延迟',
    text_ja: '公演が少し遅れています',
    pictogram: 'clock',
    widget: 'none',
    default_minutes: null,
    trigger_haptic: false,
    is_default: false,
    is_active: true,
    sort_order: 40,
  },
  {
    code: 'ETIQUETTE',
    intent_type: 'ETIQUETTE',
    title: '관람 예절 안내',
    text_ko: '공연 중 사진 촬영과 녹음은 금지되어 있습니다.',
    text_easy: '공연 중 사진·녹음 금지',
    text_en: 'No photos or recording during the show',
    text_zh: '演出期间禁止拍照和录音',
    text_ja: '公演中の撮影・録音は禁止です',
    pictogram: 'etiquette',
    widget: 'none',
    default_minutes: null,
    trigger_haptic: false,
    is_default: false,
    is_active: true,
    sort_order: 60,
  },
  {
    code: 'INFO',
    intent_type: 'INFO',
    title: '일반 안내',
    text_ko: '로비 물품보관소는 공연 종료 후에도 이용하실 수 있습니다.',
    text_easy: '물품보관소는 공연 후에도 이용 가능',
    text_en: 'Lockers stay open after the show',
    text_zh: '演出结束后仍可使用寄存处',
    text_ja: '荷物預かりは終演後もご利用いただけます',
    pictogram: 'info',
    widget: 'none',
    default_minutes: null,
    trigger_haptic: false,
    is_default: false,
    is_active: true,
    sort_order: 70,
  },
];

let mockSeq = 100;
let mockActive = null;

export async function fetchTemplates() {
  if (USE_MOCK) {
    await delay(150);
    return MOCK_TEMPLATES;
  }
  const data = await request('/templates');
  return Array.isArray(data) ? data : data.templates ?? [];
}

export async function sendNotice(payload) {
  if (USE_MOCK) {
    await delay(300);
    if (mockActive?.intent_type === 'FIRE') {
      throw new ApiError(
        409,
        'fire_active',
        '화재 대피 안내가 송출 중입니다. [종료] 후에 보낼 수 있습니다.',
      );
    }
    const tpl = payload.template_code
      ? MOCK_TEMPLATES.find((t) => t.code === payload.template_code)
      : {
          code: null,
          intent_type: payload.intent_type ?? 'INFO',
          text_ko: payload.text_ko ?? payload.text_easy ?? '',
          text_easy: payload.text_easy ?? '',
          text_en: payload.text_en ?? '',
          text_zh: payload.text_zh ?? '',
          text_ja: payload.text_ja ?? '',
          pictogram: payload.pictogram ?? null,
          widget: payload.widget ?? 'none',
          default_minutes: null,
          trigger_haptic: Boolean(payload.trigger_haptic),
        };
    if (!tpl) throw new ApiError(404, 'not_found', '템플릿을 찾을 수 없습니다.');

    const now = new Date();
    const minutes = payload.minutes ?? tpl.default_minutes ?? null;
    const endTime = minutes ? calcEndTime(minutes, now) : '';
    const fill = (s) => fillPlaceholders(s, { minutes: minutes ?? '', endTime });
    const pick = (key) => fill(payload[key] ?? tpl[key]);

    mockSeq += 1;
    mockActive = {
      id: mockSeq,
      template_code: tpl.code,
      intent_type: tpl.intent_type,
      title: null,
      text_ko: pick('text_ko'),
      text_easy: pick('text_easy'),
      text_en: pick('text_en'),
      text_zh: pick('text_zh'),
      text_ja: pick('text_ja'),
      pictogram: tpl.pictogram,
      widget: tpl.widget,
      minutes,
      expires_at: minutes ? new Date(now.getTime() + minutes * 60000).toISOString() : null,
      direction: null,
      trigger_haptic: tpl.trigger_haptic,
      operator_name: null,
      status: 'ACTIVE',
      revision: 0,
      created_at: now.toISOString(),
      ended_at: null,
    };
    return mockActive;
  }
  return request('/notices', { method: 'POST', body: payload });
}

export async function updateNotice(noticeId, payload) {
  if (USE_MOCK) {
    await delay(300);
    mockActive = { ...mockActive, ...payload, revision: (mockActive?.revision ?? 0) + 1 };
    return mockActive;
  }
  return request(`/notices/${noticeId}`, { method: 'PATCH', body: payload });
}

export async function endNotice(noticeId) {
  if (USE_MOCK) {
    await delay(200);
    const ended = { ...mockActive, status: 'ENDED', ended_at: new Date().toISOString() };
    mockActive = null;
    return ended;
  }
  return request(`/notices/${noticeId}/end`, { method: 'POST' });
}

export async function fetchActiveNotice() {
  if (USE_MOCK) {
    await delay(100);
    return mockActive;
  }
  try {
    const data = await request('/notices/active');
    return data && data.id ? data : null;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}