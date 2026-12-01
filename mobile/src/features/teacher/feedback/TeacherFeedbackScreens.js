import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useAuth } from '@features/auth/AuthContext';
import { teacherFeedbackApi } from '@shared/api/teacherFeedbackApi';
import {
  applySavedEntry, FEEDBACK_TEXT_LIMIT, feedbackErrorText, feedbackSheetKey, isStaleSheetError, MONTH_STATE,
  monthLabel, nextStudentToFill, normalizeMonth, sheetClassLabel, sheetStatus, studentName, studentStatus,
} from '@shared/api/teacherFeedbackMap';
import Icon from '@shared/components/Icon';
import { Screen } from '@shared/components/Screen';
import { TextEditSheet } from '@shared/components/TextEditSheet';
import {
  Banner, Card, ConfirmDialog, Pill, PrimaryButton, ScreenHeader, ScrollTabs, StateView,
} from '@shared/components/ui';
import { Txt } from '@shared/components/Txt';
import { useAppState } from '@shared/state/AppState';
import { useTheme } from '@shared/theme/ThemeContext';

/** Общая загрузка экрана: последний запрос побеждает, ошибка — отдельно от данных. */
function useLoad(loader, deps) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const current = ++sequence.current;
    setLoading(true);
    setError(null);
    try {
      const result = await loader();
      if (current === sequence.current) setData(result);
    } catch (e) {
      if (current === sequence.current) setError(e);
    } finally {
      if (current === sequence.current) setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { load(); return () => { sequence.current += 1; }; }, [load]);
  return { data, setData, loading, error, load };
}

function ProgressBar({ filled, total }) {
  const { c } = useTheme();
  const share = total > 0 ? Math.min(1, filled / total) : 0;
  return (
    <View style={{ height: 6, borderRadius: 999, backgroundColor: c.bg2, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(share * 100)}%`, height: '100%', backgroundColor: c.goldDeep }} />
    </View>
  );
}

function LoadState({ title, loading, error, onRetry, children }) {
  const { c } = useTheme();
  if (loading) return <ActivityIndicator color={c.blue} style={{ marginTop: 40 }} />;
  if (error) {
    return (
      <StateView icon="alertTriangle" tone="error" title={title} subtitle={error.message}
        actionLabel="Повторить" onAction={onRetry} style={{ marginTop: 40 }} />
    );
  }
  return children;
}

/**
 * Отзывы за месяц — месяцы и листы учителя (MONTHLY-FEEDBACK-001). Сюда ведут «Фидбек» и уведомление
 * «Отзывы за месяц» без конкретного листа; лист класса по предмету — `TeacherFeedbackSheetScreen`.
 * Какие листы положены учителю, решает сервер по расписанию и назначениям.
 */
export function TeacherFeedbackScreen({ nav, payload }) {
  const { token } = useAuth();
  const { c } = useTheme();
  const months = useLoad(() => teacherFeedbackApi.months(token), [token]);
  const [picked, setPicked] = useState(normalizeMonth(payload?.month));
  const rows = months.data ?? [];
  // Месяц из уведомления, иначе первый незакрытый, иначе самый свежий.
  const month = picked && rows.some((row) => row.month === picked)
    ? picked
    : rows.find((row) => !row.closed)?.month ?? rows[0]?.month ?? null;
  const view = useLoad(() => (month ? teacherFeedbackApi.month(token, month) : Promise.resolve(null)), [token, month]);
  const sheets = view.data?.sheets ?? [];

  return (
    <Screen onRefresh={() => { months.load(); view.load(); }} refreshing={false} contentStyle={{ paddingBottom: 40 }}>
      <ScreenHeader title="Отзывы за месяц" back={nav.back} />
      <LoadState title="Не удалось загрузить месяцы" loading={months.loading && !months.data} error={!months.data ? months.error : null} onRetry={months.load}>
        {rows.length === 0 ? (
          <StateView icon="chat" title="Отзывов пока нет" subtitle="Листы появятся, когда у вас будут уроки в месяце." style={{ marginTop: 40 }} />
        ) : (
          <View style={{ gap: 12 }}>
            <ScrollTabs
              value={month}
              options={rows.map((row) => ({ value: row.month, label: monthLabel(row.month) }))}
              onChange={setPicked}
            />
            <View style={{ paddingHorizontal: 16, gap: 10 }}>
              <LoadState title="Не удалось загрузить листы" loading={view.loading && !view.data} error={!view.data ? view.error : null} onRetry={view.load}>
                {view.data ? (
                  <>
                    <Card style={{ padding: 16, gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Txt style={{ flex: 1, fontSize: 15, fontWeight: '700' }}>{monthLabel(month)}</Txt>
                        <Pill color={view.data.closed ? 'success' : 'gold'}>
                          {MONTH_STATE[rows.find((row) => row.month === month)?.state] ?? (view.data.closed ? 'Закрыт' : 'Заполняется')}
                        </Pill>
                      </View>
                      <Txt style={{ fontSize: 13, color: c.ink3 }}>
                        Заполнено {view.data.progress?.filled ?? 0} из {view.data.progress?.total ?? 0}
                      </Txt>
                      <ProgressBar filled={view.data.progress?.filled ?? 0} total={view.data.progress?.total ?? 0} />
                    </Card>
                    {sheets.map((sheet) => {
                      const status = sheetStatus(sheet.status);
                      return (
                        <Card
                          key={`${sheet.classId}:${sheet.subjectId}`}
                          style={{ padding: 16, gap: 8 }}
                          onPress={() => nav('teacher-feedback-sheet', { month, classId: sheet.classId, subjectId: sheet.subjectId })}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={{ flex: 1 }}>
                              <Txt style={{ fontSize: 15, fontWeight: '700' }}>{sheet.subjectName}</Txt>
                              <Txt style={{ fontSize: 13, color: c.ink3 }}>{sheetClassLabel(sheet)}</Txt>
                            </View>
                            <Pill color={status.tone}>{status.label}</Pill>
                            <Icon name="chevronRight" size={18} color={c.ink3} />
                          </View>
                          <Txt style={{ fontSize: 12, color: c.ink3 }}>Отзывов {sheet.filled ?? 0} из {sheet.total ?? 0}</Txt>
                          <ProgressBar filled={sheet.filled ?? 0} total={sheet.total ?? 0} />
                        </Card>
                      );
                    })}
                    {view.data.canClose ? (
                      <Banner tone="info" icon="info">Все листы опубликованы — месяц можно закрыть в веб-панели.</Banner>
                    ) : null}
                  </>
                ) : null}
              </LoadState>
            </View>
          </View>
        )}
      </LoadState>
    </Screen>
  );
}

/**
 * Лист отзывов класса по предмету: ученики, отзыв каждому и публикация листа. Сюда ведёт уведомление
 * «Отзывы за …: класс · без отзыва: N» (месяц, класс и предмет в данных). Отзыв сохраняется целиком
 * по кнопке, с версией записи: на конфликт лист перечитывается, а набранный текст остаётся в поле.
 */
export function TeacherFeedbackSheetScreen({ nav, payload }) {
  const { token } = useAuth();
  const { c } = useTheme();
  const key = feedbackSheetKey(payload);
  const keyId = key ? `${key.month}:${key.classId}:${key.subjectId}` : null;
  const sheet = useLoad(() => (key ? teacherFeedbackApi.sheet(token, key) : Promise.resolve(null)), [token, keyId]);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [failure, setFailure] = useState(null);
  const appState = useAppState();

  const data = sheet.data;
  const students = useMemo(() => data?.students ?? [], [data]);
  const editable = Boolean(data?.editable);
  const next = editing ? nextStudentToFill(students, editing.studentProfileId) : null;

  const open = (row) => {
    setSaveError(null);
    setEditing({ studentProfileId: row.studentProfileId, name: studentName(row), text: row.entry?.text ?? '' });
  };

  const save = useCallback(async (text) => {
    if (!editing || saving) return;
    const row = students.find((item) => item.studentProfileId === editing.studentProfileId);
    setSaving(true);
    setSaveError(null);
    try {
      const result = await teacherFeedbackApi.saveEntry(token, key, editing.studentProfileId, {
        text, version: row?.entry?.version,
      });
      const updated = applySavedEntry(data, editing.studentProfileId, result);
      // Последний отзыв открывает публикацию — её разрешение считает сервер, лист перечитываем.
      if ((result?.progress?.missing ?? 1) === 0) sheet.load(); else sheet.setData(updated);
      const following = text ? nextStudentToFill(updated.students, editing.studentProfileId) : null;
      if (following) open(following); else setEditing(null);
    } catch (e) {
      setSaveError(feedbackErrorText(e));
      if (isStaleSheetError(e)) sheet.load();
    } finally {
      setSaving(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, saving, students, token, keyId, data]);

  const publish = useCallback(async () => {
    setPublishing(true);
    try {
      sheet.setData(await teacherFeedbackApi.publish(token, key));
      setFailure(null);
      appState.notice({ title: 'Лист опубликован', text: 'Родители увидят отзывы в приложении.' });
      setConfirmPublish(false);
    } catch (e) {
      setFailure(feedbackErrorText(e));
      setConfirmPublish(false);
      sheet.load();
    } finally {
      setPublishing(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appState, token, keyId]);

  if (!key) {
    return (
      <Screen>
        <ScreenHeader title="Отзывы за месяц" back={nav.back} />
        <StateView icon="info" title="Лист не найден" subtitle="Откройте отзывы из списка месяцев."
          actionLabel="К отзывам" onAction={() => nav.replace('feedback-write')} style={{ marginTop: 40 }} />
      </Screen>
    );
  }

  const status = sheetStatus(data?.status);
  const progress = data?.progress ?? {};

  return (
    <Screen onRefresh={sheet.load} refreshing={false} contentStyle={{ paddingBottom: 40 }}>
      <ScreenHeader large title={data ? data.subjectName : 'Отзывы'} sub={data ? `${data.className} · ${monthLabel(key.month)}` : monthLabel(key.month)} back={nav.back} />
      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        <LoadState title="Не удалось загрузить лист" loading={sheet.loading && !data} error={!data ? sheet.error : null} onRetry={sheet.load}>
          {data ? (
            <>
              <Card style={{ padding: 16, gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Txt style={{ flex: 1, fontSize: 14, color: c.ink2 }}>Отзывов {progress.filled ?? 0} из {progress.total ?? 0}</Txt>
                  <Pill color={status.tone}>{status.label}</Pill>
                </View>
                <ProgressBar filled={progress.filled ?? 0} total={progress.total ?? 0} />
              </Card>
              {failure ? <Banner tone="danger" icon="alertTriangle">{failure}</Banner> : null}
              {!editable && data.status !== 'PUBLISHED' ? (
                <Banner tone="warning" icon="lock">Месяц закрыт — отзывы можно только посмотреть.</Banner>
              ) : null}

              {students.map((row) => {
                const state = studentStatus(row);
                return (
                  <Pressable
                    key={row.studentProfileId}
                    accessibilityRole="button"
                    onPress={() => open(row)}
                    style={({ pressed }) => ({
                      flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14,
                      backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.85 : 1,
                    })}
                  >
                    <Icon
                      name={state === 'filled' ? 'check' : state === 'left' ? 'logOut' : 'pencil'}
                      size={20}
                      color={state === 'filled' ? c.success : c.ink3}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt style={{ fontSize: 15, fontWeight: '600', color: state === 'left' ? c.ink3 : c.ink }}>{studentName(row)}</Txt>
                      <Txt numberOfLines={1} style={{ fontSize: 12, color: c.ink3 }}>
                        {state === 'left' ? 'Выбыл из класса' : row.entry?.text || 'Без отзыва'}
                      </Txt>
                    </View>
                    <Icon name="chevronRight" size={16} color={c.ink3} />
                  </Pressable>
                );
              })}

              {data.status !== 'PUBLISHED' && editable ? (
                <View style={{ gap: 6, marginTop: 6 }}>
                  <PrimaryButton disabled={!data.canPublish || publishing} onPress={() => setConfirmPublish(true)}>
                    Опубликовать отзывы
                  </PrimaryButton>
                  {!data.canPublish ? (
                    <Txt style={{ fontSize: 12, color: c.ink3, textAlign: 'center' }}>
                      Опубликовать можно, когда у всех учеников есть отзыв: осталось {progress.missing ?? 0}
                    </Txt>
                  ) : null}
                </View>
              ) : null}
            </>
          ) : null}
        </LoadState>
      </View>

      {/* Ключ — ученик: «Сохранить и дальше» открывает следующего, не закрывая шит, и поле обязано начаться
          с его текста, а не с только что сохранённого. */}
      <TextEditSheet
        key={editing?.studentProfileId ?? 'closed'}
        visible={editing != null}
        title={editing?.name ?? 'Отзыв'}
        label={editable ? 'Отзыв увидят родители после публикации листа' : undefined}
        placeholder="Как ученик работал в этом месяце"
        initialValue={editing?.text ?? ''}
        maxLength={FEEDBACK_TEXT_LIMIT}
        multiline
        readOnly={!editable}
        saveLabel={next ? 'Сохранить и дальше' : 'Сохранить'}
        saving={saving}
        error={saveError}
        onSave={save}
        onDelete={() => save('')}
        onClose={() => setEditing(null)}
      />

      <ConfirmDialog
        visible={confirmPublish}
        title="Опубликовать отзывы?"
        message={`Родители ${progress.total ?? 0} учеников увидят отзывы в приложении. После публикации лист больше не меняется.`}
        confirmLabel="Опубликовать"
        busy={publishing}
        onCancel={() => setConfirmPublish(false)}
        onConfirm={publish}
      />
    </Screen>
  );
}
