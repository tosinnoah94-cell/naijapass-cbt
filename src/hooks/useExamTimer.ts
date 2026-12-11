import { useState, useEffect, useRef, useCallback } from 'react';

interface UseExamTimerProps {
  initialSeconds: number;
  isActive: boolean;
  onTimeUp: () => void;
}

export function useExamTimer({
  initialSeconds,
  isActive,
  onTimeUp,
}: UseExamTimerProps) {
  const [remainingSeconds, setRemainingSeconds] =
    useState<number>(initialSeconds);
  const hasTriggeredTimeUp = useRef<boolean>(false);

  // Sync timer when initialSeconds changes in setup stage
  useEffect(() => {
    if (!isActive) {
      setRemainingSeconds(initialSeconds);
      hasTriggeredTimeUp.current = false;
    }
  }, [initialSeconds, isActive]);

  // Allow imperative restoration of exact remainingSeconds when resuming a saved exam
  const resetTimer = useCallback((customSeconds: number) => {
    setRemainingSeconds(Math.max(0, customSeconds));
    hasTriggeredTimeUp.current = false;
  }, []);

  useEffect(() => {
    if (!isActive) return;

    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          if (!hasTriggeredTimeUp.current) {
            hasTriggeredTimeUp.current = true;
            onTimeUp();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isActive, onTimeUp]);

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(
    seconds
  ).padStart(2, '0')}`;

  return {
    remainingSeconds,
    formattedTime,
    isLowTime: remainingSeconds <= 180,
    resetTimer,
  };
}