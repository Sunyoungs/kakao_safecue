import { ApiError, USE_MOCK, request } from './client';
import { calcEndTime, fillPlaceholders } from '../utils/notice';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const MOCK_TEMPLATES = [
  {
    code: 'FIRE',
    intent_type: 'FIRE',
    title: '화재 대피 안내',
    text_ko: '화재가 발생했습니다. 직원 안내에 따라 가까운 비상구로 침착하게 대피해 주세요.',
    text_easy: '화재 발생\n비상구로 침착 대피',
    text_en: 'Fire alarm\nEvacuate calmly via the nearest exit',
    text_zh: '发生火灾\n请从紧急出口冷静撤离',
    text_ja: '火災発生\n非常口へ落ち着いて避難',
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
    text_ko: '지금부터 {minutes}분간 휴식합니다. 2부는 {end_time}에 시작합니다.',
    text_easy: '{minutes}분 쉬는 시간\n2부 {end_time} 시작',
    text_en: '{minutes}-min break\nAct 2 starts {end_time}',
    text_zh: '休息{minutes}分钟\n第二幕 {end_time} 开始',
    text_ja: '{minutes}分休憩\n第2部 {end_time} 開始',
    pictogram: 'timer',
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
    text_ko: '정전이 발생했습니다. 자리에서 움직이지 말고 직원 안내를 기다려 주세요.',
    text_easy: '정전 발생\n자리에서 대기해 주세요',
    text_en: 'Power outage\nPlease stay in your seat',
    text_zh: '发生停电\n请留在座位上等候',
    text_ja: '停電発生\n席でお待ちください',
    pictogram: 'powerout',
    widget: 'none',
    default_minutes: null,
    trigger_haptic: true,
    is_default: true,
    is_active: true,
    sort_order: 20,
  },
  {
    code: 'PAUSE',
    intent_type: 'PAUSE',
    title: '일시 중단 안내',
    text_ko: '무대 점검으로 공연을 잠시 중단합니다. 재개 시간은 정해지는 대로 안내드릴게요.',
    text_easy: '공연 일시 중단\n재개 시간 미정',
    text_en: 'Show paused\nResume time TBD',
    text_zh: '演出暂停\n恢复时间待定',
    text_ja: '公演一時中断\n再開時間未定',
    pictogram: 'pause',
    widget: 'none',
    default_minutes: null,
    trigger_haptic: false,
    is_default: false,
    is_active: true,
    sort_order: 30,
  },
  {
    code: 'DELAY',
    intent_type: 'DELAY',
    title: '공연 지연 안내',
    text_ko: '관객 입장 관계로 공연 시작이 {minutes}분 늦어집니다. {end_time}에 시작합니다.',
    text_easy: '공연 {minutes}분 지연\n{end_time} 시작',
    text_en: 'Show delayed {minutes} min\nStarts at {end_time}',
    text_zh: '演出延迟{minutes}分钟\n{end_time} 开始',
    text_ja: '公演{minutes}分遅延\n{end_time} 開始',
    pictogram: 'delay',
    widget: 'none',
    default_minutes: 10,
    trigger_haptic: false,
    is_default: false,
    is_active: true,
    sort_order: 40,
  },
  {
    code: 'ETIQUETTE',
    intent_type: 'ETIQUETTE',
    title: '관람 예절 안내',
    text_ko: '공연 중 사진 촬영과 녹음은 금지되어 있습니다. 휴대전화는 꺼 주세요.',
    text_easy: '공연 중 사진·녹음 금지',
    text_en: 'No photos or recording during the show',
    text_zh: '演出期间禁止拍照和录音',
    text_ja: '公演中の撮影・録音は禁止です',
    pictogram: 'no_camera',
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
      pictogram: payload.pictogram ?? tpl.pictogram,
      widget: payload.widget ?? tpl.widget,
      minutes,
      expires_at:
        (payload.widget ?? tpl.widget) === 'timer'
          ? mockExpiresAt({ ...payload, minutes }, now.getTime())
          : null,
      direction: null,
      trigger_haptic: payload.trigger_haptic ?? tpl.trigger_haptic,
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

// 목업: 서버와 같은 규칙으로 카운트다운 끝 시각을 정한다 (expires_at > end_time > minutes)
// end_time 은 KST 'HH:MM', 이미 지났으면 다음 날
function mockExpiresAt(payload, nowMs) {
  if (payload.expires_at) return new Date(payload.expires_at).toISOString();
  const m = /^(\d{1,2}):(\d{2})$/.exec(payload.end_time ?? '');
  if (m) {
    const KST = 9 * 3600000;
    const day = Math.floor((nowMs + KST) / 86400000) * 86400000 - KST; // 오늘 KST 0시 (UTC ms)
    let t = day + (Number(m[1]) * 60 + Number(m[2])) * 60000;
    if (t <= nowMs) t += 86400000;
    return new Date(t).toISOString();
  }
  if (payload.minutes) return new Date(nowMs + payload.minutes * 60000).toISOString();
  return null;
}

export async function updateNotice(noticeId, payload) {
  if (USE_MOCK) {
    await delay(300);
    if (!mockActive || mockActive.id !== noticeId) {
      throw new ApiError(400, 'not_active', '이미 끝난 공지입니다.');
    }
    const next = { ...mockActive, ...payload, revision: (mockActive.revision ?? 0) + 1 };
    delete next.end_time;
    // 서버와 같이: 시간(minutes·end_time·expires_at)을 보낸 정정만 끝 시각을 다시 잡는다. 문구만 고치면 그대로
    const expires = next.widget === 'timer' ? mockExpiresAt(payload, Date.now()) : null;
    if (expires) next.expires_at = expires;
    mockActive = next;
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
    // 응답: { notice: {...} } 또는 { notice: null }
    const data = await request('/notices/active');
    if (data && 'notice' in data) return data.notice ?? null;
    return data && data.id ? data : null;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}
