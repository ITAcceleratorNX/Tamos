import { PUSH_DATA_VERSION } from '@shared/push/routes';

/**
 * Лента центра уведомлений: как её показать — чистая логика, без React.
 *
 * Тексты строк собирает бэк (версия шаблона и параметры, ТЗ §2), здесь — только раскладка по дням, подписи
 * времени, иконка и переход. Переход строится тем же словарём маршрутов, что и у пуша (`push/routes.js`):
 * строка ленты несёт те же `route`, `params` и `childProfileId`, и второй таблицы переходов заводить нельзя —
 * пуш и лента вели бы об одном событии в разные места.
 */

const MONTHS_GENITIVE = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];
const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

const pad = (n) => String(n).padStart(2, '0');

function dayKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function shiftDays(date, days) {
  const copy = new Date(date.getTime());
  copy.setDate(copy.getDate() + days);
  return copy;
}

function clock(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parse(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Заголовок дня: «Сегодня», «Вчера» или «12 октября» (с годом, если не текущий). */
export function dayLabel(value, now = new Date()) {
  const date = parse(value);
  if (!date) return '';
  const key = dayKey(date);
  if (key === dayKey(now)) return 'Сегодня';
  if (key === dayKey(shiftDays(now, -1))) return 'Вчера';
  const year = date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]}${year}`;
}

/** Подпись времени строки, как в макете: «08:20», «Вчера, 16:45», «12 окт, 10:00». */
export function timeLabel(value, now = new Date()) {
  const date = parse(value);
  if (!date) return '';
  const key = dayKey(date);
  if (key === dayKey(now)) return clock(date);
  if (key === dayKey(shiftDays(now, -1))) return `Вчера, ${clock(date)}`;
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}, ${clock(date)}`;
}

/**
 * Строки по дням, в порядке ленты (новые сверху). Порядок не пересчитывается: его задаёт сервер, а повторная
 * сортировка на клиенте спорила бы с курсором следующей страницы.
 * @returns {{ key: string, title: string, items: object[] }[]}
 */
export function groupByDay(items, now = new Date()) {
  const sections = [];
  for (const item of items ?? []) {
    const date = parse(item.createdAt);
    const key = date ? dayKey(date) : 'unknown';
    const last = sections[sections.length - 1];
    if (last && last.key === key) {
      last.items.push(item);
    } else {
      sections.push({ key, title: date ? dayLabel(date, now) : '', items: [item] });
    }
  }
  return sections;
}

/**
 * Иконка по виду уведомления. Вид — только для картинки: куда вести, решает маршрут.
 * Незнакомый вид (бэк добавил новый) — колокольчик, а не пустое место.
 */
const ICONS = {
  HOMEWORK_PUBLISHED: { icon: 'fileText', tone: 'blue' },
  TEST_AVAILABLE: { icon: 'clipboardCheck', tone: 'blue' },
  HOMEWORK_DUE_SOON: { icon: 'clock', tone: 'orange' },
  TEST_DUE_SOON: { icon: 'clock', tone: 'orange' },
  HOMEWORK_DUE_CHANGED: { icon: 'calendar', tone: 'blue' },
  TEST_RESULT_READY: { icon: 'award', tone: 'green' },
  GRADE_POSTED: { icon: 'award', tone: 'green' },
  ATTENDANCE_ABSENCE: { icon: 'alertTriangle', tone: 'red' },
  MONTHLY_FEEDBACK: { icon: 'chat', tone: 'blue' },
  // Лента учителя (ТЗ «Внутренние уведомления — Teacher»).
  LESSON_CANCELLED: { icon: 'alertTriangle', tone: 'red' },
  LESSON_RESTORED: { icon: 'calendar', tone: 'green' },
  TEACHER_LESSON_SOON: { icon: 'clock', tone: 'orange' },
  TEACHER_LESSON_CHANGED: { icon: 'calendar', tone: 'blue' },
  TEACHER_SUBSTITUTION: { icon: 'calendar', tone: 'orange' },
  TEACHER_SUBSTITUTION_CANCELLED: { icon: 'calendar', tone: 'blue' },
  TEACHER_REVIEW_PENDING: { icon: 'clipboardCheck', tone: 'orange' },
  TEACHER_PENDING_ACTIONS: { icon: 'alertTriangle', tone: 'orange' },
  // СОР/СОЧ (ТЗ «СОР/СОЧ»): назначение, перенос, напоминание, отмена. Переход — карточка урока (`lesson`).
  ASSESSMENT_WORK_ASSIGNED: { icon: 'clipboardCheck', tone: 'blue' },
  ASSESSMENT_WORK_RESCHEDULED: { icon: 'calendar', tone: 'blue' },
  ASSESSMENT_WORK_SOON: { icon: 'clock', tone: 'orange' },
  ASSESSMENT_WORK_CANCELLED: { icon: 'alertTriangle', tone: 'red' },
  // Исправление работы — родителю (ТЗ «Уведомления Parent: исправление работ и сроки»). Переход — карточка урока
  // (`lesson`): там блок «Требуется исправление», а после подтверждения — оценка в строке «Оценки».
  GRADE_CORRECTION_ASSIGNED: { icon: 'pencil', tone: 'orange' },
  GRADE_CORRECTION_DEADLINE_CHANGED: { icon: 'calendar', tone: 'blue' },
  GRADE_CORRECTION_DUE_SOON: { icon: 'clock', tone: 'orange' },
  GRADE_CORRECTION_OVERDUE: { icon: 'alertTriangle', tone: 'red' },
  GRADE_CORRECTION_COMPLETED: { icon: 'award', tone: 'green' },
  // Причина отсутствия за день (ABSENCE-REASON-001, Р1а): запрос, подтверждение, замена и уточнение.
  // Переход — день в календаре посещаемости (`absence-day`).
  ABSENCE_REASON_REQUESTED: { icon: 'calendarCheck', tone: 'red' },
  ABSENCE_REASON_CONFIRMED: { icon: 'check', tone: 'green' },
  ABSENCE_REASON_CHANGED: { icon: 'calendarCheck', tone: 'blue' },
  ABSENCE_REASON_CLARIFICATION: { icon: 'alertCircle', tone: 'red' },
  // Сводка об учёбе опубликована (ТЗ «AI-отчётность» §8). Переход — сама сводка (`ai-report`).
  AI_REPORT_PUBLISHED: { icon: 'fileText', tone: 'blue' },
  // Виды, которым раньше не хватало своего значка, — в ленте они рисовались общим колокольчиком.
  ABSENCE_REASON_RESPONDED: { icon: 'calendarCheck', tone: 'blue' },
  ATTENDANCE_DEVIATION: { icon: 'alertTriangle', tone: 'red' },
  LESSON_CHANGED: { icon: 'calendar', tone: 'blue' },
  SCHEDULE_CHANGED: { icon: 'calendar', tone: 'blue' },
  SCHEDULE_EVENT_PUBLISHED: { icon: 'calendar', tone: 'blue' },
  SCHEDULE_EVENT_CHANGED: { icon: 'calendar', tone: 'blue' },
  SCHEDULE_EVENT_CANCELLED: { icon: 'alertTriangle', tone: 'red' },
  SURVEY_AVAILABLE: { icon: 'clipboardCheck', tone: 'blue' },
  TEACHER_ATTENDANCE_START: { icon: 'calendarCheck', tone: 'orange' },
  TEACHER_ATTENDANCE_NOT_PUBLISHED: { icon: 'calendarCheck', tone: 'red' },
  TEACHER_DAY_SUMMARY: { icon: 'calendar', tone: 'blue' },
  TEACHER_REVIEW_READY: { icon: 'clipboardCheck', tone: 'blue' },
  GRADE_CORRECTION_CLOSED: { icon: 'check', tone: 'green' },
};

/**
 * Подборки колокольчика (Figma `phyztex` Р1): название, значок и тон раздела. Раздел строки решает сервер; одна и
 * та же подборка `LESSONS` у учителя — «Уроки», у ученика и родителя — «Расписание».
 */
const COLLECTIONS = {
  ATTENDANCE: { label: 'Посещаемость', icon: 'calendarCheck', tone: 'green' },
  GRADES: { label: 'Оценки', icon: 'award', tone: 'blue' },
  LESSONS: { label: 'Расписание', teacherLabel: 'Уроки', icon: 'calendar', tone: 'blue' },
  HOMEWORK: { label: 'Задания', icon: 'fileText', tone: 'orange' },
  FEEDBACK: { label: 'Отзывы', icon: 'chat', tone: 'blue' },
  SCHEDULE: { label: 'Расписание школы', icon: 'calendar', tone: 'blue' },
  REQUESTS: { label: 'Заявки', icon: 'wrench', tone: 'blue' },
  SURVEYS: { label: 'Опросы', icon: 'clipboardCheck', tone: 'blue' },
  ACTIONS: { label: 'Незавершённые действия', icon: 'alertTriangle', tone: 'orange' },
};

/** Подборки, которые роль видит всегда, даже пустыми (Р1: «Задания · Пока нет уведомлений»). */
const ROLE_COLLECTIONS = {
  PARENT: ['ATTENDANCE', 'GRADES', 'LESSONS', 'HOMEWORK'],
  STUDENT: ['GRADES', 'LESSONS', 'HOMEWORK'],
  TEACHER: ['ATTENDANCE', 'LESSONS', 'HOMEWORK'],
};

export function collectionMeta(collection, role) {
  const meta = COLLECTIONS[collection] ?? { label: 'Уведомления', icon: 'bell', tone: 'blue' };
  return { ...meta, label: role === 'TEACHER' && meta.teacherLabel ? meta.teacherLabel : meta.label };
}

/**
 * Строки первого экрана: сначала подборки с уведомлениями, свежие сверху (порядок сервера), затем пустые
 * подборки роли — серыми, чтобы человек знал, что раздел есть и в нём пока тихо.
 */
export function collectionRows(collections, role) {
  const present = (collections ?? []).filter((item) => item.collection);
  const known = new Set(present.map((item) => item.collection));
  const empty = (ROLE_COLLECTIONS[role] ?? [])
    .filter((collection) => !known.has(collection))
    .map((collection) => ({ collection, unreadCount: 0, latest: null }));
  return [...present, ...empty];
}

/** «12:40» сегодня, «Вчера», иначе «18 ноя.» — время справа от подборки (Р1). */
export function collectionTime(value, now = new Date()) {
  const date = parse(value);
  if (!date) return '';
  const key = dayKey(date);
  if (key === dayKey(now)) return clock(date);
  if (key === dayKey(shiftDays(now, -1))) return 'Вчера';
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
}

/** «Незавершённые действия» учителя: карточка не ведёт сама, а разворачивается списком действий. */
export const PENDING_ACTIONS_KIND = 'TEACHER_PENDING_ACTIONS';

export function iconFor(kind) {
  return ICONS[kind] ?? { icon: 'bell', tone: 'blue' };
}

/**
 * Строка ленты в форме данных пуша — для `resolvePushTarget`. Аккаунт — свой: лента приходит только своему
 * аккаунту, а сверка «пуш другому человеку» здесь не нужна.
 */
export function pushDataFor(item, accountId) {
  return {
    v: PUSH_DATA_VERSION,
    nid: item.id,
    kind: item.kind,
    accountId,
    route: item.route,
    params: item.params ?? {},
    childProfileId: item.childProfileId ?? null,
  };
}

/** Метка строки: у родителя — имя ребёнка (ТЗ Parent §2: к кому событие, видно сразу). */
export function contextTag(item) {
  return item.childName ? item.childName : null;
}

/** Число на бейдже колокольчика: больше 99 — «99+», ноль — бейджа нет. */
export function badgeLabel(count) {
  if (!count || count < 1) return null;
  return count > 99 ? '99+' : String(count);
}

/** Строки с отметкой «прочитано» — после ответа сервера или оптимистично. */
export function markItemsRead(items, ids) {
  const set = ids instanceof Set ? ids : new Set(ids);
  return (items ?? []).map((item) => (set.has(item.id) && !item.read ? { ...item, read: true } : item));
}

/** «Прочитать все»: всё, что не новее `upTo`, — то же правило, что у сервера. */
export function markAllReadUpTo(items, upTo) {
  const limit = parse(upTo);
  return (items ?? []).map((item) => {
    const created = parse(item.createdAt);
    return !item.read && (!limit || (created && created <= limit)) ? { ...item, read: true } : item;
  });
}

/**
 * Действия карточки «Незавершённые действия» (`params.actions`): подпись и данные для перехода в форме пуша —
 * тот же словарь маршрутов, что у строк ленты. Битые строки пропускаются.
 */
export function pendingActionsOf(item, accountId) {
  const actions = item?.params?.actions;
  if (!Array.isArray(actions)) return [];
  return actions
    .filter((action) => action && typeof action.label === 'string')
    .map((action, index) => ({
      key: `${action.type ?? 'action'}-${index}`,
      label: action.label,
      data: {
        v: PUSH_DATA_VERSION,
        nid: item.id,
        kind: item.kind,
        accountId,
        route: typeof action.route === 'string' ? action.route : null,
        params: action.params && typeof action.params === 'object' ? action.params : {},
        childProfileId: null,
      },
    }));
}

/** Сколько действий всего (по группам) — перечислены не все. */
export function pendingTotalOf(item) {
  const groups = item?.params?.groups;
  if (!Array.isArray(groups)) return 0;
  return groups.reduce((sum, group) => sum + (typeof group?.count === 'number' ? group.count : 0), 0);
}
