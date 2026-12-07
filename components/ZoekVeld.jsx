'use client';

import { zoekPast, MIN_KEUZES } from './zoekkeuzelijst';

export { zoekPast, MIN_KEUZES };

// Zoekveld bovenaan een eigen uitklaplijst (lagen, fasen …), zelfde look als de zoeklijst van een gewone keuzelijst.
// Enter kiest de eerste treffer (onEnter), Escape wist eerst de zoekterm.
export function ZoekVeld({ waarde, onChange, label = 'Zoeken', onEnter, autoFocus = true }) {
  return (
    <label className="tz-zoekveld" onClick={(e) => e.stopPropagation()}>
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M10.5 10.5l3.6 3.6" stroke="currentColor" strokeWidth="1.6" fill="none" /></svg>
      <input type="text" value={waarde} placeholder="Zoeken" aria-label={label} autoComplete="off" spellCheck={false} autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation(); // geen sneltoetsen van de kaart terwijl je zoekt
          if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); }
          if (e.key === 'Escape' && waarde) { e.preventDefault(); e.nativeEvent.stopImmediatePropagation(); onChange(''); }
        }} />
    </label>
  );
}
