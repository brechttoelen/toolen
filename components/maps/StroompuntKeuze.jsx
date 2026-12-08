'use client';

// In het eigenschappenpaneel van de kaart: bij welk stroompunt uit de fiche dit item hoort. Een bron (generator,
// generatorplek) wordt het stroompunt zelf; een kast of verbruiker kan er rechtstreeks aan hangen, of volgt de bron
// die hem voedt. Zo kan een stroompunt eerst in de fiche bestaan en later zijn plaats op de kaart krijgen.
import { useCallback, useEffect, useState } from 'react';
import { maps } from './db';
import { DagKiezer } from '../fiche/gedeeld';
import { datumVan, vanDatum, leesUur } from '../fiche/dagen';
import { isStroomVa, alsStroomItem, vaUuid } from './vasteAansluitingen';

const nieuwId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));

export default function StroompuntKeuze({ item, rol, ro, onZet, vast = [] }) {
  const [punten, setPunten] = useState(null);
  const [plan, setPlan] = useState(null);
  const laad = useCallback(async () => {
    if (!item.plan_id) { setPunten([]); return; }
    const r = await maps().from('stroompunten').select('id, code, naam, item_id, vast_id, volgorde').eq('plan_id', item.plan_id).order('volgorde');
    setPunten(r.error ? [] : r.data || []);
    if (rol === 'verbruiker') { const p = await maps().from('plannen').select('*').eq('id', item.plan_id).maybeSingle(); setPlan(p.data || null); }
  }, [item.plan_id, rol]);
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
      } else if (v) await maps().from('stroompunten').update({ item_id: item.id }).eq('id', v);
      laad();
    };
    // Hybride: een vaste aansluiting naast deze bron in hetzelfde stroompunt.
    // Hoort ze al bij een ander stroompunt, dan verhuist ze naar dit (dat andere punt blijft bestaan, zonder bron).
    const bijPunt = (v) => punten.find((p) => p.id !== eigen?.id && p.vast_id === vaUuid(v.id)) || null;
    const vasten = vast.filter(isStroomVa).map(alsStroomItem);
    const zetVast = async (v) => {
      const ander = v ? punten.find((p) => p.id !== eigen.id && p.vast_id === vaUuid(v)) : null;
      if (ander) await maps().from('stroompunten').update({ vast_id: null }).eq('id', ander.id);
      await maps().from('stroompunten').update({ vast_id: v ? vaUuid(v) : null }).eq('id', eigen.id); laad();
    };
    return (<>
      <label className="fm-veld">Stroompunt in de fiche
        <select value={eigen?.id || ''} disabled={ro} onChange={(e) => kies(e.target.value)}>
          <option value="">Geen stroompunt</option>
          {punten.filter((p) => p.id === eigen?.id || !p.item_id).map((p) => <option key={p.id} value={p.id}>{naam(p)}</option>)}
          {!eigen && <option value="nieuw">Nieuw stroompunt van deze bron</option>}
        </select>
      </label>
      {eigen && (vasten.length > 0 || eigen.vast_id) && (
        <label className="fm-veld">Vaste aansluiting erbij
          <select value={eigen.vast_id ? `va:${eigen.vast_id}` : ''} disabled={ro} onChange={(e) => zetVast(e.target.value)}>
            <option value="">Geen</option>
            {eigen.vast_id && !vasten.some((v) => vaUuid(v.id) === eigen.vast_id) && <option value={`va:${eigen.vast_id}`}>Niet meer in het register</option>}
            {vasten.map((v) => <option key={v.id} value={v.id}>{v.naam}{v.vast?.max_ampere ? ` · ${v.vast.max_ampere} A` : ''}{bijPunt(v) ? ` · nu bij ${bijPunt(v).code || bijPunt(v).naam}` : ''}</option>)}
          </select>
        </label>
      )}
    </>);
  }
  if (!punten.length || (ro && !item.velden?.stroom?.stroompunt)) return null;
  const gekozen = item.velden?.stroom?.stroompunt || '';
  // Eigen uren van een verbruiker: lijnen met datum, start en einde. Leeg = volgt het stroompunt.
  const uren = Array.isArray(item.velden?.stroom?.uren) ? item.velden.stroom.uren : [];
  const zetUren = (l) => onZet({ uren: l.length ? l : null });
  const erbij = () => {
    const laatste = uren[uren.length - 1]; let d = { anker: 'start', dag: 0 };
    if (laatste) { const dt = datumVan(plan, laatste.anker, laatste.dag); d = dt ? vanDatum(plan, new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1)) : { anker: laatste.anker, dag: (Number(laatste.dag) || 0) + 1 }; }
    zetUren([...uren, { id: nieuwId(), anker: d.anker, dag: d.dag, van: laatste?.van || '', tot: laatste?.tot || '' }]);
  };
  const uur = (l, k, label) => <input key={`${l.id}${k}${l[k]}`} defaultValue={l[k] || ''} disabled={ro} aria-label={label} placeholder="–" onBlur={(e) => { const v = e.target.value.trim(); const u = v === '' ? '' : leesUur(v); if (u == null) { e.target.value = l[k] || ''; return; } if (u !== (l[k] || '')) zetUren(uren.map((x) => (x.id === l.id ? { ...x, [k]: u } : x))); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
  return (
    <>
      <label className="fm-veld">Stroompunt in de fiche
        <select value={punten.some((p) => p.id === gekozen) ? gekozen : ''} disabled={ro} onChange={(e) => onZet({ stroompunt: e.target.value || null })}>
          <option value="">Volgt de bron die dit voedt</option>
          {punten.map((p) => <option key={p.id} value={p.id}>{naam(p)}</option>)}
        </select>
      </label>
      {rol === 'verbruiker' && plan && (uren.length > 0 || !ro) && (
        <div className="fm-veld fm-sturen">Eigen uren
          {uren.map((l) => (
            <div key={l.id} className="fm-stuur">
              <DagKiezer plan={plan} anker={l.anker} dag={l.dag} uit={ro} metLabel={false} label="Datum" onChange={(v) => v && zetUren(uren.map((x) => (x.id === l.id ? { ...x, anker: v.anker, dag: v.dag } : x)))} />
              {uur(l, 'van', 'Start')}{uur(l, 'tot', 'Einde')}
              {!ro && <button type="button" className="fm-x" aria-label="Lijn weghalen" onClick={() => zetUren(uren.filter((x) => x.id !== l.id))}>×</button>}
            </div>
          ))}
          {!uren.length && <span className="fm-sub">Volgt het stroompunt</span>}
          {!ro && <button type="button" className="fm-knop klein" style={{ alignSelf: 'flex-start' }} onClick={erbij}>+ Lijn</button>}
        </div>
      )}
    </>
  );
}
