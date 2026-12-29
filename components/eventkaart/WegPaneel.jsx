'use client';

// Alles wat je over een wandelweg of een vaste route kan instellen. De tekening zelf staat in Wandelwegen.jsx.
import { useState } from 'react';
import Blok from '../maps/blok';
import { Schakelaar, Knoppen, Gevaar, Rij } from '../maps/paneelstijl';
import { nieuwId, tekstIn, TALEN } from './instellingen';
import { Segment, Keuze, Talen, Kleur, Twee } from './velden';
import { VOORKEUR, ONDERGROND, standVan } from './weg';
import { niveau } from './route';

export const TOEGANG = [['', 'Toegankelijk'], ['moeilijk', 'Moeilijk'], ['niet', 'Niet']];
export const STANDNAAM = ['Open', 'Druk', 'Dicht'];
export const wegNaam = (w, i) => tekstIn(w.naam) || `Weg ${i + 1}`;
// Zijn er meerdere wegen gekozen met een andere waarde, dan is er geen knop aan.
const gelijk = (l, f) => { const v = f(l[0]); return l.every((x) => JSON.stringify(f(x)) === JSON.stringify(v)) ? v : undefined; };

export function WieMag({ waarde, bezs, onZet }) {
  const w = waarde === undefined || waarde === null ? 'alle' : waarde.length ? 'keuze' : 'niemand';
  return <><Keuze label="Wie mag er door" waarde={w} opties={[['alle', 'Iedereen'], ...(bezs.length > 1 ? [['keuze', 'Gekozen digitale kaarten']] : []), ['niemand', 'Enkel crew, op geen enkele kaart']]} onZet={(v) => onZet(v === 'alle' ? null : v === 'niemand' ? [] : [bezs[0].id])} />{w === 'keuze' && bezs.map((b) => <Schakelaar key={b.id} label={b.naam} aan={waarde.includes(b.id)} uit={waarde.length === 1 && waarde.includes(b.id)} onWissel={(v) => onZet(v ? [...waarde, b.id] : waarde.filter((x) => x !== b.id))} />)}</>;
}

// Uren waarop een weg dicht is. Zonder dag geldt het elke dag.
function Uren({ waarde, onZet, dag }) {
  const l = waarde || []; const w = (i, v) => onZet(l.map((x, j) => (j === i ? { ...x, ...v } : x)));
  return <>{l.map((u, i) => <div key={u.id || i} className="ek-uur"><label className="fm-veld">Dag<input type="date" value={u.dag || ''} onChange={(e) => w(i, { dag: e.target.value })} /></label><Twee><label className="fm-veld">Van<input type="time" value={u.van || ''} onChange={(e) => w(i, { van: e.target.value })} /></label><label className="fm-veld">Tot<input type="time" value={u.tot || ''} onChange={(e) => w(i, { tot: e.target.value })} /></label></Twee><small>{!u.van ? 'Vul een beginuur in' : `${u.dag ? '' : 'Elke dag'}${!u.dag && !u.tot ? ', ' : ''}${u.tot ? '' : 'tot het einde van de dag'}`}</small><button type="button" className="fm-knop klein" onClick={() => onZet(l.filter((_, j) => j !== i))}>Weg</button></div>)}<button type="button" className="fm-knop vol" onClick={() => { const v = l[l.length - 1]; onZet([...l, { id: nieuwId(), dag: v ? v.dag || '' : dag || '', van: v?.tot || '', tot: '' }]); }}>Uren toevoegen</button></>;
}

// De stand van nu: gaat meteen naar alle kaarten, zonder nieuwe versie.
export function NuBlok({ wegen, standen, stel, schrijven, online }) {
  const [tot, setTot] = useState(''); const nu = new Date(); const live = gelijk(wegen, (w) => { const x = standVan(w, standen, nu); return x.live ? ['open', 'druk', 'dicht'][x.s] : ''; }); const s = standVan(wegen[0], standen, nu);
  const zet = (v) => { let t = null; if (tot && v) { const [u, m] = tot.split(':').map(Number); t = new Date(); t.setHours(u, m, 0, 0); if (t <= new Date()) t.setDate(t.getDate() + 1); } stel(wegen.map((w) => w.id), v || null, t?.toISOString() || null); };
  return <Blok titel="Nu" vast info="Dit werkt meteen op alle digitale kaarten, zonder opnieuw online te zetten. Bezoekers zien het binnen enkele minuten. Dicht: de route gaat eromheen. Druk: de route gaat eromheen als er een andere weg is. Zonder netwerk ziet een bezoeker het pas als hij weer verbinding heeft."><Segment label="Stand van nu" uit={!schrijven} waarde={live} opties={[['', 'Volgens uren'], ['open', 'Open'], ['druk', 'Druk'], ['dicht', 'Dicht']]} onZet={zet} /><label className="fm-veld">Tot (mag leeg)<input type="time" value={tot} disabled={!schrijven} onChange={(e) => setTot(e.target.value)} /></label>{wegen.length === 1 && <Rij label="Nu" waarde={`${STANDNAAM[s.s]}${s.tot ? ` tot ${s.tot}` : ''}`} />}{!online && <p className="ek-let">Deze weg staat nog niet in de kaart die online is. Zet de kaart eerst online.</p>}</Blok>;
}

export function WegInst({ wegen, talen, bezs, wijzig, dag }) {
  const een = wegen.length === 1; const v = (k) => gelijk(wegen, (w) => w[k] || ''); const zet = (k, x) => wijzig((w) => { const q = { ...w }; if (x == null || x === '' || (Array.isArray(x) && k === 'dicht' && !x.length)) delete q[k]; else q[k] = x; return q; });
  return <><Talen label="Naam" talen={TALEN.filter((t) => talen.includes(t))} waarde={gelijk(wegen, (w) => w.naam || {}) || {}} plek={{ nl: een ? 'Bijvoorbeeld Zeedijk' : 'Verschillend' }} onZet={(x) => zet('naam', Object.keys(x).length ? x : null)} />
    <p className="fm-sub">Voorkeur</p><Segment label="Voorkeur" waarde={v('voorkeur')} opties={VOORKEUR} onZet={(x) => zet('voorkeur', x)} />
    <p className="fm-sub">Richting</p><Segment label="Richting" waarde={v('richting')} opties={[['', 'Beide'], ['heen', 'Eén richting'], ['terug', 'Omgekeerd']]} onZet={(x) => zet('richting', x)} />
    <p className="fm-sub">Toegankelijk met een rolstoel</p><Segment label="Toegankelijk met een rolstoel" waarde={gelijk(wegen, (w) => ['', 'moeilijk', 'niet'][niveau(w)])} opties={TOEGANG} onZet={(x) => wijzig((w) => { const { trap: _, toegang: __, ...r } = w; return x ? { ...r, toegang: x } : r; })} />
    <Keuze label="Ondergrond" waarde={v('grond')} opties={v('grond') === undefined ? [['', 'Verschillend'], ...ONDERGROND.slice(1)] : ONDERGROND} onZet={(x) => zet('grond', x)} />
    <WieMag waarde={gelijk(wegen, (w) => w.wie ?? null) ?? null} bezs={bezs} onZet={(x) => zet('wie', x)} />
    <p className="fm-sub">Dicht op deze uren{een ? '' : ' (geldt voor alle gekozen wegen)'}</p><Uren waarde={gelijk(wegen, (w) => (w.dicht || []).map(({ id: _, ...u }) => u)) ? wegen[0].dicht : []} dag={dag} onZet={(x) => zet('dicht', x)} /></>;
}

export function Routes({ routes, sel, setSel, vormen, talen, bezs, tempo, zet, schrijven, kleur }) {
  const KL = ['#1385c7', '#1c8a45', '#e87500', '#8a3fa0', '#c4162f', '#0f9b8e']; const w = (id, v) => zet(routes.map((r) => { if (r.id !== id) return r; const q = { ...r, ...v }; if (q.wie == null) delete q.wie; return q; }));
  return <Blok titel="Vaste routes" vast teller={routes.length || null} info="Een vaste route heeft een eigen naam en kleur, bijvoorbeeld van het station naar de Hippo Dome. Klik het begin, een paar punten onderweg en het einde aan; de lijn volgt je wandelwegen. Bezoekers vinden ze via zoeken en het menu, en je kan ze als knop onderaan zetten. Op de drukkaart komen ze in de legende. Gebruik dezelfde kleur op je borden.">
    {routes.map((r) => { const v = vormen.get(r.id); return <div key={r.id} className={`ek-regel${sel === r.id ? ' aan' : ''}`}><button type="button" className="hoofd" aria-expanded={sel === r.id} onClick={() => setSel(sel === r.id ? null : r.id)}><i className="ek-stip" style={{ background: r.kleur }} /><span>{tekstIn(r.naam) || 'Nieuwe route'}</span><small>{v ? `${Math.max(1, Math.round(v.meter / tempo / 60))} min, ${Math.round(v.meter)} m` : r.ll.length < 2 ? 'Teken op de kaart' : 'Sluit niet aan'}</small></button>{sel === r.id && schrijven && <div className="ek-regel-in">{!v && r.ll.length > 1 && <p className="ek-let">Tussen deze punten is geen wandelweg, of enkel een in de verkeerde richting. De route komt niet online.</p>}<Talen label="Naam" talen={talen} waarde={r.naam} plek={{ nl: 'Bijvoorbeeld Station naar Hippo Dome' }} onZet={(x) => w(r.id, { naam: x })} /><Kleur label="Kleur" waarde={r.kleur} onZet={(x) => w(r.id, { kleur: x || kleur })} /><Schakelaar label="Op de digitale kaart" aan={r.gsm !== false} onWissel={(x) => w(r.id, { gsm: x })} />{r.gsm !== false && bezs.length > 1 && <WieMag waarde={r.wie ?? null} bezs={bezs} onZet={(x) => w(r.id, { wie: x })} />}<Schakelaar label="Op de drukkaart" aan={r.druk !== false} onWissel={(x) => w(r.id, { druk: x })} /><Knoppen><button type="button" className="fm-knop" disabled={!r.ll.length} onClick={() => w(r.id, { ll: r.ll.slice(0, -1) })}>Laatste punt weg</button><button type="button" className="fm-knop" disabled={r.ll.length < 2} onClick={() => w(r.id, { ll: r.ll.slice().reverse() })}>Omkeren</button></Knoppen><Gevaar onKlik={() => { zet(routes.filter((x) => x.id !== r.id)); setSel(null); }}>Route verwijderen</Gevaar></div>}</div>; })}
    {schrijven && <button type="button" className="fm-knop vol" onClick={() => { const r = { id: nieuwId(), naam: {}, kleur: KL.find((k) => !routes.some((x) => x.kleur === k)) || KL[routes.length % KL.length], ll: [] }; zet([...routes, r]); setSel(r.id); }}>Route toevoegen</button>}
  </Blok>;
}
