import warningIcon from '../assets/warning.svg';

// 디자인 픽토그램: assets/pic_*.svg → { fire: url, timer: url, ... }
const picFiles = import.meta.glob('../assets/pic_*.svg', { eager: true, import: 'default' });
const PICS = Object.fromEntries(
  Object.entries(picFiles).map(([path, url]) => [
    path.split('/').pop().replace(/^pic_/, '').replace('.svg', ''),
    url,
  ]),
);

// 예전 픽토그램(assets/pictograms/*.svg). pic_* 에 없는 이름(info 등)의 대체용
const legacyFiles = import.meta.glob('../assets/pictograms/*.svg', { eager: true, import: 'default' });
const LEGACY = Object.fromEntries(
  Object.entries(legacyFiles).map(([path, url]) => [path.split('/').pop().replace('.svg', ''), url]),
);

// 서버 pictogram 이름 → pic_* 파일 이름. 서버는 이제 디자인 이름을 그대로 쓰고, fire_exit·clock 같은 옛 이름은 예전에 저장된 공지용
const ALIAS = {
  fire: 'fire',
  fire_exit: 'fire',
  evacuate: 'fire',
  wait: 'powerout',
  power_out: 'powerout',
  powerout: 'powerout',
  pause: 'pause',
  delay: 'delay',
  hourglass: 'delay',
  clock: 'timer',
  timer: 'timer',
  stopwatch: 'timer',
  camera: 'camera',
  photo: 'camera',
  no_photo: 'no_camera',
  no_camera: 'no_camera',
  record: 'record',
  no_record: 'no_record',
  phone: 'phone',
  no_phone: 'no_phone',
  food: 'food',
  no_food: 'no_food',
  no_talk: 'no_talk',
  etiquette: 'etiquette',
  culture: 'etiquette',
  no_reentry: 'no_reentry',
};

// 이름으로 못 찾을 때 상황 유형 기본값 (AU-02)
const BY_INTENT = {
  FIRE: 'fire',
  POWER_OUT: 'powerout',
  PAUSE: 'pause',
  DELAY: 'delay',
  INTERMISSION: 'timer',
  ETIQUETTE: 'etiquette',
};

export function getPictogram(name, widget, intentType) {
  // 서버 기본값은 공연 지연도 clock 이라, 공연 지연이면 모래시계로 보여준다
  if (intentType === 'DELAY' && (name === 'clock' || !name)) return PICS.delay;
  const key = ALIAS[name] ?? name;
  if (key && PICS[key]) return PICS[key];
  if (name && LEGACY[name]) return LEGACY[name];
  if (intentType && PICS[BY_INTENT[intentType]]) return PICS[BY_INTENT[intentType]];
  return widget === 'timer' ? PICS.timer : warningIcon;
}
