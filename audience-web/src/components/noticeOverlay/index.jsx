import { useLayoutEffect, useRef } from 'react';
import useNow from '../../hooks/useNow';
import {
  UI_TEXT,
  findTime,
  isEmergency,
  pageIndex,
  pagePictogram,
  splitPages,
  textFor,
} from '../../utils/notice';
import { getPictogram } from '../../utils/pictogram';
import { formatMMSS, parseTime, secondsUntilKst } from '../../utils/time';
import styles from './noticeOverlay.module.css';

// 대피로 약도: assets/evacuation_map.(png|jpg|svg) 를 넣으면 화재 공지에서 2초마다 번갈아 보여준다 (AU-03)
const mapFiles = import.meta.glob('../../assets/evacuation_map.{png,jpg,jpeg,webp,svg}', {
  eager: true,
  import: 'default',
});
const MAP_IMAGE = Object.values(mapFiles)[0] ?? null;
const MAP_SWAP_MS = 2000;

// 글이 길면 글자 크기를 줄여 영역 안에 맞춘다 (AU-05)
function FitText({ text, lang }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      let size = Math.max(18, Math.min(34, window.innerHeight * 0.075));
      el.style.fontSize = `${size}px`;
      while (size > 12 && (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth)) {
        size -= 1;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [text]);

  return (
    <p ref={ref} className={styles.text} lang={lang}>
      {text}
    </p>
  );
}

// 공지 팝업 (AU-01 강제 오버레이: 닫기 버튼 없음, 종료 이벤트로만 내려감)
function NoticeOverlay({ notice, language, alertUntil = 0 }) {
  const intent = notice.intent_type;
  const emergency = isEmergency(notice);
  const isFire = intent === 'FIRE';
  const hasTimer = notice.widget === 'timer' && Boolean(notice.expires_at);
  const delayTime = intent === 'DELAY' ? findTime(notice.text_easy) : '';

  const pagesKo = splitPages(notice.text_easy);
  const pageCount = pagesKo.length;
  const now = useNow(1000);

  const page = pageIndex(notice, pageCount, now);
  const fullText = textFor(notice, language);
  const pages = splitPages(fullText);
  const body = pageCount > 1 ? pages[page] ?? pages[0] : fullText;
  const picto = getPictogram(pagePictogram(notice, page, pageCount), intent);

  // 비상: 처음 10초 진동·점멸, 이후 고정 (화재는 고정 후 약도와 2초마다 교대)
  const flashing = emergency && now < alertUntil;
  const showMap = isFire && MAP_IMAGE && !flashing && Math.floor(now / MAP_SWAP_MS) % 2 === 1;

  // 위젯 (AU-03): 인터미션 남은 시간 / 공연 지연 시작까지 남은 시간 / 일시 중단 경과 시간
  let widget = null;
  if (hasTimer) {
    widget = { value: formatMMSS((parseTime(notice.expires_at) - now) / 1000), label: UI_TEXT.remain };
  } else if (delayTime) {
    widget = { value: formatMMSS(secondsUntilKst(delayTime, now)), label: UI_TEXT.remain };
  } else if (intent === 'PAUSE') {
    const start = parseTime(notice.created_at);
    if (!Number.isNaN(start)) widget = { value: formatMMSS((now - start) / 1000), label: UI_TEXT.elapsed };
  }

  const leftClass = [
    styles.left,
    isFire ? styles.leftFire : '',
    flashing ? (isFire ? styles.flashFire : styles.flash) : '',
  ].join(' ');

  return (
    <section className={styles.overlay} role="alertdialog" aria-live="assertive" aria-label="공지">
      <div className={leftClass}>
        {picto && <img src={picto} alt="" className={styles.picto} />}
        {widget && (
          <div className={styles.widget}>
            <strong>{widget.value}</strong>
            <span>{widget.label[language] ?? widget.label.ko}</span>
          </div>
        )}
      </div>

      <div className={styles.right}>
        <FitText text={body} lang={language} />
        {notice.revision > 0 && (
          <span className={styles.corrected}>{UI_TEXT.corrected[language] ?? UI_TEXT.corrected.ko}</span>
        )}
      </div>

      {showMap && <img src={MAP_IMAGE} alt="대피로 약도" className={styles.map} />}
    </section>
  );
}

export default NoticeOverlay;
