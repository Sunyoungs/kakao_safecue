import { INTENT_LABELS } from '../../../utils/notice';

const tagLabel = (t) =>
  t.intent_type === 'FIRE' ? '화재 · 비상' : INTENT_LABELS[t.intent_type] ?? t.intent_type;

export default tagLabel;
