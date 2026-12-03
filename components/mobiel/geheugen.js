'use client';

// Waar je was in de gsm-app: scrollpositie per scherm, ook na het sluiten van de app (localStorage).
// Een tik op het actieve tabblad stuurt 'mb-boven': dan schuift het scherm rustig naar boven.
import { useEffect, useRef } from 'react';

const SLEUTEL = 'fm-mob-scroll';
const MAX = 60;
const lees = () => { try { return JSON.parse(localStorage.getItem(SLEUTEL) || '{}') || {}; } catch { return {}; } };
const schrijf = (m) => { try { localStorage.setItem(SLEUTEL, JSON.stringify(m)); } catch { /* vol */ } };

/** Ref voor het scrollende element. `klaar`: pas herstellen als de inhoud er is. */
export function useScrollGeheugen(sleutel, klaar = true) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !sleutel || !klaar) return undefined;
    const doel = Number(lees()[sleutel]) || 0;
    let stop = false; let n = 0;
    // Wachten tot de inhoud hoog genoeg is (afbeeldingen, lijsten die nog laden), maar nooit langer dan ~1,5 s.
    const probeer = () => {
      if (stop) return;
      if (el.scrollHeight - el.clientHeight >= doel - 2 || n > 90) { el.scrollTop = doel; return; }
      n += 1; requestAnimationFrame(probeer);
    };
    if (doel) probeer();
    const ophouden = () => { stop = true; };
    let t = null;
    const bewaar = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const m = lees(); delete m[sleutel]; m[sleutel] = Math.round(el.scrollTop);
        const k = Object.keys(m); if (k.length > MAX) for (const x of k.slice(0, k.length - MAX)) delete m[x];
        schrijf(m);
      }, 150);
    };
    const boven = () => { stop = true; el.scrollTo({ top: 0, behavior: 'smooth' }); };
    el.addEventListener('touchstart', ophouden, { passive: true });
    el.addEventListener('wheel', ophouden, { passive: true });
    el.addEventListener('scroll', bewaar, { passive: true });
    window.addEventListener('mb-boven', boven);
    return () => {
      stop = true; clearTimeout(t);
      el.removeEventListener('touchstart', ophouden); el.removeEventListener('wheel', ophouden);
      el.removeEventListener('scroll', bewaar); window.removeEventListener('mb-boven', boven);
    };
  }, [sleutel, klaar]);
  return ref;
}
