import { useCallback, useMemo } from 'react';
import { admissionsApi } from '../api/entranceApi';
import { getEntranceToken } from '../api/entranceSession';
import { useTestObservations } from '@shared/journal/useTestObservations';

export function useQuestionObservations(attemptId, enabled, questionId) {
  // Capture ownership once; a queued old attempt must never use a replacement account's token.
  const owner = useMemo(() => getEntranceToken(), [attemptId]);
  const open = useCallback(async requestId => admissionsApi.openObservations(attemptId, requestId, await owner), [attemptId, owner]);
  const send = useCallback(async (sessionId, events) => admissionsApi.sendObservations(attemptId, sessionId, events, await owner), [attemptId, owner]);
  useTestObservations({ enabled, questionId, open, send });
}
