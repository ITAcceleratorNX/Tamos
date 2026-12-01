import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@features/auth/AuthContext';
import { homeworkResultsApi } from '@shared/api/homeworkResultsApi';
import { isStaleResult, slotConflictOf } from '@shared/api/homeworkResultsMap';

/**
 * Результат работы одного ученика на учительском экране (журнал результатов ДЗ и тестов).
 *
 * Читает результат, форму значения задания и предварительную оценку ИИ; команды возвращают
 * `{ ok, conflict, error }`, а статус после команды берётся из перечитанного ответа сервера.
 * Подсказка ИИ и форма значения некритичны: без них блок остаётся рабочим со шкалой 2–5.
 */
export function useHomeworkResult(homeworkId, studentProfileId) {
  const { token } = useAuth();
  const [result, setResult] = useState(null);
  const [valueMode, setValueMode] = useState(null);
  const [recommendation, setRecommendation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token || !homeworkId || !studentProfileId) return;
    setLoadError(null);
    try {
      const list = await homeworkResultsApi.forHomework(token, homeworkId);
      setResult((Array.isArray(list) ? list : []).find((row) => row.studentProfileId === studentProfileId) ?? null);
    } catch (e) {
      setLoadError(e?.message || 'Не удалось загрузить результат');
    } finally {
      setLoading(false);
    }
  }, [token, homeworkId, studentProfileId]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void load();
    if (token && homeworkId) {
      homeworkResultsApi.valueMode(token, homeworkId)
        .then((mode) => { if (alive) setValueMode(mode ?? null); })
        .catch(() => { if (alive) setValueMode(null); });
      homeworkResultsApi.aiRecommendation(token, homeworkId, studentProfileId)
        .then((rec) => { if (alive) setRecommendation(rec ?? null); })
        .catch(() => { if (alive) setRecommendation(null); });
    }
    return () => { alive = false; };
  }, [load, token, homeworkId, studentProfileId]);

  const run = useCallback(async (action) => {
    if (!token || busy) return { ok: false };
    setBusy(true);
    try {
      await action();
      await load();
      return { ok: true };
    } catch (e) {
      const conflict = slotConflictOf(e);
      if (conflict) return { ok: false, conflict };
      if (isStaleResult(e)) {
        await load();
        return { ok: false, stale: true, error: 'Работа или результат изменились, пока вы смотрели — показываем актуальное' };
      }
      return { ok: false, error: e?.message || 'Не удалось сохранить результат' };
    } finally {
      setBusy(false);
    }
  }, [token, busy, load]);

  const confirm = useCallback((input) => run(() => homeworkResultsApi.confirm(
    token, homeworkId, studentProfileId, { ...input, expectedVersion: result?.version ?? null },
  )), [run, token, homeworkId, studentProfileId, result?.version]);

  const addToJournal = useCallback((replaceJournalGrade = false) => run(() => homeworkResultsApi.addToJournal(
    token, homeworkId, studentProfileId, { expectedVersion: result?.version ?? null, replaceJournalGrade },
  )), [run, token, homeworkId, studentProfileId, result?.version]);

  const removeFromJournal = useCallback(() => run(() => homeworkResultsApi.removeFromJournal(
    token, homeworkId, studentProfileId, { expectedVersion: result?.version ?? null },
  )), [run, token, homeworkId, studentProfileId, result?.version]);

  return {
    result, valueMode, recommendation, loading, loadError, busy,
    reload: load, confirm, addToJournal, removeFromJournal,
  };
}
