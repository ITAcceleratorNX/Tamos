#!/usr/bin/env node
/**
 * Экраны учителя, куда ведут уведомления «Родитель указал причину» и «Отзывы за месяц»: слова и правила
 * карточки дня отсутствия (`homeroomAbsenceMap.js`) и листа отзывов (`teacherFeedbackMap.js`).
 * Настоящие модули компилируются пресетом проекта, относительные импорты подгружаются так же.
 *
 *   node scripts/verify-teacher-tasks.cjs
 */

const babel = require('@babel/core');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const cache = {};

function load(file) {
  if (cache[file]) return cache[file].exports;
  const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), {
    filename: file, presets: ['babel-preset-expo'], babelrc: false, configFile: false,
  });
  const mod = { exports: {} };
  cache[file] = mod;
  const localRequire = (id) => {
    if (id.startsWith('@babel/runtime')) return require(id);
    if (id.startsWith('.')) return load(path.resolve(path.dirname(file), `${id}.js`));
    return {};
  };
  new Function('require', 'module', 'exports', code)(localRequire, mod, mod.exports);
  return mod.exports;
}

const absence = load(path.join(ROOT, 'src/shared/api/homeroomAbsenceMap.js'));
const feedback = load(path.join(ROOT, 'src/shared/api/teacherFeedbackMap.js'));

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) { passed += 1; console.log(`  ✓ ${name}`); } else { failed += 1; console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`); }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('\n=== День отсутствия у классного руководителя ===');
check('ключ дня из уведомления', same(absence.absenceDayKey({ classId: '11', studentProfileId: 604, date: '2026-11-30' }),
  { classId: 11, studentProfileId: 604, date: '2026-11-30' }));
check('без ученика ключа нет', absence.absenceDayKey({ classId: 11, date: '2026-11-30' }) === null);
check('кривая дата — ключа нет', absence.absenceDayKey({ classId: 11, studentProfileId: 1, date: '30.11' }) === null);
check('статусы дня — слова панели', absence.dayStatus('AWAITING_CONFIRMATION').label === 'На проверке'
  && absence.dayStatus(null).label === 'Не указана');
const day = {
  responses: [
    { responseId: 1, status: 'REJECTED', parentName: 'Омарова Сауле', parentRelationType: 'MOTHER' },
    { responseId: 2, status: 'PENDING', reason: 'ILLNESS' },
    { responseId: 3, status: 'NOT_SELECTED' },
  ],
};
check('на решение — только ответы PENDING', same(absence.pendingResponses(day).map((r) => r.responseId), [2]));
check('решённые — без «не выбран»', same(absence.decidedResponses(day).map((r) => r.responseId), [1]));
check('подпись родителя', absence.parentSignature('Омарова Сауле', 'MOTHER') === 'Омарова Сауле · мама');
check('история: подтверждение причины словами',
  absence.historyLine({ action: 'RESPONSE_CONFIRMED', actorName: 'Сапарова Айгуль Каримовна', newReason: 'ILLNESS' }).action
    === 'Подтверждена причина «Болезнь»');
check('история: учитель — фамилия с инициалами',
  absence.historyLine({ action: 'REQUEST_SENT', actorName: 'Сапарова Айгуль Каримовна' }).actor === 'Сапарова А.К.');
check('подтверждено родительским ответом — автор и кто подтвердил',
  absence.confirmedSignature({
    reason: { source: 'PARENT_RESPONSE', confirmedResponseId: 1, setByName: 'Сапарова Айгуль' },
    responses: [{ responseId: 1, parentName: 'Омарова Сауле', parentRelationType: 'MOTHER' }],
  }).startsWith('Омарова Сауле (мама) · подтверждено: Сапарова А.'));
check('погашенная кнопка объясняется', absence.blockerText('NO_LINKED_PARENT').includes('родитель'));
check('конфликт версии — словами и с перечитыванием',
  absence.commandErrorText({ code: 'ABSENCE_REASON_VERSION_CONFLICT' }).includes('актуальное')
    && absence.isStaleDayError({ code: 'ABSENCE_REASON_VERSION_CONFLICT' }));
check('запрос уже ушёл — кнопка «Повторить запрос»',
  absence.requestLabel({ status: 'AWAITING_PARENT' }) === 'Повторить запрос'
    && absence.requestLabel({ status: 'NOT_SPECIFIED' }) === 'Запросить у родителя');
check('сказано, когда отправлен прежний запрос',
  (absence.awaitingParentNote({ status: 'AWAITING_PARENT', requests: [{ requestedAt: '2026-12-01T10:00:00Z' }, { requestedAt: '2026-12-01T11:55:00Z' }] }) ?? '')
    .startsWith('Запрос отправлен 01.12,'));
check('без запроса — пометки нет', absence.awaitingParentNote({ status: 'NOT_SPECIFIED' }) === null);
check('время урока без секунд', absence.lessonTime({ startTime: '08:00:00', endTime: '08:45:00' }) === '08:00–08:45');

console.log('\n=== Отзывы за месяц ===');
check('месяц из даты действия ленты', feedback.normalizeMonth('2026-10-01') === '2026-10');
check('кривой месяц — null', feedback.normalizeMonth('2026-13') === null && feedback.normalizeMonth('октябрь') === null);
check('месяц словами', feedback.monthLabel('2026-11') === 'Ноябрь 2026');
check('ключ листа из уведомления', same(feedback.feedbackSheetKey({ month: '2026-10-01', classId: 11, subjectId: '21' }),
  { month: '2026-10', classId: 11, subjectId: 21 }));
check('без предмета листа нет', feedback.feedbackSheetKey({ month: '2026-10', classId: 11 }) === null);
check('лист по подгруппам подписан группой',
  feedback.sheetClassLabel({ className: '7 «А»', scope: 'SUBGROUPS', subgroupNames: ['Группа 1'] }) === '7 «А» · Группа 1');
const rows = [
  { studentProfileId: 1, filled: true, inRoster: true },
  { studentProfileId: 2, filled: false, inRoster: true },
  { studentProfileId: 3, filled: false, inRoster: false },
  { studentProfileId: 4, filled: false, inRoster: true },
];
check('выбывший ученик — не «без отзыва»', feedback.studentStatus(rows[2]) === 'left');
check('следующий без отзыва — после текущего', feedback.nextStudentToFill(rows, 2)?.studentProfileId === 4);
check('по кругу к началу', feedback.nextStudentToFill(rows, 4)?.studentProfileId === 2);
check('все заполнены — следующего нет', feedback.nextStudentToFill([rows[0]], 1) === null);
const saved = feedback.applySavedEntry({ status: 'NOT_STARTED', progress: { filled: 1 }, students: rows }, 2,
  { entry: { text: 'Молодец', version: 0 }, progress: { filled: 2, missing: 1, total: 3 } });
check('сохранённый отзыв ложится в строку и прогресс',
  saved.students[1].filled && saved.students[1].entry.text === 'Молодец' && saved.progress.filled === 2 && saved.status === 'DRAFT');
const cleared = feedback.applySavedEntry(saved, 2, { entry: null, progress: { filled: 1 } });
check('пустой текст снимает отзыв', cleared.students[1].filled === false && cleared.students[1].entry === null);
check('конфликт версии отзыва перечитывает лист',
  feedback.isStaleSheetError({ status: 409, code: 'MONTHLY_FEEDBACK_ENTRY_VERSION_CONFLICT' }));
check('сбой связи — текст сохранён в поле', feedback.feedbackErrorText({ status: 0 }).includes('текст остался'));

console.log(`\n${failed === 0 ? '✓' : '✗'} ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
