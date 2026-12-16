'use client';

// Werkplek Crew: links de zones met hun posten en bezetting, rechts het detail van één post (taak, tijdvakken, instructie).
// De planning zelf gebeurt in Crewdesk; hier staat waar elke post is en hoeveel stewards wanneer nodig zijn.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Icoon } from './iconen';
import { useSluitBuiten, vraagTekst, bevestig } from './dialoog';
import { externVan, externPatch, vrijeKleur, STD_ROLLEN } from './crewExtern';
import { CREWDESK_URL, NAAM_STATUS, naamTekst, wasTekst, dagSoort, leesKlembord, plakBezetting, volgKlembord, zetKlembord, CREW_KLEUREN, crewInst, crewOverzicht, dagLabel, dagGeldig, nieuwSlotId, normTijd, overNacht, planDagen, slotLabel, slotStand, slotVast, zonderUren, urenTekst, volgendeDag, gedeeldeSlots, voegSlotToe, wijzigGedeeld } from './crew';

const G = '#5B6472'; const L = '#E4E7EC'; const ROOD = '#B42318'; const ORANJE = '#B54708';
const kopKnop = { height: 26, padding: '0 9px', border: '1px solid #D0D5DD', background: '#fff', fontSize: 12, fontWeight: 600, color: '#101828', cursor: 'pointer' };
const kop = { padding: '8px 12px', background: '#F1F3F6', fontSize: 11.5, fontWeight: 600, color: G, display: 'flex', alignItems: 'center', gap: 8 };
const veld = { height: 32, border: '1px solid #C4CAD4', padding: '0 8px', font: 'inherit', background: '#fff', width: '100%', boxSizing: 'border-box' };
const knop = { height: 32, padding: '0 12px', border: '1px solid #C4CAD4', background: '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer' };
const label = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: G };

// Het klembord staat in localStorage (ook over plannen heen); als tekst gevolgd zodat de snapshot stabiel is.
const klembordTekst = () => { try { return localStorage.getItem('fm-crew-klembord') || ''; } catch { return ''; } };
function useKlembord() {
  const t = useSyncExternalStore((f) => volgKlembord(f), klembordTekst, () => '');
  return useMemo(() => (t ? leesKlembord() : null), [t]);
}
const kortKlembord = (k) => `${k.slots.length} ${k.slots.length === 1 ? 'tijdvak' : 'tijdvakken'} van ${k.van}`;

/**
 * Tekstveld dat altijd bewaart: tijdens het typen (na `wacht` ms, enkel voor vrije tekst), bij Enter, bij het verlaten
 * van het veld, en ook als het paneel sluit of een ander item gekozen wordt zonder dat het veld eerst de focus verloor
 * (bv. een klik op de kaart of het binnenplan). onBewaar(tekst) mag een tekst teruggeven om te tonen (bv. een genormaliseerd uur).
 */
export function BewaarVeld({ waarde = '', onBewaar, wacht = 0, textarea = false, ...rest }) {
  const [tekst, setTekst] = useState(waarde);
  const ref = useRef({ tekst: waarde, vuil: false, timer: null, onBewaar });
  ref.current.onBewaar = onBewaar;
  // Waarde van buiten (sync, ongedaan maken) overnemen zolang hier niets onbewaard staat.
  const [vorige, setVorige] = useState(waarde);
  if (waarde !== vorige) { setVorige(waarde); if (!ref.current.vuil) { setTekst(waarde); ref.current.tekst = waarde; } }
  const flush = (opruimen = false) => {
    const r = ref.current;
    clearTimeout(r.timer); r.timer = null;
    if (!r.vuil) return;
    r.vuil = false;
    const terug = r.onBewaar(r.tekst);
    if (!opruimen && typeof terug === 'string') { r.tekst = terug; setTekst(terug); }
  };
  useEffect(() => () => flush(true), []); // eslint-disable-line react-hooks/exhaustive-deps
  const props = {
    ...rest,
    value: tekst,
    onChange: (e) => {
      const r = ref.current; r.tekst = e.target.value; r.vuil = true; setTekst(e.target.value);
      if (wacht) { clearTimeout(r.timer); r.timer = setTimeout(() => flush(), wacht); }
    },
    onBlur: () => flush(),
    onKeyDown: (e) => { if (e.key === 'Enter' && !textarea) { e.preventDefault(); flush(); e.currentTarget.blur(); } if (e.key === 'Escape') { ref.current.vuil = false; setTekst(waarde); ref.current.tekst = waarde; e.currentTarget.blur(); } },
  };
  return textarea ? <textarea {...props} /> : <input {...props} />;
}

function Bezetting({ bezet, nodig }) {
  if (!nodig) return <span style={{ color: G }}>geen bezetting</span>;
  const kleur = bezet >= nodig ? '#067647' : bezet > 0 ? ORANJE : G;
  return <span style={{ color: kleur, fontWeight: 600, whiteSpace: 'nowrap' }}>{bezet}/{nodig}</span>;
}

function Balk({ bezet, nodig }) {
  const pct = nodig ? Math.min(100, Math.round((bezet / nodig) * 100)) : 0;
  const kleur = bezet >= nodig && nodig ? '#067647' : bezet > 0 ? ORANJE : ROOD;
  return <span style={{ display: 'block', height: 4, background: '#EEF0F3' }}><span style={{ display: 'block', height: 4, width: `${pct}%`, background: kleur }} /></span>;
}
const keuze = { height: 34, border: '1px solid #C4CAD4', padding: '0 8px', font: 'inherit', color: '#101828', background: '#fff', minWidth: 0 };
const telZone = (g) => `${g.bezet}/${g.nodig}`;

// Dagkeuze: alle dagen, alle opbouwdagen, dan per dag (enkel dagen met tijdvakken, plus de wedstrijddagen).
function dagOpties(plan, posten) {
  const met = new Set(posten.flatMap((it) => (it.velden.post.slots || []).map((x) => x.dag)).filter(dagGeldig));
  const alle = [...new Set([...planDagen(plan).filter((d) => dagSoort(plan, d) === 'wedstrijd'), ...met])].sort();
  const groep = (soort) => alle.filter((d) => (dagSoort(plan, d) || 'wedstrijd') === soort);
  return { opbouw: groep('opbouw'), wedstrijd: groep('wedstrijd'), afbouw: groep('afbouw') };
}

// Paneel links (werkplek Crew): zone en dag kiezen, dan de posten met hun tijdvakken en bezetting.
// De gekozen zone is de actieve laag: daar komen nieuwe posten (ook te zien en te wisselen met de zoneknop op de kaart).
export function CrewOverzicht({ plan, items, lagen, actieveLaag, schrijven, onKiesLaag, onNieuweZone, onHernoemZone, onKiesItem, onWijzigItem, onPost, kaartDag = null }) {
  const klembord = useKlembord();
  const r = useMemo(() => crewOverzicht(items, lagen), [items, lagen]);
  // Geen eigen keuze: de dag die bovenaan voor de kaart gekozen is (anders alle dagen).
  const [eigenDag, setDag] = useState(null);
  const dag = eigenDag || kaartDag || 'alle';
  const [menu, setMenu] = useState(false);
  const [los, setLos] = useState(false);
  const g = (los && r.los.posten.length ? r.los : null) || r.zones.find((x) => x.zone.id === actieveLaag) || r.zones[0] || (r.los.posten.length ? r.los : null);
  const zoneId = g ? g.zone?.id || 'los' : '';
  const alleP = [...r.zones.flatMap((x) => x.posten), ...r.los.posten];
  const dagen = useMemo(() => dagOpties(plan, alleP), [plan, items]); // eslint-disable-line react-hooks/exhaustive-deps
  const pastDag = (x) => dag === 'alle' || (dag === 'opbouw' ? dagSoort(plan, x.dag) === 'opbouw' : x.dag === dag);
  const posten = (g?.posten || []).map((it) => ({ it, slots: (it.velden.post.slots || []).filter(pastDag).sort((a, b) => `${a.dag}${a.van}`.localeCompare(`${b.dag}${b.van}`)) }))
    .filter((p) => dag === 'alle' || p.slots.length);
  let bezet = 0; let nodig = 0;
  for (const p of posten) for (const x of p.slots) { nodig += Number(x.aantal) || 0; bezet += Number(slotStand(p.it, x.id)?.bezet) || 0; }
  const nieuweZone = async () => { setMenu(false); const n = await vraagTekst('Naam van de nieuwe zone', `Zone ${r.zones.length + 1}`, { titel: 'Nieuwe zone', ok: 'Maken' }); if (n && n.trim()) onNieuweZone(n.trim(), CREW_KLEUREN[r.zones.length % CREW_KLEUREN.length]); };
  const dagNaam = dag === 'alle' ? 'alle dagen' : dag === 'opbouw' ? 'opbouwdagen' : dagLabel(dag);
  const menuKnop = { display: 'block', width: '100%', textAlign: 'left', border: 0, background: 'none', padding: '8px 12px', font: 'inherit', cursor: 'pointer' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', color: '#101828', fontSize: 13, minHeight: '100%' }}>
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, borderBottom: `1px solid ${L}` }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <b style={{ fontSize: 15 }}>Crew</b>
          <span style={{ color: G }}>{r.posten} posten</span>
          <span style={{ flex: 1 }} />
          <span title="Vrijwilligers ingepland in het hele plan"><Bezetting bezet={r.bezet} nodig={r.nodig} /></span>
        </div>
        {!r.zones.length && !r.los.posten.length ? (
          <div style={{ color: G }}>Nog geen zones. Maak een zone en zet met Post een punt op de kaart. Elke zone wordt een locatie in Crewdesk, elk tijdvak een shift.
            {schrijven && <div style={{ marginTop: 8 }}><button type="button" style={knop} onClick={nieuweZone}>Nieuwe zone</button></div>}
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 6, position: 'relative' }}>
              <select aria-label="Zone" value={zoneId} onChange={(e) => { const v = e.target.value; setLos(v === 'los'); if (v !== 'los') onKiesLaag(v); }} style={{ ...keuze, flex: 1, fontWeight: 600 }}>
                {r.zones.map((x) => <option key={x.zone.id} value={x.zone.id}>{x.zone.naam}  ·  {telZone(x)}</option>)}
                {r.los.posten.length > 0 && <option value="los">Buiten een zone  ·  {telZone(r.los)}</option>}
              </select>
              {schrijven && <button type="button" data-menuknop aria-label="Zone: nieuwe zone, hernoemen, bezetting plakken" onClick={() => setMenu((m) => !m)} style={{ ...keuze, width: 34, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Icoon naam="meer" maat={16} /></button>}
              {menu && (
                <div className="fm-menu" style={{ position: 'absolute', right: 0, top: 38, zIndex: 5, minWidth: 210 }} onClick={() => setMenu(false)}>
                  <button type="button" style={menuKnop} onClick={nieuweZone}>Nieuwe zone</button>
                  {g?.zone && <button type="button" style={menuKnop} onClick={async () => { const n = await vraagTekst('Naam van de zone', g.zone.naam, { titel: 'Zone hernoemen', ok: 'Bewaren' }); if (n && n.trim() && n.trim() !== g.zone.naam) onHernoemZone(g.zone.id, n.trim()); }}>Zone hernoemen</button>}
                  {g?.zone && klembord?.slots?.length > 0 && g.posten.length > 0 && <button type="button" style={menuKnop} onClick={async () => { if (!(await bevestig(`${kortKlembord(klembord)} toevoegen aan alle ${g.posten.length} posten van ${g.zone.naam}?`, { titel: 'Bezetting plakken', ok: 'Plakken' }))) return; for (const it of g.posten) onWijzigItem(it.id, { velden: { ...(it.velden || {}), post: plakBezetting(it, klembord, false) } }); }}>Bezetting plakken op alle posten</button>}
                </div>
              )}
            </div>
            <select aria-label="Dag" value={dag} onChange={(e) => setDag(e.target.value)} style={keuze}>
              <option value="alle">Alle dagen</option>
              {kaartDag && !dagen.opbouw.includes(kaartDag) && !dagen.wedstrijd.includes(kaartDag) && !dagen.afbouw.includes(kaartDag) && <option value={kaartDag}>{dagLabel(kaartDag)}</option>}
              {dagen.opbouw.length > 0 && <option value="opbouw">Alle opbouwdagen</option>}
              {[['opbouw', 'Opbouw'], ['wedstrijd', 'Wedstrijd'], ['afbouw', 'Afbouw']].map(([k, n]) => dagen[k].length > 0 && <optgroup key={k} label={n}>{dagen[k].map((d) => <option key={d} value={d}>{dagLabel(d)}</option>)}</optgroup>)}
            </select>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: G }}>
              <span style={{ flex: 1 }}>{posten.length} {posten.length === 1 ? 'post' : 'posten'}, {dagNaam}</span><Bezetting bezet={bezet} nodig={nodig} />
            </div>
            <Balk bezet={bezet} nodig={nodig} />
          </>
        )}
      </div>
      {r.gewijzigd > 0 && <div style={{ margin: 12, marginBottom: 0, padding: '8px 10px', background: '#FFFAEB', borderLeft: `3px solid ${ORANJE}`, fontSize: 12 }}>{r.gewijzigd} {r.gewijzigd === 1 ? 'tijdvak werd' : 'tijdvakken werden'} gewijzigd na verzenden. De vrijwilligers moeten opnieuw bevestigen.</div>}
      <div style={{ flex: 1 }}>
        {posten.map(({ it, slots }) => {
          let pb = 0; let pn = 0; for (const x of slots) { pn += Number(x.aantal) || 0; pb += Number(slotStand(it, x.id)?.bezet) || 0; }
          const vlag = slots.some((x) => slotStand(it, x.id)?.gewijzigd_na_verzenden);
          return (
            <div key={it.id} role="button" tabIndex={0} onClick={() => onKiesItem(it.id)} onKeyDown={(e) => { if (e.key === 'Enter') onKiesItem(it.id); }}
              style={{ padding: '9px 12px', borderBottom: '1px solid #EEF0F3', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 5, boxShadow: vlag ? `inset 3px 0 0 ${ORANJE}` : undefined }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontWeight: 600, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.naam || 'Post zonder naam'}</span>
                {pn > 0 ? <Bezetting bezet={pb} nodig={pn} /> : null}
              </div>
              <span style={{ fontSize: 12, color: G }}>{it.velden.post.taak || 'Geen taak'}{vlag ? ' · gewijzigd na verzenden' : ''}</span>
              {slots.map((x) => { const st = slotStand(it, x.id); const b = Number(st?.bezet) || 0; const n = Number(x.aantal) || 0; return (
                <div key={x.id} style={{ display: 'grid', gridTemplateColumns: '62px minmax(0, 1fr) auto', gap: 8, alignItems: 'baseline', fontSize: 12, background: '#F6F7F9', padding: '5px 8px' }}>
                  <span style={{ color: G }}>{dagLabel(x.dag).replace(/\.$/, '')}</span>
                  <span style={{ fontWeight: 600, color: zonderUren(x) ? ORANJE : undefined }}>{urenTekst(x, true)}</span>
                  <span style={{ fontWeight: 700, color: !st ? G : b >= n ? '#067647' : b > 0 ? ORANJE : ROOD }}>{st ? `${b}/${n}` : n}</span>
                </div>
              ); })}
              {!slots.length && <span style={{ fontSize: 12, color: G }}>Nog geen tijdvak</span>}
            </div>
          );
        })}
        {g && !posten.length && <div style={{ padding: '20px 12px', color: G, textAlign: 'center' }}>{dag === 'alle' ? 'Nog geen posten in deze zone.' : `Geen posten met een tijdvak op ${dagNaam}.`}</div>}
      </div>
      {schrijven && g?.zone && <div style={{ position: 'sticky', bottom: 0, padding: 12, borderTop: `1px solid ${L}`, background: '#fff' }}>
        <button type="button" onClick={onPost} style={{ ...knop, width: '100%', height: 38, background: '#0E7490', borderColor: '#0E7490', color: '#fff' }}>Post zetten in {g.zone.naam}</button>
      </div>}
    </div>
  );
}

// Op de kaart in de werkplek Crew, in de plaats van de laagknop: welke zone actief is (daar komen nieuwe posten).
export function ZoneChip({ lagen, items, actieveLaag, onKies, onNieuw }) {
  const [open, setOpen] = useState(false);
  useSluitBuiten(open, () => setOpen(false));
  const r = useMemo(() => crewOverzicht(items, lagen), [items, lagen]);
  const g = r.zones.find((x) => x.zone.id === actieveLaag);
  return (
    <div className="fm-laagchip" onPointerDown={(e) => e.stopPropagation()}>
      {open && (
        <div className="fm-menu fm-laagchip-lijst" role="menu">
          <div className="kop">Nieuwe posten komen in zone …</div>
          <div className="lijst">
            {r.zones.map((x) => (
              <div key={x.zone.id} className={`rij${x.zone.id === actieveLaag ? ' aan' : ''}`}>
                <button className="naam" onClick={() => { onKies(x.zone.id); setOpen(false); }}>
                  <i style={{ background: x.zone.kleur }} /><span>{x.zone.naam}</span><small>{x.bezet}/{x.nodig}</small>
                  {x.zone.id === actieveLaag && <b aria-label="actief"><Icoon naam="vink" maat={14} /></b>}
                </button>
              </div>
            ))}
          </div>
          {onNieuw && <button className="alles" onClick={() => { setOpen(false); onNieuw(); }}>Nieuwe zone</button>}
        </div>
      )}
      <button data-menuknop className={`knop${g ? '' : ' let'}`} style={{ borderColor: g ? '#0E7490' : undefined, borderWidth: 2 }} onClick={() => setOpen((o) => !o)} title="Actieve zone: hier komen nieuwe posten. Klik om te wisselen.">
        <Icoon naam="gebruiker" maat={14} />
        <i style={{ background: g?.zone.kleur || '#686D76' }} />
        <span className="label"><small>Zone</small><span className="naam">{g ? g.zone.naam : 'Kies een zone'}</span></span>
        {g && <small style={{ color: G }}>{g.bezet}/{g.nodig}</small>}
        <span aria-hidden="true" className="pijl"><Icoon naam="chevronomlaag" maat={14} /></span>
      </button>
    </div>
  );
}

// Detail van één post (rechts).
/**
 * partijen (optioneel): { lijst: [{ id, naam, kleur }], nieuw: async (naam) => id } — externe partijen (leveranciers van
 * de site). Zonder partijen is er geen keuze en is elke post van eigen crew. rollen: keuzelijst voor de rol van de partij.
 */
export function CrewDetail({ plan, item, schrijven, onWijzigItem, zones = null, scrollNaar = true, partijen = null, rollen = STD_ROLLEN }) {
  const klembord = useKlembord();
  // Bij openen of aanmaken meteen naar de naam van de post scrollen (het paneel heeft erboven nog de itemgegevens);
  // een nieuwe post zonder naam krijgt meteen de cursor in het naamveld.
  const wortel = useRef(null);
  useEffect(() => {
    if (!scrollNaar) return;
    const t = setTimeout(() => {
      wortel.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      if (!item.naam && schrijven) wortel.current?.querySelector('input')?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const post = item.velden?.post || {};
  // Op datum en uur bij het openen; tijdens het bewerken blijft elke rij op haar plaats (anders springt een rij weg
  // zodra je haar dag wijzigt en lijkt de wijziging niet te lukken). Nieuwe tijdvakken komen onderaan.
  const opDatum = (l) => [...l].sort((a, b) => `${a.dag || ''}${a.van || ''}`.localeCompare(`${b.dag || ''}${b.van || ''}`));
  const [volgorde] = useState(() => opDatum(post.slots || []).map((x) => x.id));
  const plek = (id) => { const i = volgorde.indexOf(id); return i < 0 ? 1e6 : i; };
  const slots = (post.slots || []).map((x, i) => [x, i]).sort((a, b) => (plek(a[0].id) - plek(b[0].id)) || (a[1] - b[1])).map(([x]) => x);
  const taken = crewInst(plan).taken || [];
  const dagen = planDagen(plan);
  const [vrij, setVrij] = useState({});
  const zet = (patch) => onWijzigItem(item.id, { velden: { ...(item.velden || {}), post: { ...post, ...patch } } });
  // Externe partij: geen shiften in Crewdesk, dus ook geen stand of vergrendeling uit Crewdesk.
  const ext = externVan(item);
  const [kiesExtern, setKiesExtern] = useState(false);
  const partij = ext ? partijen?.lijst?.find((p) => p.id === ext.sl) || null : null;
  const standVan = (id) => (ext ? null : slotStand(item, id));
  const vastVan = (s) => !ext && slotVast(item, s);
  const ingepland = ext ? 0 : slots.reduce((t, s) => t + (Number(slotStand(item, s.id)?.bezet) || 0), 0);
  const naarExtern = async (slId, rol = null) => {
    if (!slId) return;
    if (!ext && ingepland > 0 && !(await bevestig(`Op deze post ${ingepland === 1 ? 'staat 1 vrijwilliger' : `staan ${ingepland} vrijwilligers`} ingepland. Die shiften blijven in Crewdesk staan met een vlag; lege shiften verdwijnen.`, { titel: 'Naar een externe partij', ok: 'Toch wijzigen', gevaar: true }))) return;
    const p = partijen?.lijst?.find((x) => x.id === slId);
    // Een partij zonder kleur krijgt er nu een: de eerste die nog vrij is.
    let kleur = p?.crew_kleur || null;
    if (!kleur) { kleur = vrijeKleur(partijen?.lijst); partijen?.zetKleur?.(slId, kleur); }
    const patch = externPatch(item, { sl: slId, rol: rol ?? ext?.rol ?? rollen[0] ?? null }, kleur);
    setKiesExtern(false);
    if (patch) onWijzigItem(item.id, patch);
  };
  const naarEigen = () => { setKiesExtern(false); const patch = externPatch(item, null); if (patch) onWijzigItem(item.id, patch); };
  const nieuwePartij = async () => {
    const naam = await vraagTekst('Naam van de partij (bv. de securityfirma). Ze komt bij de leveranciers van deze site.', '', { titel: 'Nieuwe partij', ok: 'Toevoegen' });
    if (!naam?.trim()) return;
    const id = await partijen?.nieuw?.(naam.trim());
    if (id) naarExtern(id);
  };
  const nieuweRol = async () => {
    const r = await vraagTekst('Naam van de rol, bv. Security agent of Brandwacht.', '', { titel: 'Nieuwe rol', ok: 'Toevoegen' });
    if (r?.trim() && ext) naarExtern(ext.sl, r.trim());
  };
  const externKeuze = ext || kiesExtern;
  const zetSlot = (id, patch) => zet({ slots: slots.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const nieuw = () => {
    // Zelfde uren als het laatste tijdvak, op de volgende dag (zo zet je snel een reeks dagen).
    const vorige = opDatum(slots).filter((x) => dagGeldig(x.dag)).pop() || slots[slots.length - 1];
    const volgende = vorige && dagGeldig(vorige.dag) ? (dagen.find((d) => d > vorige.dag) || volgendeDag(vorige.dag)) : null;
    zet({ slots: [...slots, { id: nieuwSlotId(), dag: volgende || dagen.find((d) => dagSoort(plan, d) === 'wedstrijd') || dagen[0] || '', van: vorige?.van || '08:00', tot: vorige?.tot || '17:00', aantal: vorige?.aantal || 1 }] });
  };
  // Dag erbij zonder uren (de dag na het laatste tijdvak): de uren vul je later in.
  const nieuwZonderUren = () => {
    const laatste = [...slots].reverse().find((x) => dagGeldig(x.dag));
    const opties = dagen.length ? dagen : [];
    let dag = laatste ? volgendeDag(laatste.dag) : (opties[0] || '');
    if (opties.length && laatste) dag = opties.find((d) => d > laatste.dag) || dag;
    zet({ slots: [...slots, { id: nieuwSlotId(), dag, van: '', tot: '', aantal: laatste?.aantal || 1 }] });
  };
  const weg = async (s) => {
    const st = standVan(s.id);
    if (vastVan(s)) return;
    if (st?.bezet && !(await bevestig(`Op dit tijdvak staan ${st.bezet} ${st.bezet === 1 ? 'vrijwilliger' : 'vrijwilligers'} ingepland. Crewdesk behoudt de shift en zet er een vlag op.`, { titel: 'Tijdvak verwijderen', ok: 'Verwijderen', gevaar: true }))) return;
    zet({ slots: slots.filter((x) => x.id !== s.id) });
  };
  const toch = async (s) => {
    if (!(await bevestig('Dit tijdvak is al verzonden naar de vrijwilligers. Wijzig je dag, uren of aantal, dan moeten ze opnieuw bevestigen en krijgt de shift in Crewdesk een vlag.', { titel: 'Toch wijzigen?', ok: 'Toch wijzigen', gevaar: true }))) return;
    zetSlot(s.id, { toch_wijzigen: true });
  };
  return (
    <div ref={wortel} style={{ display: 'flex', flexDirection: 'column', color: '#101828', fontSize: 13, scrollMarginTop: 0 }}>
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label style={label}>Naam van de post
          <BewaarVeld style={veld} disabled={!schrijven} waarde={item.naam || ''} wacht={700} onBewaar={(t) => { const v = t.trim(); if ((item.naam || '') !== v) onWijzigItem(item.id, { naam: v || null }); }} /></label>
        {zones && zones.length > 0 && (
          <label style={label}>Zone
            <select style={veld} disabled={!schrijven} value={zones.some((z) => z.id === item.laag_id) ? item.laag_id : ''} onChange={(e) => e.target.value && onWijzigItem(item.id, { laag_id: e.target.value })}>
              {!zones.some((z) => z.id === item.laag_id) && <option value="">Geen zone</option>}
              {zones.map((z) => <option key={z.id} value={z.id}>{z.naam}</option>)}
            </select></label>
        )}
        {partijen && (
          <div style={label}>Wie bemant deze post?
            <div role="group" aria-label="Wie bemant deze post" style={{ display: 'flex', border: '1px solid #101828' }}>
              {[['eigen', 'Eigen crew', 'gebruiker'], ['extern', 'Externe partij', 'schild']].map(([k, t, ik]) => {
                const aan = k === 'extern' ? externKeuze : !externKeuze;
                return <button key={k} type="button" disabled={!schrijven} aria-pressed={aan} onClick={() => { if (k === 'eigen') naarEigen(); else if (!ext) setKiesExtern(true); }}
                  style={{ flex: 1, height: 30, border: 0, font: 'inherit', fontSize: 12.5, fontWeight: aan ? 600 : 500, background: aan ? '#101828' : '#fff', color: aan ? '#fff' : '#101828', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: schrijven ? 'pointer' : 'default' }}>
                  <Icoon naam={ik} maat={14} />{t}</button>;
              })}
            </div>
          </div>
        )}
        {partijen && externKeuze && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 8 }}>
              <label style={label}>Partij
                <span style={{ position: 'relative', display: 'block' }}>
                  {partij && <span aria-hidden style={{ position: 'absolute', left: 9, top: 11, width: 10, height: 10, borderRadius: 5, background: partij.kleur }} />}
                  <select style={{ ...veld, paddingLeft: partij ? 26 : 8 }} disabled={!schrijven} value={ext?.sl || ''} onChange={(e) => { if (e.target.value === '__nieuw') { nieuwePartij(); return; } naarExtern(e.target.value); }}>
                    {!ext && <option value="">Kies een partij</option>}
                    {ext && !partij && <option value={ext.sl}>Onbekende partij</option>}
                    {(partijen.lijst || []).map((p) => <option key={p.id} value={p.id}>{p.naam}</option>)}
                    {partijen.nieuw && <option value="__nieuw">+ Nieuwe partij…</option>}
                  </select>
                </span></label>
              <label style={label}>Rol
                <select style={veld} disabled={!schrijven || !ext} value={ext?.rol || ''} onChange={(e) => { if (e.target.value === '__nieuw') { nieuweRol(); return; } naarExtern(ext.sl, e.target.value || null); }}>
                  <option value="">Geen rol</option>
                  {[...new Set([...(ext?.rol ? [ext.rol] : []), ...rollen])].map((r) => <option key={r} value={r}>{r}</option>)}
                  <option value="__nieuw">+ Nieuwe rol…</option>
                </select></label>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '8px 10px', background: '#FEF0E0', color: ORANJE, fontSize: 12 }}>
              <Icoon naam="schild" maat={14} />
              <span>{ext ? `Geen shiften in Crewdesk. Deze post komt in de briefing van ${partij?.naam || 'de partij'}.` : 'Kies de partij die deze post bemant. Crewdesk maakt er dan geen shiften meer voor.'}</span>
            </div>
          </>
        )}
        {!externKeuze && <label style={label}>Taak in Crewdesk{!taken.length && ' (de lijst verschijnt zodra het plan in Crewdesk gekoppeld is)'}
          {taken.length
            ? <select style={veld} disabled={!schrijven} value={post.taak_id || ''} onChange={(e) => { const t = taken.find((x) => x.id === e.target.value); zet({ taak_id: t?.id || null, taak: t?.naam || null }); }}>
                <option value="">Kies een taak</option>
                {taken.map((t) => <option key={t.id} value={t.id}>{t.ouder ? `\u00A0\u00A0\u00A0${t.naam}` : t.naam}</option>)}
              </select>
            : <BewaarVeld style={veld} disabled={!schrijven} placeholder="Taak" waarde={post.taak || ''} wacht={700} onBewaar={(t) => { const v = t.trim(); if ((post.taak || '') !== v) zet({ taak: v || null }); }} />}
        </label>}
      </div>
      <div style={kop}><span style={{ flex: 1, whiteSpace: 'nowrap' }}>Bezetting{slots.length ? ` · ${slots.length}` : ''}</span>
        {schrijven && <><button type="button" style={kopKnop} onClick={nieuw}>+ Tijdvak</button><button type="button" style={kopKnop} title="Een dag erbij zonder uren: die vul je later in" onClick={nieuwZonderUren}>+ Dag zonder uren</button></>}
      </div>
      {slots.map((s) => {
        const st = standVan(s.id); const vast = vastVan(s) || !schrijven;
        return (
          <div key={s.id} style={{ padding: '10px 12px', borderTop: '1px solid #EEF0F3', borderLeft: st?.gewijzigd_na_verzenden || zonderUren(s) ? `3px solid ${ORANJE}` : undefined, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 0.8fr', gap: 6 }}>
              <label style={label}>Dag
                {dagen.length && (!s.dag || dagen.includes(s.dag)) && !vrij[s.id]
                  ? <select style={veld} disabled={vast} value={s.dag || ''} onChange={(e) => { if (e.target.value === '__ander') { setVrij((v) => ({ ...v, [s.id]: true })); return; } zetSlot(s.id, { dag: e.target.value }); }}>
                      <option value="">Kies</option>
                      {['opbouw', 'wedstrijd', '', 'afbouw'].map((soort) => {
                        const lijst = dagen.filter((d) => dagSoort(plan, d) === soort);
                        if (!lijst.length) return null;
                        const opties = lijst.map((d) => <option key={d} value={d}>{dagLabel(d)}</option>);
                        return soort ? <optgroup key={soort} label={soort[0].toUpperCase() + soort.slice(1)}>{opties}</optgroup> : opties;
                      })}
                      <option value="__ander">Andere dag…</option>
                    </select>
                  : <input style={veld} type="date" disabled={vast} defaultValue={s.dag || ''} key={`d${s.id}${s.dag}`} onBlur={(e) => { if (dagGeldig(e.target.value) && e.target.value !== s.dag) zetSlot(s.id, { dag: e.target.value }); }} />}
              </label>
              <label style={label}>Van
                <BewaarVeld style={veld} disabled={vast} waarde={s.van || ''} placeholder="uu:mm" onBewaar={(t) => { if (!t.trim() && !st) { if (s.van) zetSlot(s.id, { van: '' }); return ''; } const v = normTijd(t); if (v && v !== s.van) zetSlot(s.id, { van: v }); return v || s.van || ''; }} /></label>
              <label style={label}>Tot
                <BewaarVeld style={veld} disabled={vast} waarde={s.tot || ''} placeholder="uu:mm" onBewaar={(t) => { if (!t.trim() && !st) { if (s.tot) zetSlot(s.id, { tot: '' }); return ''; } const v = normTijd(t); if (v && v !== s.tot) zetSlot(s.id, { tot: v }); return v || s.tot || ''; }} /></label>
              <label style={label}>Aantal
                <BewaarVeld style={veld} inputMode="numeric" disabled={vast} waarde={String(s.aantal || '')} onBewaar={(t) => { const v = Math.max(1, Math.min(500, parseInt(t, 10) || 0)); if (v && v !== s.aantal) zetSlot(s.id, { aantal: v }); return String(v || s.aantal || ''); }} /></label>
            </div>
            {st?.namen?.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 6px' }}>
                {st.namen.map((x, k) => { const ns = NAAM_STATUS[x.s] || NAAM_STATUS.ingepland; return (
                  <span key={k} title={`${ns.naam}${x.g ? ` · ${x.g}` : ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '2px 7px', background: '#F1F3F6', fontSize: 12, textDecoration: x.s === 'geweigerd' ? 'line-through' : undefined }}>
                    <span style={{ width: 7, height: 7, borderRadius: 4, background: ns.kleur, flex: 'none' }} />{naamTekst(x)}
                  </span>
                ); })}
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12, color: G }}>
              {ext ? <span style={{ color: ORANJE }}>{s.aantal || 0} × {ext.rol || 'plaats'} · {partij?.naam || 'externe partij'}{zonderUren(s) ? ' · uren nog aan te vullen' : ''}</span>
                : st ? <span><Bezetting bezet={Number(st.bezet) || 0} nodig={Number(s.aantal) || 0} /> ingepland in Crewdesk</span> : zonderUren(s) ? <span style={{ color: ORANJE, fontWeight: 600 }}>Uren nog aan te vullen · komt in Crewdesk zodra ze er zijn</span> : <span>Nog niet in Crewdesk</span>}
              {overNacht(s) && <span>· loopt door tot de volgende dag</span>}
              {st?.verzonden && !s.toch_wijzigen && <span style={{ color: ROOD, fontWeight: 600 }}>· verzonden, vast</span>}
              {s.toch_wijzigen && <span style={{ color: ORANJE, fontWeight: 600 }}>· wordt gewijzigd na verzenden</span>}
              {st?.gewijzigd_na_verzenden && <span style={{ color: ORANJE, fontWeight: 600 }}>· gewijzigd na verzenden{st.was ? `, was ${wasTekst(st.was)}` : ''}{st.opnieuw ? ` · ${st.opnieuw} ${st.opnieuw === 1 ? 'moet' : 'moeten'} opnieuw bevestigen` : ''}</span>}
              <span style={{ flex: 1 }} />
              {st?.shift_id && crewInst(plan).event_id && <a href={`${CREWDESK_URL}/admin/events/${crewInst(plan).event_id}/shifts/${st.shift_id}`} target="_blank" rel="noreferrer" style={{ fontSize: 12, fontWeight: 600, color: '#0E7490' }}>Openen in Crewdesk</a>}
              {schrijven && vastVan(s) && <button type="button" style={{ ...knop, height: 26, fontSize: 12 }} onClick={() => toch(s)}>Toch wijzigen</button>}
              {schrijven && !vastVan(s) && <button type="button" style={{ ...knop, height: 26, fontSize: 12, color: ROOD }} onClick={() => weg(s)}>Verwijderen</button>}
            </div>
          </div>
        );
      })}
      {!slots.length && <div style={{ padding: '8px 12px', color: G, borderTop: '1px solid #EEF0F3' }}>{ext ? 'Nog geen tijdvak. Voeg er een toe: het komt in de briefing van de partij.' : 'Nog geen tijdvak. Voeg er een toe: per tijdvak maakt Crewdesk een shift.'}</div>}
      {schrijven && slots.length > 0 && <div style={{ padding: 12, borderTop: `1px solid ${L}`, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" style={knop} disabled={!slots.length} title="Tijdvakken en taak kopiëren om ze op een andere post te plakken" onClick={() => zetKlembord(item)}>Kopieer bezetting</button>
      </div>}
      {schrijven && klembord?.slots?.length > 0 && klembord.van !== undefined && <div style={{ padding: '0 12px 12px', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ color: G, fontSize: 12, flexBasis: '100%' }}>Gekopieerd: {kortKlembord(klembord)}{klembord.taak ? ` (${klembord.taak})` : ''}</span>
        <button type="button" style={knop} onClick={() => zet(plakBezetting(item, klembord, false))}>Plakken erbij</button>
        <button type="button" style={knop} onClick={async () => { const vast = slots.filter((x) => slotVast(item, x)).length; if (slots.length && !(await bevestig(`De ${slots.length - vast} tijdvakken van deze post vervangen${vast ? ` (${vast} verzonden blijven staan)` : ''}?`, { titel: 'Bezetting plakken', ok: 'Vervangen' }))) return; zet(plakBezetting(item, klembord, true)); }}>Plakken in plaats van</button>
      </div>}
      {slots.length > 0 && <div style={{ padding: '0 12px 12px', color: G, fontSize: 12 }}>{slots.map(slotLabel).join(' · ')}</div>}
      <div style={{ padding: 12, borderTop: `1px solid ${L}`, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label style={label}>{ext ? 'Instructie voor de partij (staat in de briefing)' : 'Instructie voor de vrijwilliger'}
          <BewaarVeld textarea style={{ ...veld, height: 64, padding: 8, resize: 'vertical' }} disabled={!schrijven} waarde={post.instructie || ''} wacht={900} onBewaar={(t) => { const v = t.trim(); if ((post.instructie || '') !== v) zet({ instructie: v || null }); }} /></label>
      </div>
    </div>
  );
}

// Dag kiezen: de dagen van het event per fase, of een andere datum.
function DagVeld({ plan, waarde, onKies, uit = false }) {
  const dagen = planDagen(plan);
  const [vrij, setVrij] = useState(false);
  if (!dagen.length || vrij || (waarde && !dagen.includes(waarde))) {
    return <input style={veld} type="date" disabled={uit} value={waarde || ''} onChange={(e) => onKies(e.target.value)} />;
  }
  return (
    <select style={veld} disabled={uit} value={waarde || ''} onChange={(e) => { if (e.target.value === '__ander') { setVrij(true); return; } onKies(e.target.value); }}>
      <option value="">Kies</option>
      {['opbouw', 'wedstrijd', '', 'afbouw'].map((soort) => {
        const lijst = dagen.filter((d) => dagSoort(plan, d) === soort);
        if (!lijst.length) return null;
        const opties = lijst.map((d) => <option key={d} value={d}>{dagLabel(d)}</option>);
        return soort ? <optgroup key={soort} label={soort[0].toUpperCase() + soort.slice(1)}>{opties}</optgroup> : opties;
      })}
      <option value="__ander">Andere dag…</option>
    </select>
  );
}

// Rechterpaneel bij meerdere posten in werkplek Crew: in één keer een taak zetten, een tijdvak toevoegen,
// de bezetting plakken, of een tijdvak dat ze delen aanpassen of weghalen. Verzonden tijdvakken blijven staan.
export function CrewSelectie({ plan, posten, schrijven, onWijzigItem, onMeld = () => {}, zones = null }) {
  const klembord = useKlembord();
  const taken = crewInst(plan).taken || [];
  const dagen = planDagen(plan);
  const gedeeld = gedeeldeSlots(posten);
  const [nieuw, setNieuw] = useState(() => ({ dag: gedeeld[0]?.dag || dagen.find((d) => dagSoort(plan, d) === 'wedstrijd') || dagen[0] || '', van: gedeeld[0]?.van || '08:00', tot: gedeeld[0]?.tot || '17:00', aantal: 1 }));
  const n = posten.length;
  const meer = (k, een, veel) => `${k} ${k === 1 ? een : veel}`;
  const zet = (it, post) => onWijzigItem(it.id, { velden: { ...(it.velden || {}), post } });
  const taakIds = [...new Set(posten.map((it) => it.velden?.post?.taak_id || ''))];
  const zoneIds = [...new Set(posten.map((it) => it.laag_id || ''))];
  const zetZone = (id) => {
    const z = (zones || []).find((x) => x.id === id); if (!z) return;
    let n = 0;
    for (const it of posten) if (it.laag_id !== id) { onWijzigItem(it.id, { laag_id: id }); n += 1; }
    if (n) onMeld(`${meer(n, 'post', 'posten')} naar zone ${z.naam}. Crewdesk volgt bij de volgende synchronisatie, ook voor wie al ingepland is.`);
  };
  const zetTaak = (id) => {
    const t = taken.find((x) => x.id === id);
    for (const it of posten) { const p = it.velden?.post || {}; if ((p.taak_id || '') !== (t?.id || '')) zet(it, { ...p, taak_id: t?.id || null, taak: t?.naam || null }); }
  };
  const toevoegen = () => {
    const later = !!nieuw.later;
    const van = later ? '' : normTijd(nieuw.van); const tot = later ? '' : normTijd(nieuw.tot);
    const aantal = Math.max(1, Math.min(500, parseInt(nieuw.aantal, 10) || 0));
    if (!dagGeldig(nieuw.dag) || (!later && (!van || !tot)) || !aantal) { onMeld(later ? 'Kies een dag' : 'Kies een dag en vul de uren in, bv. 08:00 en 17:00, of vink Uren later aan'); return; }
    let bij = 0;
    for (const it of posten) { const p = voegSlotToe(it, { dag: nieuw.dag, van, tot, aantal }); if (p) { zet(it, p); bij += 1; } }
    const al = n - bij;
    onMeld(`${meer(bij, 'post kreeg', 'posten kregen')} het tijdvak ${dagLabel(nieuw.dag)} ${later ? 'zonder uren' : `${van}-${tot}`}${al ? `, ${meer(al, 'post had', 'posten hadden')} het al` : ''}`);
  };
  const gedeeldWeg = async (g) => {
    const kan = g.posten - g.vast;
    if (!kan) return;
    const bezet = g.bezet;
    if (!(await bevestig(`Tijdvak ${dagLabel(g.dag)} ${urenTekst(g)} weghalen bij ${meer(kan, 'post', 'posten')}?${g.vast ? ` ${meer(g.vast, 'verzonden tijdvak blijft', 'verzonden tijdvakken blijven')} staan.` : ''}${bezet ? ' Wie al ingepland is, blijft in Crewdesk op een losgekoppelde shift met een vlag.' : ''}`, { titel: 'Tijdvak weghalen', ok: 'Weghalen', gevaar: true }))) return;
    for (const it of posten) { const p = wijzigGedeeld(it, g.sleutel, { weg: true }); if (p) zet(it, p); }
  };
  const gedeeldAantal = (g, v) => {
    const a = Math.max(1, Math.min(500, parseInt(v, 10) || 0));
    if (!a) return;
    for (const it of posten) { const p = wijzigGedeeld(it, g.sleutel, { aantal: a }); if (p) zet(it, p); }
  };
  const plak = async (vervang) => {
    if (vervang && !(await bevestig(`De tijdvakken van ${meer(n, 'post', 'posten')} vervangen door ${kortKlembord(klembord)}? Verzonden tijdvakken blijven staan.`, { titel: 'Bezetting plakken', ok: 'Vervangen' }))) return;
    for (const it of posten) zet(it, plakBezetting(it, klembord, vervang));
    onMeld(`Bezetting geplakt op ${meer(n, 'post', 'posten')}`);
  };
  const totaal = gedeeld.reduce((t, g) => ({ nodig: t.nodig + g.nodig, bezet: t.bezet + g.bezet }), { nodig: 0, bezet: 0 });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', color: '#101828', fontSize: 13 }}>
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}><b style={{ fontSize: 15 }}>{meer(n, 'post', 'posten')}</b><span style={{ color: G }}>{totaal.nodig ? <><Bezetting bezet={totaal.bezet} nodig={totaal.nodig} /> ingepland</> : 'nog geen tijdvakken'}</span></div>
        {zones && zones.length > 0 && <label style={label}>Zone{zoneIds.length > 1 && ' (verschilt nu)'}
          <select style={veld} disabled={!schrijven} value={zoneIds.length === 1 && zones.some((z) => z.id === zoneIds[0]) ? zoneIds[0] : '__mix'} onChange={(e) => e.target.value !== '__mix' && zetZone(e.target.value)}>
            {(zoneIds.length > 1 || !zones.some((z) => z.id === zoneIds[0])) && <option value="__mix">{zoneIds.length > 1 ? 'Verschillende zones' : 'Geen zone'}</option>}
            {zones.map((z) => <option key={z.id} value={z.id}>{z.naam}</option>)}
          </select></label>}
        {taken.length > 0 && <label style={label}>Taak in Crewdesk{taakIds.length > 1 && ' (verschilt nu)'}
          <select style={veld} disabled={!schrijven} value={taakIds.length === 1 ? taakIds[0] : '__mix'} onChange={(e) => e.target.value !== '__mix' && zetTaak(e.target.value)}>
            {taakIds.length > 1 && <option value="__mix">Verschillende taken</option>}
            <option value="">Geen taak</option>
            {taken.map((t) => <option key={t.id} value={t.id}>{t.ouder ? `\u00A0\u00A0\u00A0${t.naam}` : t.naam}</option>)}
          </select></label>}
      </div>
      {schrijven && <>
        <div style={kop}><span style={{ flex: 1 }}>Tijdvak toevoegen aan alle {n}</span></div>
        <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 0.8fr', gap: 6 }}>
            <label style={label}>Dag<DagVeld plan={plan} waarde={nieuw.dag} onKies={(d) => setNieuw((x) => ({ ...x, dag: d }))} /></label>
            <label style={label}>Van<input style={veld} disabled={!!nieuw.later} value={nieuw.later ? '' : nieuw.van} placeholder="08:00" onChange={(e) => setNieuw((x) => ({ ...x, van: e.target.value }))} onBlur={(e) => { const v = normTijd(e.target.value); if (v) setNieuw((x) => ({ ...x, van: v })); }} /></label>
            <label style={label}>Tot<input style={veld} disabled={!!nieuw.later} value={nieuw.later ? '' : nieuw.tot} placeholder="17:00" onChange={(e) => setNieuw((x) => ({ ...x, tot: e.target.value }))} onBlur={(e) => { const v = normTijd(e.target.value); if (v) setNieuw((x) => ({ ...x, tot: v })); }} /></label>
            <label style={label}>Per post<input style={veld} inputMode="numeric" value={nieuw.aantal} onChange={(e) => setNieuw((x) => ({ ...x, aantal: e.target.value }))} /></label>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" style={{ ...knop, background: '#101828', color: '#fff', borderColor: '#101828' }} onClick={toevoegen}>Toevoegen aan {meer(n, 'post', 'posten')}</button>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: G }}><input type="checkbox" checked={!!nieuw.later} onChange={(e) => setNieuw((x) => ({ ...x, later: e.target.checked }))} />Uren later</label>
            {!nieuw.later && overNacht(nieuw) && <span style={{ color: G, fontSize: 12 }}>loopt door tot de volgende dag</span>}
          </div>
          <span style={{ color: G, fontSize: 12 }}>Per post maakt Crewdesk één shift. Een post die dit tijdvak al heeft, wordt overgeslagen.</span>
        </div>
      </>}
      <div style={kop}><span style={{ flex: 1 }}>Tijdvakken in de selectie</span><span>{gedeeld.length}</span></div>
      {!gedeeld.length && <div style={{ padding: '8px 12px', color: G }}>Nog geen tijdvakken op deze posten.</div>}
      {gedeeld.map((g) => {
        const zelfde = g.aantallen.size === 1 ? [...g.aantallen][0] : null;
        const kan = g.posten - g.vast;
        return (
          <div key={g.sleutel} style={{ padding: '9px 12px', borderTop: '1px solid #EEF0F3', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 64px auto', gap: 8, alignItems: 'center' }}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <b style={{ fontWeight: 600 }}>{dagLabel(g.dag)} <span style={{ color: zonderUren(g) ? ORANJE : undefined }}>{urenTekst(g)}</span></b>
              <span style={{ color: G, fontSize: 12 }}>op {g.posten} van {n} · <Bezetting bezet={g.bezet} nodig={g.nodig} />{g.vast ? <span style={{ color: ROOD }}> · {g.vast} verzonden</span> : null}</span>
            </span>
            <input style={{ ...veld, height: 30 }} aria-label="Aantal per post" title={kan ? 'Aantal per post, voor alle posten met dit tijdvak' : 'Verzonden: eerst Toch wijzigen per post'} inputMode="numeric" disabled={!schrijven || !kan} placeholder={zelfde ? '' : 'mix'} defaultValue={zelfde || ''} key={`${g.sleutel}${zelfde}`} onBlur={(e) => { if (e.target.value && Number(e.target.value) !== zelfde) gedeeldAantal(g, e.target.value); }} />
            {schrijven ? <button type="button" style={{ ...knop, height: 30, fontSize: 12, color: ROOD }} disabled={!kan} onClick={() => gedeeldWeg(g)}>Weghalen</button> : <span />}
          </div>
        );
      })}
      {schrijven && klembord?.slots?.length > 0 && <div style={{ padding: 12, borderTop: `1px solid ${L}`, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ color: G, fontSize: 12, flexBasis: '100%' }}>Gekopieerd: {kortKlembord(klembord)}{klembord.taak ? ` (${klembord.taak})` : ''}</span>
        <button type="button" style={knop} onClick={() => plak(false)}>Plakken erbij op alle {n}</button>
        <button type="button" style={knop} onClick={() => plak(true)}>Plakken in plaats</button>
      </div>}
      <div style={{ padding: '0 12px 12px', color: G, fontSize: 12 }}>Verzonden tijdvakken blijven ongemoeid. Wijzigen kan per post via Toch wijzigen.</div>
    </div>
  );
}
