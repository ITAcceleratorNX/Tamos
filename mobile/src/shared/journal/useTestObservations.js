import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import { createSupplementarySignals } from './supplementaryTestSignals';

/** Add only missing question/draft signals; existing lifecycle and anti-cheat writers stay unchanged. */
export function useTestObservations({ enabled, questionId, open, send }) {
  const queue = useMemo(() => createSupplementarySignals({ open, send }), [open, send]);
  const previous = useRef(null);
  useEffect(() => {
    if (!enabled) { queue.pause(); return undefined; }
    if (AppState.currentState === 'active') queue.resume();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') queue.resume(); else queue.pause();
    });
    return () => { queue.pause(); listener.remove(); };
  }, [queue, enabled]);
  useEffect(() => {
    if (!enabled || !questionId || AppState.currentState !== 'active') return;
    if (previous.current?.queue === queue && previous.current.questionId === questionId) return;
    previous.current = { queue, questionId };
    queue.record('QUESTION_OPENED', questionId);
  }, [queue, enabled, questionId]);
  return useCallback((type, id) => queue.record(type, id), [queue]);
}
