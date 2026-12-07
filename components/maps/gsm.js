'use client';
// Smal scherm (gsm): eigen opbouw van de schermen in plaats van een platgedrukte tabel.
import { useEffect, useState } from 'react';

export function useGsm(grens = 760) {
  const [gsm, setGsm] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(`(max-width: ${grens}px)`);
    const op = () => setGsm(m.matches);
    op(); m.addEventListener('change', op);
    return () => m.removeEventListener('change', op);
  }, [grens]);
  return gsm;
}
