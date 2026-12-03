import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from '../api/client.js';

/**
 * useRequest
 * ----------
 * React hook that performs an API call through `request()` from
 * `frontend/api/client.js` (which adds the `VITE_API_URL` base,
 * `Content-Type`, auth `Authorization: Bearer` header from localStorage
 * 'careerToken', and rejects on non-2xx) and tracks its lifecycle.
 *
 * Replaces the hand-rolled `request(...).then(...).catch(...).finally(...)`
 * plus manual `let current = true` race protection used throughout App.jsx
 * (e.g. `/me`, `/dashboard`, `/roadmap`, `/roadmap/generate`).
 *
 * Stale responses are discarded: if a newer request has started, or the
 * component has unmounted, earlier results never overwrite state.
 *
 * @param {string} path
 *   API path relative to the client base, e.g. '/dashboard' or '/roadmap'.
 * @param {object} [options]
 * @param {string} [options.method='GET']        HTTP method ('GET', 'POST', ...).
 * @param {BodyInit|string|object} [options.body] Request body. Strings/FormData
 *   are sent as-is; plain objects should be `JSON.stringify`ed by the caller
 *   (matching `request`'s contract). Used for a stable effect dependency key.
 * @param {HeadersInit} [options.headers]        Extra headers merged by `request`.
 * @param {boolean} [options.enabled=true]       When false, no request fires
 *   (e.g. `enabled: Boolean(token)`); `reload()` can still trigger one.
 *
 * @returns {{
 *   data: any,                 // response payload, or null before success
 *   error: Error|null,         // rejected error (`error.message`, plus any
 *                              //   extra fields the API attached), or null
 *   loading: boolean,          // true while a request is in flight
 *   reload: () => Promise<void>, // re-run the request manually
 * }}
 *
 * @example
 * // Conditional fetch with automatic loading/error state:
 * const { data: dashboard, error, loading, reload } =
 *   useRequest('/dashboard', { enabled: Boolean(token) });
 *
 * @example
 * // POST on mount:
 * const { data } = useRequest('/roadmap/generate', {
 *   method: 'POST',
 *   body: JSON.stringify({ targetRole }),
 * });
 */
export default function useRequest(path, { method = 'GET', body, headers, enabled = true } = {}) {
  const [data, setData] = useState(null);      // last successful payload
  const [error, setError] = useState(null);    // last error, cleared on new attempt
  const [loading, setLoading] = useState(false); // in-flight indicator

  // Monotonic request id: only the most recent request may update state.
  const requestIdRef = useRef(0);
  // Avoid setState after unmount.
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);

  // Stabilize `body` for dependency comparison: recreating an equal object
  // every render must not retrigger the request. `bodyKey` is a primitive.
  const bodyKey = body === undefined || body === null
    ? body
    : typeof body === 'string'
      ? body
      : safeStringify(body);

  /**
   * fetchData()
   * Fire the request; guard against out-of-order responses and unmount.
   * Exposed publicly as `reload`.
   */
  const fetchData = useCallback(async () => {
    const id = ++requestIdRef.current; // invalidates any in-flight request

    setLoading(true);
    setError(null);
    try {
      const result = await request(path, { method, body, headers });
      if (!mountedRef.current || id !== requestIdRef.current) return; // stale/unmounted
      setData(result);
    } catch (e) {
      if (!mountedRef.current || id !== requestIdRef.current) return; // stale/unmounted
      setError(e);
      // Note: `data` keeps its previous value; callers can check `error`.
    } finally {
      if (mountedRef.current && id === requestIdRef.current) setLoading(false);
    }
    // `bodyKey` stands in for `body`; `headers` is expected to be stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, method, bodyKey]);

  // Auto-fetch on mount and whenever (path, method, bodyKey, enabled) changes.
  useEffect(() => {
    if (!enabled) return undefined; // e.g. no token yet
    fetchData();
    return undefined; // in-flight responses are ignored via requestIdRef
  }, [enabled, fetchData]);

  return { data, error, loading, reload: fetchData };
}

/**
 * JSON.stringify that never throws (e.g. on circular structures);
 * used only to build a stable dependency key, not for the request body.
 */
function safeStringify(value) {
  try { return JSON.stringify(value); } catch { return String(value); }
}
