/**
 * Ежемесячные отзывы учителя — слова и правила экрана, без React. Те же, что в панели
 * (`fiztex-web/src/lib/monthlyFeedbackModel.ts`): статусы листа, «кто следующий», месяц словами.
 * Можно ли публиковать и редактировать, сервер отдаёт готовым (`canPublish`, `editable`).
 */

const MONTHS = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];

export const FEEDBACK_TEXT_LIMIT = 3000;

/** «2026-11» из «2026-11» или «2026-11-01» (у действий ленты месяц приходит датой); иначе `null`. */
export function normalizeMonth(value) {
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(value) : null;
  if (!match) return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? `${match[1]}-${match[2]}` : null;
}

/** «Ноябрь 2026». */
export function monthLabel(month) {
  const key = normalizeMonth(month);
  if (!key) return '';
  const [year, mon] = key.split('-').map(Number);
  return `${MONTHS[mon - 1]} ${year}`;
}

export const SHEET_STATUS = {
  NOT_STARTED: { label: 'Не начат', tone: 'gray' },
  DRAFT: { label: 'Заполняется', tone: 'gold' },
  PUBLISHED: { label: 'Опубликован', tone: 'success' },
};

export function sheetStatus(status) {
  return SHEET_STATUS[status] ?? SHEET_STATUS.NOT_STARTED;
}

export const MONTH_STATE = {
  NOT_STARTED: 'Не начат',
  IN_PROGRESS: 'Заполняется',
  READY_TO_CLOSE: 'Можно закрыть',
  CLOSED: 'Закрыт',
};

/** «7 «А» · Группа 1» — у листа по подгруппам. */
export function sheetClassLabel(sheet) {
  const subgroups = sheet?.scope === 'SUBGROUPS' ? sheet.subgroupNames ?? [] : [];
  const name = sheet?.className ?? '';
  return subgroups.length > 0 ? `${name} · ${subgroups.join(', ')}` : name;
}

export function studentName(row) {
  return [row?.lastName, row?.firstName, row?.middleName].filter(Boolean).join(' ');
}

/** `filled` / `missing` / `left` — выбывший ученик остаётся в листе, но писать ему не нужно. */
export function studentStatus(row) {
  if (row?.inRoster === false) return 'left';
  return row?.filled ? 'filled' : 'missing';
}

/** Следующий без отзыва после текущего (по кругу), чтобы «Сохранить и дальше» шло по списку. */
export function nextStudentToFill(rows, currentId) {
  const list = rows ?? [];
  const start = list.findIndex((row) => row.studentProfileId === currentId);
  for (let step = 1; step <= list.length; step += 1) {
    const row = list[(start + step) % list.length];
    if (row && row.studentProfileId !== currentId && studentStatus(row) === 'missing') return row;
  }
  return null;
}

/** Ответ сохранения кладётся в лист точечно: строка ученика и прогресс, без перечитывания. */
export function applySavedEntry(sheet, studentProfileId, result) {
  if (!sheet) return sheet;
  return {
    ...sheet,
    progress: result?.progress ?? sheet.progress,
    status: sheet.status === 'NOT_STARTED' && result?.entry ? 'DRAFT' : sheet.status,
    students: (sheet.students ?? []).map((row) => (row.studentProfileId === studentProfileId
      ? { ...row, entry: result?.entry ?? null, filled: Boolean(result?.entry) }
      : row)),
  };
}

const ERRORS = {
  MONTHLY_FEEDBACK_ENTRY_VERSION_CONFLICT: 'Отзыв изменили в другом окне — показываем актуальный текст. Проверьте и сохраните снова.',
  MONTHLY_FEEDBACK_SHEET_PUBLISHED: 'Лист уже опубликован — отзывы в нём больше не меняются.',
  MONTHLY_FEEDBACK_MONTH_CLOSED: 'Месяц закрыт — отзывы за него больше не меняются.',
  MONTHLY_FEEDBACK_STUDENT_NOT_IN_ROSTER: 'Ученик больше не в этом классе — лист обновлён.',
  MONTHLY_FEEDBACK_SHEET_INCOMPLETE: 'Опубликовать можно, когда у всех учеников есть отзыв.',
};

export function feedbackErrorText(error) {
  if (error?.status === 0) return 'Нет связи — текст остался в поле, сохраните ещё раз.';
  return (error?.code && ERRORS[error.code]) || error?.message || 'Не удалось сохранить. Повторите.';
}

/** После этих отказов лист на сервере уже другой — перечитать. */
export function isStaleSheetError(error) {
  return error?.status === 409 || error?.code === 'MONTHLY_FEEDBACK_STUDENT_NOT_IN_ROSTER';
}

/** Ключ листа из данных уведомления: месяц, класс и предмет — или `null`. */
export function feedbackSheetKey(payload) {
  const id = (value) => {
    const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  const month = normalizeMonth(payload?.month);
  const classId = id(payload?.classId);
  const subjectId = id(payload?.subjectId);
  return month && classId && subjectId ? { month, classId, subjectId } : null;
}
