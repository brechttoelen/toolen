'use client';

import { Icoon } from '../maps/iconen';
// Op een deellink van een persoon (lokale ploeg, zonder login): zijn taken per dag, boven de kaart.
// De ploeg kan een taak klaar melden; vandaag staat bovenaan.
import { useCallback, useEffect, useState } from 'react';
import { sb } from '../maps/db';
import { dagNaam, uurKort, canoniek, sleutel, volgorde, datumVan, isoDag } from './dagen';
import './fiche.css';

const S = {
  tekst: '#1d1d1b', zacht: '#5c5c5c', lijn: '#f0f0f0', oranje: '#d94b06', groen: '#2f6b2a', hoek: '0 12px 0 12px',
};

export default function DeelTaken({ token }) {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(true);
  const [bezig, setBezig] = useState(null);
  const laad = useCallback(() => sb().schema('maps').rpc('deel_link_taken', { p_token: token }).then(({ data }) => setD(data || null)), [token]);
  useEffect(() => { laad(); }, [laad]);
  if (!d || !d.persoon) return null;
  const plan = { wedstrijd_van: d.wedstrijd_van, wedstrijd_tot: d.wedstrijd_tot };
  const vandaag = isoDag(new Date());
  const per = new Map();
  for (const t of d.taken || []) { const c = canoniek(plan, t.anker, t.dag); const k = sleutel(c.anker, c.dag); (per.get(k) || per.set(k, { ...c, taken: [] }).get(k)).taken.push(t); }
  const dagen = [...per.values()].sort((a, b) => volgorde(plan, a, b)).map((x) => { const dt = datumVan(plan, x.anker, x.dag); return { ...x, iso: dt ? isoDag(dt) : null }; });
  // Voorbije dagen achteraan, vandaag en wat komt eerst.
  const lijst = [...dagen.filter((x) => !x.iso || x.iso >= vandaag), ...dagen.filter((x) => x.iso && x.iso < vandaag)];
  const zet = async (t) => {
    if (!t.id) return;
    const nieuw = t.status === 'klaar' ? 'open' : 'klaar';
    setBezig(t.id);
    setD((x) => ({ ...x, taken: x.taken.map((y) => (y.id === t.id ? { ...y, status: nieuw } : y)) }));
    const r = await sb().schema('maps').rpc('deel_link_taakdag_status', { p_token: token, p_id: t.id, p_status: nieuw });
    setBezig(null);
    if (r.error || r.data === false) laad();
  };
  const openTaken = (d.taken || []).filter((t) => t.status !== 'klaar').length;
  return (
    <aside style={{ position: 'fixed', right: 12, top: 64, zIndex: 30, width: 'min(380px, calc(100vw - 24px))', maxHeight: 'calc(100vh - 140px)', overflow: 'auto', background: '#fff', borderRadius: S.hoek, boxShadow: '0 8px 28px rgba(0,0,0,.16)', fontFamily: 'var(--font-sans)', fontSize: 14.5, color: S.tekst }} aria-label="Taken">
      <button onClick={() => setOpen(!open)} aria-expanded={open} style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', width: '100%', display: 'flex', gap: 10, alignItems: 'center', padding: '12px 16px', borderBottom: open ? '1px solid #e5e5e5' : 0 }}>
        <span style={{ width: 10, height: 10, borderRadius: '0 3px 0 3px', background: S.oranje, flex: 'none' }} />
        <span style={{ flex: 1, minWidth: 0 }}><b style={{ fontWeight: 500, fontSize: 16 }}>Taken van {d.persoon}</b>{d.rol && <span style={{ display: 'block', fontSize: 13, color: S.zacht }}>{d.rol}</span>}</span>
        <span style={{ fontSize: 13, color: S.zacht }}>{openTaken} open · {open ? 'verbergen' : 'tonen'}</span>
      </button>
      {open && <div style={{ padding: '4px 16px 12px' }}>
        {!lijst.length && <p style={{ color: S.zacht }}>Nog geen taken.</p>}
        {lijst.map((x) => (
          <div key={sleutel(x.anker, x.dag)} style={{ padding: '8px 0 4px', opacity: x.iso && x.iso < vandaag ? 0.6 : 1 }}>
            <div style={{ fontSize: 13, letterSpacing: '.3px', textTransform: 'uppercase', color: x.iso === vandaag ? S.oranje : S.zacht, margin: '4px 0' }}>{x.iso === vandaag ? 'Vandaag · ' : ''}{dagNaam(plan, x.anker, x.dag)}</div>
            {x.taken.map((t, i) => {
              const klaar = t.status === 'klaar';
              return (
                <div key={t.id || i} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '8px 0', borderTop: `1px solid ${S.lijn}` }}>
                  <span style={{ width: 44, fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: S.zacht, flex: 'none' }}>{uurKort(t.uur_van) || '–'}</span>
                  <span style={{ flex: 1, minWidth: 0 }}><span style={{ fontWeight: 500, textDecoration: klaar ? 'line-through' : 'none', color: klaar ? S.zacht : S.tekst }}>{t.titel}</span>
                    {(t.waar || t.info) && <span style={{ display: 'block', fontSize: 13, color: S.zacht }}>{[t.waar, t.info].filter(Boolean).join(' · ')}</span>}</span>
                  {t.id && <button type="button" onClick={() => zet(t)} disabled={bezig === t.id} aria-pressed={klaar} aria-label={klaar ? `${t.titel}: terug openzetten` : `${t.titel}: klaar melden`}
                    style={{ flex: 'none', height: 40, padding: '0 12px', border: klaar ? 0 : '1.5px solid #c9c9c9', borderRadius: 20, background: klaar ? S.groen : '#fff', color: klaar ? '#fff' : S.tekst, fontSize: 13.5, cursor: 'pointer' }}>{klaar ? <><Icoon naam="vink" maat={12} /> </> : null}Klaar</button>}
                </div>
              );
            })}
          </div>
        ))}
      </div>}
    </aside>
  );
}
