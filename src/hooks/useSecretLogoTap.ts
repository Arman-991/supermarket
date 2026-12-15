import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createLogoSecretTapTracker,
  openTeamLoginModal,
} from '../utils/secretAdminUnlock';

export interface UseSecretLogoTapResult {
  /** Subtle counter hint text (e.g. "7/10") visible for 1s on taps 6..9 */
  tapHint: string | null;
  /** Call on every logo click/tap; returns true if the 10th tap opened the modal */
  handleSecretLogoTap: () => boolean;
}

/**
 * Tracks 10 consecutive taps on the top Suppermart logo with a rolling 3-second
 * inactivity reset. Shows a subtle floating hint ("6/10" .. "9/10") for 1 second,
 * triggers haptic vibration on tap 10, and opens the Team & Owner Login Modal.
 */
export function useSecretLogoTap(
  requiredTaps = 10,
  resetIdleMs = 3000
): UseSecretLogoTapResult {
  const trackerRef = useRef(
    createLogoSecretTapTracker(requiredTaps, resetIdleMs)
  );
  const hintTimerRef = useRef<number | null>(null);
  const [tapHint, setTapHint] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
    };
  }, []);

  const handleSecretLogoTap = useCallback((): boolean => {
    const result = trackerRef.current.recordTap();

    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }

    if (result.triggered) {
      setTapHint(null);
      try {
        if (
          typeof navigator !== 'undefined' &&
          typeof navigator.vibrate === 'function'
        ) {
          navigator.vibrate(50);
        }
      } catch {
        // ignore vibrate errors on unsupported browsers
      }
      openTeamLoginModal();
      return true;
    }

    if (result.showHint) {
      setTapHint(`${result.count}/${result.requiredTaps}`);
      hintTimerRef.current = window.setTimeout(() => {
        setTapHint(null);
        hintTimerRef.current = null;
      }, 1000);
    } else {
      setTapHint(null);
    }

    return false;
  }, []);

  return { tapHint, handleSecretLogoTap };
}
