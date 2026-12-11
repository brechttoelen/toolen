// Een periode van–tot: zet één kant, de andere schuift mee zodat van nooit na tot komt (en omgekeerd).
// Werkt voor 'YYYY-MM-DD' en 'YYYY-MM-DDTHH:MM' (zelfde soort aan beide kanten).
// vul: een lege andere kant meteen invullen met dezelfde waarde (voor een periode met begin en einde).
export function vanTot(van, tot, kant, waarde, { vul = false } = {}) {
  const v = kant === 'van' ? (waarde || '') : (van || '');
  const t = kant === 'tot' ? (waarde || '') : (tot || '');
  if (!waarde) return { van: v || null, tot: t || null };
  if (kant === 'van') {
    if (t && t < v) return { van: v, tot: v.length === t.length ? v : t.length > v.length ? `${v}${t.slice(v.length)}` : v.slice(0, t.length) };
    if (!t && vul) return { van: v, tot: v };
  } else {
    if (v && t < v) return { van: v.length === t.length ? t : t.slice(0, v.length), tot: t };
    if (!v && vul) return { van: t, tot: t };
  }
  return { van: v || null, tot: t || null };
}

// De min-waarde voor een tot-veld: een datumkiezer opent dan bij de van-datum.
export const minVoor = (van, soort = 'date') => (van ? (soort === 'date' ? String(van).slice(0, 10) : String(van).slice(0, 16)) : undefined);
