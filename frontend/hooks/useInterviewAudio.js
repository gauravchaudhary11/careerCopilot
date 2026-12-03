import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from '../api/client.js';

/**
 * useInterviewAudio
 * -----------------
 * React hook that records a short voice answer with the browser's
 * `MediaRecorder` API and sends it to the backend speech-to-text endpoint
 * (`POST /interview/transcribe`), returning the transcript to the caller.
 *
 * It is used by the Mock interview page so a candidate can answer verbally;
 * the transcript can then be appended to their typed answer.
 *
 * @param {string} [language='en-IN']
 *   BCP-47 language tag forwarded to the transcription endpoint so the
 *   speech recognizer knows which language to expect (e.g. 'en-IN', 'hi-IN').
 *
 * @returns {{
 *   listening: boolean,              // true while the microphone is recording
 *   toggleRecording: (callbacks: {   // start/stop recording
 *     onTranscript: (text: string) => void, // called with the transcript on success
 *     onBusy: (busy: boolean) => void,      // called around the transcription request
 *     onError: (message: string) => void,   // called with a user-facing error message
 *   }) => Promise<void>,
 *   discard: () => void,             // stop recording immediately, drop any captured audio
 * }}
 *
 * @example
 * const { listening, toggleRecording, discard } = useInterviewAudio('en-IN');
 * <button onClick={() => toggleRecording({
 *   onTranscript: text => setAnswer(a => (a ? `${a} ${text}` : text)),
 *   onBusy: setBusy,
 *   onError: setError,
 * })}>{listening ? 'Stop' : 'Record'}</button>
 */
export default function useInterviewAudio(language = 'en-IN') {
  // Whether the recorder is currently capturing audio.
  const [listening, setListening] = useState(false);

  // The active MediaRecorder instance (null when not recording).
  const recorderRef = useRef(null);
  // Collected audio chunks for the current recording; flushed on stop.
  const chunksRef = useRef([]);

  /**
   * discard()
   * Abort any active recording, release the microphone, and clear buffered
   * audio chunks. Safe to call at any time (e.g. when leaving the page).
   */
  const discard = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder?.state === 'recording') {
      // Swallow the final `dataavailable`/`onstop` work: we are throwing the
      // audio away, not transcribing it.
      recorder.ondataavailable = null;
      recorder.onstop = () => recorder.stream.getTracks().forEach(track => track.stop());
      recorder.stop(); // stops capture and releases the mic via onstop above
    }
    chunksRef.current = [];
    setListening(false);
  }, []);

  // Always release the microphone when the component unmounts.
  useEffect(() => () => discard(), [discard]);

  /**
   * toggleRecording(callbacks)
   * Start recording if idle; stop and transcribe if already recording.
   * On stop, the captured audio blob is uploaded and `onTranscript` receives
   * the recognized text. All failures are reported through `onError`.
   */
  const toggleRecording = useCallback(async ({ onTranscript, onBusy, onError }) => {
    // ----- Stop branch: finish recording; `recorder.onstop` transcribes. -----
    if (listening) {
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      setListening(false);
      return;
    }

    // ----- Start branch -----
    onError(''); // clear any previous error message
    try {
      // Bail out early with a friendly message on unsupported browsers.
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        throw new Error('This browser does not support microphone recording. You can type your answer instead.');
      }

      // Ask for mic access; throws (e.g. NotAllowedError) if the user denies it.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);

      chunksRef.current = [];

      // Buffer every chunk of encoded audio produced while recording.
      recorder.ondataavailable = event => {
        if (event.data?.size) chunksRef.current.push(event.data);
      };

      // Recording-level failure: release the mic and reset state.
      recorder.onerror = () => {
        stream.getTracks().forEach(track => track.stop());
        setListening(false);
        onError('Recording failed. You can type your answer instead.');
      };

      // `onstop` fires after stop(): package the audio and transcribe it.
      recorder.onstop = async () => {
        // Release the microphone as soon as capture ends.
        stream.getTracks().forEach(track => track.stop());
        setListening(false);

        // Assemble the chunks into a single Blob; pick a sane file extension.
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        chunksRef.current = [];
        if (!blob.size) { onError('No audio was captured. Check your microphone and try again.'); return; }
        const ext = blob.type.includes('ogg') ? 'ogg'
          : blob.type.includes('mp4') ? 'm4a'
            : blob.type.includes('wav') ? 'wav'
              : 'webm';

        // Upload as multipart form data; the API reads field `audio`.
        const form = new FormData();
        form.append('audio', blob, `interview-answer.${ext}`);
        form.append('language', language);

        onBusy(true);
        try {
          const data = await request('/interview/transcribe', { method: 'POST', body: form });
          onTranscript(data.transcript);
        } catch (error) {
          onError(error.message);
        } finally {
          onBusy(false);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setListening(true);
    } catch (error) {
      // getUserMedia / MediaRecorder construction failures land here.
      setListening(false);
      onError(
        error.name === 'NotAllowedError'
          ? 'Allow microphone access in your browser, then try again.'
          : error.message || 'Could not access the microphone. You can type your answer instead.'
      );
    }
  }, [language, listening]);

  return { listening, toggleRecording, discard };
}
