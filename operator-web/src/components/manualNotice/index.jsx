import { useState } from 'react';
import Button from '../button';
import useTemplates from '../../hooks/useTemplates';
import TemplateList from './templateList';
import TemplateForm from './templateForm';
import DirectWrite from './directWrite';
import styles from './manualNotice.module.css';

// 공지 패널의 [수동 송출] 탭 내용. 패널 헤더·모드 탭은 NoticePanel 이 그린다.
// currentNotice: 지금 송출 중인 공지(없으면 null). onSent(notice): 송출 성공 시 호출.
function ManualNotice({ currentNotice = null, onSent, onClose }) {
  const [tab, setTab] = useState('list'); // 'list' | 'write'
  const [form, setForm] = useState(null); // null | { template: object | null }
  const store = useTemplates();

  if (form) {
    return (
      <TemplateForm
        template={form.template}
        store={store}
        onBack={() => setForm(null)}
        onClose={onClose}
      />
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.subTabs}>
        <Button variant={tab === 'list' ? 'dark' : 'outline'} size="sm" onClick={() => setTab('list')}>
          템플릿 목록
        </Button>
        <Button variant={tab === 'write' ? 'dark' : 'outline'} size="sm" onClick={() => setTab('write')}>
          공지 직접 작성
        </Button>
        <span className={styles.spacer} />
        <Button variant="outline" size="sm" onClick={() => setForm({ template: null })}>
          + 템플릿 추가
        </Button>
      </div>

      {tab === 'list' ? (
        <TemplateList
          store={store}
          currentNotice={currentNotice}
          onSent={onSent}
          onEdit={(template) => setForm({ template })}
          onGoWrite={() => setTab('write')}
        />
      ) : (
        <DirectWrite currentNotice={currentNotice} onSent={onSent} />
      )}
    </div>
  );
}

export default ManualNotice;
