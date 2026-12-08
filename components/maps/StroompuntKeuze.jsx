'use client';

// In het eigenschappenpaneel van de kaart: bij welk stroompunt uit de fiche dit item hoort. Een bron (generator,
// generatorplek) wordt het stroompunt zelf; een kast of verbruiker kan er rechtstreeks aan hangen, of volgt de bron
// die hem voedt. Zo kan een stroompunt eerst in de fiche bestaan en later zijn plaats op de kaart krijgen.
import { useCallback, useEffect, useState } from 'react';
import { maps } from './db';

export default function StroompuntKeuze({ item, rol, ro, onZet }) {
  const [punten, setPunten] = useState(null);
  const laad = useCallback(async () => {
    if (!item.plan_id) { setPunten([]); return; }
    const r = await maps().from('stroompunten').select('id, code, naam, item_id, vast_id, volgorde').eq('plan_id', item.plan_id).order('volgorde');
    setPunten(r.error ? [] : r.data || []);
  }, [item.plan_id]);
  useEffect(() => { laad(); }, [laad]);
  if (!punten || !['bron', 'kast', 'verbruiker'].includes(rol)) return null;
  const naam = (p) => `${p.code ? `${p.code} · ` : ''}${p.naam}`;

  if (rol === 'bron') {
    const eigen = punten.find((p) => p.item_id === item.id) || null;
    if (ro && !eigen) return null;
    const kies = async (v) => {
      if (eigen && eigen.id !== v) await maps().from('stroompunten').update({ item_id: null }).eq('id', eigen.id);
      if (v === 'nieuw') {
        const bezet = new Set(punten.map((p) => (p.code || '').toUpperCase()));
        let code = ''; for (let i = 0; i < 26; i++) { const c = String.fromCharCode(65 + i); if (!bezet.has(c)) { code = c; break; } }
        await maps().from('stroompunten').insert({ plan_id: item.plan_id, naam: item.naam || 'Stroompunt', code, soort: 'opwekking', item_id: item.id, kva: Number(item.velden?.stroom?.kva) || null, volgorde: punten.length ? Math.max(...punten.map((p) => p.volgorde)) + 1 : 0 });
      } else if (v) await maps().from('stroompunten').update({ item_id: item.id, vast_id: null }).eq('id', v);
      laad();
    };
    return (
      <label className="fm-veld">Stroompunt in de fiche
        <select value={eigen?.id || ''} disabled={ro} onChange={(e) => kies(e.target.value)}>
          <option value="">Geen stroompunt</option>
          {punten.filter((p) => p.id === eigen?.id || (!p.item_id && !p.vast_id)).map((p) => <option key={p.id} value={p.id}>{naam(p)}</option>)}
          {!eigen && <option value="nieuw">Nieuw stroompunt van deze bron</option>}
        </select>
      </label>
    );
  }
  if (!punten.length || (ro && !item.velden?.stroom?.stroompunt)) return null;
  const gekozen = item.velden?.stroom?.stroompunt || '';
  return (
    <label className="fm-veld">Stroompunt in de fiche
      <select value={punten.some((p) => p.id === gekozen) ? gekozen : ''} disabled={ro} onChange={(e) => onZet({ stroompunt: e.target.value || null })}>
        <option value="">Volgt de bron die dit voedt</option>
        {punten.map((p) => <option key={p.id} value={p.id}>{naam(p)}</option>)}
      </select>
    </label>
  );
}
