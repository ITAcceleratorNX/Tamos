import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@features/auth/AuthContext';
import { homeroomAbsenceApi } from '@shared/api/homeroomAbsenceApi';
import { ABSENCE_REASONS, absenceReasonLabel, dayMonth, dayTitle, lessonsCount, momentLabel } from '@shared/api/absenceMap';
import {
  absenceDayKey, awaitingParentNote, blockerText, commandErrorText, confirmedSignature, dayStatus, decidedResponses,
  historyLine, isStaleDayError, lessonTime, parentSignature, pendingResponses, requestLabel, RESPONSE_STATUS,
} from '@shared/api/homeroomAbsenceMap';
import { Screen } from '@shared/components/Screen';
import { TextEditSheet } from '@shared/components/TextEditSheet';
import {
  Banner, Card, ConfirmDialog, FilledButton, OutlineButton, PickerSheet, Pill, ScreenHeader, StateView,
} from '@shared/components/ui';
import { Txt } from '@shared/components/Txt';
import { useAppState } from '@shared/state/AppState';
import { useTheme } from '@shared/theme/ThemeContext';

const COMMENT_LIMIT = 500;

function Section({ title, children }) {
  return (
    <Card style={{ gap: 12, padding: 18 }}>
      <Txt style={{ fontSize: 16, fontWeight: '700' }}>{title}</Txt>
      {children}
    </Card>
  );
}

/**
 * Карточка дня отсутствия у классного руководителя — сюда ведёт уведомление «Родитель указал причину»
 * (маршрут `absence-day` с `classId`, `studentProfileId`, `date`). То же, что шторка дня в «Мой класс →
 * Посещаемость → Причины отсутствий» панели: подтвердить или отклонить ответ родителя, указать причину
 * самому, запросить её у родителей. Доступность кнопок и причина погашенной — с сервера (`actions`),
 * каждая команда шлёт версию дня: на устаревшую карточка перечитывается, введённое остаётся.
 */
export function TeacherAbsenceDayScreen({ nav, payload }) {
  const { token } = useAuth();
  const { c } = useTheme();
  const appState = useAppState();
  const key = absenceDayKey(payload);
  const [day, setDay] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [pickingReason, setPickingReason] = useState(false);
  const [asking, setAsking] = useState(false);
  const [sheetError, setSheetError] = useState(null);
  const sequence = useRef(0);
  const keyId = key ? `${key.classId}:${key.studentProfileId}:${key.date}` : null;

  const load = useCallback(async () => {
    if (!token || !key) { setLoading(false); return; }
    const current = ++sequence.current;
    setLoading(true);
    setLoadError(null);
    try {
      const result = await homeroomAbsenceApi.day(token, key);
      if (current === sequence.current) setDay(result);
    } catch (e) {
      if (current === sequence.current) setLoadError(e);
    } finally {
      if (current === sequence.current) setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, keyId]);

  useEffect(() => { load(); return () => { sequence.current += 1; }; }, [load]);

  /** Команда: ответ — новая карточка; отказ — словами, на устаревшее — перечитать. */
  const run = useCallback(async (command, { success, onDone, keepSheet } = {}) => {
    if (busy || !day) return false;
    setBusy(true);
    setSheetError(null);
    try {
      setDay(await command(day.version));
      setFailure(null);
      // Успех — общей карточкой сверху, отказ — плашкой в экране: он должен остаться, пока его читают.
      appState.notice({ title: success });
      onDone?.();
      return true;
    } catch (e) {
      const text = commandErrorText(e);
      if (keepSheet) setSheetError(text); else setFailure(text);
      if (isStaleDayError(e)) await load();
      return false;
    } finally {
      setBusy(false);
    }
  }, [appState, busy, day, load]);

  const title = 'Причина отсутствия';
  if (!key) {
    return (
      <Screen>
        <ScreenHeader title={title} back={nav.back} />
        <StateView icon="info" title="День не найден" subtitle="В уведомлении нет данных о дне — откройте его заново из ленты." style={{ marginTop: 40 }} />
      </Screen>
    );
  }
  if (loading && !day) {
    return <Screen scroll={false}><ScreenHeader title={title} back={nav.back} /><ActivityIndicator color={c.blue} style={{ flex: 1 }} /></Screen>;
  }
  if (loadError && !day) {
    const forbidden = loadError.status === 403 || loadError.status === 404;
    return (
      <Screen>
        <ScreenHeader title={title} back={nav.back} />
        <StateView
          icon="alertTriangle"
          tone="error"
          title={forbidden ? 'Нет доступа к этому дню' : 'Не удалось загрузить день'}
          subtitle={forbidden ? 'Класс больше не закреплён за вами или день удалён.' : loadError.message}
          actionLabel={forbidden ? undefined : 'Повторить'}
          onAction={forbidden ? undefined : load}
          style={{ marginTop: 40 }}
        />
      </Screen>
    );
  }

  const status = dayStatus(day.status);
  const actions = day.actions ?? {};
  const pending = pendingResponses(day);
  const decided = decidedResponses(day);
  const lessons = day.absentLessons ?? [];
  const history = [...(day.history ?? [])].reverse();
  const confirmed = day.status === 'CONFIRMED' && day.reason;
  const requestHint = !actions.canRequestParent ? blockerText(actions.requestBlockedReason) : null;
  const reasonHint = !actions.canSetReason ? blockerText(actions.setReasonBlockedReason) : null;

  return (
    <Screen onRefresh={load} refreshing={loading} contentStyle={{ paddingBottom: 40 }}>
      <ScreenHeader title={title} back={nav.back} />
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        <View style={{ gap: 8, paddingHorizontal: 4 }}>
          <Txt style={{ fontSize: 22, fontWeight: '700' }}>{day.studentName}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <Pill color={status.tone}>{status.label}</Pill>
            <Txt style={{ fontSize: 14, fontWeight: '600' }}>{dayTitle(day.date)}</Txt>
            <Txt style={{ fontSize: 13, color: c.ink3 }}>Пропущено {lessonsCount(lessons.length)}</Txt>
          </View>
        </View>

        {failure ? <Banner tone="danger" icon="alertTriangle">{failure}</Banner> : null}
        {day.periodClosure?.periodName ? (
          <Banner tone="warning" icon="lock">{`${day.periodClosure.periodName} закрыта — причину можно только посмотреть.`}</Banner>
        ) : null}

        {pending.map((response) => (
          <Section key={response.responseId} title="Ответ родителя">
            <Txt style={{ fontSize: 17, fontWeight: '700' }}>{absenceReasonLabel(response.reason)}</Txt>
            {response.comment ? <Txt style={{ fontSize: 14, lineHeight: 20, color: c.ink2 }}>«{response.comment}»</Txt> : null}
            <Txt style={{ fontSize: 12, color: c.ink3 }}>
              {[parentSignature(response.parentName, response.parentRelationType), momentLabel(response.submittedAt)].filter(Boolean).join(' · ')}
            </Txt>
            {actions.canConfirmResponses || actions.canRejectResponses ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {actions.canRejectResponses ? (
                  <OutlineButton size="lg" style={{ flex: 1 }} disabled={busy} onPress={() => { setSheetError(null); setRejecting(response); }}>
                    Уточнить
                  </OutlineButton>
                ) : null}
                {actions.canConfirmResponses ? (
                  <FilledButton style={{ flex: 1 }} disabled={busy} onPress={() => setConfirming(response)}>
                    Подтвердить
                  </FilledButton>
                ) : null}
              </View>
            ) : null}
          </Section>
        ))}

        <Section title="Причина">
          {confirmed ? (
            <>
              <Txt style={{ fontSize: 17, fontWeight: '700' }}>{absenceReasonLabel(day.reason.reason)}</Txt>
              {day.reason.comment ? <Txt style={{ fontSize: 14, color: c.ink2 }}>«{day.reason.comment}»</Txt> : null}
              <Txt style={{ fontSize: 12, color: c.ink3 }}>{confirmedSignature(day)}</Txt>
            </>
          ) : (
            <Txt style={{ fontSize: 14, color: c.ink3 }}>
              {pending.length > 0
                ? 'Решите по ответу родителя выше.'
                : awaitingParentNote(day) ?? 'Причина ещё не подтверждена.'}
            </Txt>
          )}
          <View style={{ gap: 8 }}>
            <OutlineButton size="lg" style={{ width: '100%' }} disabled={busy || !actions.canSetReason} onPress={() => { setSheetError(null); setPickingReason(true); }}>
              {confirmed ? 'Изменить причину' : 'Указать причину самому'}
            </OutlineButton>
            {reasonHint && !confirmed ? <Txt style={{ fontSize: 12, color: c.ink3 }}>{reasonHint}</Txt> : null}
            {!confirmed ? (
              <>
                <OutlineButton size="lg" style={{ width: '100%' }} disabled={busy || !actions.canRequestParent} onPress={() => { setSheetError(null); setAsking(true); }}>
                  {requestLabel(day)}
                </OutlineButton>
                {requestHint ? <Txt style={{ fontSize: 12, color: c.ink3 }}>{requestHint}</Txt> : null}
              </>
            ) : null}
          </View>
        </Section>

        <Section title="Пропущенные уроки">
          {lessons.length === 0 ? <Txt style={{ fontSize: 14, color: c.ink3 }}>Пропусков в этот день нет</Txt> : lessons.map((lesson) => (
            <View key={lesson.lessonId} style={{ flexDirection: 'row', gap: 12 }}>
              <Txt style={{ width: 92, fontSize: 13, color: c.ink3 }}>{lessonTime(lesson)}</Txt>
              <View style={{ flex: 1 }}>
                <Txt style={{ fontSize: 14, fontWeight: '600' }}>{lesson.subjectName}</Txt>
                {lesson.teacherName ? <Txt style={{ fontSize: 12, color: c.ink3 }}>{lesson.teacherName}</Txt> : null}
              </View>
            </View>
          ))}
        </Section>

        {decided.length > 0 ? (
          <Section title="Ответы родителей">
            {decided.map((response) => (
              <View key={response.responseId} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Txt style={{ fontSize: 14, fontWeight: '600', flex: 1 }}>{absenceReasonLabel(response.reason)}</Txt>
                  <Pill color={RESPONSE_STATUS[response.status].tone}>{RESPONSE_STATUS[response.status].label}</Pill>
                </View>
                <Txt style={{ fontSize: 12, color: c.ink3 }}>{parentSignature(response.parentName, response.parentRelationType)}</Txt>
                {response.decisionComment ? <Txt style={{ fontSize: 13, color: c.ink2 }}>Уточнить: «{response.decisionComment}»</Txt> : null}
              </View>
            ))}
          </Section>
        ) : null}

        {history.length > 0 ? (
          <Section title="История">
            {history.map((entry, index) => {
              const line = historyLine(entry);
              return (
                <View key={entry.eventId ?? index} style={{ gap: 2 }}>
                  <Txt style={{ fontSize: 14 }}>{line.action}</Txt>
                  <Txt style={{ fontSize: 12, color: c.ink3 }}>{[line.actor, momentLabel(entry.occurredAt)].filter(Boolean).join(' · ')}</Txt>
                </View>
              );
            })}
          </Section>
        ) : null}
      </View>

      <ConfirmDialog
        visible={confirming != null}
        title="Подтвердить причину?"
        message={confirming ? `«${absenceReasonLabel(confirming.reason)}» станет причиной всех пропусков за ${dayMonth(day.date)}. Родитель получит уведомление.` : ''}
        confirmLabel="Подтвердить"
        busy={busy}
        onCancel={() => setConfirming(null)}
        onConfirm={() => run(
          (version) => homeroomAbsenceApi.confirm(token, key, confirming.responseId, version),
          { success: 'Причина подтверждена', onDone: () => setConfirming(null) },
        ).then((ok) => { if (!ok) setConfirming(null); })}
      />

      <TextEditSheet
        visible={rejecting != null}
        title="Что уточнить"
        label="Родитель увидит этот текст и сможет ответить заново"
        placeholder="Например: приложите справку"
        maxLength={COMMENT_LIMIT}
        multiline
        saveLabel="Отправить"
        saving={busy}
        error={sheetError}
        onClose={() => setRejecting(null)}
        onSave={(comment) => run(
          (version) => homeroomAbsenceApi.reject(token, key, rejecting.responseId, { expectedVersion: version, comment }),
          { success: 'Родитель получит просьбу уточнить', onDone: () => setRejecting(null), keepSheet: true },
        )}
      />

      <TextEditSheet
        visible={asking}
        title={requestLabel(day)}
        label="Сообщение родителю — необязательно"
        placeholder="Укажите, пожалуйста, причину отсутствия"
        maxLength={COMMENT_LIMIT}
        multiline
        saveLabel="Отправить запрос"
        allowEmpty
        saving={busy}
        error={sheetError}
        onClose={() => setAsking(false)}
        onSave={(message) => run(
          (version) => homeroomAbsenceApi.askParents(token, key, { expectedVersion: version, message }),
          { success: 'Запрос отправлен родителю', onDone: () => setAsking(false), keepSheet: true },
        )}
      />

      <PickerSheet
        visible={pickingReason}
        title="Причина отсутствия"
        options={ABSENCE_REASONS}
        value={confirmed ? day.reason.reason : null}
        onClose={() => setPickingReason(false)}
        onSelect={(reason) => {
          setPickingReason(false);
          run(
            (version) => homeroomAbsenceApi.setReason(token, key, { expectedVersion: version, reason }),
            { success: `Причина: ${absenceReasonLabel(reason)}` },
          );
        }}
      />
    </Screen>
  );
}
