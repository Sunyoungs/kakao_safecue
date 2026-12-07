import { useEffect, useRef, useState } from 'react';
import { requestEasyText, requestTranslate } from '../../../api/manualApi';
import { cleanText, fromSlash, toSlash } from '../../../utils/noticeView';

// 실제 송출 안내글 4줄 (오퍼레이터 화면은 줄바꿈을 '/' 로 보여준다)
export const RESULT_ROWS = [
  { key: 'text_easy', tag: '한글', name: '한글', lang: 'ko' },
  { key: 'text_en', tag: 'EN', name: '영어', lang: 'en' },
  { key: 'text_zh', tag: 'ZH', name: '중국어', lang: 'zh' },
  { key: 'text_ja', tag: 'JA', name: '일본어', lang: 'ja' },
];
export const MAX_CHARS = 40;

export const countChars = (v) => String(v ?? '').replace(/\//g, '').trim().length;

const EMPTY_RESULT = { text_easy: '', text_en: '', text_zh: '', text_ja: '' };

function toEdit(result) {
  return Object.fromEntries(RESULT_ROWS.map((r) => [r.key, toSlash(result?.[r.key] ?? '')]));
}

export function editError(row, value) {
  const n = countChars(value);
  if (n === 0) return `${row.name} 안내글을 입력해 주세요`;
  if (n > MAX_CHARS) return `관객 화면에서 잘려 보일 수 있어요. ${MAX_CHARS}자 이내로 줄여 주세요`;
  return '';
}

// 템플릿 추가/수정 · 공지 직접 작성이 함께 쓰는 작성 상태
// initial: { intent, pictogram, timerOn, minutes, text, result }
export default function useComposer(initial = {}) {
  const [intent, setIntent] = useState(initial.intent ?? '');
  const [pictogram, setPictogram] = useState(initial.pictogram ?? '');
  const [timerOn, setTimerOn] = useState(Boolean(initial.timerOn));
  const [minutes, setMinutes] = useState(String(initial.minutes ?? 10));
  const [text, setText] = useState(initial.text ?? '');
  const [result, setResult] = useState(initial.result ?? null); // '\n' 줄바꿈 원본
  const [convertedFrom, setConvertedFrom] = useState(initial.result ? initial.text ?? '' : null);
  const [converting, setConverting] = useState(false);
  const [convertError, setConvertError] = useState('');
  const [manual, setManual] = useState(false); // 송출 안내글을 직접 수정했는지
  const [editing, setEditing] = useState(false);
  const [edit, setEdit] = useState(() => toEdit(null));
  const [koBase, setKoBase] = useState(''); // EN·ZH·JA 가 기준으로 삼는 한글 (정정 중)
  const [retranslating, setRetranslating] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const trimmed = text.trim();
  const mins = Number(minutes);
  const minutesValid = !timerOn || (Number.isInteger(mins) && mins > 0 && mins <= 180);
  const converted = Boolean(result?.text_easy) && convertedFrom === text;
  const stale = Boolean(result?.text_easy) && convertedFrom !== text;

  // 공지 문구 → 쉬운 글 요약 → EN·ZH·JA 번역
  async function convert() {
    if (!trimmed || converting) return null;
    const source = text;
    setConverting(true);
    setConvertError('');
    setEditing(false);
    try {
      const easyRes = await requestEasyText(cleanText(fromSlash(source)));
      const easy = cleanText(easyRes?.text_easy || fromSlash(source));
      const tr = await requestTranslate(easy, ['en', 'zh', 'ja']);
      const next = {
        text_easy: easy,
        text_en: tr?.text_en ?? '',
        text_zh: tr?.text_zh ?? '',
        text_ja: tr?.text_ja ?? '',
      };
      if (!alive.current) return next;
      setResult(next);
      setConvertedFrom(source);
      setManual(false);
      return next;
    } catch (e) {
      if (alive.current) setConvertError(e?.message || '변환에 실패했어요. 다시 시도해 주세요.');
      throw e;
    } finally {
      if (alive.current) setConverting(false);
    }
  }

  // 저장·송출 직전: 변환하지 않았거나 문구가 바뀌었으면 변환부터
  async function ensureConverted() {
    if (converted) return result;
    return convert();
  }

  // ── 실제 송출 안내글 정정 ──
  function startEdit() {
    if (!result) return;
    setEdit(toEdit(result));
    setKoBase(toSlash(result.text_easy));
    setEditing(true);
  }

  function cancelEdit() {
    if (retranslating) return;
    setEditing(false);
  }

  const editErrors = Object.fromEntries(RESULT_ROWS.map((r) => [r.key, editError(r, edit[r.key])]));
  const editValid = RESULT_ROWS.every((r) => !editErrors[r.key]);
  const editChanged = Boolean(result) && RESULT_ROWS.some((r) => edit[r.key] !== toSlash(result[r.key] ?? ''));
  const koChanged = editing && edit.text_easy.trim() !== koBase.trim();
  const canSaveEdit = editing && editValid && editChanged && !retranslating;

  async function retranslate() {
    if (!countChars(edit.text_easy) || retranslating) return;
    const ko = edit.text_easy;
    setRetranslating(true);
    try {
      const tr = await requestTranslate(cleanText(fromSlash(ko)), ['en', 'zh', 'ja']);
      if (!alive.current) return;
      setEdit((p) => ({
        ...p,
        text_en: toSlash(tr?.text_en ?? p.text_en),
        text_zh: toSlash(tr?.text_zh ?? p.text_zh),
        text_ja: toSlash(tr?.text_ja ?? p.text_ja),
      }));
      setKoBase(ko);
    } catch {
      // 실패하면 노란 안내가 그대로 남아 다시 누를 수 있다
    } finally {
      if (alive.current) setRetranslating(false);
    }
  }

  function saveEdit() {
    if (!canSaveEdit) return false;
    setResult(Object.fromEntries(RESULT_ROWS.map((r) => [r.key, cleanText(fromSlash(edit[r.key]))])));
    setManual(true);
    setEditing(false);
    return true;
  }

  return {
    intent,
    setIntent,
    pictogram,
    setPictogram,
    timerOn,
    setTimerOn,
    minutes,
    setMinutes,
    mins,
    minutesValid,
    text,
    setText,
    trimmed,
    result: result ?? EMPTY_RESULT,
    hasResult: Boolean(result?.text_easy),
    converted,
    stale,
    converting,
    convertError,
    convert,
    ensureConverted,
    manual,
    editing,
    edit,
    setEditValue: (key, value) => setEdit((p) => ({ ...p, [key]: value })),
    editErrors,
    koChanged,
    canSaveEdit,
    retranslating,
    startEdit,
    cancelEdit,
    saveEdit,
    retranslate,
  };
}
