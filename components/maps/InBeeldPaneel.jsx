'use client';

// Werkplek In beeld, stap 1: het parcours en zijn zones. Wat het parcours is kies je hier; afsluitingen,
// safetyzone en publiek volgen daaruit (parcoursrol.js). Per lijn of vlak kan je de rol zelf zetten.
import Info from './info';
import Blok from './blok';
import { Rij, Schakelaar } from './paneelstijl';
import { rolVan, inbeeldInst, INBEELD_STANDAARD } from './parcoursrol';

const meter = (v) => `${Math.round(v).toLocaleString('nl-BE')} m`;
const SOORT = { parcours: 'Parcoursafsluiting', publiek: 'Publieksafsluiting', afsluiting: 'Afsluiting' };

export default function InBeeldPaneel({ plan, r, gekozen, elNaam, schrijven, onPlan, onWijzigItem, onKiesItem }) {
  const inst = inbeeldInst(plan);
  const zetInst = (patch) => onPlan({ instellingen: { ...(plan?.instellingen || {}), inbeeld: { ...(plan?.instellingen?.inbeeld || {}), ...patch } } });
  const zetRol = (it, patch) => {
    const p = { ...(it.velden?.parcours || {}), ...patch };
    for (const k of Object.keys(p)) if (p[k] == null) delete p[k];
    const velden = { ...(it.velden || {}) };
    if (Object.keys(p).length) velden.parcours = p; else delete velden.parcours;
    onWijzigItem(it.id, { velden });
  };
  const type = gekozen?.geometrie?.type;
  const rol = rolVan(gekozen);
  const herkend = gekozen && r?.afsluitingen.find((a) => a.id === gekozen.id);
  const isHoofd = !!gekozen && r?.hoofd?.id === gekozen.id && !r.voorstel;
  const getal = (v, std) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : std; };

  return (
    <div className="fm-lijf">
      {!r?.hoofd && (
        <Blok titel="Parcours" vast info="Kies de lijn die het parcours is. Afsluitingen, safetyzone en publiek worden daarna vanzelf herkend.">
          <div className="fm-sub">Nog geen parcours gekozen</div>
          {gekozen && type === 'LineString'
            ? <button type="button" className="fm-knop zwart" disabled={!schrijven} onClick={() => zetRol(gekozen, { rol: 'parcours', hoofd: true })}>Deze lijn is het parcours</button>
            : <div className="fm-sub">Klik op de kaart de lijn aan die het parcours is</div>}
        </Blok>
      )}
      {r?.hoofd && r.voorstel && (
        <Blok titel="Voorstel" vast info="Deze lijn staat in een laag die naar het parcours genoemd is. Bevestig ze, of klik een andere lijn aan en kies die als parcours.">
          <Rij label={r.hoofd.naam || 'Lijn uit de parcourslaag'} waarde={meter(r.lengte)} onKlik={() => onKiesItem(r.hoofd.id)} />
          <button type="button" className="fm-knop zwart" disabled={!schrijven} onClick={() => zetRol(r.hoofd, { rol: 'parcours', hoofd: true })}>Bevestigen als parcours</button>
        </Blok>
      )}
      {r?.hoofd && (
        <Blok titel="Parcours en zones" vast info="Parcours: de gekozen lijn. Afsluiting: een hekkenlijn die dichtbij en ongeveer evenwijdig loopt. Safetyzone: de strook tussen twee afsluitingen aan dezelfde kant. Publiek staat achter de buitenste afsluiting; waar geen afsluiting staat, staat geen publiek.">
          <Rij label="Parcours" sub={r.varianten ? `${r.varianten} variant${r.varianten === 1 ? '' : 'en'}` : null} waarde={meter(r.lengte)} onKlik={() => onKiesItem(r.hoofd.id)} />
          <Rij label="Afsluitingen" sub={`${r.afsluitingen.filter((a) => a.bron === 'vanzelf').length} herkend · ${r.afsluitingen.filter((a) => a.bron === 'zelf').length} zelf gezet`} waarde={`${r.afsluitingen.length}`} />
          <Rij label="Safetyzone" waarde={meter(r.safety)} />
          <Rij label="Kruisingen en bruggen" waarde={`${r.bruggen.length}`} />
          <Rij label="Publiek" waarde={meter(r.publiek)} />
          <Rij label="Geen publiek" sub={r.geenPubliek.getekend ? `${r.geenPubliek.getekend} getekend` : null} waarde={meter(r.geenPubliek.totaal)} />
        </Blok>
      )}
      {gekozen && type === 'LineString' && r?.hoofd && (
        <Blok titel={gekozen.naam || elNaam || 'Lijn'} vast teller={isHoofd ? 'Parcours' : herkend ? SOORT[herkend.soort] : null}>
          <div className="fm-veld"><span>Rol</span>
            <div className="fm-segment" role="group" aria-label="Rol van deze lijn">
              {[[null, 'Vanzelf'], ['afsluiting', 'Afsluiting'], ['geen', 'Geen'], ['parcours', 'Parcours']].map(([k, t]) => (
                <button key={String(k)} type="button" disabled={!schrijven} className={(rol || null) === k ? 'aan' : ''} onClick={() => zetRol(gekozen, { rol: k, hoofd: null })}>{t}</button>
              ))}
            </div>
          </div>
          {rol === 'parcours' && !isHoofd && <button type="button" className="fm-knop" disabled={!schrijven} onClick={() => { if (r.hoofd && !r.voorstel) zetRol(r.hoofd, { hoofd: null }); zetRol(gekozen, { rol: 'parcours', hoofd: true }); }}>Als hoofdparcours kiezen</button>}
          {herkend && (
            <>
              <Rij label="Kant van het parcours" waarde={herkend.kant === 'links' ? 'Links' : 'Rechts'} />
              <Rij label="Langs het parcours" waarde={`${Math.round(herkend.van)} tot ${Math.round(herkend.tot)} m`} />
              <Rij label="Afstand tot het parcours" waarde={`${herkend.afstand.toLocaleString('nl-BE', { maximumFractionDigits: 1 })} m`} />
              <Schakelaar label="Publiek achter deze lijn" aan={gekozen.velden?.parcours?.publiek !== false} uit={!schrijven} onWissel={(v) => zetRol(gekozen, { publiek: v ? null : false })} />
            </>
          )}
          {!herkend && !isHoofd && rol !== 'parcours' && <div className="fm-sub">Niet herkend als afsluiting</div>}
        </Blok>
      )}
      {gekozen && type === 'Polygon' && r?.hoofd && (
        <Blok titel={gekozen.naam || elNaam || 'Vlak'} vast>
          <Schakelaar label="Geen publiek in dit vlak" aan={rol === 'geenpubliek'} uit={!schrijven} onWissel={(v) => zetRol(gekozen, { rol: v ? 'geenpubliek' : null })} />
        </Blok>
      )}
      {r?.hoofd && r.afsluitingen.length > 0 && (
        <Blok titel="Afsluitingen" teller={r.afsluitingen.length} open={false}>
          {r.afsluitingen.map((a) => <Rij key={a.id} label={a.naam} sub={`${a.kant === 'links' ? 'Links' : 'Rechts'} · ${Math.round(a.van)} tot ${Math.round(a.tot)} m`} waarde={SOORT[a.soort]} onKlik={() => onKiesItem(a.id)} />)}
        </Blok>
      )}
      {r?.hoofd && r.bruggen.length > 0 && (
        <Blok titel="Kruisingen en bruggen" teller={r.bruggen.length} open={false}>
          {r.bruggen.map((b) => <Rij key={b.id} label={b.naam} waarde={`Op ${Math.round(b.m)} m`} onKlik={() => onKiesItem(b.id)} />)}
        </Blok>
      )}
      <Blok titel="Herkennen" open={false} info="Een hekkenlijn telt als afsluiting als ze binnen de zoekafstand van het parcours ligt en er ongeveer evenwijdig mee loopt.">
        <label className="fm-veld">Zoekafstand (m)<input type="number" min="2" max="60" step="1" disabled={!schrijven} defaultValue={inst.afstand} key={`a${inst.afstand}`} onBlur={(e) => { const v = getal(e.target.value, INBEELD_STANDAARD.afstand); if (v !== inst.afstand) zetInst({ afstand: v }); }} /></label>
        <label className="fm-veld">Evenwijdig binnen (°)<input type="number" min="5" max="60" step="1" disabled={!schrijven} defaultValue={inst.hoek} key={`h${inst.hoek}`} onBlur={(e) => { const v = getal(e.target.value, INBEELD_STANDAARD.hoek); if (v !== inst.hoek) zetInst({ hoek: v }); }} /></label>
      </Blok>
    </div>
  );
}
