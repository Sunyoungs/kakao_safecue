import { useCallback, useEffect, useState } from 'react';
import { fetchTemplates } from '../api/noticeApi';
import {
  createTemplate,
  deleteTemplate,
  updateTemplate,
} from '../api/manualApi';

const bySortOrder = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0);

// 수동 송출 템플릿 목록. 숨김(is_active=false) 템플릿은 목록에서 제외한다.
export default function useTemplates() {
  const [templates, setTemplates] = useState([]);
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const list = await fetchTemplates();
      setTemplates(list.filter((t) => t.is_active !== false).sort(bySortOrder));
      setStatus('ready');
    } catch (e) {
      setError(e.message);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  const add = useCallback(
    async (payload) => {
      const created = await createTemplate(payload);
      await reload();
      return created;
    },
    [reload],
  );

  const update = useCallback(
    async (code, payload) => {
      const updated = await updateTemplate(code, payload);
      await reload();
      return updated;
    },
    [reload],
  );

  const remove = useCallback(
    async (code) => {
      await deleteTemplate(code);
      await reload();
    },
    [reload],
  );

  return { templates, status, error, reload, add, update, remove };
}
