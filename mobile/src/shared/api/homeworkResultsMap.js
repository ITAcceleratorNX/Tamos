/**
 * Слова журнала результатов ДЗ — те же, что в вебе (`fiztex-web/src/lib/homeworkResultsModel.ts`):
 * учитель подтверждает результат в одном приложении и видит его в другом.
 */

export const JOURNAL_STATUS_LABELS = {
  IN_JOURNAL: 'В основном журнале',
  RESULTS_ONLY: 'Только в результатах',
};

export const TARGET_OPTIONS = [
  { value: 'JOURNAL', label: 'В журнал' },
  { value: 'RESULTS_ONLY', label: 'Только в результатах' },
];

export function targetHint(target) {
  return target === 'JOURNAL'
    ? 'Оценка учитывается в среднем балле, рейтинге и итоговой'
    : 'Сохраняется в журнале результатов, на успеваемость не влияет';
}

export function isInJournal(result) {
  return result?.journalStatus === 'IN_JOURNAL';
}

/** «4+», «7» или «15/20». */
export function resultLabel(value) {
  if (!value) return null;
  if (value.label) return value.label;
  if (value.scaleCode) return value.scaleCode;
  if (value.score == null) return null;
  const max = value.maxScore ?? 10;
  return Number(max) === 10 ? String(Number(value.score)) : `${Number(value.score)}/${Number(max)}`;
}

/** Чужая оценка за то же задание уже стоит в журнале — сервер прислал её значение. */
export function slotConflictOf(error) {
  if (error?.code !== 'HOMEWORK_RESULT_JOURNAL_SLOT_TAKEN') return null;
  const details = error.details || {};
  return {
    journalValue: typeof details.journalValue === 'string' ? details.journalValue : '—',
    resultValue: typeof details.resultValue === 'string' ? details.resultValue : '—',
  };
}

/** Результат или работа поменялись под рукой — экран перечитывает их. */
export function isStaleResult(error) {
  return error?.code === 'HOMEWORK_RESULT_CHANGED' || error?.code === 'HOMEWORK_WORK_UPDATED';
}

export function replaceConfirmText(conflict) {
  return `За это задание в основном журнале уже стоит оценка ${conflict.journalValue}. `
    + `Она будет заменена результатом ${conflict.resultValue} и войдёт в средний балл, рейтинг и итоговую `
    + 'оценку ученика. Ученик и родитель увидят изменение сразу.';
}

export function removeConfirmText(label) {
  return `Оценка ${label} уйдёт из основного журнала: она перестанет учитываться в среднем балле, `
    + 'рейтинге и итоговой оценке ученика. Сам результат работы и его история сохранятся — '
    + 'внести его обратно можно в любой момент.';
}

export function addConfirmText(label) {
  return `Оценка ${label} появится в основном журнале и будет учитываться в среднем балле, рейтинге `
    + 'и итоговой оценке ученика. Ученик и родитель увидят её сразу.';
}

/** Подсказка ИИ в форме значения результата; без рекомендации — `null`. */
export function suggestionOf(recommendation, pointsMode) {
  if (!recommendation) return null;
  if (!pointsMode) {
    return recommendation.scaleCode ? { scaleCode: recommendation.scaleCode } : null;
  }
  if (recommendation.suggestedScore == null) return null;
  return { score: recommendation.suggestedScore, maxScore: recommendation.suggestedMaxScore ?? 10 };
}
