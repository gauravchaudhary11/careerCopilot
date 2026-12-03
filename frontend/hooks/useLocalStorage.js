import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Event name used to keep multiple useLocalStorage instances (same tab,
 * same key) in sync. The native `storage` event only fires across tabs,
 * so we dispatch this custom event for same-tab listeners.
 */
const SAME_TAB_EVENT = 'useLocalStorage:change';

/**
 * useLocalStorage
 * ---------------
 * A drop-in replacement for `useState` that persists state to
 * `window.localStorage` under `key`.
 *
 * - Value is serialized with `JSON.stringify` and read back with
 *   `JSON.parse`. Note: values previously stored as raw (non-JSON)
 *   strings cannot be parsed and fall back to `initialValue`.
 * - Reads/writes are wrapped in try/catch so a full, disabled, or
 *   corrupted storage never crashes the component; a console warning
 *   is emitted instead.
 * - Safe to render server-side / before hydration: when `window` is
 *   unavailable, `initialValue` is used and nothing is written.
 * - Stays in sync across tabs (native `storage` event) and across
 *   multiple hook instances in the same tab (custom event).
 *
 * @template T
 * @param {string} key
 *   localStorage key, e.g. 'careerTheme'. The app already uses
 *   'careerToken' and 'careerTheme' keys.
 * @param {T | (() => T)} initialValue
 *   Value used when nothing valid is stored for `key`. A function is
 *   treated as a lazy initializer (called once).
 *
 * @returns {[T, (value: T | ((current: T) => T)) => void, () => void]}
 *   [storedValue, setValue, removeValue]
 *   - `setValue` accepts a value or a functional updater, exactly like
 *     React's `setState`, and persists the result.
 *   - `removeValue` deletes the key and resets state to `initialValue`.
 *
 * @example
 * const [theme, setTheme] = useLocalStorage('careerTheme', 'light');
 * // setTheme('dark');                 // persist 'dark'
 * // setTheme(t => t === 'light' ? 'dark' : 'light'); // functional update
 */
export default function useLocalStorage(key, initialValue) {
  // Remember the caller's initial value without re-reading it every render.
  const initialRef = useRef(initialValue);
  initialRef.current = initialValue;

  /** Resolve the (possibly lazy) initial value. */
  const resolveInitial = useCallback(() => {
    return typeof initialRef.current === 'function' ? initialRef.current() : initialRef.current;
  }, []);

  /** Read and parse the stored value; fall back to the initial value. */
  const readStored = useCallback(() => {
    if (typeof window === 'undefined') return resolveInitial(); // SSR / non-browser
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? resolveInitial() : JSON.parse(raw);
    } catch (error) {
      // Corrupted JSON or storage unavailable (e.g. privacy mode).
      console.warn(`useLocalStorage: unable to read "${key}"`, error);
      return resolveInitial();
    }
  }, [key, resolveInitial]);

  // Lazily initialize state from storage once (and re-read on key change below).
  const [storedValue, setStoredValue] = useState(readStored);

  /**
   * setValue(value | updater)
   * Update state AND persist to localStorage, then notify other listeners.
   */
  const setValue = useCallback((value) => {
    setStoredValue((current) => {
      // Support React-style functional updates: setValue(curr => ...).
      const next = typeof value === 'function' ? value(current) : value;
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
        // Native `storage` events don't fire in this tab; emit our own.
        window.dispatchEvent(new CustomEvent(SAME_TAB_EVENT, { detail: { key, value: next } }));
      } catch (error) {
        // Quota exceeded / storage disabled: keep in-memory state anyway.
        console.warn(`useLocalStorage: unable to write "${key}"`, error);
      }
      return next;
    });
  }, [key]);

  /**
   * removeValue()
   * Delete the key from localStorage, reset state to `initialValue`,
   * and notify other listeners.
   */
  const removeValue = useCallback(() => {
    try {
      window.localStorage.removeItem(key);
      window.dispatchEvent(new CustomEvent(SAME_TAB_EVENT, { detail: { key, value: resolveInitial() } }));
    } catch (error) {
      console.warn(`useLocalStorage: unable to remove "${key}"`, error);
    }
    setStoredValue(resolveInitial());
  }, [key, resolveInitial]);

  // If `key` changes, re-read storage for the new key.
  useEffect(() => {
    setStoredValue(readStored());
  }, [key, readStored]);

  // Keep in sync with changes from other tabs and other hook instances.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    /** Native event: another tab changed this key. */
    const handleStorage = (event) => {
      if (event.key !== key) return; // ignore other keys
      if (event.newValue === null) { setStoredValue(resolveInitial()); return; } // key removed
      try { setStoredValue(JSON.parse(event.newValue)); }
      catch { setStoredValue(resolveInitial()); }
    };

    /** Custom event: another instance in THIS tab changed this key. */
    const handleSameTab = (event) => {
      if (event.detail?.key !== key) return;
      setStoredValue(event.detail.value);
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(SAME_TAB_EVENT, handleSameTab);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(SAME_TAB_EVENT, handleSameTab);
    };
  }, [key, resolveInitial]);

  return [storedValue, setValue, removeValue];
}
