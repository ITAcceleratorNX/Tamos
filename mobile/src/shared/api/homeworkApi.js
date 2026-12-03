import { apiFileUrl } from './config';
import { request, requestMultipart } from './client';
import { appendUpload, authHeaders } from './upload';

/**
 * Домашние задания (ТЗ HOMEWORK-003, 004, 005.1–005.3).
 *
 * Три ленты и три роли, но выдача одна: `scope` — это набор статусов на сервере, а не
 * фильтр по пришедшей странице. Доотбирать её на клиенте нельзя — страница это срез,
 * и отфильтровав её, мы показали бы «ничего нет» там, где подходящие задания лежат на
 * следующей.
 *
 * Права проверяет бэк: чужое задание отдаёт 403/404 и по прямому id, а роль решает,
 * какой из методов вообще ответит.
 */

function query(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const homeworkApi = {
  openObservations(token, homeworkId, requestId) {
    return request(`/api/homework/${homeworkId}/interaction-sessions?requestId=${encodeURIComponent(requestId)}`, {method: 'POST', token});
  },
  sendObservations(token, homeworkId, sessionId, events) {
    return request(`/api/homework/${homeworkId}/interaction-sessions/${encodeURIComponent(sessionId)}/events`, {method: 'POST', body: events, token});
  },
  /**
   * Лента заданий учителя (005.1).
   *
   * `lessonId` — не фильтр ленты, а переключение на другую выдачу: задания урока (привязка
   * либо срок в день урока), и право на неё даёт сам урок, а не профиль учителя.
   *
   * @param {{scope?: 'ACTUAL'|'HISTORY', statuses?: string[], classId?: number,
   *          subgroupId?: number, subjectId?: number, lessonId?: number,
   *          dueFrom?: string, dueTo?: string, pendingReviewOnly?: boolean,
   *          page?: number, size?: number}} params
   */
  list(token, { statuses, ...params } = {}) {
    const search = new URLSearchParams(query(params).slice(1));
    // `statuses` — множество на бэке: Spring разбирает повторы ключа, а не строку через запятую.
    for (const status of statuses ?? []) search.append('statuses', status);
    const qs = search.toString();
    return request(`/api/homework${qs ? `?${qs}` : ''}`, { token });
  },

  /** Свои задания (005.2). `scope` опущен — бэк открывает «Актуальные». */
  my(token, params = {}) {
    return request(`/api/homework/my${query(params)}`, { token });
  },

  /**
   * Вопросы теста для ученика — **только этот адрес**.
   *
   * Учительский `/homework/{id}/questions` отдаёт ключ правильных ответов; обращение к
   * нему с экрана ученика раскрывает тест целиком. Здесь у вариантов нет признака
   * правильности, а у открытого вопроса — эталонного ответа.
   */
  myQuestions(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/my-submission/questions`, { token });
  },

  /**
   * Сдача теста: ответы по вопросам вместо текста и вложений (HOMEWORK-BE-006 §6).
   *
   * Отдельный вход, а не параметр к {@link submit}: у теста нет вложений, и
   * multipart-запрос с JSON-частью внутри клиенту только мешает. Правила отправки при
   * этом общие — их держит бэкенд.
   *
   * @param {{answers: Array<{questionId: number, selectedOptionIds?: number[],
   *          openText?: string}>, clientToken?: string}} payload
   */
  submitAnswers(token, homeworkId, payload) {
    return request(`/api/homework/${homeworkId}/my-submission/answers`, {
      method: 'POST',
      body: payload,
      token,
    });
  },

  /**
   * Событие античита (ANTICHEAT-001 §3, §4).
   *
   * <p><b>Отказ здесь не событие для ученика.</b> Он в этот момент решает работу, и ни
   * ронять ему экран, ни показывать «не удалось записать нарушение» нельзя: наблюдение —
   * дело учителя, а не забота ребёнка. Всё, что не подходит, сервер тихо не пишет и
   * отвечает 204; сюда попадают только сбои сети, и они гасятся вызывающим.
   *
   * @param {'TAB_SWITCH'|'WINDOW_BLUR'|'APP_BACKGROUND'|'PAGE_CLOSE'|'RE_ENTRY'
   *         |'SCREENSHOT_ATTEMPT'} type
   * @param {number|null} questionId вопрос, на котором был ученик; у обычного задания null
   */
  logAntiCheatEvent(token, homeworkId, type, questionId = null) {
    return request(`/api/homework/${homeworkId}/my-submission/anti-cheat-events`, {
      method: 'POST',
      body: { type, questionId: questionId ?? null },
      token,
    });
  },

  /**
   * Свои снимки решения по вопросу — те, что ещё не отправлены (AIGRADE-003).
   *
   * Фото уезжают до отправки, своим маленьким запросом: класть их в тело сдачи значило бы
   * отправлять десять мегабайт вместе с ответами, а на школьной сети такой запрос
   * срывается и уносит с собой набранный текст.
   */
  answerPhotos(token, homeworkId, questionId) {
    return request(`/api/homework/${homeworkId}/my-submission/questions/${questionId}/photos`, {
      token,
    });
  },

  uploadAnswerPhoto(token, homeworkId, questionId, photo) {
    const form = new FormData();
    appendUpload(form, 'file', photo);
    return requestMultipart(
      `/api/homework/${homeworkId}/my-submission/questions/${questionId}/photos`,
      form,
      { token },
    );
  },

  /** Удалить свой снимок. После отправки работы бэкенд отвечает отказом: попытка неизменяема. */
  deleteAnswerPhoto(token, homeworkId, photoId) {
    return request(`/api/homework/${homeworkId}/my-submission/answer-photos/${photoId}`, {
      method: 'DELETE',
      token,
    });
  },

  /**
   * Вопросы теста глазами учителя — с ключом правильных ответов.
   *
   * <p>Ученику этот адрес не отдаётся: ключ, доехавший до его экрана, решает тест. У него
   * свой — {@link myQuestions}.
   */
  questions(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/questions`, { token });
  },

  /** Набор заменяется целиком: частичного сохранения у вопросов нет. */
  saveQuestions(token, homeworkId, body) {
    return request(`/api/homework/${homeworkId}/questions`, {
      method: 'PUT',
      body,
      token,
    });
  },

  /** Карточка задания вместе со своей работой — единственный вход ученика в модуль. */
  myOne(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/my-submission`, { token });
  },

  /**
   * Отправка работы одним запросом (003 §4): серверного черновика ответа нет, поэтому
   * текст и вложения уходят вместе — статус «Отправлено» появляется, только когда
   * сохранено всё.
   *
   * @param {{body?: string, photos?: Array, files?: Array, clientToken?: string}} payload
   *   `clientToken` — ключ идемпотентности: тот же ключ при ретрае вернёт уже созданную
   *   отправку, а не создаст вторую такую же.
   */
  submit(token, homeworkId, { body, photos = [], files = [], clientToken } = {}) {
    const form = new FormData();
    if (body) form.append('body', body);
    if (clientToken) form.append('clientToken', clientToken);
    for (const photo of photos) appendUpload(form, 'photos', photo);
    for (const file of files) appendUpload(form, 'files', file);
    return requestMultipart(`/api/homework/${homeworkId}/my-submission`, form, { token });
  },

  /** Карточка задания у учителя (001 §5). Ученику этот путь отвечает 403. */
  one(token, homeworkId) {
    return request(`/api/homework/${homeworkId}`, { token });
  },

  /**
   * Создание (001 §3). Либо `lessonId` — тогда класс, предмет, подгруппу и период бэкенд
   * берёт из урока, либо `classId` + `subjectId` для задания вне урока. Слать и то и другое
   * нельзя: контекст должен иметь один источник.
   */
  create(token, body) {
    return request('/api/homework', { method: 'POST', token, body });
  },

  /** Правка содержания и срока (001 §10). Новой записи не появляется. */
  update(token, homeworkId, body) {
    return request(`/api/homework/${homeworkId}`, { method: 'PUT', token, body });
  },

  remove(token, homeworkId) {
    return request(`/api/homework/${homeworkId}`, { method: 'DELETE', token });
  },

  publish(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/publish`, { method: 'POST', token });
  },

  complete(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/completion`, { method: 'POST', token });
  },

  /** Повторное открытие — снятие завершения, отдельного ресурса у него нет (001 §12.2). */
  reopen(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/completion`, { method: 'DELETE', token });
  },

  cancel(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/cancellation`, { method: 'POST', token });
  },

  /**
   * Копия задания (001 §11) — новая независимая запись без единого следа ответов оригинала:
   * черновик того же класса и предмета, который остаётся дополнить и опубликовать.
   */
  copy(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/copy`, { method: 'POST', token });
  },

  setRecipients(token, homeworkId, body) {
    return request(`/api/homework/${homeworkId}/recipients`, { method: 'PUT', token, body });
  },

  /** Готовые временные группы класса (002 §4): здесь только выбор, состав правит веб. */
  groups(token, classId, subjectId) {
    return request(`/api/homework-groups${query({ classId, subjectId, status: 'ACTIVE' })}`, { token });
  },

  materials(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/materials`, { token });
  },

  addMaterialFile(token, homeworkId, file) {
    const form = new FormData();
    appendUpload(form, 'file', file);
    return requestMultipart(`/api/homework/${homeworkId}/materials/files`, form, { token });
  },

  deleteMaterial(token, homeworkId, materialId) {
    return request(`/api/homework/${homeworkId}/materials/${materialId}`, {
      method: 'DELETE',
      token,
    });
  },

  /** Кто получил задание и что сдал (004 §4). У черновика получателей ещё нет. */
  roster(token, homeworkId) {
    return request(`/api/homework/${homeworkId}/submissions`, { token });
  },

  submission(token, homeworkId, studentProfileId) {
    return request(`/api/homework/${homeworkId}/submissions/${studentProfileId}`, { token });
  },

  /**
   * Журнал античита по работе ученика (ANTICHEAT-001 §6).
   *
   * Отдельный запрос, а не поле работы: журнал нужен на одном экране из всех, и тянуть
   * его в каждую строку списка значило бы платить за него везде.
   */
  antiCheatLog(token, homeworkId, studentProfileId) {
    return request(
      `/api/homework/${homeworkId}/submissions/${studentProfileId}/anti-cheat-events`,
      { token },
    );
  },

  /**
   * Решение учителя по конкретной версии работы (004 §9).
   *
   * `expectedAttemptId` — не формальность: бэкенд сверяет версию с текущей и отклоняет
   * решение, если ученик успел прислать новую. Иначе учитель принял бы одну работу,
   * а подпись легла бы на другую.
   */
  review(token, homeworkId, studentProfileId, { decision, expectedAttemptId, comment, photos = [], gradeAction }) {
    const form = new FormData();
    form.append('decision', decision);
    form.append('expectedAttemptId', String(expectedAttemptId));
    if (comment) form.append('comment', comment);
    // Возврат при живой оценке без решения о ней сервер отклоняет (GRADE_ACTION_REQUIRED).
    if (gradeAction) form.append('gradeAction', gradeAction);
    for (const photo of photos) appendUpload(form, 'photos', photo);
    return requestMultipart(
      `/api/homework/${homeworkId}/submissions/${studentProfileId}/reviews`,
      form,
      { token },
    );
  },

  /** Лента заданий ребёнка (005.3) — та же, что видит он сам. */
  children(token, childId, params = {}) {
    return request(`/api/homework/children/${childId}${query(params)}`, { token });
  },

  /** Карточка задания ребёнка: без текста, фотографий, файлов и версий его ответа. */
  childOne(token, homeworkId, childId) {
    return request(`/api/homework/${homeworkId}/children/${childId}`, { token });
  },
};

/**
 * Адреса файлов. Отдаются строками, а не загружаются: картинки показывает `<Image>`,
 * а он умеет ходить сам — включая заголовок авторизации, см. {@link authHeaders}.
 */
export const homeworkFiles = {
  material: (homeworkId, materialId) =>
    apiFileUrl(`/api/homework/${homeworkId}/materials/${materialId}/content`),
  myAttachment: (homeworkId, attachmentId) =>
    apiFileUrl(`/api/homework/${homeworkId}/my-submission/attachments/${attachmentId}/content`),
  myAnswerPhoto: (homeworkId, photoId) =>
    apiFileUrl(`/api/homework/${homeworkId}/my-submission/answer-photos/${photoId}/content`),
  myReviewPhoto: (homeworkId, photoId) =>
    apiFileUrl(`/api/homework/${homeworkId}/my-submission/review-photos/${photoId}/content`),
  childReviewPhoto: (homeworkId, childId, photoId) =>
    apiFileUrl(`/api/homework/${homeworkId}/children/${childId}/review-photos/${photoId}/content`),
  /** Вложение работы ученика глазами учителя (004 §5). */
  submissionAttachment: (homeworkId, studentProfileId, attachmentId) =>
    apiFileUrl(`/api/homework/${homeworkId}/submissions/${studentProfileId}/attachments/${attachmentId}/content`),
  reviewPhoto: (homeworkId, studentProfileId, photoId) =>
    apiFileUrl(`/api/homework/${homeworkId}/submissions/${studentProfileId}/review-photos/${photoId}/content`),
};

// Реэкспорт: экраны ДЗ импортируют `authHeaders` отсюда с самого начала, и менять
// десяток мест ради переезда в `upload.js` было бы правкой без причины.
export { authHeaders };
