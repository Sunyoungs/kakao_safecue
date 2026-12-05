// 수동 송출(템플릿 추가/수정 · 공지 직접 작성)에서 고를 수 있는 픽토그램 목록
// name 은 디자인 파일 이름(assets/pic_*.svg). 서버에 같은 뜻의 이름이 있으면 그 이름으로 보낸다.
export const PICTOGRAM_CATALOG = [
  { name: 'fire', label: '화재' },
  { name: 'powerout', label: '정전' },
  { name: 'pause', label: '공연 일시 중단' },
  { name: 'delay', label: '공연 지연' },
  { name: 'timer', label: '인터미션' },
  { name: 'etiquette', label: '공연 문화' },
  { name: 'no_phone', label: '휴대전화 금지' },
  { name: 'no_camera', label: '촬영 금지' },
  { name: 'no_record', label: '녹음 금지' },
  { name: 'no_food', label: '음식물 금지' },
  { name: 'no_talk', label: '대화 금지' },
  { name: 'no_reentry', label: '재입장 불가' },
  { name: 'phone', label: '휴대전화' },
  { name: 'camera', label: '촬영' },
  { name: 'record', label: '녹음' },
  { name: 'food', label: '음식물' },
  { name: 'info', label: '일반 안내' },
];

// 상황 유형별 기본 픽토그램 (디자인 이름)
export const DEFAULT_PICTOGRAM = {
  FIRE: 'fire',
  POWER_OUT: 'powerout',
  PAUSE: 'pause',
  DELAY: 'delay',
  INTERMISSION: 'timer',
  ETIQUETTE: 'etiquette',
  INFO: 'info',
};

// 디자인 이름 → 서버 이름 (GET /intents 의 default_pictograms 기준)
const TO_SERVER = {
  fire: 'fire_exit',
  powerout: 'wait',
  timer: 'clock',
  no_camera: 'no_photo',
};

// 서버 이름 → 디자인 이름
const FROM_SERVER = {
  fire_exit: 'fire',
  evacuate: 'fire',
  wait: 'powerout',
  power_out: 'powerout',
  clock: 'timer',
  stopwatch: 'timer',
  hourglass: 'delay',
  no_photo: 'no_camera',
  photo: 'camera',
  culture: 'etiquette',
};

export const toServerPictogram = (name) => (name ? TO_SERVER[name] ?? name : null);

export function fromServerPictogram(name, intentType) {
  if (!name) return '';
  // 서버 기본값은 공연 지연도 clock 이라, 공연 지연이면 모래시계로 본다
  if (intentType === 'DELAY' && name === 'clock') return 'delay';
  return FROM_SERVER[name] ?? name;
}

export const pictogramLabel = (name) =>
  PICTOGRAM_CATALOG.find((p) => p.name === name)?.label ?? name ?? '';
