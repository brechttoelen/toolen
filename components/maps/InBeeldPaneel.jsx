'use client';

// Werkplek In beeld. Links (InBeeldPaneel): het parcours en zijn zones, en per soort drager of ze bekleed mag
// worden. Rechts (InBeeldDetail): de rol van de gekozen lijn of het gekozen vlak, en wat voor die ene lijn afwijkt.
// Alle cijfers komen uit parcoursrol.js.
import { useState } from 'react';
import Blok from './blok';
import { Rij, Schakelaar, Gevaar } from './paneelstijl';
import { bevestig } from './dialoog';
import { rolVan, inbeeldInst, INBEELD_STANDAARD, DRAGERS, DOEKEN, ZIJDEN, UIT_REDENEN, dragerRegel } from './parcoursrol';

const PARTNER_KLEUREN = ['#1D4ED8', '#FACC15', '#0F766E', '#DC2626', '#7C3AED', '#EA580C', '#0891B2', '#111827'];
// Donkere of lichte letters op de kleur van een partner.
const letterOp = (hex) => { const h = String(hex || '').replace('#', ''); if (h.length !== 6) return '#FFFFFF'; const [rr, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); return (rr * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111827' : '#FFFFFF'; };

const meter = (v) => `${Math.round(v).toLocaleString('nl-BE')} m`;
const SOORT = { parcours: 'Parcoursafsluiting', publiek: 'Publieksafsluiting', afsluiting: 'Afsluiting' };
const getal = (v, std) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : std; };
const kommaGetal = (v) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: 2 });

function zetParcours(it, patch, onWijzigItem) {
  const p = { ...(it.velden?.parcours || {}), ...patch };
  for (const k of Object.keys(p)) if (p[k] == null || (typeof p[k] === 'object' && !Array.isArray(p[k]) && !Object.keys(p[k]).length) || (Array.isArray(p[k]) && !p[k].length)) delete p[k];
  const velden = { ...(it.velden || {}) };
  if (Object.keys(p).length) velden.parcours = p; else delete velden.parcours;
  onWijzigItem(it.id, { velden });
}

// Zijde, soort doek en hoogte: dezelfde drie velden voor een soort drager (links) en voor één lijn (rechts).
function RegelVelden({ regel, uit, onZet }) {
  return (
    <>
      <div className="fm-veld"><span>Zijde</span>
        <div className="fm-segment" role="group" aria-label="Zijde">
          {ZIJDEN.map(([k, t]) => <button key={k} type="button" disabled={uit} className={regel.zijde === k ? 'aan' : ''} onClick={() => onZet({ zijde: k })}>{t}</button>)}
        </div>
      </div>
      <label className="fm-veld">Soort doek<select disabled={uit} value={regel.doek} onChange={(e) => onZet({ doek: e.target.value })}>{DOEKEN.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <label className="fm-veld">Hoogte van het doek (m)<input type="number" min="0.2" max="6" step="0.05" disabled={uit} defaultValue={regel.hoogte} key={`h${regel.hoogte}`} onBlur={(e) => { const v = getal(e.target.value, regel.hoogte); if (v !== regel.hoogte) onZet({ hoogte: v }); }} /></label>
    </>
  );
}

export default function InBeeldPaneel({ plan, r, gekozen, schrijven, onPlan, onWijzigItem, onKiesItem, penseel = null, onPenseel = () => {} }) {
  const inst = inbeeldInst(plan);
  const zetInst = (patch) => onPlan({ instellingen: { ...(plan?.instellingen || {}), inbeeld: { ...(plan?.instellingen?.inbeeld || {}), ...patch } } });
  const zetDrager = (k, patch) => zetInst({ dragers: { ...(inst.dragers || {}), [k]: { ...(inst.dragers?.[k] || {}), ...patch } } });
  const lijnGekozen = gekozen?.geometrie?.type === 'LineString';
  const partners = Array.isArray(inst.partners) ? inst.partners : [];
  const zetPartners = (lijst) => zetInst({ partners: lijst });
  const zetPartner = (id, patch) => zetPartners(partners.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const nieuwePartner = () => { const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; zetPartners([...partners, { id, naam: `Partner ${partners.length + 1}`, kleur: PARTNER_KLEUREN[partners.length % PARTNER_KLEUREN.length], contract: 0 }]); onPenseel({ partner: id }); };
  const wegPartner = async (x) => { if (!(await bevestig(`"${x.naam}" weghalen uit de partners? De doeken die op het plan hangen blijven bewaard, maar tellen en tonen niet meer.`, { ok: 'Weghalen', gevaar: true }))) return; zetPartners(partners.filter((y) => y.id !== x.id)); if (penseel?.partner === x.id) onPenseel(null); };
  const actief = penseel?.partner ? partners.find((x) => x.id === penseel.partner) : null;

  return (
    <div className="fm-lijf">
      {!r?.hoofd && (
        <Blok titel="Parcours" vast info="Kies de lijn die het parcours is. Afsluitingen, safetyzone en publiek worden daarna vanzelf herkend.">
          <div className="fm-sub">Nog geen parcours gekozen</div>
          {lijnGekozen
            ? <button type="button" className="fm-knop zwart" disabled={!schrijven} onClick={() => zetParcours(gekozen, { rol: 'parcours', hoofd: true }, onWijzigItem)}>Deze lijn is het parcours</button>
            : <div className="fm-sub">Klik op de kaart de lijn aan die het parcours is</div>}
        </Blok>
      )}
      {r?.hoofd && r.voorstel && (
        <Blok titel="Voorstel" vast info="Deze lijn staat in een laag die naar het parcours genoemd is. Bevestig ze, of klik een andere lijn aan en kies die rechts als parcours.">
          <Rij label={r.hoofd.naam || 'Lijn uit de parcourslaag'} waarde={meter(r.lengte)} onKlik={() => onKiesItem(r.hoofd.id)} />
          <button type="button" className="fm-knop zwart" disabled={!schrijven} onClick={() => zetParcours(r.hoofd, { rol: 'parcours', hoofd: true }, onWijzigItem)}>Bevestigen als parcours</button>
        </Blok>
      )}
      {r?.hoofd && (
        <Blok titel="Parcours en zones" vast info="Parcours: de gekozen lijn. Afsluiting: een hekkenlijn die dichtbij en ongeveer evenwijdig loopt. Safetyzone: de strook tussen twee afsluitingen aan dezelfde kant. Publiek staat achter de buitenste afsluiting. Geen publiek: waar geen afsluiting staat, achter een tent, container of stelling, in een vlak Geen publiek, of achter een lijn waar je het uitzet.">
          <Rij label="Parcours" sub={[r.gesloten ? 'Gesloten' : null, r.varianten ? `${r.varianten} variant${r.varianten === 1 ? '' : 'en'}` : null].filter(Boolean).join(' · ') || null} waarde={meter(r.lengte)} onKlik={() => onKiesItem(r.hoofd.id)} />
          <Rij label="Afsluitingen" sub={r.afsluitingen.some((a) => a.bron === 'zelf') ? `${r.afsluitingen.filter((a) => a.bron === 'zelf').length} zelf gezet` : null} waarde={`${r.afsluitingen.length}`} />
          <Rij label="Bekleedbaar" sub={`${meter(r.bekleed.lijn)} lijn, per zijde geteld`} waarde={meter(r.bekleed.mag)} />
          <Rij label="Niet bekleden" waarde={meter(r.bekleed.niet)} />
          {r.partners.length > 0 && <Rij label="Gehangen" sub={`${meter(Math.max(0, r.bekleed.mag - r.gehangen))} vrij`} waarde={meter(r.gehangen)} />}
          <Rij label="Safetyzone" waarde={meter(r.safety)} />
          <Rij label="Kruisingen en bruggen" waarde={`${r.bruggen.length}`} />
          <Rij label="Publiek" waarde={meter(r.publiek)} />
          <Rij label="Geen publiek" sub={[r.geenPubliek.object ? `${meter(r.geenPubliek.object)} achter een object` : null, r.geenPubliek.getekend ? `${r.geenPubliek.getekend} getekend` : null].filter(Boolean).join(' · ') || null} waarde={meter(r.geenPubliek.totaal)} />
        </Blok>
      )}
      {r?.hoofd && (
        <Blok titel="Partners" teller={r.partners.length || null} info="Kies een partner en klik op de kaart waar zijn doeken hangen. Elke lijn heeft een parcourskant en een publiekskant: je klikt aan de kant waar het doek moet hangen. Klik = 5 m, slepen = een stuk, Shift = beide kanten, nog eens klikken = weghalen. Een ontwerp is opgemaakt per 5 m en wordt achter elkaar herhaald.">
          {r.partners.map((x) => {
            const aan = penseel?.partner === x.id; const te = x.contract > 0 ? x.contract - x.gehangen : 0;
            return (
              <button key={x.id} type="button" className={`fm-ib-partner${aan ? ' aan' : ''}`} aria-pressed={aan} onClick={() => onPenseel(aan ? null : { partner: x.id })}>
                <span className="kop"><b>{x.naam}</b><span>{x.contract > 0 ? `${meter(x.gehangen)} van ${meter(x.contract)}` : meter(x.gehangen)}</span></span>
                <span className="strook" style={{ background: x.kleur, color: letterOp(x.kleur) }}>{[0, 1, 2].map((i) => <i key={i}>{(x.naam || '').toUpperCase().slice(0, 9)}</i>)}</span>
                {x.contract > 0 && <span className={`fm-label ${te > 0.5 ? 'let' : 'ok'}`}>{te > 0.5 ? `${meter(te)} te weinig` : x.gehangen - x.contract > 0.5 ? `Contract gehaald, ${meter(x.gehangen - x.contract)} extra` : 'Contract gehaald'}</span>}
              </button>
            );
          })}
          {actief && schrijven && (
            <div className="fm-ib-partnerveld">
              <label className="fm-veld">Naam<input type="text" maxLength={40} defaultValue={actief.naam} key={`n${actief.id}`} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== actief.naam) zetPartner(actief.id, { naam: v }); }} /></label>
              <div className="fm-ib-vantot">
                <label className="fm-veld">Kleur<input type="color" value={actief.kleur || '#1D4ED8'} onChange={(e) => zetPartner(actief.id, { kleur: e.target.value })} /></label>
                <label className="fm-veld">Contract (m)<input type="number" min="0" step="5" defaultValue={actief.contract || ''} key={`c${actief.id}${actief.contract}`} onBlur={(e) => { const v = Math.max(0, Number(e.target.value) || 0); if (v !== (Number(actief.contract) || 0)) zetPartner(actief.id, { contract: v }); }} /></label>
              </div>
              <Gevaar onKlik={() => wegPartner(actief)}>Partner weghalen</Gevaar>
            </div>
          )}
          <div className="fm-knoprij">
            <button type="button" className="fm-knop" disabled={!schrijven} onClick={nieuwePartner}>Partner toevoegen</button>
            <button type="button" className={`fm-knop${penseel && !penseel.partner ? ' zwart' : ''}`} disabled={!schrijven} aria-pressed={!!penseel && !penseel.partner} onClick={() => onPenseel(penseel && !penseel.partner ? null : { partner: null })}>Gom</button>
          </div>
          <div className="fm-veld"><span>Rest korter dan 5 m</span>
            <div className="fm-segment" role="group" aria-label="Rest korter dan 5 m">
              {[['afsnijden', 'Afsnijden'], ['leeg', 'Leeg laten']].map(([k, t]) => <button key={k} type="button" disabled={!schrijven} className={(inst.rest || 'afsnijden') === k ? 'aan' : ''} onClick={() => zetInst({ rest: k })}>{t}</button>)}
            </div>
          </div>
        </Blok>
      )}
      {r?.hoofd && r.bekleed.perSoort.length > 0 && (
        <Blok titel="Dragers" teller={r.bekleed.perSoort.length} info="Per soort afsluiting: mag ze bekleed worden, aan welke zijde, met welk doek en hoe hoog. Dit geldt voor elke lijn van die soort; per lijn kan je er rechts van afwijken. Brugleuning: de leuning aan beide kanten van elke brug over het parcours.">
          {r.bekleed.perSoort.map((d) => (
            <details key={d.k} className="fm-ib-drager">
              <summary><span className="n">{d.naam}</span><span className="s">{d.lijnen} {d.eenheid[d.lijnen === 1 ? 0 : 1]} · {meter(d.meter)}</span><span className={`fm-label ${d.regel.mag ? 'ok' : ''}`}>{d.regel.mag ? 'Mag' : 'Niet'}</span></summary>
              <div className="in">
                <Schakelaar label="Mag bekleed worden" aan={d.regel.mag} uit={!schrijven} onWissel={(v) => zetDrager(d.k, { mag: v })} />
                {d.regel.mag && <RegelVelden regel={d.regel} uit={!schrijven} onZet={(patch) => zetDrager(d.k, patch)} />}
              </div>
            </details>
          ))}
        </Blok>
      )}
      {r?.hoofd && r.afsluitingen.length > 0 && (
        <Blok titel="Afsluitingen" teller={r.afsluitingen.length} open={false}>
          {r.afsluitingen.map((a) => <Rij key={a.id} label={a.naam} sub={`${a.kant === 'links' ? 'Links' : 'Rechts'} · ${Math.round(a.van)} tot ${Math.round(a.tot)} m`} waarde={a.regel.mag ? SOORT[a.soort] : 'Niet bekleden'} onKlik={() => onKiesItem(a.id)} />)}
        </Blok>
      )}
      {r?.hoofd && r.bruggen.length > 0 && (
        <Blok titel="Kruisingen en bruggen" teller={r.bruggen.length} open={false}>
          {r.bruggen.map((b) => <Rij key={b.id} label={b.naam} sub={[b.leuning > 0 ? `${meter(b.leuning)} leuning` : null, b.trappen ? `${b.trappen} ${b.trappen === 1 ? 'trapvak' : 'trapvakken'}` : null].filter(Boolean).join(' · ') || null} waarde={`Op ${Math.round(b.m)} m`} onKlik={() => onKiesItem(b.id)} />)}
        </Blok>
      )}
      <Blok titel="Herkennen" open={false} info="Een hekkenlijn telt als afsluiting als ze binnen de zoekafstand van het parcours ligt en er ongeveer evenwijdig mee loopt.">
        <label className="fm-veld">Zoekafstand (m)<input type="number" min="2" max="60" step="1" disabled={!schrijven} defaultValue={inst.afstand} key={`a${inst.afstand}`} onBlur={(e) => { const v = getal(e.target.value, INBEELD_STANDAARD.afstand); if (v !== inst.afstand) zetInst({ afstand: v }); }} /></label>
        <label className="fm-veld">Evenwijdig binnen (°)<input type="number" min="5" max="60" step="1" disabled={!schrijven} defaultValue={inst.hoek} key={`h${inst.hoek}`} onBlur={(e) => { const v = getal(e.target.value, INBEELD_STANDAARD.hoek); if (v !== inst.hoek) zetInst({ hoek: v }); }} /></label>
      </Blok>
    </div>
  );
}

// Rechts: de rol van het gekozen item en wat voor deze ene lijn afwijkt van de regel van haar soort.
export function InBeeldDetail({ plan, r, item, schrijven, onWijzigItem }) {
  const inst = inbeeldInst(plan);
  const type = item?.geometrie?.type;
  const rol = rolVan(item);
  const a = r?.afsluitingen.find((x) => x.id === item.id) || null;
  const isHoofd = !!r?.hoofd && r.hoofd.id === item.id && !r.voorstel;
  const [van, setVan] = useState(''); const [tot, setTot] = useState(''); const [reden, setReden] = useState(UIT_REDENEN[0]);
  const zet = (patch) => zetParcours(item, patch, onWijzigItem);
  if (type === 'Polygon') {
    return (
      <div className="fm-lijf">
        <Blok titel="Publiek" vast info="In een vlak Geen publiek staat niemand. Het telt mee voor de strook publiek langs het parcours.">
          <Schakelaar label="Geen publiek in dit vlak" aan={rol === 'geenpubliek'} uit={!schrijven} onWissel={(v) => zet({ rol: v ? 'geenpubliek' : null })} />
        </Blok>
      </div>
    );
  }
  const basis = a ? dragerRegel(inst, a.drager) : null;
  const zetBekleed = (patch) => {
    const b = { ...(item.velden?.parcours?.bekleed || {}), ...patch };
    // Wat gelijk is aan de regel van de soort hoeft niet op de lijn te staan.
    for (const k of Object.keys(b)) if (b[k] == null || (basis && b[k] === basis[k])) delete b[k];
    zet({ bekleed: b });
  };
  const uit = a?.uit || [];
  const voegUit = () => {
    const v = getal(van, NaN); const t = getal(tot, NaN);
    if (!(t > v)) return;
    zet({ uit: [...uit, { van: v, tot: t, reden }].sort((x, y) => x.van - y.van) }); setVan(''); setTot('');
  };
  return (
    <div className="fm-lijf">
      <Blok titel="Rol" vast teller={isHoofd ? 'Parcours' : a ? SOORT[a.soort] : null} info="Vanzelf: de lijn telt als afsluiting als ze dichtbij en evenwijdig aan het parcours loopt. Afsluiting: telt altijd mee. Geen: telt nooit mee. Parcours: deze lijn is een parcours.">
        <div className="fm-veld"><span>Rol van deze lijn</span>
          <div className="fm-segment" role="group" aria-label="Rol van deze lijn">
            {[[null, 'Vanzelf'], ['afsluiting', 'Afsluiting'], ['geen', 'Geen'], ['parcours', 'Parcours']].map(([k, t]) => (
              <button key={String(k)} type="button" disabled={!schrijven} className={(rol || null) === k ? 'aan' : ''} onClick={() => zet({ rol: k, hoofd: null })}>{t}</button>
            ))}
          </div>
        </div>
        {(rol === 'parcours' || !r?.hoofd) && !isHoofd && <button type="button" className="fm-knop zwart" disabled={!schrijven} onClick={() => { if (r?.hoofd && !r.voorstel && r.hoofd.id !== item.id) zetParcours(r.hoofd, { hoofd: null }, onWijzigItem); zet({ rol: 'parcours', hoofd: true }); }}>{r?.hoofd && !r.voorstel ? 'Als hoofdparcours kiezen' : 'Deze lijn is het parcours'}</button>}
        {a && (
          <>
            <Rij label="Kant van het parcours" waarde={a.kant === 'links' ? 'Links' : 'Rechts'} />
            <Rij label="Langs het parcours" sub={a.overStart ? 'Over start en finish' : null} waarde={`${Math.round(a.van)} tot ${Math.round(a.tot)} m`} />
            <Rij label="Afstand tot het parcours" waarde={`${kommaGetal(Math.round(a.afstand * 10) / 10)} m`} />
            <Schakelaar label="Publiek achter deze lijn" aan={item.velden?.parcours?.publiek !== false} uit={!schrijven} onWissel={(v) => zet({ publiek: v ? null : false })} />
          </>
        )}
        {!a && !isHoofd && rol !== 'parcours' && r?.hoofd && <div className="fm-sub">Niet herkend als afsluiting</div>}
      </Blok>
      {a && (
        <Blok titel="Bekleden" vast teller={DRAGERS.find((d) => d.k === a.drager)?.naam} info="Standaard geldt de regel van de soort drager uit het linkerpaneel. Wat je hier zet, geldt alleen voor deze lijn.">
          <Schakelaar label="Mag bekleed worden" aan={a.regel.mag} uit={!schrijven} onWissel={(v) => zetBekleed({ mag: v })} />
          {a.regel.mag && <RegelVelden regel={a.regel} uit={!schrijven} onZet={zetBekleed} />}
          <Rij label="Bekleedbaar op deze lijn" sub={a.regel.mag && a.regel.zijde === 'beide' ? 'Beide zijden' : null} waarde={meter(a.magZ)} />
          {a.regel.eigen && <button type="button" className="fm-knop" disabled={!schrijven} onClick={() => zet({ bekleed: null })}>Terug naar de regel van de soort</button>}
        </Blok>
      )}
      {a && a.doeken.length > 0 && (
        <Blok titel="Doeken op deze lijn" vast teller={a.doeken.length} info="Wat er op deze lijn hangt, in meter langs het parcours. Hangen doe je met het penseel: kies links een partner en klik op de kaart.">
          {a.doeken.map((d, i) => (
            <Rij key={`${d.p}-${d.zijde}-${d.van}-${i}`} label={r.partners.find((x) => x.id === d.p)?.naam || 'Onbekende partner'} sub={`${d.zijde === 'parcours' ? 'Parcourskant' : 'Publiekskant'} · ${Math.round(d.van)} tot ${Math.round(d.tot)} m`} waarde={meter(d.tot - d.van)} kind={schrijven ? <button type="button" className="fm-knop klein" aria-label={`Doek van ${Math.round(d.van)} tot ${Math.round(d.tot)} m weghalen`} onClick={() => zet({ doeken: a.doeken.filter((_, j) => j !== i) })}>Weg</button> : null} />
          ))}
        </Blok>
      )}
      {a && a.regel.mag && (
        <Blok titel="Niet bekleden op een stuk" vast teller={uit.length || null} info="Een stuk van de lijn vrijlaten, in meter langs het parcours. Bijvoorbeeld een doorgang, een nooduitgang of een opening voor een camera.">
          {uit.map((u, i) => (
            <Rij key={`${u.van}-${u.tot}-${i}`} label={u.reden || 'Vrij'} waarde={`${Math.round(u.van)} tot ${Math.round(u.tot)} m`} kind={schrijven ? <button type="button" className="fm-knop klein" aria-label={`Stuk ${Math.round(u.van)} tot ${Math.round(u.tot)} m weer bekleden`} onClick={() => zet({ uit: uit.filter((_, j) => j !== i) })}>Weg</button> : null} />
          ))}
          <div className="fm-ib-vantot">
            <label className="fm-veld">Van (m)<input type="number" step="1" disabled={!schrijven} value={van} placeholder={`${Math.round(a.van)}`} onChange={(e) => setVan(e.target.value)} /></label>
            <label className="fm-veld">Tot (m)<input type="number" step="1" disabled={!schrijven} value={tot} placeholder={`${Math.round(a.tot)}`} onChange={(e) => setTot(e.target.value)} /></label>
          </div>
          <label className="fm-veld">Reden<select disabled={!schrijven} value={reden} onChange={(e) => setReden(e.target.value)}>{UIT_REDENEN.map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
          <button type="button" className="fm-knop" disabled={!schrijven || !(getal(tot, NaN) > getal(van, NaN))} onClick={voegUit}>Stuk vrijlaten</button>
          {uit.length > 1 && <Gevaar uit={!schrijven} onKlik={() => zet({ uit: null })}>Alle stukken weer bekleden</Gevaar>}
        </Blok>
      )}
    </div>
  );
}
