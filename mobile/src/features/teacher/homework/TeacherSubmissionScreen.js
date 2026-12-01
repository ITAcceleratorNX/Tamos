import React, { useCallback, useState } from 'react';
import { View, ScrollView, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shared/theme/ThemeContext';
import { Screen } from '@shared/components/Screen';
import { Txt } from '@shared/components/Txt';
import { Banner, Card, FilledButton, OutlineButton, Pill, ScreenHeader, StateView } from '@shared/components/ui';
import { useAuth } from '@features/auth/AuthContext';
import { authHeaders, homeworkFiles } from '@shared/api/homeworkApi';
import { stamp } from '@shared/api/homeworkMap';
import { useSubmissionReview, useTeacherSubmission } from '@shared/hooks/useTeacherHomework';
import { ChipRow, Divider, FeedbackBox, FileChip, PhotoStrip, SectionLabel } from '@features/homework/components';
import { HomeworkCardSkeleton } from '@features/homework/HomeworkStates';
import { AntiCheatLog } from './AntiCheatLog';
import { SubmissionResultCard } from './SubmissionResultCard';
import { useHomeworkResult } from '@shared/hooks/useHomeworkResult';
import { isInJournal } from '@shared/api/homeworkResultsMap';
import { pickPhotos, sizeLabel } from '@features/homework/attachments';

const DECISION_LABELS = {
  DONE: 'Выполнено',
  RETURNED: 'Возвращено',
};

/**
 * Проверка работы ученика (ТЗ HOMEWORK-004 §5, §9).
 *
 * Решение всегда относится к конкретной версии работы: вместе с ним уходит
 * `expectedAttemptId`, и если ученик успел прислать новую, сервер откажет. Иначе учитель
 * принял бы одну работу, а подпись легла бы на другую.
 *
 * Возврат требует комментария не по прихоти экрана: «переделай» без объяснения — это
 * работа, которую ученик не знает, как исправить.
 */
export function TeacherSubmissionScreen({ nav, payload }) {
  const { homeworkId, studentProfileId, studentName } = payload ?? {};
  const { c } = useTheme();
  const { token } = useAuth();
  const insets = useSafeAreaInsets();

  const { loading, error, data, reload } = useTeacherSubmission(homeworkId, studentProfileId);
  const [comment, setComment] = useState('');
  const [photos, setPhotos] = useState([]);

  // Результат живёт на экране, а не в карточке: возврату работы нужно знать, стоит ли
  // оценка в основном журнале — без решения о ней сервер возврат отклоняет.
  const results = useHomeworkResult(homeworkId, studentProfileId);
  const reloadResult = results.reload;

  const onSuccess = useCallback(async () => {
    setComment('');
    setPhotos([]);
    await reload(true);
    await reloadResult();
  }, [reload, reloadResult]);

  const review = useSubmissionReview(homeworkId, studentProfileId, { onSuccess });

  const addPhotos = useCallback(async () => {
    const picked = await pickPhotos();
    if (picked.length) setPhotos((prev) => [...prev, ...picked]);
  }, []);

  if (loading) {
    return (
      <Screen>
        <ScreenHeader title={studentName || 'Работа ученика'} back={nav.back} />
        <HomeworkCardSkeleton />
      </Screen>
    );
  }

  if (error || !data) {
    return (
      <Screen>
        <ScreenHeader title={studentName || 'Работа ученика'} back={nav.back} />
        <StateView
          style={{ marginTop: 96 }}
          icon={error === 'load' ? 'alertTriangle' : 'lock'}
          tone={error === 'load' ? 'error' : 'default'}
          title={error === 'load' ? 'Не удалось загрузить' : 'Работа недоступна'}
          subtitle={
            error === 'load'
              ? 'Проверьте подключение к интернету'
              : 'Задание относится к урокам другого учителя'
          }
          actionLabel={error === 'load' ? 'Повторить' : 'Назад'}
          onAction={error === 'load' ? () => reload() : nav.back}
        />
      </Screen>
    );
  }

  const attempt = data.currentAttempt;
  const attemptId = attempt?.id;
  const decided = attempt?.reviews?.[attempt.reviews.length - 1] ?? null;
  // Решение принимается только по работе, ждущей проверки, — как в вебе. Принятая или
  // возвращённая ждёт следующей отправки ученика: повторное «Принять» легло бы второй записью.
  const canDecide = Boolean(attemptId) && data.status === 'SUBMITTED';
  const returning = review.sending === 'RETURNED';
  const accepting = review.sending === 'DONE';
  // Принять работу можно только с подтверждённым результатом — правило сервера
  // (HOMEWORK_RESULT_REQUIRED). Нужно ли оно, говорит value-mode задания: в 1 классе оценку не
  // ставят, и там «Принять» доступно как раньше.
  const resultMissing = results.valueMode?.resultRequiredToAccept === true && !results.result;

  return (
    <Screen scroll={false}>
      <ScreenHeader
        title={studentName || data.studentFullName || 'Работа ученика'}
        back={nav.back}
        sub={data.attemptCount > 1 ? `Версия ${attempt?.attemptNumber ?? data.attemptCount}` : null}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 140, gap: 12 }}>
          {review.error ? <Banner icon="alertTriangle" tone="soft">{review.error}</Banner> : null}

          {!attemptId ? (
            <Banner icon="clock" tone="soft">
              Ученик ещё не отправил работу — решать нечего
            </Banner>
          ) : data.status === 'RETURNED' ? (
            <Banner icon="clock" tone="soft">
              Работа возвращена на доработку — решение появится, когда ученик пришлёт новую версию
            </Banner>
          ) : null}

          {attempt ? (
            <Card elevated style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <SectionLabel>Ответ ученика</SectionLabel>
                <Txt style={{ fontSize: 12, color: c.ink3 }}>{stamp(attempt.submittedAt)}</Txt>
              </View>

              {attempt.body ? (
                <Txt style={{ fontSize: 14, lineHeight: 21, color: c.ink }}>{attempt.body}</Txt>
              ) : (
                <Txt style={{ fontSize: 14, color: c.ink3 }}>Текста в ответе нет</Txt>
              )}

              {attempt.photos?.length ? (
                <PhotoStrip
                  photos={attempt.photos}
                  uriFor={(photo) => homeworkFiles.submissionAttachment(homeworkId, studentProfileId, photo.id)}
                  headers={authHeaders(token)}
                  label="Фотографии работы"
                />
              ) : null}

              {attempt.files?.length ? (
                <ChipRow>
                  {attempt.files.map((file) => (
                    <FileChip
                      key={file.id}
                      label={`${file.fileName} · ${sizeLabel(file.sizeBytes)}`}
                    />
                  ))}
                </ChipRow>
              ) : null}

              {data.resubmitted ? (
                <Txt style={{ fontSize: 12, color: c.ink3 }}>
                  Это пересдача: предыдущие версии сохранены и не переписаны.
                </Txt>
              ) : null}
            </Card>
          ) : null}

          {/* Журнал античита сразу под ответом (§6): решение по оценке учитель принимает,
              видя работу и события вместе, а не переходя за ними на другой экран. */}
          <AntiCheatLog homeworkId={homeworkId} studentProfileId={studentProfileId} />

          {/* Оценка не обязательно ждёт сданной работы: «двойка за несданное» — обычный случай. */}
          <SubmissionResultCard
            state={results}
            studentName={studentName || data.studentFullName}
            attemptId={attemptId ?? null}
          />

          {decided ? (
            <Card elevated style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <SectionLabel>Ваше решение</SectionLabel>
                <Pill color={decided.decision === 'DONE' ? 'green' : 'gold'}>
                  {DECISION_LABELS[decided.decision] ?? decided.decision}
                </Pill>
              </View>
              <Txt style={{ fontSize: 12, color: c.ink3 }}>{stamp(decided.createdAt)}</Txt>
              {decided.comment ? <FeedbackBox text={decided.comment} /> : null}
              {decided.photos?.length ? (
                <PhotoStrip
                  photos={decided.photos}
                  uriFor={(photo) => homeworkFiles.reviewPhoto(homeworkId, studentProfileId, photo.id)}
                  headers={authHeaders(token)}
                  label="Фотографии с пометками"
                />
              ) : null}
              <Divider />
              <Txt style={{ fontSize: 12, color: c.ink3, lineHeight: 17 }}>
                Решение не переписывается: новое ляжет рядом в историю проверок.
              </Txt>
            </Card>
          ) : null}

          {canDecide ? (
            <Card elevated style={{ gap: 10 }}>
              <SectionLabel>Комментарий ученику</SectionLabel>
              <TextInput
                value={comment}
                onChangeText={setComment}
                placeholder="Что исправить или за что похвалить"
                placeholderTextColor={c.ink3}
                multiline
                maxLength={2000}
                style={{
                  minHeight: 96,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: c.border,
                  padding: 12,
                  textAlignVertical: 'top',
                  fontSize: 15,
                  color: c.ink,
                  backgroundColor: c.bg,
                }}
              />

              {photos.length ? (
                <ChipRow>
                  {photos.map((photo, index) => (
                    <FileChip
                      key={`${photo.uri}-${index}`}
                      icon="camera"
                      label={photo.name || `Фото ${index + 1}`}
                      onPress={() => setPhotos((prev) => prev.filter((_, i) => i !== index))}
                    />
                  ))}
                </ChipRow>
              ) : null}

              <OutlineButton onPress={addPhotos} disabled={review.sending != null}>
                Приложить фото с пометками
              </OutlineButton>
            </Card>
          ) : null}
        </ScrollView>

        {canDecide ? (
          <View
            style={{
              padding: 16,
              paddingBottom: insets.bottom + 16,
              gap: 10,
              borderTopWidth: 1,
              borderTopColor: c.border,
              backgroundColor: c.surface,
            }}
          >
            {resultMissing ? (
              <Txt style={{ fontSize: 12, color: c.ink3, textAlign: 'center', lineHeight: 17 }}>
                Чтобы принять работу, сначала подтвердите результат в блоке «Результат работы».
              </Txt>
            ) : null}
            <FilledButton
              disabled={review.sending != null || resultMissing}
              onPress={() => review.decide('DONE', { expectedAttemptId: attemptId, comment, photos })}
            >
              {accepting ? 'Сохраняем…' : 'Принять работу'}
            </FilledButton>
            <OutlineButton
              size="lg"
              disabled={review.sending != null || comment.trim().length === 0}
              onPress={() => review.decide('RETURNED', {
                expectedAttemptId: attemptId,
                comment,
                photos,
                // Оценку в журнале при возврате оставляем, как и в вебе: снять её —
                // отдельное осознанное действие в карточке результата.
                gradeAction: isInJournal(results.result) ? 'KEEP' : undefined,
              })}
            >
              {returning ? 'Сохраняем…' : 'Вернуть на доработку'}
            </OutlineButton>
            {comment.trim().length === 0 ? (
              <Txt style={{ fontSize: 11, color: c.ink3, textAlign: 'center' }}>
                Возврат без комментария — это «переделай», из которого непонятно, что делать.
              </Txt>
            ) : null}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}
