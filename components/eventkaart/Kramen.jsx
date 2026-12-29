'use client';

// Wat bezoekers aan een eet- of drankicoon vinden. De lijst komt uit de kramen op het plan; hier pas je namen aan of zet je iets af.
import { Schakelaar } from '../maps/paneelstijl';
import { Talen } from './velden';
import { aanbodAan } from './aanbod';
import { tekstIn } from './instellingen';

export default function Kramen({ s, si, talen, lijst, onZet }) {
  const aan = aanbodAan(si, { naam: tekstIn(si.naam) ? si.naam : s.naam }); const uit = si.aanbod?.uit || []; if (!lijst.length) return null;
  return <><Schakelaar label="Soorten kramen tonen" titel="Bezoekers zien bij elk icoon wat er te krijgen is, en vinden het via zoeken. De lijst komt uit het plan." aan={aan} onWissel={(v) => onZet({ aan: v })} />
    {aan && lijst.map((x) => <div key={x.k} className="ek-regel-in"><Schakelaar label={tekstIn(x.eigen) || x.uitPlan} sub={`${x.n} ${x.n === 1 ? 'kraam' : 'kramen'}${x.bekend || x.aan ? '' : '. Geef een naam om dit te tonen'}`} aan={x.aan} onWissel={(v) => onZet({ uit: v ? uit.filter((k) => k !== x.k) : [...uit, x.k] })} />{!uit.includes(x.k) && <Talen label="Naam" talen={talen} waarde={x.eigen} plek={x.standaard || {}} onZet={(v) => onZet({ namen: { ...(si.aanbod?.namen || {}), [x.k]: v } })} />}</div>)}</>;
}
