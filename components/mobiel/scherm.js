'use client';

// Een eigen scherm bovenop de app (nieuwe to-do, foto, tekenen): de terugknop van de gsm sluit het.
// Schermen kunnen op elkaar liggen (foto → tekenen): elk scherm kent zijn niveau en sluit enkel als de
// geschiedenis onder dat niveau zakt.
import { useCallback, useEffect, useRef } from 'react';

export function useEigenScherm(onSluit) {
  const sluitRef = useRef(onSluit); sluitRef.current = onSluit;
  const open = useRef(false);
  useEffect(() => {
    const niveau = (Number(history.state?.eigenScherm) || 0) + 1;
    history.pushState({ ...(history.state || {}), eigenScherm: niveau }, ''); open.current = true;
    const terug = (e) => {
      if (!open.current || (Number(e.state?.eigenScherm) || 0) >= niveau) return;
      open.current = false; sluitRef.current();
    };
    window.addEventListener('popstate', terug);
    return () => window.removeEventListener('popstate', terug);
  }, []);
  // Sluiten met een knop: de stap in de geschiedenis terugnemen (dat sluit via popstate).
  const sluit = useCallback(() => { if (open.current) history.back(); else sluitRef.current(); }, []);
  // Na bewaren: de stap terugnemen zonder onSluit nog eens te roepen.
  const weg = useCallback(() => { if (open.current) { open.current = false; history.back(); } }, []);
  return { sluit, weg };
}
