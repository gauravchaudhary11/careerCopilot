import { useCallback, useEffect, useState } from 'react';

/**
 * useSpeechSynthesis
 * ------------------
 * React hook around the browser's `window.speechSynthesis` (Web Speech API)
 * for text-to-speech. Powers spoken interview questions in the Mock
 * interview page (App.jsx's `speakQuestion` + `speaking` state).
 *
 * `speak()` cancels any utterance currently playing before starting a new
 * one, so questions never overlap. `speaking` reflects the real
 * `onstart`/`onend`/`onerror` lifecycle. Speech is cancelled automatically
 * on unmount. On browsers without speech synthesis, `supported` is false
 * and every method is a safe no-op.
 *
 * @param {object} [options]
 * @param {string} [options.lang='en-IN']
 *   Default BCP-47 voice language (e.g. 'en-IN', 'hi-IN'); the app exposes
 *   this as `interviewLanguage`. Overridable per `speak()` call.
 *
 * @returns {{
 *   supported: boolean,           // false when speechSynthesis is unavailable
 *   speaking: boolean,            // true between utterance start and end
 *   speak: (text: string, opts?: {
 *     lang?: string,              // per-call language override
 *     rate?: number,              // 0.1-10, default 1
 *     pitch?: number,             // 0-2, default 1
 *     volume?: number,            // 0-1, default 1
 *     onStart?: () => void,       // fired when speech begins
 *     onEnd?: () => void,         // fired when speech finishes
 *     onError?: (event: any) => void, // fired on synthesis error
 *   }) => void,
 *   cancel: () => void,           // stop speaking immediately, clear queue
 *   pause: () => void,            // pause current utterance
 *   resume: () => void,           // resume a paused utterance
 * }}
 *
 * @example
 * const { speak, cancel, speaking } = useSpeechSynthesis({ lang: 'en-IN' });
 * speak('Tell me about yourself.'); // spoken question
 * // cancel();                       // e.g. when leaving the interview
 */
export default function useSpeechSynthesis({ lang = 'en-IN' } = {}) {
  const [speaking, setSpeaking] = useState(false);

  // Feature-detect once per render; false in non-browser environments.
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';

  /**
   * cancel()
   * Stop any current/queued speech immediately and reset `speaking`.
   */
  const cancel = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);

  /**
   * speak(text, opts)
   * Cancel anything playing, then speak `text`. Lifecycle callbacks
   * onstart/onend/onerror keep `speaking` accurate.
   */
  const speak = useCallback((text, options = {}) => {
    if (!supported || !text) return;

    // Never let two utterances overlap (same as App.jsx speakQuestion).
    window.speechSynthesis.cancel();

    const utterance = new window.SpeechSynthesisUtterance(String(text));
    utterance.lang = options.lang ?? lang;                 // per-call override
    if (options.rate != null) utterance.rate = options.rate;     // speed
    if (options.pitch != null) utterance.pitch = options.pitch;  // pitch
    if (options.volume != null) utterance.volume = options.volume; // volume

    // `speaking` mirrors the real synthesis lifecycle.
    utterance.onstart = () => { setSpeaking(true); options.onStart?.(); };
    utterance.onend = () => { setSpeaking(false); options.onEnd?.(); };
    utterance.onerror = (event) => { setSpeaking(false); options.onError?.(event); };

    window.speechSynthesis.speak(utterance);
  }, [lang, supported]);

  /** pause()  - pause the current utterance (no-op if unsupported). */
  const pause = useCallback(() => { if (supported) window.speechSynthesis.pause(); }, [supported]);

  /** resume() - resume a paused utterance (no-op if unsupported). */
  const resume = useCallback(() => { if (supported) window.speechSynthesis.resume(); }, [supported]);

  // Never leave speech running after the component unmounts
  // (matches App.jsx's `useEffect(() => () => speechSynthesis.cancel(), [])`).
  useEffect(() => {
    return () => {
      if (supported) window.speechSynthesis.cancel();
    };
  }, [supported]);

  return { supported, speaking, speak, cancel, pause, resume };
}
