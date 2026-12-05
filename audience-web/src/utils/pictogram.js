// 디자인 픽토그램: assets/pic_*.svg → { fire: url, timer: url, ... }
const picFiles = import.meta.glob('../assets/pic_*.svg', { eager: true, import: 'default' });
const PICS = Object.fromEntries(
  Object.entries(picFiles).map(([path, url]) => [
    path.split('/').pop().replace(/^pic_/, '').replace('.svg', ''),
    url,
  ]),
);

// 서버 pictogram 이름 → pic_* 파일 이름 (GET /pictograms 기준 + 디자인 이름)
const ALIAS = {
  fire_exit: 'fire',
  evacuate: 'fire',
  wait: 'powerout',
  power_out: 'powerout',
  hourglass: 'delay',
  clock: 'timer',
  stopwatch: 'timer',
  photo: 'camera',
  no_photo: 'no_camera',
  culture: 'etiquette',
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

// 없으면 null (일반 안내는 픽토그램 선택 사항)
export function getPictogram(name, intentType) {
  // 서버 기본값은 공연 지연도 clock 이라, 공연 지연이면 모래시계로 보여준다
  if (intentType === 'DELAY' && (name === 'clock' || !name)) return PICS.delay;
  const key = ALIAS[name] ?? name;
  if (key && PICS[key]) return PICS[key];
  return PICS[BY_INTENT[intentType]] ?? null;
}
