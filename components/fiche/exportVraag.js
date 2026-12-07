'use client';
// Vanuit Delen en exporteren: ?export=<soort> in de adresbalk start die export eenmaal, zodra de tab er staat.
import { useEffect, useRef } from 'react';
import { zetUrl } from '../urlStaat';

export function useExportVraag(acties) {
  const ref = useRef(acties); ref.current = acties;
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const k = new URLSearchParams(window.location.search).get('export'); if (!k) return undefined;
    zetUrl({ export: null }, { vervang: true });
    const doe = ref.current?.[k]; if (!doe) return undefined;
    const t = setTimeout(() => { Promise.resolve(doe()).catch(() => {}); }, 50);
    return () => clearTimeout(t);
  }, []);
}
