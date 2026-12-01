import { request } from './client';

/**
 * День отсутствия ученика — сторона классного руководителя (ABSENCE-REASON-001,
 * `fiztex-back/docs/absence-reasons-contract.md`). Те же адреса, что у карточки дня в «Мой класс» панели:
 * что можно сделать, решает сервер (`actions`), каждая команда шлёт `expectedVersion` дня.
 */
const dayPath = ({ classId, studentProfileId, date }) =>
  `/api/my-class/classes/${classId}/students/${studentProfileId}/absence-days/${encodeURIComponent(date)}`;

export const homeroomAbsenceApi = {
  day: (token, key) => request(dayPath(key), { token }),

  confirm: (token, key, responseId, expectedVersion) =>
    request(`${dayPath(key)}/responses/${responseId}/confirm`, { method: 'POST', token, body: { expectedVersion } }),

  reject: (token, key, responseId, { expectedVersion, comment }) =>
    request(`${dayPath(key)}/responses/${responseId}/reject`, {
      method: 'POST', token, body: { expectedVersion, comment: comment || undefined },
    }),

  setReason: (token, key, { expectedVersion, reason, comment }) =>
    request(`${dayPath(key)}/reason`, {
      method: 'PUT', token, body: { expectedVersion, reason, comment: comment || undefined },
    }),

  askParents: (token, key, { expectedVersion, message }) =>
    request(`${dayPath(key)}/requests`, {
      method: 'POST', token, body: { expectedVersion, message: message || undefined },
    }),
};
