import { request } from './client';

/**
 * Ежемесячные отзывы — кабинет учителя (MONTHLY-FEEDBACK-001, `fiztex-back/docs/monthly-feedback-contract.md` §3).
 * Месяц — «2026-11». Пустой `text` удаляет запись, `version` — из последнего ответа (`undefined` у новой).
 */
const sheetPath = ({ month, classId, subjectId }) =>
  `/api/monthly-feedback/teacher/months/${month}/classes/${classId}/subjects/${subjectId}`;

export const teacherFeedbackApi = {
  months: (token) => request('/api/monthly-feedback/teacher/months', { token }),
  month: (token, month) => request(`/api/monthly-feedback/teacher/months/${month}`, { token }),
  sheet: (token, key) => request(sheetPath(key), { token }),
  saveEntry: (token, key, studentProfileId, { text, version }) =>
    request(`${sheetPath(key)}/students/${studentProfileId}`, {
      method: 'PUT', token, body: { text, version: version ?? undefined },
    }),
  publish: (token, key) => request(`${sheetPath(key)}/publication`, { method: 'POST', token }),
};
