/**
 * Карточка дня отсутствия у классного руководителя — слова и раскладка, без React. Дословно как в панели
 * (`fiztex-web/src/lib/absenceReasonModel.ts`): учитель видит одно и то же в двух приложениях.
 * Состояние дня, доступные действия и причины погашенных кнопок считает сервер — здесь они только называются.
 */
import { absenceReasonLabel, momentLabel, teacherShortName } from './absenceMap';

export const DAY_STATUS = {
  NOT_SPECIFIED: { label: 'Не указана', tone: 'red' },
  AWAITING_PARENT: { label: 'Запрошена', tone: 'blue' },
  AWAITING_CONFIRMATION: { label: 'На проверке', tone: 'gold' },
  CLARIFICATION_NEEDED: { label: 'Уточнение', tone: 'red' },
  CONFIRMED: { label: 'Подтверждена', tone: 'success' },
};

export function dayStatus(status) {
  return DAY_STATUS[status] ?? DAY_STATUS.NOT_SPECIFIED;
}

const RELATIONS = { MOTHER: 'мама', FATHER: 'папа', GUARDIAN: 'опекун', OTHER: 'родственник' };

export function relationLabel(relation) {
  return relation ? RELATIONS[relation] ?? null : null;
}

/** «Жумабаева Гульнара · мама» — подпись автора ответа. */
export function parentSignature(name, relation) {
  return [name || 'Родитель', relationLabel(relation)].filter(Boolean).join(' · ');
}

const homeroomName = (fullName) => teacherShortName(fullName) ?? 'Классный руководитель';

/** «08:00–08:45» из «08:00:00». */
export function lessonTime(lesson) {
  const start = lesson?.startTime ? lesson.startTime.slice(0, 5) : '';
  const end = lesson?.endTime ? lesson.endTime.slice(0, 5) : '';
  return start && end ? `${start}–${end}` : start;
}

export function pendingResponses(day) {
  return (day?.responses ?? []).filter((response) => response.status === 'PENDING');
}

/** Последний запрос классного руководителя — когда его отправили. */
export function lastRequest(day) {
  const requests = day?.requests ?? [];
  return requests[requests.length - 1] ?? null;
}

/**
 * Запрос уже ушёл, а ответа нет: повтор разрешён (контракт — «первый или повторный»), поэтому кнопка
 * активна, но называется «Повторить запрос», а над ней сказано, когда отправлен прежний. Как в панели.
 */
export function requestLabel(day) {
  return day?.status === 'AWAITING_PARENT' ? 'Повторить запрос' : 'Запросить у родителя';
}

export function awaitingParentNote(day) {
  if (day?.status !== 'AWAITING_PARENT') return null;
  const when = momentLabel(lastRequest(day)?.requestedAt);
  return `Запрос отправлен${when ? ` ${when}` : ''}. Пока родитель не ответил, причину можно указать самостоятельно.`;
}

/** Ответы, по которым уже решили, — новые сверху, «не выбран» не показывается (это соседний ответ другого родителя). */
export function decidedResponses(day) {
  return (day?.responses ?? [])
    .filter((response) => response.status === 'CONFIRMED' || response.status === 'REJECTED')
    .reverse();
}

export const RESPONSE_STATUS = {
  CONFIRMED: { label: 'Подтверждён', tone: 'success' },
  REJECTED: { label: 'Отклонён', tone: 'red' },
};

/** Подпись подтверждённой причины: кто её дал и кто подтвердил — безлично, пол автора неизвестен. */
export function confirmedSignature(day) {
  const reason = day?.reason;
  if (!reason) return '';
  const when = momentLabel(reason.setAt);
  const teacher = homeroomName(reason.setByName);
  if (reason.source === 'PARENT_RESPONSE') {
    const response = (day.responses ?? []).find((item) => item.responseId === reason.confirmedResponseId);
    const relation = relationLabel(response?.parentRelationType);
    const author = response ? `${response.parentName ?? 'Родитель'}${relation ? ` (${relation})` : ''}` : 'Ответ родителя';
    return [author, `подтверждено: ${teacher}`, when].filter(Boolean).join(' · ');
  }
  return [teacher, 'классный руководитель', when].filter(Boolean).join(' · ');
}

/** Строка истории: «Сапарова А.К.» и что сделано. */
export function historyLine(entry) {
  const relation = relationLabel(entry?.actorRelationType);
  const actor = entry?.actorRole === 'PARENT'
    ? `${entry.actorName || 'Родитель'}${relation ? ` (${relation})` : ''}`
    : homeroomName(entry?.actorName);
  const reason = (value) => `«${absenceReasonLabel(value)}»`;
  switch (entry?.action) {
    case 'REQUEST_SENT': return { actor, action: 'Запрошена причина у родителя' };
    case 'RESPONSE_SUBMITTED': return { actor, action: `Указана причина ${reason(entry.newReason)}` };
    case 'RESPONSE_CONFIRMED': return { actor, action: `Подтверждена причина ${reason(entry.newReason)}` };
    case 'RESPONSE_REJECTED':
      return { actor, action: entry.note ? `Ответ отклонён: «${entry.note}»` : 'Ответ отклонён' };
    case 'REASON_SET': return { actor, action: `Указана причина ${reason(entry.newReason)}` };
    case 'REASON_CHANGED':
      return { actor, action: `Причина изменена: ${reason(entry.oldReason)} → ${reason(entry.newReason)}` };
    default: return { actor, action: 'Изменение' };
  }
}

const BLOCKERS = {
  NO_ABSENCE: 'Пропусков в этот день больше нет — учитель исправил отметки',
  NO_LINKED_PARENT: 'К ученику не привязан родитель с активным аккаунтом',
  RESPONSES_PENDING: 'Сначала решите по ответу родителя',
  ALREADY_CONFIRMED: 'Причина уже подтверждена — её можно изменить',
  RESPONSE_PENDING: 'Ответ родителя уже на рассмотрении',
};

export function blockerText(blocker) {
  return blocker ? BLOCKERS[blocker] ?? null : null;
}

const COMMAND_ERRORS = {
  ABSENCE_REASON_VERSION_CONFLICT: 'Пока вы смотрели карточку, день изменился — показываем актуальное состояние. Проверьте и повторите.',
  ABSENCE_REASON_NO_ABSENCE: 'Пропусков в этот день больше нет: учитель исправил отметки. Карточка обновлена.',
  ABSENCE_REASON_NO_LINKED_PARENT: 'К ученику не привязан родитель с активным аккаунтом — укажите причину сами.',
  ABSENCE_REASON_RESPONSES_PENDING: 'Родитель уже ответил — сначала решите по ответу.',
  ABSENCE_REASON_ALREADY_CONFIRMED: 'Причина уже подтверждена — её можно изменить.',
  ABSENCE_REASON_RESPONSE_NOT_PENDING: 'По этому ответу уже приняли решение. Карточка обновлена.',
  ABSENCE_RESPONSE_NOT_FOUND: 'Ответ не найден — карточка обновлена.',
  ABSENCE_REASON_TEXT_TOO_LONG: 'Текст длиннее 500 символов — сократите его.',
  ABSENCE_REASON_UNKNOWN: 'Такой причины нет в справочнике.',
  MY_CLASS_NOT_ACCESSIBLE: 'Класс больше не закреплён за вами.',
};

export function commandErrorText(error) {
  if (error?.status === 0) return 'Проверьте соединение и повторите — введённое не потеряется.';
  return (error?.code && COMMAND_ERRORS[error.code]) || error?.message || 'Не удалось сохранить. Повторите.';
}

/** После этих отказов состояние на сервере уже другое — карточку надо перечитать. */
export function isStaleDayError(error) {
  return [
    'ABSENCE_REASON_VERSION_CONFLICT', 'ABSENCE_REASON_NO_ABSENCE', 'ABSENCE_REASON_RESPONSES_PENDING',
    'ABSENCE_REASON_ALREADY_CONFIRMED', 'ABSENCE_REASON_RESPONSE_NOT_PENDING', 'ABSENCE_RESPONSE_NOT_FOUND',
  ].includes(error?.code);
}

/** Ключ дня из данных уведомления: без класса, ученика или даты карточку не открыть. */
export function absenceDayKey(payload) {
  const id = (value) => {
    const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  const classId = id(payload?.classId);
  const studentProfileId = id(payload?.studentProfileId);
  const date = typeof payload?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.date) ? payload.date : null;
  return classId && studentProfileId && date ? { classId, studentProfileId, date } : null;
}
