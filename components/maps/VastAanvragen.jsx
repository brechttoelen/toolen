'use client';

import { Icoon } from './iconen';
// Meerdere vaste aansluitingen in één keer aanvragen bij een partij (bv. de stad): per gekozen kast komt er een
// stroompunt van de soort "Vaste aansluiting" met dezelfde leverancier, vraag, dagen en opmerking. Heeft een kast al
// zo'n stroompunt, dan wordt dat bijgewerkt in plaats van een tweede te maken. Verbruikers koppel je daarna zoals altijd.
import { useEffect, useMemo, useState } from 'react';
import { maps } from './db';
import { wedstrijd, datumTekst } from '../fiche/dagen';
import Blok from './blok';
import { Rij, Samenvatting } from './paneelstijl';

const g0 = (n) => String(n).replace('.', ',');
const vrijeCodes = (bezet, n) => {
  const uit = []; const heeft = new Set([...bezet].map((c) => String(c || '').toUpperCase()));
  const kandidaten = [...Array(26)].map((_, i) => String.fromCharCode(65 + i)); for (const a of [...kandidaten]) for (const b of [...Array(26)].map((_, i) => String.fromCharCode(65 + i))) kandidaten.push(a + b);
  for (const c of kandidaten) { if (uit.length >= n) break; if (!heeft.has(c)) uit.push(c); }
  return uit;
};

export default function VastAanvragen({ plan, kasten, schrijven, onWeg, onKlaar, onMeld }) {
  const [lev, setLev] = useState(null); const [punten, setPunten] = useState(null);
  const [wie, setWie] = useState(''); const [vraag, setVraag] = useState(''); const [van, setVan] = useState('07:00'); const [tot, setTot] = useState('22:00');
  const [dagen, setDagen] = useState('wedstrijd'); const [opm, setOpm] = useState(''); const [bezig, setBezig] = useState(false);
  useEffect(() => {
    let weg = false;
    maps().from('leveranciers').select('id, naam').eq('organisatie_id', plan.organisatie_id).order('naam').then(({ data }) => { if (!weg) setLev(data || []); });
    maps().from('stroompunten').select('id, code, soort, vast_id, volgorde').eq('plan_id', plan.id).then(({ data }) => { if (!weg) setPunten(data || []); });
    return () => { weg = true; };
  }, [plan.id, plan.organisatie_id]);
  const w = wedstrijd(plan);
  const bestaand = useMemo(() => new Map((punten || []).filter((p) => p.soort === 'vast' && p.vast_id).map((p) => [p.vast_id, p])), [punten]);
  const nieuw = kasten.filter((k) => !bestaand.has(k.id)); const bij = kasten.length - nieuw.length;
  const kan = schrijven && punten && wie && !bezig;
  const maak = async () => {
    if (!kan) return;
    setBezig(true);
    try {
      const lijnen = () => (dagen === 'wedstrijd' && w ? [...Array(w.lengte)].map((_, i) => ({ id: crypto.randomUUID(), anker: 'start', dag: i, van, tot })) : null);
      const codes = vrijeCodes(punten.map((p) => p.code), nieuw.length); let volg = punten.length ? Math.max(...punten.map((p) => p.volgorde || 0)) + 1 : 0;
      const gevraagd = (k) => vraag.trim() || (k.max_ampere ? `${g0(k.max_ampere)} A` : '') || null;
      const rijen = nieuw.map((k, i) => ({ plan_id: plan.id, naam: k.naam || 'Vaste aansluiting', code: codes[i] || null, soort: 'vast', vast_id: k.id, leverancier_id: wie, aansluiting: gevraagd(k), opmerking: opm.trim() || null, volgorde: volg++, ...(lijnen() ? { draaitijd: lijnen() } : {}) }));
      if (rijen.length) { const { error } = await maps().from('stroompunten').insert(rijen); if (error) throw error; }
      for (const k of kasten.filter((x) => bestaand.has(x.id))) {
        const l = lijnen();
        const { error } = await maps().from('stroompunten').update({ leverancier_id: wie, ...(gevraagd(k) ? { aansluiting: gevraagd(k) } : {}), ...(opm.trim() ? { opmerking: opm.trim() } : {}), ...(l ? { draaitijd: l } : {}) }).eq('id', bestaand.get(k.id).id);
        if (error) throw error;
      }
      onMeld?.(`${rijen.length ? `${rijen.length} ${rijen.length === 1 ? 'stroompunt' : 'stroompunten'} gemaakt` : ''}${rijen.length && bij ? ', ' : ''}${bij ? `${bij} bijgewerkt` : ''} voor ${lev.find((x) => x.id === wie)?.naam || 'de partij'}.`);
      onKlaar?.();
    } catch (e) { console.error('vast aanvragen', e); onMeld?.('De stroompunten konden niet bewaard worden.'); }
    setBezig(false);
  };
  return (
    <div className="fm-vaaanvraag">
      <Samenvatting groot={`${kasten.length} ${kasten.length === 1 ? 'kast' : 'kasten'} aanvragen`} klein={bij ? `${bij} al in de fiche` : 'Bij de partij die de kasten beheert'} />
      <Blok titel="Gekozen kasten" teller={kasten.length}>
        {kasten.map((k) => (
          <Rij key={k.id} label={k.naam} sub={[[k.adres, k.gemeente].filter(Boolean).join(', '), bestaand.has(k.id) ? `stroompunt ${bestaand.get(k.id).code || ''}` : ''].filter(Boolean).join(' · ') || null}
            waarde={k.max_ampere ? `${g0(k.max_ampere)} A` : null}
            kind={<span role="button" tabIndex={0} className="fm-rijweg" aria-label={`${k.naam} uit de keuze halen`} onClick={() => onWeg(k.id)} onKeyDown={(e) => { if (e.key === 'Enter') onWeg(k.id); }}><Icoon naam="sluit" maat={14} /></span>} />
        ))}
      </Blok>
      <Blok titel="Aanvraag" vast>
        <label className="fm-veld">Bij wie
          <select value={wie} disabled={!schrijven || !lev} onChange={(e) => setWie(e.target.value)}>
            <option value="">Kies een partij</option>
            {(lev || []).map((l) => <option key={l.id} value={l.id}>{l.naam}</option>)}
          </select>
        </label>
        <label className="fm-veld">Gevraagd per kast<input type="text" value={vraag} disabled={!schrijven} placeholder="Wat de kast kan" onChange={(e) => setVraag(e.target.value)} /></label>
        <label className="fm-veld">Wanneer
          <select value={dagen} disabled={!schrijven} onChange={(e) => setDagen(e.target.value)}>
            {w && <option value="wedstrijd">Wedstrijddagen · {w.lengte > 1 ? `${datumTekst(w.van)} tot ${datumTekst(w.tot)}` : datumTekst(w.van)}</option>}
            <option value="later">Later invullen in de fiche</option>
          </select>
        </label>
        {dagen === 'wedstrijd' && w && <div className="fm-raster2">
          <label className="fm-veld">Van<input type="time" value={van} disabled={!schrijven} onChange={(e) => setVan(e.target.value)} /></label>
          <label className="fm-veld">Tot<input type="time" value={tot} disabled={!schrijven} onChange={(e) => setTot(e.target.value)} /></label>
        </div>}
        <label className="fm-veld">Opmerking<input type="text" value={opm} disabled={!schrijven} onChange={(e) => setOpm(e.target.value)} /></label>
        <button type="button" className="fm-knop zwart" disabled={!kan} onClick={maak}>{bezig ? 'Bezig' : nieuw.length ? `Maak ${nieuw.length} ${nieuw.length === 1 ? 'stroompunt' : 'stroompunten'}${bij ? `, werk ${bij} bij` : ''}` : `Werk ${bij} ${bij === 1 ? 'stroompunt' : 'stroompunten'} bij`}</button>
      </Blok>
    </div>
  );
}
