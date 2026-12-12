import { useEffect, useState } from 'react';

export function useGuide() {
  const [guide, setGuide] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), 28_000);
    setLoading(true);
    setError('');
    async function load() {
      try {
        const response = await fetch('/api/guide', { cache: 'no-store', signal: controller.signal });
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload.channels)) throw new Error('EPG nicht verfügbar');
        if (!controller.signal.aborted) setGuide(payload);
      } catch {
        if (controller.signal.reason !== 'cleanup') setError('Das TV-Programm konnte nicht geladen werden.');
      } finally {
        clearTimeout(timeout);
        if (controller.signal.reason !== 'cleanup') setLoading(false);
      }
    }
    load();
    return () => {
      clearTimeout(timeout);
      controller.abort('cleanup');
    };
  }, [request]);
  return { guide, error, loading, refresh: () => setRequest(value => value + 1) };
}
