import { calcEndTime, fillPlaceholders } from '../../../utils/notice';
import { getPictogram } from '../../../utils/pictogram';
import tagLabel from './tagLabel';
import styles from './templateList.module.css';

const EMERGENCY = ['FIRE', 'POWER_OUT'];

const pad = (n) => String(n).padStart(2, '0');

function widgetLabel(t) {
  if (t.widget === 'timer') return `위젯 · 카운트다운 ${pad(t.default_minutes ?? 0)}:00`;
  if (t.widget === 'map') return '위젯 · 대피로 약도';
  return '위젯 없음';
}

function TemplateCard({ template, selected, badge = '', now, onSelect, onEdit }) {
  const minutes = template.default_minutes ?? '';
  const summary = fillPlaceholders(template.text_easy, {
    minutes: String(minutes),
    endTime: minutes ? calcEndTime(minutes, now) : '',
  }).replace(/\n/g, ' ');
  const emergency = EMERGENCY.includes(template.intent_type);

  return (
    <div
      className={`${styles.card} ${badge ? styles.cardNew : ''} ${selected ? styles.cardSelected : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={() => onSelect(template.code)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(template.code);
        }
      }}
    >
      <div className={styles.cardPicto}>
        <img src={getPictogram(template.pictogram, template.widget)} alt="" width="24" height="24" />
      </div>
      <div className={styles.cardBody}>
        <div className={styles.metaRow}>
          <span className={`${styles.tag} ${emergency ? styles.tagEmergency : ''}`}>{tagLabel(template)}</span>
          <span className={styles.meta}>{widgetLabel(template)}</span>
          {badge && <span className={styles.newBadge}>{badge}</span>}
        </div>
        <p className={styles.summary}>{summary}</p>
      </div>
      <button
        type="button"
        className={styles.smallBtn}
        onClick={(e) => {
          e.stopPropagation();
          onEdit(template);
        }}
      >
        수정
      </button>
    </div>
  );
}

export default TemplateCard;
