import { request } from './client';

/**
 * Журнал результатов ДЗ и тестов — учительская сторона (контракт
 * `fiztex-back/docs/homework-results-contract.md`).
 *
 * Подтверждённый результат и оценка основного журнала — разные вещи: результат сохраняется
 * всегда, а в журнал попадает по выбору учителя (`target`). Что можно сделать с результатом,
 * отвечает сервер (`actions`), экран это не вычисляет.
 */
export const homeworkResultsApi = {
  /** Результаты задания — по ним экран работы находит результат своего ученика. */
  forHomework(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/results`, { token });
  },

  /**
   * Подтвердить результат или изменить подтверждённый.
   * `value` — `{ scaleCode }` или `{ score, maxScore }`; `expectedVersion` — `null`, если
   * результата ещё не было; `expectedAttemptId` — версия работы на экране.
   */
  confirm(token, homeworkId, studentProfileId, {
    value, gradeType, target, expectedVersion, expectedAttemptId, replaceJournalGrade,
  }) {
    return request(`/api/homework/${homeworkId}/results/${studentProfileId}`, {
      token,
      method: 'PUT',
      body: {
        ...(value?.scaleCode ? { scaleCode: value.scaleCode } : { score: value?.score, maxScore: value?.maxScore }),
        gradeType: gradeType ?? undefined,
        target,
        expectedVersion: expectedVersion ?? null,
        expectedAttemptId: expectedAttemptId ?? undefined,
        replaceJournalGrade: replaceJournalGrade || undefined,
      },
    });
  },

  addToJournal(token, homeworkId, studentProfileId, { expectedVersion, replaceJournalGrade } = {}) {
    return request(`/api/homework/${homeworkId}/results/${studentProfileId}/journal`, {
      token,
      method: 'POST',
      body: { expectedVersion: expectedVersion ?? null, replaceJournalGrade: replaceJournalGrade || undefined },
    });
  },

  removeFromJournal(token, homeworkId, studentProfileId, { expectedVersion } = {}) {
    return request(`/api/homework/${homeworkId}/results/${studentProfileId}/journal/remove`, {
      token,
      method: 'POST',
      body: { expectedVersion: expectedVersion ?? null },
    });
  },

  /** Форма оценки за задание: шкала 2–5 или баллы по политике периода (GRADES-003). */
  valueMode(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/grades/value-mode`, { token });
  },

  /** Предварительная оценка ИИ — подсказка, ничего не сохраняет. Нет рекомендации — не ошибка. */
  aiRecommendation(token, homeworkId, studentProfileId) {
    return request(`/api/homework/${homeworkId}/submissions/${studentProfileId}/ai-recommendation`, { token });
  },
};
