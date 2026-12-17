'use client';

// Wie mag in een plan: iedereen van de organisatie (volgens zijn rol), enkel de maker, of gekozen mensen met per
// persoon bewerken of bekijken. Beheerders van de organisatie zien elk plan. Een lezer kan hoogstens bekijken.
// Gebruikt bij een nieuw plan (nog zonder id) en in de instellingen van een plan.
import { useEffect, useMemo, useState } from 'react';
import { maps } from './db';
import { Icoon } from './iconen';
import Info from './info';

export const TOEGANG = [['iedereen', 'Iedereen'], ['ik', 'Enkel ik'], ['gekozen', 'Gekozen mensen']];
const ROLNAAM = { eigenaar: 'Eigenaar', beheerder: 'Beheerder', bewerker: 'Bewerker', lezer: 'Lezer' };
const BEHEER = new Set(['eigenaar', 'beheerder']);

export function useCollegas(organisatieId) {
  const [lijst, setLijst] = useState(null);
  useEffect(() => {
    if (!organisatieId) return;
    maps().rpc('org_collegas', { p_org: organisatieId }).then(({ data }) => setLijst(data || []));
  }, [organisatieId]);
  return lijst;
}

// toegang: 'iedereen' | 'ik' | 'gekozen'; leden: [{ user_id, recht }]; makerId: wie het plan maakte (staat altijd vast).
export default function PlanToegang({ organisatieId, toegang, leden, makerId, makerNaam = '', uit = false, onToegang, onLeden }) {
  const collegas = useCollegas(organisatieId);
  const [zoek, setZoek] = useState('');
  const per = useMemo(() => new Map((collegas || []).map((c) => [c.user_id, c])), [collegas]);
  const ids = new Set(leden.map((l) => l.user_id));
  const kandidaten = (collegas || []).filter((c) => c.user_id !== makerId && !ids.has(c.user_id) && !BEHEER.has(c.rol)
    && (!zoek.trim() || c.naam.toLowerCase().includes(zoek.trim().toLowerCase()))).slice(0, 8);
  const voeg = (c) => { onLeden([...leden, { user_id: c.user_id, recht: c.rol === 'lezer' ? 'bekijken' : 'bewerken' }]); setZoek(''); };
  const zet = (id, recht) => onLeden(leden.map((l) => (l.user_id === id ? { ...l, recht } : l)));
  const weg = (id) => onLeden(leden.filter((l) => l.user_id !== id));
  const beheerders = (collegas || []).filter((c) => BEHEER.has(c.rol) && c.user_id !== makerId).length;

  return (
    <div className="fm-toegang">
      <span className="fm-toegang-k">Wie mag erin <Info>Iedereen: iedereen van de organisatie, met zijn eigen rol. Enkel ik: enkel jij. Gekozen mensen: jij en wie je kiest, met bewerken of bekijken. Beheerders van de organisatie zien elk plan. Deellinks blijven werken.</Info></span>
      <div className="fm-toegang-seg" role="group" aria-label="Wie mag erin">
        {TOEGANG.map(([k, n]) => <button key={k} type="button" className={toegang === k ? 'aan' : ''} aria-pressed={toegang === k} disabled={uit} onClick={() => onToegang(k)}>{n}</button>)}
      </div>
      {toegang === 'iedereen' && <p className="fm-sub">Iedereen van de organisatie, met zijn eigen rol (bewerken of bekijken).</p>}
      {toegang === 'ik' && <p className="fm-sub">Enkel {makerNaam ? makerNaam : 'de maker'}{beheerders ? ' en de beheerders' : ''} zien dit plan.</p>}
      {toegang === 'gekozen' && (<>
        {!uit && (
          <label className="fm-veld">Iemand toevoegen
            <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Naam van een collega" />
          </label>
        )}
        {!uit && zoek.trim() && (
          <div className="fm-toegang-kies">
            {kandidaten.length ? kandidaten.map((c) => <button key={c.user_id} type="button" onClick={() => voeg(c)}><b>{c.naam}</b><small>{ROLNAAM[c.rol] || c.rol}</small></button>)
              : <span className="fm-sub">Geen collega gevonden.</span>}
          </div>
        )}
        <div className="fm-toegang-lijst">
          <div className="fm-toegang-rij"><div><b>{makerNaam || per.get(makerId)?.naam || 'Maker'}</b><small>Maker van het plan</small></div><span className="fm-toegang-vast">Bewerken</span></div>
          {leden.map((l) => {
            const c = per.get(l.user_id); const lezer = c?.rol === 'lezer';
            return (
              <div key={l.user_id} className="fm-toegang-rij">
                <div><b>{c?.naam || 'Collega'}</b><small>{ROLNAAM[c?.rol] || ''}{lezer ? ' · kan enkel bekijken' : ''}</small></div>
                <div className="fm-toegang-seg klein" role="group" aria-label={`Recht van ${c?.naam || 'collega'}`}>
                  <button type="button" className={l.recht === 'bewerken' ? 'aan' : ''} disabled={uit || lezer} onClick={() => zet(l.user_id, 'bewerken')}>Bewerken</button>
                  <button type="button" className={l.recht === 'bekijken' ? 'aan' : ''} disabled={uit} onClick={() => zet(l.user_id, 'bekijken')}>Bekijken</button>
                </div>
                {!uit && <button type="button" className="fm-toegang-weg" aria-label={`${c?.naam || 'Collega'} verwijderen`} onClick={() => weg(l.user_id)}><Icoon naam="sluit" maat={12} /></button>}
              </div>
            );
          })}
        </div>
        {beheerders > 0 && <p className="fm-sub">Beheerders van de organisatie zien elk plan.</p>}
      </>)}
    </div>
  );
}

// Leden van een bestaand plan bewaren: verschil met wat er staat (toevoegen, recht wijzigen, weghalen).
export async function bewaarLeden(planId, organisatieId, oud, nieuw) {
  const o = new Map(oud.map((l) => [l.user_id, l.recht]));
  const n = new Map(nieuw.map((l) => [l.user_id, l.recht]));
  const weg = [...o.keys()].filter((id) => !n.has(id));
  const op = nieuw.filter((l) => o.get(l.user_id) !== l.recht).map((l) => ({ plan_id: planId, organisatie_id: organisatieId, user_id: l.user_id, recht: l.recht }));
  if (weg.length) { const r = await maps().from('plan_toegang').delete().eq('plan_id', planId).in('user_id', weg); if (r.error) throw r.error; }
  if (op.length) { const r = await maps().from('plan_toegang').upsert(op, { onConflict: 'plan_id,user_id' }); if (r.error) throw r.error; }
}
