import React, { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '@shared/theme/ThemeContext';
import { Txt } from '@shared/components/Txt';
import {
  Banner, Card, ConfirmDialog, FilledButton, OutlineButton, Pill, SegmentedSwitch,
} from '@shared/components/ui';
import { SectionLabel } from '@features/homework/components';
import { LessonGradeSheet } from '@features/grades/LessonGradeSheet';
import { useGradeScale } from '@shared/hooks/useGrades';
import { stamp } from '@shared/api/homeworkMap';
import {
  JOURNAL_STATUS_LABELS,
  TARGET_OPTIONS,
  addConfirmText,
  isInJournal,
  removeConfirmText,
  replaceConfirmText,
  resultLabel,
  suggestionOf,
  targetHint,
} from '@shared/api/homeworkResultsMap';

/**
 * Результат работы на учительском экране — то же, что блок «Результат работы» в вебе.
 *
 * Три состояния не смешиваются: <b>предварительная оценка</b> ИИ только подставляет значение,
 * <b>подтверждённый результат</b> сохраняется по «Подтвердить», а <b>основной журнал</b> —
 * отдельный выбор при подтверждении и отдельные действия потом. Выбор саму оценку не меняет.
 * Права и доступные действия — `actions` сервера; форма значения — `value-mode` задания.
 *
 * @param state результат `useHomeworkResult` — живёт на экране, потому что возврат работы
 *              тоже должен знать, стоит ли оценка в журнале
 */
export function SubmissionResultCard({ state, studentName, attemptId }) {
  const { c } = useTheme();
  const scale = useGradeScale();
  const { result, valueMode, recommendation, loading, loadError, busy } = state;

  const inJournal = isInJournal(result);
  // Результат по шкале 2–5 до перехода периода на баллы правится в своей шкале (QA-06).
  const pointsMode = valueMode?.valueMode === 'POINTS' && !(result && result.scaleCode);
  const defaultWorkType = valueMode?.defaultWorkType ?? 'HOMEWORK';
  const actions = result?.actions ?? {};

  const [editing, setEditing] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [draft, setDraft] = useState(null);
  const [target, setTarget] = useState('JOURNAL');
  const [ask, setAsk] = useState(null); // 'add' | 'remove' | 'save-remove'
  const [conflict, setConflict] = useState(null);
  const [conflictFrom, setConflictFrom] = useState(null); // 'confirm' | 'add'
  const [error, setError] = useState(null);

  const formOpen = editing || (!loading && !loadError && result == null);
  const suggestion = suggestionOf(recommendation, pointsMode);
  const suggestionLabel = resultLabel(suggestion);

  function startEdit() {
    setDraft(result ? {
      value: result.scaleCode ? { scaleCode: result.scaleCode } : { score: result.score, maxScore: result.maxScore },
      gradeType: result.gradeType ?? null,
    } : null);
    setTarget(inJournal ? 'JOURNAL' : 'RESULTS_ONLY');
    setEditing(true);
    setError(null);
  }

  function stopEdit() {
    setEditing(false);
    setDraft(null);
    setTarget('JOURNAL');
  }

  async function handle(outcome, from) {
    setAsk(null);
    if (outcome.ok) {
      setConflict(null);
      setError(null);
      if (from === 'confirm') stopEdit();
      return;
    }
    if (outcome.conflict) {
      setConflict(outcome.conflict);
      setConflictFrom(from);
      return;
    }
    setConflict(null);
    setError(outcome.error ?? null);
  }

  async function sendConfirm(replaceJournalGrade = false) {
    if (!draft) return;
    const outcome = await state.confirm({
      value: draft.value,
      gradeType: pointsMode ? draft.gradeType : undefined,
      target,
      expectedAttemptId: attemptId ?? null,
      replaceJournalGrade,
    });
    await handle(outcome, 'confirm');
  }

  function submit() {
    // Перевод внесённой оценки «только в результаты» снимает её из журнала — спрашиваем.
    if (result && inJournal && target === 'RESULTS_ONLY') {
      setAsk('save-remove');
      return;
    }
    void sendConfirm();
  }

  const draftLabel = resultLabel(draft?.value);

  return (
    <Card elevated style={{ gap: 10 }}>
      <SectionLabel>Результат работы</SectionLabel>

      {error ? <Banner icon="alertTriangle" tone="soft">{error}</Banner> : null}

      {loading ? (
        <Txt style={{ fontSize: 13, color: c.ink3 }}>Загружаем…</Txt>
      ) : loadError ? (
        <View style={{ gap: 8 }}>
          <Txt style={{ fontSize: 13, color: c.ink2 }}>Не удалось загрузить результат</Txt>
          <OutlineButton onPress={() => state.reload()}>Повторить</OutlineButton>
        </View>
      ) : result ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ValueChip label={result.label} />
            <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
              <Txt style={{ fontSize: 13, fontWeight: '600', color: c.ink }}>Подтверждённый результат</Txt>
              <Pill color={inJournal ? 'success' : 'gray'}>
                {JOURNAL_STATUS_LABELS[inJournal ? 'IN_JOURNAL' : 'RESULTS_ONLY']}
              </Pill>
            </View>
          </View>
          {result.confirmedAt ? (
            <Txt style={{ fontSize: 12, color: c.ink3 }}>
              {result.confirmedByName ? `${result.confirmedByName} · ` : ''}{stamp(result.confirmedAt)}
            </Txt>
          ) : null}
          {!editing ? (
            <View style={{ gap: 8 }}>
              {actions.canEdit ? <OutlineButton onPress={startEdit} disabled={busy}>Изменить</OutlineButton> : null}
              {inJournal && actions.canRemoveFromJournal ? (
                <OutlineButton onPress={() => setAsk('remove')} disabled={busy}>Снять из журнала</OutlineButton>
              ) : null}
              {!inJournal && actions.canAddToJournal ? (
                <OutlineButton onPress={() => setAsk('add')} disabled={busy}>Внести в журнал</OutlineButton>
              ) : null}
              {!actions.canEdit && actions.blockedReason ? (
                <Txt style={{ fontSize: 12, color: c.ink3, lineHeight: 17 }}>{actions.blockedReason}</Txt>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : (
        <Txt style={{ fontSize: 13, color: c.ink3 }}>Результат ещё не подтверждён</Txt>
      )}

      {formOpen ? (
        <View style={{ gap: 10, borderTopWidth: result ? 1 : 0, borderTopColor: c.border, paddingTop: result ? 10 : 0 }}>
          {suggestion && suggestionLabel !== draftLabel ? (
            <View style={{ gap: 8, borderRadius: 12, backgroundColor: c.bg2, padding: 12 }}>
              <Txt style={{ fontSize: 13, color: c.ink, lineHeight: 19 }}>
                Предварительная оценка ИИ: <Txt style={{ fontWeight: '700' }}>{suggestionLabel}</Txt>
                {' — не подтверждена, результат утверждаете вы'}
              </Txt>
              <OutlineButton
                disabled={busy}
                onPress={() => setDraft({ value: suggestion, gradeType: defaultWorkType })}
              >
                {`Взять ${suggestionLabel}`}
              </OutlineButton>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Txt style={{ fontSize: 13, color: c.ink2 }}>Оценка:</Txt>
            {draftLabel ? <ValueChip label={draftLabel} /> : (
              <Txt style={{ fontSize: 13, color: c.ink3 }}>не выбрана</Txt>
            )}
            <View style={{ flex: 1 }} />
            <OutlineButton onPress={() => setSheet(true)} disabled={busy}>
              {draftLabel ? 'Другая' : 'Выбрать'}
            </OutlineButton>
          </View>

          <SegmentedSwitch value={target} options={TARGET_OPTIONS} onChange={setTarget} />
          <Txt style={{ fontSize: 12, color: c.ink3, lineHeight: 17 }}>{targetHint(target)}</Txt>
          {result && inJournal && target === 'JOURNAL' && draftLabel && draftLabel !== result.label ? (
            <Txt style={{ fontSize: 12, color: c.ink3 }}>Оценка в основном журнале изменится вместе с результатом.</Txt>
          ) : null}

          <FilledButton disabled={!draft || busy} onPress={submit}>
            {busy ? 'Сохраняем…' : result ? 'Сохранить результат' : 'Подтвердить результат'}
          </FilledButton>
          {result ? <OutlineButton onPress={stopEdit} disabled={busy}>Отмена</OutlineButton> : null}
        </View>
      ) : null}

      <LessonGradeSheet
        visible={sheet}
        studentName={studentName}
        slotLabel="Результат работы"
        scale={scale}
        grade={draft ? { ...draft.value, gradeType: draft.gradeType } : null}
        busy={busy}
        pointsMode={pointsMode}
        workTypes={valueMode?.workTypes ?? []}
        defaultWorkType={defaultWorkType}
        showTypes={false}
        onPickValue={(value, type) => {
          setDraft({ value, gradeType: type ?? null });
          setSheet(false);
        }}
        onClose={() => setSheet(false)}
      />

      <ConfirmDialog
        visible={ask === 'add'}
        title="Внести оценку в основной журнал?"
        message={addConfirmText(result?.label ?? '—')}
        confirmLabel="Внести"
        busy={busy}
        onCancel={() => setAsk(null)}
        onConfirm={async () => handle(await state.addToJournal(), 'add')}
      />
      <ConfirmDialog
        visible={ask === 'remove' || ask === 'save-remove'}
        title="Снять оценку из основного журнала?"
        message={removeConfirmText(ask === 'save-remove' ? (draftLabel ?? '—') : (result?.label ?? '—'))}
        confirmLabel={ask === 'save-remove' ? 'Сохранить и снять' : 'Снять'}
        confirmTone="danger"
        busy={busy}
        onCancel={() => setAsk(null)}
        onConfirm={async () => {
          if (ask === 'save-remove') await sendConfirm();
          else await handle(await state.removeFromJournal(), 'remove');
        }}
      />
      <ConfirmDialog
        visible={conflict != null}
        title="В журнале уже стоит оценка за это задание"
        message={conflict ? replaceConfirmText(conflict) : ''}
        cancelLabel="Оставить как есть"
        confirmLabel="Заменить"
        confirmTone="danger"
        busy={busy}
        onCancel={() => setConflict(null)}
        onConfirm={async () => {
          if (conflictFrom === 'confirm') await sendConfirm(true);
          else await handle(await state.addToJournal(true), 'add');
        }}
      />
    </Card>
  );
}

function ValueChip({ label }) {
  const { c } = useTheme();
  return (
    <View
      style={{
        minWidth: 36, height: 36, paddingHorizontal: 8, borderRadius: 10,
        backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center',
      }}
    >
      <Txt style={{ fontSize: 15, fontWeight: '700', color: '#fff' }}>{label}</Txt>
    </View>
  );
}
