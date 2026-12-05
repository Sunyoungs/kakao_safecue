import { useEffect, useState } from 'react';
import {
  fetchIntents,
  fetchPictograms,
  requestTranslate,
} from '../../../api/manualApi';
import { getPictogram } from '../../../utils/pictogram';
import ConfirmDialog from '../confirmDialog';
import backIcon from '../../../assets/templateform_back.svg';
import styles from './templateForm.module.css';

const INTENTS = [
  { type: 'FIRE', label: '화재' },
  { type: 'POWER_OUT', label: '정전' },
  { type: 'PAUSE', label: '일시 중단' },
  { type: 'DELAY', label: '공연 지연' },
  { type: 'INTERMISSION', label: '인터미션' },
  { type: 'ETIQUETTE', label: '관람 예절' },
  { type: 'INFO', label: '일반 안내' },
];

const WIDGETS = [
  { value: 'none', label: '없음' },
  { value: 'timer', label: '카운트다운 타이머' },
  { value: 'map', label: '대피로 약도 이미지' },
];

const LANGS = [
  { key: 'text_en', tag: 'EN', lang: 'en' },
  { key: 'text_zh', tag: 'ZH', lang: 'zh' },
  { key: 'text_ja', tag: 'JA', lang: 'ja' },
];

const pictoName = (p) => (typeof p === 'string' ? p : p?.name ?? p?.code ?? p?.id ?? '');

// eslint-disable-next-line no-unused-vars
function TemplateForm({ template, store, onBack, onClose }) {
  const isEdit = Boolean(template);
  const [intentType, setIntentType] = useState(template?.intent_type ?? '');
  const [pictogram, setPictogram] = useState(template?.pictogram ?? '');
  const [widget, setWidget] = useState(template?.widget ?? 'none');
  const [minutes, setMinutes] = useState(
    template?.default_minutes != null ? String(template.default_minutes) : '',
  );
  const [textEasy, setTextEasy] = useState(template?.text_easy ?? '');
  const [trans, setTrans] = useState({
    text_en: template?.text_en ?? '',
    text_zh: template?.text_zh ?? '',
    text_ja: template?.text_ja ?? '',
  });
  const [intents, setIntents] = useState([]);
  const [pictograms, setPictograms] = useState([]);
  const [picking, setPicking] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    fetchIntents()
      .then((list) => alive && setIntents(list))
      .catch(() => {});
    fetchPictograms()
      .then((list) => alive && setPictograms(list.map(pictoName).filter(Boolean)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const busy = saving || deleting || translating;
  const canSave = Boolean(intentType && pictogram && textEasy.trim()) && !busy;
  const canDelete = isEdit && !template.is_default;

  const selectIntent = (type) => {
    setIntentType(type);
    const def = intents.find((i) => i.type === type)?.default_pictogram;
    if (def) setPictogram(def);
  };

  const translate = async () => {
    const data = await requestTranslate(textEasy.trim(), ['en', 'zh', 'ja']);
    const next = {
      text_en: data.text_en ?? '',
      text_zh: data.text_zh ?? '',
      text_ja: data.text_ja ?? '',
    };
    setTrans(next);
    return next;
  };

  const handleTranslate = async () => {
    if (!textEasy.trim() || busy) return;
    setError('');
    setTranslating(true);
    try {
      await translate();
    } catch (e) {
      setError(e.message || '다국어 생성에 실패했습니다.');
    } finally {
      setTranslating(false);
    }
  };

  const handleSave = async () => {
    if (!canSave) return;
    setError('');
    setSaving(true);
    try {
      let t = trans;
      if (!t.text_en.trim() || !t.text_zh.trim() || !t.text_ja.trim()) {
        const generated = await translate();
        t = {
          text_en: t.text_en.trim() || generated.text_en,
          text_zh: t.text_zh.trim() || generated.text_zh,
          text_ja: t.text_ja.trim() || generated.text_ja,
        };
        setTrans(t);
      }
      const easy = textEasy.trim();
      const payload = {
        intent_type: intentType,
        text_easy: easy,
        text_ko: template?.text_ko || easy,
        text_en: t.text_en,
        text_zh: t.text_zh,
        text_ja: t.text_ja,
        pictogram,
        widget,
        trigger_haptic: intentType === 'FIRE' || intentType === 'POWER_OUT',
      };
      if (widget === 'timer' && minutes !== '') payload.default_minutes = Number(minutes);
      if (isEdit) await store.update(template.code, payload);
      else await store.add(payload);
      onBack();
    } catch (e) {
      setError(e.message || '저장에 실패했습니다.');
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError('');
    try {
      await store.remove(template.code);
      onBack();
    } catch (e) {
      setError(e.message || '삭제에 실패했습니다.');
      setDeleting(false);
      setConfirmOpen(false);
    }
  };

  const chip = (active, label, onClick, key) => (
    <button
      key={key}
      type="button"
      className={`${styles.chip} ${active ? styles.chipActive : ''}`}
      onClick={onClick}
    >
      {label}
    </button>
  );

  return (
    <div className={styles.root}>
      <div className={styles.scroll}>
        <button type="button" className={styles.back} onClick={onBack}>
          <img src={backIcon} alt="" className={styles.backIcon} />
          <span className={styles.title}>{isEdit ? '템플릿 수정' : '템플릿 추가'}</span>
        </button>

        <div className={styles.field}>
          <p className={styles.label}>상황 유형 *</p>
          <div className={styles.chips}>
            {INTENTS.map((i) => chip(intentType === i.type, i.label, () => selectIntent(i.type), i.type))}
          </div>
        </div>

        <div className={styles.field}>
          <p className={styles.label}>픽토그램 *</p>
          <div className={styles.pictoRow}>
            <div className={styles.pictoBox}>
              {pictogram && (
                <img src={getPictogram(pictogram, widget)} alt="" className={styles.pictoImg} />
              )}
            </div>
            <p className={styles.pictoText}>
              {pictogram || '상황 유형에 맞춰 자동 지정'}
            </p>
            <button type="button" className={styles.smallBtn} onClick={() => setPicking((v) => !v)}>
              변경
            </button>
          </div>
          {picking && (
            <div className={styles.pictoGrid}>
              {pictograms.length === 0 && <p className={styles.hint}>선택할 수 있는 픽토그램이 없습니다.</p>}
              {pictograms.map((name) => (
                <button
                  key={name}
                  type="button"
                  title={name}
                  className={`${styles.pictoBox} ${styles.pictoOption} ${name === pictogram ? styles.pictoOptionActive : ''}`}
                  onClick={() => {
                    setPictogram(name);
                    setPicking(false);
                  }}
                >
                  <img src={getPictogram(name, widget)} alt={name} className={styles.pictoImg} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.field}>
          <p className={styles.label}>동적 위젯 (선택)</p>
          <div className={styles.chips}>
            {WIDGETS.map((w) => chip(widget === w.value, w.label, () => setWidget(w.value), w.value))}
          </div>
          {widget === 'timer' && (
            <div className={styles.field}>
              <p className={styles.label}>기본 시간 (분)</p>
              <input
                className={styles.input}
                type="number"
                min="1"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </div>
          )}
        </div>

        <div className={styles.field}>
          <p className={styles.label}>한국어 쉬운 글 요약 *</p>
          <input
            className={styles.input}
            value={textEasy}
            onChange={(e) => setTextEasy(e.target.value)}
          />
        </div>

        <div className={styles.field}>
          <div className={styles.labelRow}>
            <p className={`${styles.label} ${styles.grow}`}>다국어 번역본 *</p>
            <button
              type="button"
              className={styles.smallBtn}
              disabled={!textEasy.trim() || busy}
              onClick={handleTranslate}
            >
              {translating ? '생성 중...' : '다국어 자동 생성'}
            </button>
          </div>
          <div className={styles.translations}>
            {LANGS.map((l) => (
              <label key={l.key} className={styles.transRow}>
                <span className={styles.transTag}>{l.tag}</span>
                <input
                  className={styles.transInput}
                  lang={l.lang}
                  value={trans[l.key]}
                  disabled={translating}
                  onChange={(e) => setTrans((p) => ({ ...p, [l.key]: e.target.value }))}
                />
              </label>
            ))}
          </div>
        </div>

        {error && <p className={styles.error}>{error}</p>}
      </div>

      <div className={styles.footer}>
        {canDelete && (
          <button
            type="button"
            className={`${styles.btn} ${styles.btnGhost}`}
            disabled={busy}
            onClick={() => setConfirmOpen(true)}
          >
            삭제
          </button>
        )}
        <span className={styles.grow} />
        <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} disabled={busy} onClick={onBack}>
          취소
        </button>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={!canSave} onClick={handleSave}>
          {saving ? '저장 중...' : '저장'}
        </button>
      </div>

      {confirmOpen && (
        <ConfirmDialog
          title="이 템플릿을 삭제하시겠습니까?"
          description="삭제하면 목록에서 제거돼요."
          confirmLabel="삭제"
          cancelLabel="취소"
          tone="danger"
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setConfirmOpen(false)}
        />
      )}
    </div>
  );
}

export default TemplateForm;
