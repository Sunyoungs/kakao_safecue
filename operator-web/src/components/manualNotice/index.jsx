import { useState } from 'react';
import useTemplates from '../../hooks/useTemplates';
import TemplateList from './templateList';
import TemplateForm from './templateForm';
import DirectWrite from './directWrite';
import styles from './manualNotice.module.css';

const TABS = [
  { key: 'list', label: '템플릿 목록' },
  { key: 'write', label: '공지 직접 작성' },
];

// 공지 패널의 [수동 송출] 탭 내용. 패널 헤더·모드 탭은 NoticePanel 이 그린다.
// currentNotice: 지금 송출 중인 공지(없으면 null). onSent(notice): 송출 성공 시 호출.
// onFormChange(open): 템플릿 추가/수정 화면이 열리고 닫힐 때 (패널 헤더를 숨기기 위해)
// onToast(message, options): 화면 상단 토스트
function ManualNotice({ currentNotice = null, onSent, onClose, onFormChange, onToast }) {
  const [tab, setTab] = useState('list'); // 'list' | 'write'
  const [form, setForm] = useState(null); // null | { template: object | null }
  const [highlight, setHighlight] = useState(null); // { code, action } 방금 저장한 템플릿
  const store = useTemplates();

  function openForm(template) {
    setForm({ template });
    onFormChange?.(true);
  }

  function closeForm(saved) {
    setForm(null);
    onFormChange?.(false);
    if (saved?.code) {
      setHighlight(saved);
      setTab('list');
    }
  }

  if (form) {
    return (
      <TemplateForm
        template={form.template}
        store={store}
        onBack={closeForm}
        onClose={onClose}
        onToast={onToast}
      />
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.subTabs} role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`${styles.subTab} ${tab === t.key ? styles.subTabActive : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
        <span className={styles.spacer} />
        {tab === 'list' && (
          <button type="button" className={styles.addBtn} onClick={() => openForm(null)}>
            + 템플릿 추가
          </button>
        )}
      </div>

      {tab === 'list' ? (
        <TemplateList
          store={store}
          currentNotice={currentNotice}
          highlight={highlight}
          onSent={onSent}
          onEdit={openForm}
          onGoWrite={() => setTab('write')}
        />
      ) : (
        <DirectWrite currentNotice={currentNotice} onSent={onSent} onToast={onToast} />
      )}
    </div>
  );
}

export default ManualNotice;
